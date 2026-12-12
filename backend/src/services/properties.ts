import { Analysis, DatasetRecord, ImportBatch, Property, User, type PropertyDocument, type Role } from "../models/index.js";
import { ApiError } from "../utils/errors.js";
import { escapeRegex } from "../utils/ids.js";
import { writeAudit } from "./audit.js";

export function propertyPayload(record: PropertyDocument) {
  return {
    id: record._id.toString(),
    owner_id: record.owner_id,
    name: record.name,
    address: record.address,
    city: record.city,
    state: record.state,
    postal_code: record.postal_code,
    property_type: record.property_type,
    building_area: record.building_area,
    land_area: record.land_area,
    year_built: record.year_built,
    current_assessed_value: record.current_assessed_value,
    current_annual_tax: record.current_annual_tax,
    assessment_year: record.assessment_year,
    parcel_id: record.parcel_id,
    currency: record.currency,
    area_unit: record.area_unit,
    is_active: record.is_active,
    created_at: record.created_at?.toISOString() ?? null,
    updated_at: record.updated_at?.toISOString() ?? null,
  };
}

export async function getOwnedProperty(propertyId: string, userId: string, role: Role) {
  const record = await Property.findById(propertyId);
  if (!record) throw new ApiError(404, "Property not found");
  if (record.owner_id !== userId && role !== "Admin" && role !== "Super Admin") {
    throw new ApiError(403, "You cannot access this property");
  }
  return record;
}

export async function listProperties(
  userId: string,
  options: { search?: string; city?: string; page?: number; size?: number },
) {
  const page = Math.max(Number(options.page) || 1, 1);
  const requestedSize = Number(options.size ?? 20);
  const size = Math.min(Math.max(Number.isFinite(requestedSize) ? requestedSize : 20, 1), 100);
  const query: Record<string, unknown> = { owner_id: userId, is_active: true };
  if (options.search) {
    const term = new RegExp(escapeRegex(options.search), "i");
    query.$or = [{ name: term }, { address: term }, { parcel_id: term }];
  }
  if (options.city) query.city = new RegExp(escapeRegex(options.city), "i");
  const [total, rows] = await Promise.all([
    Property.countDocuments(query),
    Property.find(query).sort({ updated_at: -1 }).skip((page - 1) * size).limit(size),
  ]);
  return { items: rows.map(propertyPayload), total, page, size };
}

export async function createProperty(ownerId: string, input: Record<string, unknown>, requestId?: string) {
  const record = await Property.create({ owner_id: ownerId, ...input });
  await writeAudit(ownerId, "property.create", `property:${record._id}`, requestId);
  return propertyPayload(record);
}

export async function updateProperty(
  record: PropertyDocument,
  input: Record<string, unknown>,
  actorId: string,
  requestId?: string,
) {
  Object.assign(record, input);
  await record.save();
  await writeAudit(actorId, "property.update", `property:${record._id}`, requestId);
  return propertyPayload(record);
}

export async function deactivateProperty(record: PropertyDocument, actorId: string, requestId?: string) {
  record.is_active = false;
  await record.save();
  await writeAudit(actorId, "property.delete", `property:${record._id}`, requestId);
}

export async function getDashboard(userId: string) {
  const propertyIds = await Property.distinct("_id", { owner_id: userId });
  const [properties, analyses] = await Promise.all([
    Property.find({ owner_id: userId, is_active: true }),
    Analysis.find({ property_id: { $in: propertyIds } }),
  ]);
  const currentYear = new Date().getUTCFullYear();
  const activities = [
    ...analyses.map(item => ({ type: "analysis", label: "Valuation analysis completed", created_at: item.created_at.toISOString() })),
    ...properties.map(item => ({ type: "property", label: `${item.name} added`, created_at: item.created_at.toISOString() })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    registered_properties: properties.length,
    under_assessment: properties.filter(property => property.assessment_year >= currentYear).length,
    completed_analyses: analyses.length,
    potential_appeal_opportunities: analyses.filter(item => item.potential_difference !== null && item.potential_difference > 0).length,
    recent_activity: activities.slice(0, 8),
  };
}

export async function getAdminDashboard() {
  const [registeredUsers, activeUsers, propertyCount, analysisCount, importCount, recordCount] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ is_active: true }),
    Property.countDocuments({ is_active: true }),
    Analysis.countDocuments(),
    ImportBatch.countDocuments(),
    DatasetRecord.countDocuments({ is_active: true }),
  ]);
  return {
    registered_users: registeredUsers,
    active_users: activeUsers,
    properties: propertyCount,
    analyses: analysisCount,
    imports: importCount,
    active_import_records: recordCount,
  };
}

export async function listAdminUsers(options: { search?: string; role?: string; page?: number; size?: number }) {
  const page = Math.max(Number(options.page) || 1, 1);
  const requestedSize = Number(options.size ?? 20);
  const size = Math.min(Math.max(Number.isFinite(requestedSize) ? requestedSize : 20, 1), 100);
  const query: Record<string, unknown> = {};
  if (options.search) {
    const term = new RegExp(escapeRegex(options.search), "i");
    query.$or = [{ full_name: term }, { email: term }];
  }
  if (options.role) query.role = options.role;
  const [total, rows] = await Promise.all([
    User.countDocuments(query),
    User.find(query).sort({ created_at: -1 }).skip((page - 1) * size).limit(size),
  ]);
  return {
    items: rows.map(row => ({ id: row._id.toString(), email: row.email, full_name: row.full_name, role: row.role, is_active: row.is_active })),
    total,
    page,
    size,
  };
}

export async function updateAdminUser(
  userId: string,
  actorId: string,
  actorRole: Role,
  changes: { active?: boolean; role?: Role },
  requestId?: string,
) {
  const target = await User.findById(userId);
  if (!target) throw new ApiError(404, "User not found");
  if ((changes.role === "Admin" || changes.role === "Super Admin") && actorRole !== "Super Admin") {
    throw new ApiError(403, "Only Super Admins can assign elevated roles");
  }
  if (changes.active !== undefined) target.is_active = changes.active;
  if (changes.role) target.role = changes.role;
  await target.save();
  await writeAudit(actorId, "admin.user.update", `user:${target._id}`, requestId);
  return target;
}

export async function listAdminProperties(options: { search?: string; page?: number; size?: number }) {
  const page = Math.max(Number(options.page) || 1, 1);
  const requestedSize = Number(options.size ?? 20);
  const size = Math.min(Math.max(Number.isFinite(requestedSize) ? requestedSize : 20, 1), 100);
  const query: Record<string, unknown> = { is_active: true };
  if (options.search) {
    const term = new RegExp(escapeRegex(options.search), "i");
    query.$or = [{ name: term }, { address: term }];
  }
  const [total, rows] = await Promise.all([
    Property.countDocuments(query),
    Property.find(query).sort({ updated_at: -1 }).skip((page - 1) * size).limit(size),
  ]);
  return { items: rows.map(propertyPayload), total, page, size };
}
