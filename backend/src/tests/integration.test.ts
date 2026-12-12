import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../app.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { Analysis, AuditEvent, DatasetRecord, ImportBatch, Property, RefreshToken, User } from "../models/index.js";
import { hashPassword } from "../utils/password.js";

const databaseUri = process.env.MONGODB_TEST_URI;
const integration = describe.skipIf(!databaseUri);
const TEST_SECRET = "taxora-integration-test-secret-not-for-production";

function assertTestDatabase(uri: string) {
  const databaseName = decodeURIComponent(new URL(uri).pathname.slice(1));
  if (!/(^|[-_])test($|[-_])/i.test(databaseName)) {
    throw new Error("MONGODB_TEST_URI must point to a database whose name contains a test marker (for example taxora_test).");
  }
}

integration("MongoDB API integration", () => {
  beforeAll(async () => {
    assertTestDatabase(databaseUri!);
    process.env.JWT_SECRET = TEST_SECRET;
    await connectDatabase(databaseUri!);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Property.deleteMany({}),
      Analysis.deleteMany({}),
      ImportBatch.deleteMany({}),
      DatasetRecord.deleteMany({}),
      RefreshToken.deleteMany({}),
      AuditEvent.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it("registers and authenticates users, prevents elevated self-registration, and isolates properties", async () => {
    const registration = await request(app).post("/api/v1/auth/register").send({
      full_name: "Integration Owner",
      email: "owner@example.test",
      password: "StrongPassword123",
      role: "Property Owner",
    });
    expect(registration.status).toBe(201);
    expect(registration.body).not.toHaveProperty("password_hash");

    const deniedRegistration = await request(app).post("/api/v1/auth/register").send({
      full_name: "Attempted Admin",
      email: "admin-signup@example.test",
      password: "StrongPassword123",
      role: "Admin",
    });
    expect(deniedRegistration.status).toBe(403);

    const login = await request(app).post("/api/v1/auth/login").send({
      email: "owner@example.test",
      password: "StrongPassword123",
    });
    expect(login.status).toBe(200);
    const ownerToken = login.body.access_token as string;
    const property = await request(app).post("/api/v1/properties").set("Authorization", `Bearer ${ownerToken}`).send({
      name: "Central Office",
      address: "10 Main Street",
      city: "Springfield",
      state: "IL",
      postal_code: "62701",
      property_type: "Office",
      building_area: 10000,
      current_assessed_value: 2000000,
      assessment_year: 2026,
    });
    expect(property.status).toBe(201);
    expect((await request(app).get(`/api/v1/properties/${property.body.id}`).set("Authorization", `Bearer ${ownerToken}`)).status).toBe(200);

    await request(app).post("/api/v1/auth/register").send({
      full_name: "Another Owner",
      email: "other@example.test",
      password: "StrongPassword123",
    });
    const otherLogin = await request(app).post("/api/v1/auth/login").send({
      email: "other@example.test",
      password: "StrongPassword123",
    });
    const forbidden = await request(app).get(`/api/v1/properties/${property.body.id}`).set("Authorization", `Bearer ${otherLogin.body.access_token}`);
    expect(forbidden.status).toBe(403);
    expect((await request(app).get("/api/v1/admin/dashboard").set("Authorization", `Bearer ${ownerToken}`)).status).toBe(403);
  });

  it("creates and revokes refresh sessions and returns the authenticated user", async () => {
    await User.create({
      email: "session@example.test",
      full_name: "Session User",
      password_hash: await hashPassword("StrongPassword123"),
      role: "Consultant",
    });
    const login = await request(app).post("/api/v1/auth/login").send({
      email: "session@example.test",
      password: "StrongPassword123",
    });
    const authorization = `Bearer ${login.body.access_token}`;
    expect((await request(app).get("/api/v1/auth/me").set("Authorization", authorization)).body.role).toBe("Consultant");

    const refreshed = await request(app).post("/api/v1/auth/refresh").send({ refresh_token: login.body.refresh_token });
    expect(refreshed.status).toBe(200);
    expect((await request(app).post("/api/v1/auth/refresh").send({ refresh_token: login.body.refresh_token })).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/logout").set("Authorization", `Bearer ${refreshed.body.access_token}`).send({
      refresh_token: refreshed.body.refresh_token,
    })).body.success).toBe(true);
  });

  it("validates CSV uploads, prevents duplicate files, and activates confirmed records", async () => {
    await User.create({
      email: "admin@example.test",
      full_name: "Integration Admin",
      password_hash: await hashPassword("StrongPassword123"),
      role: "Admin",
    });
    const login = await request(app).post("/api/v1/auth/login").send({
      email: "admin@example.test",
      password: "StrongPassword123",
    });
    const authorization = `Bearer ${login.body.access_token}`;
    const csv = [
      "source_record_id,address,city,state,property_type,building_area,land_area,year_built,assessed_value,effective_year",
      "A1,11 Main St,Springfield,IL,Office,9800,19000,2004,1450000,2026",
      "A2,12 Main St,Springfield,IL,Office,10200,21000,2006,1520000,2026",
      "A3,13 Main St,Springfield,IL,Office,10100,20500,2005,1480000,2026",
    ].join("\n");
    const preview = await request(app)
      .post("/api/v1/admin/imports/preview")
      .set("Authorization", authorization)
      .field("source_name", "Test labelled dataset")
      .attach("file", Buffer.from(csv), { filename: "comparables.csv", contentType: "text/csv" });
    expect(preview.status).toBe(200);
    expect(preview.body.valid_rows).toBe(3);

    const confirmed = await request(app).post(`/api/v1/admin/imports/${preview.body.batch_id}/confirm`).set("Authorization", authorization);
    expect(confirmed.body.imported_rows).toBe(3);
    expect(await DatasetRecord.countDocuments({ is_active: true })).toBe(3);
    expect((await request(app)
      .post("/api/v1/admin/imports/preview")
      .set("Authorization", authorization)
      .field("source_name", "Test labelled dataset")
      .attach("file", Buffer.from(csv), { filename: "comparables.csv", contentType: "text/csv" })).status).toBe(409);
  });
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) await disconnectDatabase();
});
