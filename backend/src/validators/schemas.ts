import { z } from "zod";

const optionalPositiveNumber = z.number().positive().nullable().optional();
const optionalYear = z.number().int().min(1800).max(2100).nullable().optional();

export const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(200),
  email: z.string().trim().email().max(320),
  password: z.string().min(10).max(128),
  role: z.string().optional().default("Property Owner"),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(128),
});

export const refreshSchema = z.object({ refresh_token: z.string().min(1) });
export const importFormSchema = z.object({ source_name: z.string().max(300) });

const propertyShape = {
  name: z.string().trim().min(2).max(200),
  address: z.string().trim().min(3).max(300),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postal_code: z.string().trim().min(2).max(20),
  property_type: z.string().trim().min(2).max(100),
  building_area: z.number().positive(),
  land_area: z.number().positive().nullable().optional(),
  year_built: z.number().int().min(1800).max(2100).nullable().optional(),
  current_assessed_value: z.number().positive(),
  current_annual_tax: z.number().min(0).nullable().optional(),
  assessment_year: z.number().int().min(1900).max(2100),
  parcel_id: z.string().max(100).nullable().optional(),
  currency: z.string().length(3).default("USD"),
  area_unit: z.string().default("sq ft"),
};

export const propertyCreateSchema = z.object(propertyShape);
export const propertyPatchSchema = z.object({
  name: propertyShape.name.optional(),
  address: propertyShape.address.optional(),
  city: propertyShape.city.optional(),
  state: propertyShape.state.optional(),
  postal_code: propertyShape.postal_code.optional(),
  property_type: propertyShape.property_type.optional(),
  building_area: z.number().positive().optional(),
  land_area: optionalPositiveNumber,
  year_built: optionalYear,
  current_assessed_value: z.number().positive().optional(),
  current_annual_tax: z.number().min(0).nullable().optional(),
  assessment_year: z.number().int().min(1900).max(2100).optional(),
  parcel_id: z.string().max(100).nullable().optional(),
  currency: z.string().length(3).optional(),
  area_unit: z.string().optional(),
});

export const adminUserUpdateSchema = z.object({
  active: z.enum(["true", "false"]).optional().transform(value => value === undefined ? undefined : value === "true"),
  role: z.enum(["Super Admin", "Admin", "Property Owner", "Consultant"]).optional(),
});

export type PropertyInput = z.infer<typeof propertyCreateSchema>;
