import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { ImportBatch, DatasetRecord } from "../models/index.js";
import type { UserDocument } from "../models/index.js";
import { ApiError } from "../utils/errors.js";
import { writeAudit } from "./audit.js";

type CsvRow = Record<string, string | undefined>;

function parseFloatField(value: string | undefined): number | null {
  if (!value?.trim()) return null;
  const parsed = Number(value.trim().replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseIntField(value: string | undefined): number | null {
  if (!value?.trim()) return null;
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

export async function previewCsvImport(
  actor: UserDocument,
  requestId: string | undefined,
  fileName: string,
  raw: Buffer,
  sourceName: string,
) {
  if (!fileName.toLowerCase().endsWith(".csv")) throw new ApiError(400, "Only CSV files are accepted");
  if (raw.length > 10 * 1024 * 1024) throw new ApiError(413, "CSV exceeds the 10 MB upload limit");
  const checksum = createHash("sha256").update(raw).digest("hex");
  if (await ImportBatch.exists({ checksum })) throw new ApiError(409, "This exact file has already been uploaded");

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  } catch {
    throw new ApiError(400, "CSV must use UTF-8 encoding");
  }
  let rows: CsvRow[];
  let columns: string[] = [];
  try {
    const records = parse(text, {
      columns: (header: string[]) => {
        columns = header;
        return header;
      },
      skip_empty_lines: true,
      bom: true,
      relax_column_count: false,
      trim: false,
    }) as CsvRow[];
    rows = records;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid CSV format";
    throw new ApiError(400, `Could not parse CSV: ${message}`);
  }
  const required = ["property_type", "building_area", "assessed_value"];
  const missingColumns = required.filter(column => !columns.includes(column)).sort();
  if (missingColumns.length) throw new ApiError(400, `Missing required columns: ${missingColumns.join(", ")}`);

  const source = sourceName.trim();
  const batch = await ImportBatch.create({
    uploader_id: actor._id,
    name: fileName.slice(0, 200),
    source_name: source.slice(0, 300),
    checksum,
    status: "preview",
  });
  const seen = new Set<string>();
  const preview: Record<string, unknown>[] = [];
  const errors: { row: number; errors: string[] }[] = [];
  const records = [];
  for (const [index, row] of rows.entries()) {
    const rowNumber = index + 2;
    const rowErrors: string[] = [];
    const propertyType = (row.property_type || "").trim();
    const buildingArea = parseFloatField(row.building_area);
    const assessedValue = parseFloatField(row.assessed_value);
    if (!propertyType) rowErrors.push("property_type is required");
    if (buildingArea === null || buildingArea <= 0) rowErrors.push("building_area must be a positive number");
    if (assessedValue === null || assessedValue <= 0) rowErrors.push("assessed_value must be a positive number");
    const sourceRecordId = (row.source_record_id || "").trim() || null;
    if (sourceRecordId) {
      if (seen.has(sourceRecordId)) rowErrors.push("duplicate source_record_id in this batch");
      seen.add(sourceRecordId);
    }
    if (rowErrors.length) {
      errors.push({ row: rowNumber, errors: rowErrors });
      continue;
    }
    const record = {
      batch_id: batch._id,
      source_record_id: sourceRecordId,
      address: (row.address || "").trim() || null,
      city: (row.city || "").trim() || null,
      state: (row.state || "").trim() || null,
      postal_code: (row.postal_code || "").trim() || null,
      property_type: propertyType,
      building_area: buildingArea,
      land_area: parseFloatField(row.land_area),
      year_built: parseIntField(row.year_built),
      assessed_value: assessedValue,
      effective_year: parseIntField(row.effective_year),
      source_name: source.slice(0, 300),
      is_active: false,
    };
    records.push(record);
    if (preview.length < 10) {
      preview.push({
        row: rowNumber,
        source_record_id: sourceRecordId,
        address: record.address,
        property_type: record.property_type,
        building_area: record.building_area,
        assessed_value: record.assessed_value,
      });
    }
  }
  if (records.length) await DatasetRecord.insertMany(records);
  batch.total_rows = rows.length;
  batch.valid_rows = records.length;
  batch.failed_rows = errors.length;
  batch.error_summary = JSON.stringify(errors.slice(0, 100));
  await batch.save();
  await writeAudit(actor._id, "dataset.preview", `import:${batch._id}`, requestId);
  return {
    batch_id: batch._id,
    filename: batch.name,
    checksum,
    status: batch.status,
    total_rows: batch.total_rows,
    valid_rows: batch.valid_rows,
    failed_rows: batch.failed_rows,
    preview,
    errors: errors.slice(0, 100),
  };
}

export async function confirmCsvImport(batchId: string, actorId: string, requestId?: string) {
  const batch = await ImportBatch.findById(batchId);
  if (!batch) throw new ApiError(404, "Import batch not found");
  if (batch.status === "imported") throw new ApiError(409, "Import batch has already been confirmed");
  if (batch.status !== "preview") throw new ApiError(409, "Import batch is not available for confirmation");
  const records = await DatasetRecord.find({ batch_id: batch._id });
  if (records.length) await DatasetRecord.updateMany({ batch_id: batch._id }, { $set: { is_active: true } });
  batch.status = "imported";
  batch.imported_rows = records.length;
  await batch.save();
  await writeAudit(actorId, "dataset.import.confirm", `import:${batch._id}`, requestId);
  return { batch_id: batch._id, status: batch.status, imported_rows: batch.imported_rows, failed_rows: batch.failed_rows };
}

export async function listCsvImports() {
  const rows = await ImportBatch.find().sort({ created_at: -1 });
  return { items: rows.map(row => ({
    id: row._id,
    name: row.name,
    source_name: row.source_name,
    checksum: row.checksum,
    status: row.status,
    total_rows: row.total_rows,
    valid_rows: row.valid_rows,
    imported_rows: row.imported_rows,
    failed_rows: row.failed_rows,
    created_at: row.created_at.toISOString(),
  })) };
}
