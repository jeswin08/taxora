import mongoose, { Schema, type HydratedDocument } from "mongoose";
import { createId } from "../utils/ids.js";

export type Role = "Super Admin" | "Admin" | "Property Owner" | "Consultant";
export const roles: Role[] = ["Super Admin", "Admin", "Property Owner", "Consultant"];
export const publicRoles: Role[] = ["Property Owner", "Consultant"];

export interface UserFields {
  _id?: string;
  email: string;
  full_name: string;
  password_hash: string;
  role: Role;
  is_active: boolean;
  created_at: Date;
}
export type UserDocument = HydratedDocument<UserFields>;

const userSchema = new Schema<UserFields>({
  _id: { type: String, default: createId },
  email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true, maxlength: 320 },
  full_name: { type: String, required: true, trim: true, minlength: 2, maxlength: 200 },
  password_hash: { type: String, required: true, maxlength: 255 },
  role: { type: String, enum: roles, default: "Property Owner", required: true },
  is_active: { type: Boolean, default: true, required: true },
  created_at: { type: Date, default: Date.now, required: true },
}, { versionKey: false });

export interface RefreshTokenFields {
  _id?: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  revoked: boolean;
  created_at: Date;
}
export type RefreshTokenDocument = HydratedDocument<RefreshTokenFields>;

const refreshTokenSchema = new Schema<RefreshTokenFields>({
  _id: { type: String, default: createId },
  user_id: { type: String, ref: "User", required: true, index: true },
  token_hash: { type: String, required: true, unique: true },
  expires_at: { type: Date, required: true },
  revoked: { type: Boolean, default: false, required: true },
  created_at: { type: Date, default: Date.now, required: true },
}, { versionKey: false });
refreshTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export interface PropertyFields {
  _id?: string;
  owner_id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  postal_code: string;
  property_type: string;
  building_area: number;
  land_area: number | null;
  year_built: number | null;
  current_assessed_value: number;
  current_annual_tax: number | null;
  assessment_year: number;
  parcel_id: string | null;
  currency: string;
  area_unit: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}
export type PropertyDocument = HydratedDocument<PropertyFields>;

const propertySchema = new Schema<PropertyFields>({
  _id: { type: String, default: createId },
  owner_id: { type: String, ref: "User", required: true, index: true },
  name: { type: String, required: true, minlength: 2, maxlength: 200 },
  address: { type: String, required: true, minlength: 3, maxlength: 300 },
  city: { type: String, required: true, minlength: 2, maxlength: 100 },
  state: { type: String, required: true, minlength: 2, maxlength: 100 },
  postal_code: { type: String, required: true, minlength: 2, maxlength: 20 },
  property_type: { type: String, required: true, minlength: 2, maxlength: 100 },
  building_area: { type: Number, required: true, min: Number.EPSILON },
  land_area: { type: Number, default: null, min: Number.EPSILON },
  year_built: { type: Number, default: null, min: 1800, max: 2100 },
  current_assessed_value: { type: Number, required: true, min: Number.EPSILON },
  current_annual_tax: { type: Number, default: null, min: 0 },
  assessment_year: { type: Number, required: true, min: 1900, max: 2100 },
  parcel_id: { type: String, default: null, maxlength: 100 },
  currency: { type: String, default: "USD", minlength: 3, maxlength: 3 },
  area_unit: { type: String, default: "sq ft" },
  is_active: { type: Boolean, default: true, required: true },
}, { versionKey: false, timestamps: { createdAt: "created_at", updatedAt: "updated_at" } });
propertySchema.index({ owner_id: 1, is_active: 1, updated_at: -1 });

export interface ImportBatchFields {
  _id?: string;
  uploader_id: string;
  name: string;
  source_name: string;
  checksum: string;
  status: string;
  total_rows: number;
  valid_rows: number;
  imported_rows: number;
  failed_rows: number;
  error_summary: string | null;
  created_at: Date;
}
export type ImportBatchDocument = HydratedDocument<ImportBatchFields>;

const importBatchSchema = new Schema<ImportBatchFields>({
  _id: { type: String, default: createId },
  uploader_id: { type: String, ref: "User", required: true, index: true },
  name: { type: String, required: true, maxlength: 200 },
  source_name: { type: String, required: true, maxlength: 300 },
  checksum: { type: String, required: true, unique: true, maxlength: 64 },
  status: { type: String, default: "validated", required: true, maxlength: 30 },
  total_rows: { type: Number, default: 0, required: true },
  valid_rows: { type: Number, default: 0, required: true },
  imported_rows: { type: Number, default: 0, required: true },
  failed_rows: { type: Number, default: 0, required: true },
  error_summary: { type: String, default: null },
  created_at: { type: Date, default: Date.now, required: true },
}, { versionKey: false });

