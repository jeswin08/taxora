import type { DatasetRecordDocument, PropertyDocument } from "../models/index.js";

export type Comparable = {
  record_id: string;
  source_record_id: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  property_type: string;
  building_area: number | null;
  land_area: number | null;
  year_built: number | null;
  assessed_value: number | null;
  effective_year: number | null;
  source_name: string;
  similarity_score: number;
  score_breakdown: {
    property_type: number;
    location: number;
    building_area: number;
    construction_age: number;
    land_area: number;
  };
  reasons: string[];
};

export function percentile(values: number[], fraction: number): number {
  if (values.length === 0) throw new Error("Cannot calculate a percentile from an empty set");
  const ordered = [...values].sort((a, b) => a - b);
  if (ordered.length === 1) return ordered[0];
  const position = (ordered.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.min(lower + 1, ordered.length - 1);
  const weight = position - lower;
  return ordered[lower] * (1 - weight) + ordered[upper] * weight;
}

export function normalizedAreaSimilarity(subjectArea: number, candidateArea: number | null): number {
  if (!candidateArea || candidateArea <= 0) return 0;
  const difference = Math.abs(subjectArea - candidateArea) / Math.max(subjectArea, candidateArea);
  return Math.max(0, 1 - difference);
}

export function findComparables(subject: PropertyDocument, candidates: DatasetRecordDocument[]) {
  const matches: Comparable[] = [];
  const exclusions: { record_id: string; reason: string }[] = [];
  for (const candidate of candidates) {
    if (candidate.assessed_value === null) continue;
    const reasons: string[] = [];
    let score = 0;
    const typeMatch = candidate.property_type.trim().toLowerCase() === subject.property_type.trim().toLowerCase();
    if (typeMatch) {
      score += 25;
      reasons.push("Same property type");
    } else {
      exclusions.push({ record_id: candidate._id, reason: `Incompatible property type: ${candidate.property_type}` });
      continue;
    }

    let locationScore = 0;
    if (candidate.city && candidate.city.toLowerCase() === subject.city.toLowerCase()) {
      locationScore += 12;
      reasons.push("Same city");
    }
    if (candidate.state && candidate.state.toLowerCase() === subject.state.toLowerCase()) {
      locationScore += 8;
      reasons.push("Same state/jurisdiction");
    }
    score += locationScore;
    if (locationScore === 0) {
      exclusions.push({ record_id: candidate._id, reason: "No city or state match" });
      continue;
    }

    const areaSimilarity = normalizedAreaSimilarity(subject.building_area, candidate.building_area);
    const areaScore = 20 * areaSimilarity;
    score += areaScore;
    if (candidate.building_area) reasons.push(`Building area is within ${Math.round(areaSimilarity * 100)}% normalized similarity`);
    else reasons.push("Building area missing");

    let ageScore = 0;
    if (subject.year_built && candidate.year_built) {
      const ageDifference = Math.abs(subject.year_built - candidate.year_built);
      ageScore = 10 * Math.max(0, 1 - ageDifference / 30);
      reasons.push(`Construction age difference is ${ageDifference} years`);
    }
    score += ageScore;

    let landScore = 0;
    if (subject.land_area && candidate.land_area) {
      landScore = 5 * normalizedAreaSimilarity(subject.land_area, candidate.land_area);
      reasons.push("Land area provided");
    }
    score += landScore;

    matches.push({
      record_id: candidate._id,
      source_record_id: candidate.source_record_id,
      address: candidate.address,
      city: candidate.city,
      state: candidate.state,
      property_type: candidate.property_type,
      building_area: candidate.building_area,
      land_area: candidate.land_area,
      year_built: candidate.year_built,
      assessed_value: candidate.assessed_value,
      effective_year: candidate.effective_year,
      source_name: candidate.source_name,
      similarity_score: Math.round(Math.min(100, score) * 100) / 100,
      score_breakdown: {
        property_type: typeMatch ? 25 : 0,
        location: Math.round(locationScore * 100) / 100,
        building_area: Math.round(areaScore * 100) / 100,
        construction_age: Math.round(ageScore * 100) / 100,
        land_area: Math.round(landScore * 100) / 100,
      },
      reasons,
    });
  }
  matches.sort((a, b) => b.similarity_score - a.similarity_score);
  return { matches: matches.slice(0, 10), exclusions };
}

export function calculateBenchmark(subjectValue: number, comparables: Comparable[]) {
  let low: number | null = null;
  let central: number | null = null;
  let high: number | null = null;
  let potentialDifference: number | null = null;
  let percentageDifference: number | null = null;
  let evidenceQuality = "Limited";
  if (comparables.length >= 3) {
    const values = comparables.flatMap(item => item.assessed_value === null ? [] : [item.assessed_value]);
    if (values.length >= 3) {
      low = Math.round(percentile(values, 0.25) * 100) / 100;
      const ordered = [...values].sort((a, b) => a - b);
      const middle = Math.floor(ordered.length / 2);
      central = Math.round((ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2) * 100) / 100;
      high = Math.round(percentile(values, 0.75) * 100) / 100;
      potentialDifference = Math.round((subjectValue - central) * 100) / 100;
      percentageDifference = Math.round((potentialDifference / subjectValue) * 100 * 100) / 100;
      evidenceQuality = values.length < 6 ? "Moderate" : "Strong";
    }
  }
  return { low, central, high, potentialDifference, percentageDifference, evidenceQuality };
}
