import csv
import hashlib
import io
import json
import statistics
import uuid
from datetime import datetime
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Header, UploadFile, File, Form, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from .config import settings
from .database import Base, engine, get_db
from .models import (
    Analysis, AuditEvent, DatasetRecord, ImportBatch, Property,
    RefreshToken, Role, User,
)
from .schemas import (
    LoginRequest, PropertyIn, PropertyPatch, RefreshRequest, RegisterRequest,
    TokenPair, UserOut,
)
from .security import (
    create_access_token, create_refresh_token, decode_access_token,
    hash_password, verify_password,
)


Base.metadata.create_all(bind=engine)
app = FastAPI(title="Automated Property Tax Appeal API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    request_id = request.headers.get("x-request-id", str(uuid.uuid4()))
    response = await call_next(request)
    response.headers["x-request-id"] = request_id
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.status_code, "message": exc.detail, "request_id": request.headers.get("x-request-id")}},
    )


def audit(db: Session, actor_id: str | None, action: str, target: str, result: str):
    db.add(AuditEvent(actor_id=actor_id, action=action, target=target, result=result))


def boot_super_admin(db: Session):
    if not settings.super_admin_email or not settings.super_admin_password:
        return
    user = db.query(User).filter(User.email == settings.super_admin_email.lower()).first()
    if not user:
        db.add(User(
            email=settings.super_admin_email.lower(),
            full_name="Super Administrator",
            password_hash=hash_password(settings.super_admin_password),
            role=Role.SUPER_ADMIN.value,
        ))
        db.commit()


@app.on_event("startup")
def startup():
    db = next(get_db())
    boot_super_admin(db)
    db.close()


def current_user(authorization: Annotated[str | None, Header()] = None, db: Session = Depends(get_db)) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    try:
        payload = decode_access_token(authorization.split(" ", 1)[1])
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc))
    user = db.query(User).filter(User.id == payload["sub"]).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Account is inactive or unavailable")
    return user


def require_roles(*roles: Role):
    def dependency(user: User = Depends(current_user)):
        if user.role not in {role.value for role in roles}:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return dependency