export interface DatasetRecordFields {
  _id?: string;
  batch_id: string;
  source_record_id: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  property_type: string;
  building_area: number | null;
  land_area: number | null;
  year_built: number | null;
  assessed_value: number | null;
  effective_year: number | null;
  source_name: string;
  is_active: boolean;
}
export type DatasetRecordDocument = HydratedDocument<DatasetRecordFields>;

const datasetRecordSchema = new Schema<DatasetRecordFields>({
  _id: { type: String, default: createId },
  batch_id: { type: String, ref: "ImportBatch", required: true, index: true },
  source_record_id: { type: String, default: null, maxlength: 200 },
  address: { type: String, default: null, maxlength: 300 },
  city: { type: String, default: null, maxlength: 100 },
  state: { type: String, default: null, maxlength: 100 },
  postal_code: { type: String, default: null, maxlength: 20 },
  property_type: { type: String, required: true, maxlength: 100 },
  building_area: { type: Number, default: null },
  land_area: { type: Number, default: null },
  year_built: { type: Number, default: null },
  assessed_value: { type: Number, default: null },
  effective_year: { type: Number, default: null },
  source_name: { type: String, required: true, maxlength: 300 },
  is_active: { type: Boolean, default: true, required: true },
}, { versionKey: false });
datasetRecordSchema.index(
  { batch_id: 1, source_record_id: 1 },
  { unique: true, partialFilterExpression: { source_record_id: { $type: "string" } } },
);
datasetRecordSchema.index({ is_active: 1, property_type: 1, city: 1, state: 1 });

export interface AnalysisFields {
  _id?: string;
  property_id: string;
  created_by: string;
  method_version: string;
  benchmark_low: number | null;
  benchmark_central: number | null;
  benchmark_high: number | null;
  potential_difference: number | null;
  percentage_difference: number | null;
  evidence_quality: string;
  comparable_count: number;
  comparable_ids: string;
  exclusions: string;
  created_at: Date;
}
export type AnalysisDocument = HydratedDocument<AnalysisFields>;

const analysisSchema = new Schema<AnalysisFields>({
  _id: { type: String, default: createId },
  property_id: { type: String, ref: "Property", required: true, index: true },
  created_by: { type: String, ref: "User", required: true, index: true },
  method_version: { type: String, default: "assessed-value-v1", required: true },
  benchmark_low: { type: Number, default: null },
  benchmark_central: { type: Number, default: null },
  benchmark_high: { type: Number, default: null },
  potential_difference: { type: Number, default: null },
  percentage_difference: { type: Number, default: null },
  evidence_quality: { type: String, default: "Limited", required: true },
  comparable_count: { type: Number, default: 0, required: true },
  comparable_ids: { type: String, default: "[]", required: true },
  exclusions: { type: String, default: "[]", required: true },
  created_at: { type: Date, default: Date.now, required: true },
}, { versionKey: false });
analysisSchema.index({ property_id: 1, created_at: -1 });

export interface AuditEventFields {
  _id?: string;
  actor_id: string | null;
  action: string;
  target: string;
  result: string;
  request_id: string | null;
  created_at: Date;
}
export type AuditEventDocument = HydratedDocument<AuditEventFields>;

const auditEventSchema = new Schema<AuditEventFields>({
  _id: { type: String, default: createId },
  actor_id: { type: String, default: null, index: true },
  action: { type: String, required: true, maxlength: 100 },
  target: { type: String, required: true, maxlength: 200 },
  result: { type: String, required: true, maxlength: 30 },
  request_id: { type: String, default: null, maxlength: 36 },
  created_at: { type: Date, default: Date.now, required: true },
}, { versionKey: false });
auditEventSchema.index({ created_at: -1 });

export const User = mongoose.models.User || mongoose.model<UserFields>("User", userSchema);
export const RefreshToken = mongoose.models.RefreshToken || mongoose.model<RefreshTokenFields>("RefreshToken", refreshTokenSchema);
export const Property = mongoose.models.Property || mongoose.model<PropertyFields>("Property", propertySchema);
export const ImportBatch = mongoose.models.ImportBatch || mongoose.model<ImportBatchFields>("ImportBatch", importBatchSchema);
export const DatasetRecord = mongoose.models.DatasetRecord || mongoose.model<DatasetRecordFields>("DatasetRecord", datasetRecordSchema);
export const Analysis = mongoose.models.Analysis || mongoose.model<AnalysisFields>("Analysis", analysisSchema);
export const AuditEvent = mongoose.models.AuditEvent || mongoose.model<AuditEventFields>("AuditEvent", auditEventSchema);
