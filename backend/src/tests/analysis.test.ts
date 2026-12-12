import { describe, expect, it } from "vitest";
import type { DatasetRecordDocument, PropertyDocument } from "../models/index.js";
import { calculateBenchmark, findComparables, normalizedAreaSimilarity, percentile } from "../services/analysis.js";

function subject() {
  return {
    _id: "subject",
    property_type: "Office",
    city: "Springfield",
    state: "IL",
    building_area: 10000,
    land_area: 20000,
    year_built: 2005,
    current_assessed_value: 2000000,
  } as PropertyDocument;
}

function record(id: string, assessedValue: number, overrides: Record<string, unknown> = {}) {
  return {
    _id: id,
    source_record_id: id,
    address: `${id} Main Street`,
    city: "Springfield",
    state: "IL",
    property_type: "Office",
    building_area: 10000,
    land_area: 20000,
    year_built: 2005,
    assessed_value: assessedValue,
    effective_year: 2026,
    source_name: "Regression dataset",
    ...overrides,
  } as DatasetRecordDocument;
}

describe("valuation screening regression", () => {
  it("uses the existing interpolated quartile and median calculations", () => {
    expect(percentile([1450000, 1520000, 1480000], 0.25)).toBe(1465000);
    expect(percentile([1450000, 1520000, 1480000], 0.75)).toBe(1500000);
    const { matches } = findComparables(subject(), [
      record("a", 1450000),
      record("b", 1520000),
      record("c", 1480000),
    ]);
    expect(calculateBenchmark(2000000, matches)).toEqual({
      low: 1465000,
      central: 1480000,
      high: 1500000,
      potentialDifference: 520000,
      percentageDifference: 26,
      evidenceQuality: "Moderate",
    });
  });

  it("keeps scoring, exclusion reasons, and missing-area behavior stable", () => {
    expect(normalizedAreaSimilarity(100, 50)).toBe(0.5);
    const { matches, exclusions } = findComparables(subject(), [
      record("same", 1480000),
      record("different-type", 1500000, { property_type: "Retail" }),
      record("different-region", 1510000, { city: "Chicago", state: "WI" }),
      record("unknown-area", 1520000, { building_area: null, land_area: null, year_built: null }),
    ]);

    expect(matches[0].similarity_score).toBe(80);
    expect(matches[0].score_breakdown).toEqual({
      property_type: 25,
      location: 20,
      building_area: 20,
      construction_age: 10,
      land_area: 5,
    });
    expect(matches[1].score_breakdown.building_area).toBe(0);
    expect(matches[1].reasons).toContain("Building area missing");
    expect(exclusions).toEqual([
      { record_id: "different-type", reason: "Incompatible property type: Retail" },
      { record_id: "different-region", reason: "No city or state match" },
    ]);
  });
});
