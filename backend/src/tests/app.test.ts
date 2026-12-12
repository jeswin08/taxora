import { describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";

describe("database-independent API behavior", () => {
  it("serves the versioned health endpoint with a request ID", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
    expect(response.headers["x-request-id"]).toBeTruthy();
  });

  it("returns the standard error shape for invalid registration input without querying MongoDB", async () => {
    const response = await request(app).post("/api/v1/auth/register").send({
      full_name: "A",
      email: "not-an-email",
      password: "short",
    });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe(422);
    expect(response.body.error.message).toContain("email");
    expect(response.body.error.request_id).toBe(response.headers["x-request-id"]);
  });
});
