import type { Request, Response } from "express";
import { Analysis, DatasetRecord } from "../models/index.js";
import { calculateBenchmark, findComparables } from "../services/analysis.js";
import { getOwnedProperty } from "../services/properties.js";
import { writeAudit } from "../services/audit.js";
import { ApiError } from "../utils/errors.js";

export async function run(request: Request, response: Response) {
  const subject = await getOwnedProperty(request.params.propertyId, request.user!._id, request.user!.role);
  const candidates = await DatasetRecord.find({ is_active: true, assessed_value: { $ne: null } });
  const { matches, exclusions } = findComparables(subject, candidates);
  const benchmark = calculateBenchmark(subject.current_assessed_value, matches);
  const record = await Analysis.create({
    property_id: subject._id,
    created_by: request.user!._id,
    benchmark_low: benchmark.low,
    benchmark_central: benchmark.central,
    benchmark_high: benchmark.high,
    potential_difference: benchmark.potentialDifference,
    percentage_difference: benchmark.percentageDifference,
    evidence_quality: benchmark.evidenceQuality,
    comparable_count: matches.length,
    comparable_ids: JSON.stringify(matches.map(item => item.record_id)),
    exclusions: JSON.stringify(exclusions.slice(0, 100)),
  });
  await writeAudit(request.user!._id, "analysis.create", `analysis:${record._id}`, request.requestId);
  response.json({
    analysis_id: record._id,
    property: {
      id: subject._id,
      name: subject.name,
      address: subject.address,
      assessed_value: subject.current_assessed_value,
    },
    method_version: record.method_version,
    benchmark: { low: benchmark.low, central: benchmark.central, high: benchmark.high },
    potential_difference: benchmark.potentialDifference,
    percentage_difference: benchmark.percentageDifference,
    evidence_quality: benchmark.evidenceQuality,
    comparable_count: matches.length,
    comparables: matches,
    exclusions: exclusions.slice(0, 100),
    limitations: matches.length < 3
      ? ["At least three suitable assessed-value comparables are required for this preliminary benchmark."]
      : ["This is a screening indicator, not a formal appraisal or proof of overassessment."],
    created_at: record.created_at.toISOString(),
  });
}

export async function get(request: Request, response: Response) {
  const record = await Analysis.findById(request.params.analysisId);
  if (!record) throw new ApiError(404, "Analysis not found");
  const subject = await getOwnedProperty(record.property_id, request.user!._id, request.user!.role);
  const ids = JSON.parse(record.comparable_ids) as string[];
  const comparables = ids.length ? await DatasetRecord.find({ _id: { $in: ids } }) : [];
  response.json({
    analysis_id: record._id,
    property: { id: subject._id, name: subject.name, address: subject.address, assessed_value: subject.current_assessed_value },
    method_version: record.method_version,
    benchmark: { low: record.benchmark_low, central: record.benchmark_central, high: record.benchmark_high },
    potential_difference: record.potential_difference,
    percentage_difference: record.percentage_difference,
    evidence_quality: record.evidence_quality,
    comparable_count: record.comparable_count,
    exclusions: JSON.parse(record.exclusions),
    comparables: comparables.map(item => ({
      record_id: item._id,
      address: item.address,
      property_type: item.property_type,
      building_area: item.building_area,
      assessed_value: item.assessed_value,
      source_name: item.source_name,
    })),
    created_at: record.created_at.toISOString(),
  });
}
