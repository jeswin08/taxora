export type Role = "Super Admin" | "Admin" | "Property Owner" | "Consultant";

export type SessionUser = {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
};

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
};

export type PropertyRecord = {
  id: string;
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
  created_at: string | null;
  updated_at: string | null;
};

export type PageResult<T> = { items: T[]; total: number; page: number; size: number };
export type AdminUser = Pick<SessionUser, "id" | "email" | "full_name" | "role" | "is_active">;
export type DashboardData = {
  registered_properties: number;
  under_assessment: number;
  completed_analyses: number;
  potential_appeal_opportunities: number;
  recent_activity: { type: string; label: string; created_at: string }[];
};
export type ComparableRecord = {
  record_id: string;
  source_record_id: string | null;
  address: string | null;
  city?: string | null;
  state?: string | null;
  property_type: string;
  building_area: number | null;
  land_area?: number | null;
  year_built?: number | null;
  assessed_value: number | null;
  effective_year?: number | null;
  source_name: string;
  similarity_score?: number;
  reasons?: string[];
};
export type AnalysisResult = {
  analysis_id: string;
  property: { id: string; name: string; address: string; assessed_value: number };
  method_version: string;
  benchmark: { low: number | null; central: number | null; high: number | null };
  potential_difference: number | null;
  percentage_difference: number | null;
  evidence_quality: string;
  comparable_count: number;
  comparables: ComparableRecord[];
  exclusions: { record_id: string; reason: string }[];
  limitations?: string[];
  created_at: string;
};
export type ImportBatch = {
  id: string;
  name: string;
  source_name: string;
  checksum: string;
  status: string;
  total_rows: number;
  valid_rows: number;
  imported_rows: number;
  failed_rows: number;
  created_at: string;
};
export type ImportPreview = {
  batch_id: string;
  filename: string;
  checksum: string;
  status: string;
  total_rows: number;
  valid_rows: number;
  failed_rows: number;
  preview: { row: number; source_record_id: string | null; address: string | null; property_type: string; building_area: number; assessed_value: number }[];
  errors: { row: number; errors: string[] }[];
};