def owned_property(db: Session, property_id: str, user: User) -> Property:
    record = db.query(Property).filter(Property.id == property_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Property not found")
    if record.owner_id != user.id and user.role not in (Role.ADMIN.value, Role.SUPER_ADMIN.value):
        raise HTTPException(status_code=403, detail="You cannot access this property")
    return record


def property_payload(record: Property) -> dict:
    return {
        "id": record.id,
        "owner_id": record.owner_id,
        "name": record.name,
        "address": record.address,
        "city": record.city,
        "state": record.state,
        "postal_code": record.postal_code,
        "property_type": record.property_type,
        "building_area": record.building_area,
        "land_area": record.land_area,
        "year_built": record.year_built,
        "current_assessed_value": record.current_assessed_value,
        "current_annual_tax": record.current_annual_tax,
        "assessment_year": record.assessment_year,
        "parcel_id": record.parcel_id,
        "currency": record.currency,
        "area_unit": record.area_unit,
        "is_active": record.is_active,
        "created_at": record.created_at.isoformat() if record.created_at else None,
        "updated_at": record.updated_at.isoformat() if record.updated_at else None,
    }


@app.get("/api/v1/health")
def health():
    return {"status": "ok"}


@app.post("/api/v1/auth/register", response_model=UserOut, status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    if payload.role in (Role.ADMIN.value, Role.SUPER_ADMIN.value):
        raise HTTPException(status_code=403, detail="Elevated roles cannot be self-assigned")
    role = payload.role if payload.role in (Role.PROPERTY_OWNER.value, Role.CONSULTANT.value) else Role.PROPERTY_OWNER.value
    user = User(email=email, full_name=payload.full_name.strip(), password_hash=hash_password(payload.password), role=role)
    db.add(user)
    db.commit()
    db.refresh(user)
    audit(db, user.id, "auth.register", f"user:{user.id}", "success")
    db.commit()
    return user


@app.post("/api/v1/auth/login", response_model=TokenPair)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is inactive")
    access = create_access_token(user.id, user.role)
    refresh, refresh_hash, expires = create_refresh_token()
    db.add(RefreshToken(user_id=user.id, token_hash=refresh_hash, expires_at=expires))
    audit(db, user.id, "auth.login", f"user:{user.id}", "success")
    db.commit()
    return TokenPair(access_token=access, refresh_token=refresh)


@app.post("/api/v1/auth/refresh", response_model=TokenPair)
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    token_hash = hashlib.sha256(payload.refresh_token.encode()).hexdigest()
    record = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash).first()
    if not record or record.revoked or record.expires_at < datetime.utcnow():
        raise HTTPException(status_code=401, detail="Refresh token is invalid or expired")
    user = db.query(User).filter(User.id == record.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Account is unavailable")
    record.revoked = True
    access = create_access_token(user.id, user.role)
    refresh, refresh_hash, expires = create_refresh_token()
    db.add(RefreshToken(user_id=user.id, token_hash=refresh_hash, expires_at=expires))
    audit(db, user.id, "auth.refresh", f"user:{user.id}", "success")
    db.commit()
    return TokenPair(access_token=access, refresh_token=refresh)


@app.post("/api/v1/auth/logout")
def logout(payload: RefreshRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    token_hash = hashlib.sha256(payload.refresh_token.encode()).hexdigest()
    record = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash, RefreshToken.user_id == user.id).first()
    if record:
        record.revoked = True
    audit(db, user.id, "auth.logout", f"user:{user.id}", "success")
    db.commit()
    return {"success": True}


@app.get("/api/v1/auth/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@app.get("/api/v1/dashboard")
def dashboard(user: User = Depends(current_user), db: Session = Depends(get_db)):
    properties = db.query(Property).filter(Property.owner_id == user.id, Property.is_active.is_(True)).all()
    analyses = db.query(Analysis).join(Property).filter(Property.owner_id == user.id).all()
    under_assessment = sum(1 for p in properties if p.assessment_year and p.assessment_year >= datetime.utcnow().year)
    opportunities = sum(1 for a in analyses if a.potential_difference is not None and a.potential_difference > 0)
    activities = [
        {"type": "analysis", "label": f"Valuation analysis completed", "created_at": a.created_at.isoformat()}
        for a in sorted(analyses, key=lambda item: item.created_at, reverse=True)[:5]
    ]
    activities.extend(
        {"type": "property", "label": f"{p.name} added", "created_at": p.created_at.isoformat()}
        for p in sorted(properties, key=lambda item: item.created_at, reverse=True)[:5]
    )
    activities.sort(key=lambda item: item["created_at"], reverse=True)
    return {
        "registered_properties": len(properties),
        "under_assessment": under_assessment,
        "completed_analyses": len(analyses),
        "potential_appeal_opportunities": opportunities,
        "recent_activity": activities[:8],
    }


@app.get("/api/v1/properties")
def list_properties(search: str = "", city: str = "", page: int = 1, size: int = 20,
                    user: User = Depends(current_user), db: Session = Depends(get_db)):
    page = max(page, 1)
    size = min(max(size, 1), 100)
    query = db.query(Property).filter(Property.owner_id == user.id, Property.is_active.is_(True))
    if search:
        term = f"%{search}%"
        query = query.filter((Property.name.ilike(term)) | (Property.address.ilike(term)) | (Property.parcel_id.ilike(term)))
    if city:
        query = query.filter(Property.city.ilike(f"%{city}%"))
    total = query.count()
    rows = query.order_by(Property.updated_at.desc()).offset((page - 1) * size).limit(size).all()
    return {"items": [property_payload(row) for row in rows], "total": total, "page": page, "size": size}


@app.post("/api/v1/properties", status_code=201)
def create_property(payload: PropertyIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    record = Property(owner_id=user.id, **payload.model_dump())
    db.add(record)
    db.commit()
    db.refresh(record)
    audit(db, user.id, "property.create", f"property:{record.id}", "success")
    db.commit()
    return property_payload(record)


@app.get("/api/v1/properties/{property_id}")
def get_property(property_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return property_payload(owned_property(db, property_id, user))


@app.patch("/api/v1/properties/{property_id}")
def update_property(property_id: str, payload: PropertyPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    record = owned_property(db, property_id, user)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(record, field, value)
    record.updated_at = datetime.utcnow()
    audit(db, user.id, "property.update", f"property:{record.id}", "success")
    db.commit()
    db.refresh(record)
    return property_payload(record)


@app.delete("/api/v1/properties/{property_id}", status_code=204)
def delete_property(property_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    record = owned_property(db, property_id, user)
    record.is_active = False
    audit(db, user.id, "property.delete", f"property:{record.id}", "success")
    db.commit()
    return JSONResponse(status_code=204, content=None)


# ---------------------------------------------------------------------------
# Administration
# ---------------------------------------------------------------------------


@app.get("/api/v1/admin/dashboard")
def admin_dashboard(user: User = Depends(require_roles(Role.ADMIN, Role.SUPER_ADMIN)), db: Session = Depends(get_db)):
    return {
        "registered_users": db.query(User).count(),
        "active_users": db.query(User).filter(User.is_active.is_(True)).count(),
        "properties": db.query(Property).filter(Property.is_active.is_(True)).count(),
        "analyses": db.query(Analysis).count(),
        "imports": db.query(ImportBatch).count(),
        "active_import_records": db.query(DatasetRecord).filter(DatasetRecord.is_active.is_(True)).count(),
    }


@app.get("/api/v1/admin/users")
def admin_users(search: str = "", role: str = "", page: int = 1, size: int = 20,
                user: User = Depends(require_roles(Role.ADMIN, Role.SUPER_ADMIN)), db: Session = Depends(get_db)):
    page = max(page, 1)
    size = min(max(size, 1), 100)
    query = db.query(User)
    if search:
        term = f"%{search}%"
        query = query.filter((User.full_name.ilike(term)) | (User.email.ilike(term)))
    if role:
        query = query.filter(User.role == role)
    total = query.count()
    rows = query.order_by(User.created_at.desc()).offset((page - 1) * size).limit(size).all()
    return {
        "items": [
            {"id": row.id, "email": row.email, "full_name": row.full_name, "role": row.role, "is_active": row.is_active}
            for row in rows
        ],
        "total": total,
        "page": page,
        "size": size,
    }


@app.get("/api/v1/admin/users/{user_id}", response_model=UserOut)
def admin_user_detail(user_id: str, actor: User = Depends(require_roles(Role.ADMIN, Role.SUPER_ADMIN)), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@app.patch("/api/v1/admin/users/{user_id}")
def admin_update_user(user_id: str, active: bool | None = None, role: str | None = None,
                      actor: User = Depends(require_roles(Role.ADMIN, Role.SUPER_ADMIN)), db: Session = Depends(get_db)):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if role in (Role.ADMIN.value, Role.SUPER_ADMIN.value) and actor.role != Role.SUPER_ADMIN.value:
        raise HTTPException(status_code=403, detail="Only Super Admins can assign elevated roles")
    if role and role not in {item.value for item in Role}:
        raise HTTPException(status_code=400, detail="Invalid role")
    if active is not None:
        target.is_active = active
    if role:
        target.role = role
    audit(db, actor.id, "admin.user.update", f"user:{target.id}", "success")
    db.commit()
    db.refresh(target)
    return target


@app.get("/api/v1/admin/properties")
def admin_properties(search: str = "", page: int = 1, size: int = 20,
                     actor: User = Depends(require_roles(Role.ADMIN, Role.SUPER_ADMIN)), db: Session = Depends(get_db)):
    page = max(page, 1)
    size = min(max(size, 1), 100)
    query = db.query(Property).filter(Property.is_active.is_(True))
    if search:
        term = f"%{search}%"
        query = query.filter((Property.name.ilike(term)) | (Property.address.ilike(term)))
    total = query.count()
    rows = query.order_by(Property.updated_at.desc()).offset((page - 1) * size).limit(size).all()
    return {"items": [property_payload(row) for row in rows], "total": total, "page": page, "size": size}


def parse_float(value: str | None) -> float | None:
    if value is None or not value.strip():
        return None
    try:
        return float(value.strip().replace(",", ""))
    except ValueError:
        return None


def parse_int(value: str | None) -> int | None:
    if value is None or not value.strip():
        return None
    try:
        return int(float(value.strip()))
    except ValueError:
        return None


@app.post("/api/v1/admin/imports/preview")
async def preview_import(
    file: UploadFile = File(...),
    source_name: str = Form(...),
    actor: User = Depends(require_roles(Role.ADMIN, Role.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are accepted")
    raw = await file.read()
    if len(raw) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CSV exceeds the 10 MB upload limit")
    checksum = hashlib.sha256(raw).hexdigest()
    if db.query(ImportBatch).filter(ImportBatch.checksum == checksum).first():
        raise HTTPException(status_code=409, detail="This exact file has already been uploaded")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="CSV must use UTF-8 encoding")
    reader = csv.DictReader(io.StringIO(text))
    required = {"property_type", "building_area", "assessed_value"}
    missing_columns = sorted(required - set(reader.fieldnames or []))
    if missing_columns:
        raise HTTPException(status_code=400, detail=f"Missing required columns: {', '.join(missing_columns)}")

    batch = ImportBatch(
        uploader_id=actor.id,
        name=file.filename,
        source_name=source_name.strip(),
        checksum=checksum,
        status="preview",
    )
    db.add(batch)
    db.flush()
    seen = set()
    preview_rows = []
    errors = []
    total = 0
    valid = 0
    for row_number, row in enumerate(reader, start=2):
        total += 1
        row_errors = []
        property_type = (row.get("property_type") or "").strip()
        building_area = parse_float(row.get("building_area"))
        assessed_value = parse_float(row.get("assessed_value"))
        if not property_type:
            row_errors.append("property_type is required")
        if building_area is None or building_area <= 0:
            row_errors.append("building_area must be a positive number")
        if assessed_value is None or assessed_value <= 0:
            row_errors.append("assessed_value must be a positive number")
        source_id = (row.get("source_record_id") or "").strip() or None
        if source_id:
            key = ("id", source_id)
            if key in seen:
                row_errors.append("duplicate source_record_id in this batch")
            seen.add(key)
        if row_errors:
            errors.append({"row": row_number, "errors": row_errors})
            continue
        record = DatasetRecord(
            batch_id=batch.id,
            source_record_id=source_id,
            address=(row.get("address") or "").strip() or None,
            city=(row.get("city") or "").strip() or None,
            state=(row.get("state") or "").strip() or None,
            postal_code=(row.get("postal_code") or "").strip() or None,
            property_type=property_type,
            building_area=building_area,
            land_area=parse_float(row.get("land_area")),
            year_built=parse_int(row.get("year_built")),
            assessed_value=assessed_value,
            effective_year=parse_int(row.get("effective_year")),
            source_name=source_name.strip(),
            is_active=False,
        )
        db.add(record)
        valid += 1
        if len(preview_rows) < 10:
            preview_rows.append({
                "row": row_number,
                "source_record_id": source_id,
                "address": record.address,
                "property_type": record.property_type,
                "building_area": record.building_area,
                "assessed_value": record.assessed_value,
            })
    batch.total_rows = total
    batch.valid_rows = valid
    batch.failed_rows = len(errors)
    batch.error_summary = json.dumps(errors[:100])
    audit(db, actor.id, "dataset.preview", f"import:{batch.id}", "success")
    db.commit()
    db.refresh(batch)
    return {
        "batch_id": batch.id,
        "filename": batch.name,
        "checksum": checksum,
        "status": batch.status,
        "total_rows": total,
        "valid_rows": valid,
        "failed_rows": len(errors),
        "preview": preview_rows,
        "errors": errors[:100],
    }


@app.post("/api/v1/admin/imports/{batch_id}/confirm")
def confirm_import(batch_id: str, actor: User = Depends(require_roles(Role.ADMIN, Role.SUPER_ADMIN)), db: Session = Depends(get_db)):
    batch = db.query(ImportBatch).filter(ImportBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Import batch not found")
    if batch.status == "imported":
        raise HTTPException(status_code=409, detail="Import batch has already been confirmed")
    if batch.status != "preview":
        raise HTTPException(status_code=409, detail="Import batch is not available for confirmation")
    records = db.query(DatasetRecord).filter(DatasetRecord.batch_id == batch.id).all()
    for record in records:
        record.is_active = True
    batch.status = "imported"
    batch.imported_rows = len(records)
    audit(db, actor.id, "dataset.import.confirm", f"import:{batch.id}", "success")
    db.commit()
    return {
        "batch_id": batch.id,
        "status": batch.status,
        "imported_rows": batch.imported_rows,
        "failed_rows": batch.failed_rows,
    }


@app.get("/api/v1/admin/imports")
def list_imports(actor: User = Depends(require_roles(Role.ADMIN, Role.SUPER_ADMIN)), db: Session = Depends(get_db)):
    rows = db.query(ImportBatch).order_by(ImportBatch.created_at.desc()).all()
    return {"items": [
        {
            "id": row.id,
            "name": row.name,
            "source_name": row.source_name,
            "checksum": row.checksum,
            "status": row.status,
            "total_rows": row.total_rows,
            "valid_rows": row.valid_rows,
            "imported_rows": row.imported_rows,
            "failed_rows": row.failed_rows,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in rows
    ]}


# ---------------------------------------------------------------------------
# Comparable matching and valuation analysis
# ---------------------------------------------------------------------------


def percentile(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    position = (len(ordered) - 1) * fraction
    lower = int(position)
    upper = min(lower + 1, len(ordered) - 1)
    weight = position - lower
    return ordered[lower] * (1 - weight) + ordered[upper] * weight


def normalized_area_similarity(subject_area: float, candidate_area: float | None) -> float:
    if not candidate_area or candidate_area <= 0:
        return 0
    difference = abs(subject_area - candidate_area) / max(subject_area, candidate_area)
    return max(0.0, 1 - difference)


def find_comparables(db: Session, subject: Property) -> tuple[list[dict], list[dict]]:
    candidates = db.query(DatasetRecord).filter(DatasetRecord.is_active.is_(True), DatasetRecord.assessed_value.is_not(None)).all()
    matches = []
    exclusions = []
    for candidate in candidates:
        reasons = []
        score = 0.0
        type_match = candidate.property_type.lower().strip() == subject.property_type.lower().strip()
        if type_match:
            score += 25
            reasons.append("Same property type")
        else:
            exclusions.append({
                "record_id": candidate.id,
                "reason": f"Incompatible property type: {candidate.property_type}",
            })
            continue

        location_score = 0.0
        if candidate.city and candidate.city.lower() == subject.city.lower():
            location_score += 12
            reasons.append("Same city")
        if candidate.state and candidate.state.lower() == subject.state.lower():
            location_score += 8
            reasons.append("Same state/jurisdiction")
        score += location_score
        if location_score == 0:
            exclusions.append({
                "record_id": candidate.id,
                "reason": "No city or state match",
            })
            continue

        area_score = 20 * normalized_area_similarity(subject.building_area, candidate.building_area)
        score += area_score
        if candidate.building_area:
            reasons.append(f"Building area is within {normalized_area_similarity(subject.building_area, candidate.building_area):.0%} normalized similarity")
        else:
            reasons.append("Building area missing")

        age_score = 0.0
        if subject.year_built and candidate.year_built:
            age_score = 10 * max(0.0, 1 - abs(subject.year_built - candidate.year_built) / 30)
            reasons.append(f"Construction age difference is {abs(subject.year_built - candidate.year_built)} years")
        score += age_score

        land_score = 0.0
        if subject.land_area and candidate.land_area:
            land_score = 5 * normalized_area_similarity(subject.land_area, candidate.land_area)
            reasons.append("Land area provided")
        score += land_score

        score = min(100.0, score)
        matches.append({
            "record_id": candidate.id,
            "source_record_id": candidate.source_record_id,
            "address": candidate.address,
            "city": candidate.city,
            "state": candidate.state,
            "property_type": candidate.property_type,
            "building_area": candidate.building_area,
            "land_area": candidate.land_area,
            "year_built": candidate.year_built,
            "assessed_value": candidate.assessed_value,
            "effective_year": candidate.effective_year,
            "source_name": candidate.source_name,
            "similarity_score": round(score, 2),
            "score_breakdown": {
                "property_type": 25 if type_match else 0,
                "location": round(location_score, 2),
                "building_area": round(area_score, 2),
                "construction_age": round(age_score, 2),
                "land_area": round(land_score, 2),
            },
            "reasons": reasons,
        })
    matches.sort(key=lambda item: item["similarity_score"], reverse=True)
    return matches[:10], exclusions


@app.post("/api/v1/properties/{property_id}/analyses")
def run_analysis(property_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    subject = owned_property(db, property_id, user)
    matches, exclusions = find_comparables(db, subject)
    benchmark_low = benchmark_central = benchmark_high = potential_difference = percentage = None
    evidence_quality = "Limited"
    if len(matches) >= 3:
        values = [float(item["assessed_value"]) for item in matches if item["assessed_value"] is not None]
        if len(values) >= 3:
            benchmark_low = round(percentile(values, 0.25), 2)
            benchmark_central = round(statistics.median(values), 2)
            benchmark_high = round(percentile(values, 0.75), 2)
            potential_difference = round(subject.current_assessed_value - benchmark_central, 2)
            percentage = round(potential_difference / subject.current_assessed_value * 100, 2)
            evidence_quality = "Moderate" if len(values) < 6 else "Strong"

    record = Analysis(
        property_id=subject.id,
        created_by=user.id,
        benchmark_low=benchmark_low,
        benchmark_central=benchmark_central,
        benchmark_high=benchmark_high,
        potential_difference=potential_difference,
        percentage_difference=percentage,
        evidence_quality=evidence_quality,
        comparable_count=len(matches),
        comparable_ids=json.dumps([item["record_id"] for item in matches]),
        exclusions=json.dumps(exclusions[:100]),
    )
    db.add(record)
    audit(db, user.id, "analysis.create", f"analysis:{record.id}", "success")
    db.commit()
    db.refresh(record)
    return {
        "analysis_id": record.id,
        "property": {
            "id": subject.id,
            "name": subject.name,
            "address": subject.address,
            "assessed_value": subject.current_assessed_value,
        },
        "method_version": record.method_version,
        "benchmark": {
            "low": benchmark_low,
            "central": benchmark_central,
            "high": benchmark_high,
        },
        "potential_difference": potential_difference,
        "percentage_difference": percentage,
        "evidence_quality": evidence_quality,
        "comparable_count": len(matches),
        "comparables": matches,
        "exclusions": exclusions[:100],
        "limitations": (
            ["At least three suitable assessed-value comparables are required for this preliminary benchmark."]
            if len(matches) < 3 else
            ["This is a screening indicator, not a formal appraisal or proof of overassessment."]
        ),
        "created_at": record.created_at.isoformat(),
    }


@app.get("/api/v1/analyses/{analysis_id}")
def get_analysis(analysis_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    record = db.query(Analysis).filter(Analysis.id == analysis_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Analysis not found")
    subject = owned_property(db, record.property_id, user)
    ids = set(json.loads(record.comparable_ids))
    comparables = [
        row for row in db.query(DatasetRecord).filter(DatasetRecord.id.in_(ids)).all()
    ] if ids else []
    return {
        "analysis_id": record.id,
        "property": {"id": subject.id, "name": subject.name, "address": subject.address, "assessed_value": subject.current_assessed_value},
        "method_version": record.method_version,
        "benchmark": {"low": record.benchmark_low, "central": record.benchmark_central, "high": record.benchmark_high},
        "potential_difference": record.potential_difference,
        "percentage_difference": record.percentage_difference,
        "evidence_quality": record.evidence_quality,
        "comparable_count": record.comparable_count,
        "exclusions": json.loads(record.exclusions),
        "comparables": [
            {
                "record_id": row.id,
                "address": row.address,
                "property_type": row.property_type,
                "building_area": row.building_area,
                "assessed_value": row.assessed_value,
                "source_name": row.source_name,
            } for row in comparables
        ],
        "created_at": record.created_at.isoformat(),
    }
