from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.main import app
from app.database import get_db
from app.models import Role, User
from app.security import hash_password


engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSession = sessionmaker(bind=engine)
Base.metadata.create_all(bind=engine)


def override_db():
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_db
client = TestClient(app)


def auth_header(email="owner@example.com", password="StrongPassword123"):
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_register_login_property_ownership_and_admin_denial():
    registered = client.post("/api/v1/auth/register", json={
        "full_name": "Test Owner",
        "email": "owner@example.com",
        "password": "StrongPassword123",
        "role": "Property Owner",
    })
    assert registered.status_code == 201

    headers = auth_header()
    created = client.post("/api/v1/properties", headers=headers, json={
        "name": "Central Office",
        "address": "10 Main Street",
        "city": "Springfield",
        "state": "IL",
        "postal_code": "62701",
        "property_type": "Office",
        "building_area": 10000,
        "land_area": 20000,
        "year_built": 2005,
        "current_assessed_value": 2000000,
        "assessment_year": 2026,
        "currency": "USD",
        "area_unit": "sq ft",
    })
    assert created.status_code == 201
    property_id = created.json()["id"]
    assert client.get(f"/api/v1/properties/{property_id}", headers=headers).status_code == 200

    second = client.post("/api/v1/auth/register", json={
        "full_name": "Other Owner",
        "email": "other@example.com",
        "password": "StrongPassword123",
        "role": "Property Owner",
    })
    assert second.status_code == 201
    other_headers = auth_header("other@example.com")
    assert client.get(f"/api/v1/properties/{property_id}", headers=other_headers).status_code == 403

    assert client.get("/api/v1/admin/dashboard", headers=headers).status_code == 403


def test_admin_import_preview_confirm_and_analysis():
    db = TestingSession()
    admin = User(
        email="admin@example.com",
        full_name="Test Admin",
        password_hash=hash_password("StrongPassword123"),
        role=Role.ADMIN.value,
        is_active=True,
    )
    db.add(admin)
    db.commit()
    db.close()
    admin_headers = auth_header("admin@example.com")

    csv = (
        "source_record_id,address,city,state,property_type,building_area,land_area,year_built,"
        "assessed_value,effective_year\n"
        "C1,11 Main St,Springfield,IL,Office,9800,19000,2004,1450000,2026\n"
        "C2,12 Main St,Springfield,IL,Office,10200,21000,2006,1520000,2026\n"
        "C3,13 Main St,Springfield,IL,Office,10100,20500,2005,1480000,2026\n"
    )
    preview = client.post(
        "/api/v1/admin/imports/preview",
        headers=admin_headers,
        data={"source_name": "Test labelled dataset"},
        files={"file": ("comparables.csv", csv, "text/csv")},
    )
    assert preview.status_code == 200
    body = preview.json()
    assert body["valid_rows"] == 3
    assert body["failed_rows"] == 0

    confirmed = client.post(
        f"/api/v1/admin/imports/{body['batch_id']}/confirm",
        headers=admin_headers,
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["imported_rows"] == 3

    owner_headers = auth_header()
    properties = client.get("/api/v1/properties", headers=owner_headers).json()["items"]
    property_id = properties[0]["id"]
    analysis = client.post(f"/api/v1/properties/{property_id}/analyses", headers=owner_headers)
    assert analysis.status_code == 200
    result = analysis.json()
    assert result["comparable_count"] == 3
    assert result["benchmark"]["central"] == 1480000
    assert result["potential_difference"] == 520000
