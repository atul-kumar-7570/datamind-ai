import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ColumnDataType, ColumnRoles, ColumnSchema, ParsedDataset, RawRow } from '../types/data';

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function parseNumericValue(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'boolean') return null;

  const str = String(val).trim();
  if (!str) return null;

  // Handle accounting negatives like ($1,234.50)
  const isParenNegative = /^\(.*\)$/.test(str);
  const cleaned = str
    .replace(/[(),$€£¥₹%\s]/g, '')
    .replace(/,/g, '');

  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  // Reject strings that contain letters (except scientific notation like 1e5)
  if (!/^[+-]?\d*(\.\d+)?([eE][+-]?\d+)?$/.test(cleaned)) return null;

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return isParenNegative ? -Math.abs(num) : num;
}

export function parseDateValue(val: unknown): Date | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'number') {
    // Reject normal numbers unless they look like realistic Excel serial dates (e.g., 1980-2040 -> ~29221 to 55000)
    if (val > 25000 && val < 60000) {
      const utcDays = Math.floor(val - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }
  const str = String(val).trim();
  if (!str || str.length < 6) return null;
  // Exclude pure numeric strings unless YYYYMMDD
  if (/^\d+$/.test(str) && str.length !== 8) return null;

  // Handle YYYYMMDD
  if (/^\d{8}$/.test(str)) {
    const y = Number(str.slice(0, 4));
    const m = Number(str.slice(4, 6)) - 1;
    const d = Number(str.slice(6, 8));
    const dt = new Date(y, m, d);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // Must have at least a separator (-, /, space, or month name)
  if (!/[-/\s,.]/.test(str)) return null;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getFullYear();
  if (year < 1970 || year > 2100) return null;
  return parsed;
}

function isCurrencyString(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  return /[$€£¥₹]/.test(val.trim());
}

function inferColumnType(values: unknown[]): ColumnDataType {
  const nonNull = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
  if (nonNull.length === 0) return 'text';

  let numericCount = 0;
  let currencyCount = 0;
  let dateCount = 0;
  let boolCount = 0;

  for (const val of nonNull) {
    const str = String(val).trim().toLowerCase();
    if (typeof val === 'boolean' || str === 'true' || str === 'false') {
      boolCount++;
      continue;
    }
    if (parseNumericValue(val) !== null) {
      numericCount++;
      if (isCurrencyString(val)) currencyCount++;
      continue;
    }
    if (parseDateValue(val) !== null) {
      dateCount++;
      continue;
    }
  }

  const ratio = (n: number) => n / nonNull.length;
  if (ratio(boolCount) >= 0.85) return 'boolean';
  if (ratio(numericCount) >= 0.8) {
    return currencyCount / Math.max(numericCount, 1) >= 0.3 ? 'currency' : 'number';
  }
  if (ratio(dateCount) >= 0.75) return 'date';

  const uniqueRatio = new Set(nonNull.map((v) => String(v).trim())).size / nonNull.length;
  if (nonNull.length >= 4 && uniqueRatio <= 0.45) {
    return 'category';
  }
  return 'text';
}

export function detectColumnRoles(columns: ColumnSchema[]): ColumnRoles {
  const byScore = (
    candidates: ColumnSchema[],
    patterns: Array<{ regex: RegExp; weight: number }>
  ): string | null => {
    let bestName: string | null = null;
    let bestScore = 0;
    for (const col of candidates) {
      const lower = col.name.toLowerCase();
      let score = 0;
      for (const p of patterns) {
        if (p.regex.test(lower)) score += p.weight;
      }
      if (score > bestScore) {
        bestScore = score;
        bestName = col.name;
      }
    }
    return bestName;
  };

  const dateCandidates = columns.filter((c) => c.type === 'date' || /date|time|month|day|period|year|week/i.test(c.name));
  const dateCol =
    byScore(
      dateCandidates.filter((c) => c.type === 'date'),
      [
        { regex: /^date$|order.?date|trans.?date|sale.?date/i, weight: 10 },
        { regex: /date|month|period|timestamp|day/i, weight: 5 },
      ]
    ) ??
    dateCandidates.find((c) => c.type === 'date')?.name ??
    null;

  const numericCols = columns.filter((c) => c.type === 'number' || c.type === 'currency');

  const salesCol = byScore(numericCols, [
    { regex: /^sales$|^revenue$|^total.?sales$|^gross.?sales$/i, weight: 12 },
    { regex: /sales|revenue|income|turnover|amount|total/i, weight: 6 },
    { regex: /price|subtotal|value/i, weight: 2 },
  ]);

  const expensesCol = byScore(
    numericCols.filter((c) => c.name !== salesCol),
    [
      { regex: /^expenses?$|^cost$|^total.?expenses?$|^cogs$/i, weight: 12 },
      { regex: /expense|cost|spend|cogs|outflow|opex|overhead|discount/i, weight: 6 },
    ]
  );

  const profitCol = byScore(
    numericCols.filter((c) => c.name !== salesCol && c.name !== expensesCol),
    [
      { regex: /^profit$|^net.?profit$|^gross.?profit$|^margin$/i, weight: 12 },
      { regex: /profit|net.?income|earnings|ebitda|margin/i, weight: 6 },
    ]
  );

  const catCandidates = columns.filter(
    (c) => (c.type === 'category' || c.type === 'text') && c.name !== dateCol && c.uniqueCount > 1 && c.uniqueCount <= 40
  );
  const categoryCol =
    byScore(catCandidates, [
      { regex: /^category$|^department$|^region$|^segment$|^product.?line$/i, weight: 10 },
      { regex: /category|region|segment|channel|department|product|type|country|branch/i, weight: 5 },
    ]) ??
    catCandidates[0]?.name ??
    null;

  return {
    dateCol,
    salesCol,
    expensesCol,
    profitCol,
    categoryCol,
  };
}

function buildDatasetFromRows(
  rawRows: RawRow[],
  meta: {
    fileName: string;
    fileSizeBytes: number;
    fileType: 'csv' | 'xlsx' | 'xls' | 'json' | 'sample';
    sheetNames?: string[];
    activeSheet?: string;
    uploadedAt?: string;
  }
): ParsedDataset {
  // Filter completely empty trailing rows
  const rows = rawRows.filter((row) =>
    Object.values(row).some((val) => val !== null && val !== undefined && String(val).trim() !== '')
  );

  if (rows.length === 0) {
    throw new Error('The uploaded file contains headers or structure, but no non-empty data rows were found.');
  }

  const headerSet = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      const trimmed = key.trim();
      if (trimmed) headerSet.add(trimmed);
    }
  }
  const headers = Array.from(headerSet);
  if (headers.length === 0) {
    throw new Error('No valid column headers could be detected in the file.');
  }

  // Normalize rows so every row has identical header keys
  const normalizedRows: RawRow[] = rows.map((row) => {
    const clean: RawRow = {};
    for (const h of headers) {
      const rawVal: unknown = row[h];
      if (rawVal === undefined || rawVal === null || (typeof rawVal === 'string' && rawVal.trim() === '')) {
        clean[h] = null;
      } else if (rawVal instanceof Date) {
        clean[h] = rawVal.toISOString().slice(0, 10);
      } else if (typeof rawVal === 'string') {
        clean[h] = rawVal.trim();
      } else if (typeof rawVal === 'number' || typeof rawVal === 'boolean') {
        clean[h] = rawVal;
      } else {
        clean[h] = String(rawVal);
      }
    }
    return clean;
  });

  const columns: ColumnSchema[] = headers.map((name) => {
    const colValues = normalizedRows.map((r) => r[name]);
    const nonNull = colValues.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    const uniqueValues = new Set(nonNull.map((v) => String(v)));
    const type = inferColumnType(colValues);

    return {
      name,
      type,
      nonNullCount: nonNull.length,
      missingCount: normalizedRows.length - nonNull.length,
      uniqueCount: uniqueValues.size,
      sampleValues: Array.from(uniqueValues).slice(0, 4),
    };
  });

  const detectedRoles = detectColumnRoles(columns);

  return {
    fileName: meta.fileName,
    fileSizeBytes: meta.fileSizeBytes,
    fileType: meta.fileType,
    uploadedAt: meta.uploadedAt ?? new Date().toISOString(),
    columns,
    rows: normalizedRows,
    detectedRoles,
    sheetNames: meta.sheetNames,
    activeSheet: meta.activeSheet,
  };
}

export function rebuildDatasetSchema(
  rows: RawRow[],
  base: Pick<ParsedDataset, 'fileName' | 'fileSizeBytes' | 'fileType' | 'sheetNames' | 'activeSheet' | 'uploadedAt'>
): ParsedDataset {
  return buildDatasetFromRows(rows, {
    fileName: base.fileName,
    fileSizeBytes: base.fileSizeBytes,
    fileType: base.fileType,
    sheetNames: base.sheetNames,
    activeSheet: base.activeSheet,
    uploadedAt: base.uploadedAt,
  });
}

function flattenJsonRecord(obj: Record<string, unknown>, prefix = ''): RawRow {
  const out: RawRow = {};
  for (const [key, val] of Object.entries(obj)) {
    const cleanKey = prefix ? `${prefix}.${key}` : key;
    if (val === null || val === undefined) {
      out[cleanKey] = null;
    } else if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      out[cleanKey] = val;
    } else if (Array.isArray(val)) {
      out[cleanKey] = val.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join(', ');
    } else if (typeof val === 'object') {
      const nested = flattenJsonRecord(val as Record<string, unknown>, cleanKey);
      Object.assign(out, nested);
    } else {
      out[cleanKey] = String(val);
    }
  }
  return out;
}

export async function parseUploadedFile(file: File, preferredSheet?: string): Promise<ParsedDataset> {
  if (!file) {
    throw new Error('No file was selected.');
  }
  if (file.size === 0) {
    throw new Error('The selected file is empty (0 bytes).');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('File exceeds the 25 MB upload limit. Please split or compress your dataset.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext !== 'csv' && ext !== 'xlsx' && ext !== 'xls' && ext !== 'json') {
    throw new Error(
      `Unsupported file format ".${ext ?? 'unknown'}". Please upload a valid .csv, .xlsx, .xls, or .json file.`
    );
  }

  if (ext === 'json') {
    const text = await file.text();
    if (!text.trim()) {
      throw new Error('The JSON file is empty.');
    }
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON syntax. Please check the file formatting and try again.');
    }

    let records: unknown[] | null = null;
    if (Array.isArray(parsedJson)) {
      records = parsedJson;
    } else if (parsedJson && typeof parsedJson === 'object') {
      const obj = parsedJson as Record<string, unknown>;
      for (const candidateKey of ['data', 'rows', 'records', 'items', 'results']) {
        if (Array.isArray(obj[candidateKey])) {
          records = obj[candidateKey] as unknown[];
          break;
        }
      }
      if (!records) {
        const firstArray = Object.values(obj).find((v) => Array.isArray(v));
        if (Array.isArray(firstArray)) records = firstArray;
      }
    }

    if (!records || records.length === 0) {
      throw new Error('JSON must contain a non-empty array of objects (or an object containing a data/rows array).');
    }

    const flatRows = records
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
      .map((item) => flattenJsonRecord(item));

    if (flatRows.length === 0) {
      throw new Error('No valid JSON objects were found inside the uploaded array.');
    }

    return buildDatasetFromRows(flatRows, {
      fileName: file.name,
      fileSizeBytes: file.size,
      fileType: 'json',
    });
  }

  if (ext === 'csv') {
    const text = await file.text();
    if (!text.trim()) {
      throw new Error('The CSV file contains no data.');
    }

    const parsed = Papa.parse<RawRow>(text, {
      header: true,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
      transformHeader: (h) => h.trim(),
    });

    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new Error(`CSV parsing failed: ${parsed.errors[0].message}`);
    }

    return buildDatasetFromRows(parsed.data, {
      fileName: file.name,
      fileSizeBytes: file.size,
      fileType: 'csv',
    });
  }

  // Excel (.xlsx / .xls)
  const buffer = await file.arrayBuffer();
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch {
    throw new Error('Could not read Excel workbook. The file may be corrupted or password-protected.');
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('The Excel workbook contains no sheets.');
  }

  const sheetName =
    preferredSheet && workbook.SheetNames.includes(preferredSheet)
      ? preferredSheet
      : workbook.SheetNames[0];

  const worksheet = workbook.Sheets[sheetName];
  const jsonRows = XLSX.utils.sheet_to_json<RawRow>(worksheet, {
    defval: null,
    raw: false,
  });

  return buildDatasetFromRows(jsonRows, {
    fileName: file.name,
    fileSizeBytes: file.size,
    fileType: ext,
    sheetNames: workbook.SheetNames,
    activeSheet: sheetName,
  });
}

// Sample real business CSVs for quick beginner-friendly demonstrations
const SAMPLE_RETAIL_CSV = `Date,Region,Category,Orders,Sales,Expenses,Profit,Payment_Status
2026-01-05,North America,Cloud Subscriptions,142,18450,7200,11250,Settled
2026-01-12,Europe,Enterprise Licenses,88,22100,9400,12700,Settled
2026-01-19,North America,Hardware Add-ons,64,14800,8100,6700,Settled
2026-01-26,Asia Pacific,Cloud Subscriptions,119,16900,6850,10050,Settled
2026-02-02,North America,Cloud Subscriptions,154,20300,7900,12400,Settled
2026-02-09,Europe,Enterprise Licenses,95,24400,10100,14300,Settled
2026-02-16,Asia Pacific,Hardware Add-ons,71,16200,19800,-3600,Disputed
2026-02-23,North America,Enterprise Licenses,104,26800,10500,16300,Settled
2026-03-02,Europe,Cloud Subscriptions,161,21900,8300,13600,Settled
2026-03-09,North America,Enterprise Licenses,112,28900,11200,17700,Settled
2026-03-16,Asia Pacific,Cloud Subscriptions,138,19400,7400,12000,Settled
2026-03-23,Europe,Hardware Add-ons,82,17500,8900,8600,Settled
2026-03-30,North America,Enterprise Licenses,218,74200,12900,61300,Settled
2026-04-06,North America,Cloud Subscriptions,168,23600,8600,15000,Settled
2026-04-13,Europe,Enterprise Licenses,109,27900,10800,17100,Settled
2026-04-13,Europe,Enterprise Licenses,109,27900,10800,17100,Settled
2026-04-20,Asia Pacific,Cloud Subscriptions,149,21400,,13100,Settled
2026-04-27,North America,Hardware Add-ons,79,18900,9200,9700,Settled
2026-05-04,Europe,Cloud Subscriptions,175,25100,9100,16000,Settled
2026-05-11,North America,Enterprise Licenses,124,31800,11900,19900,Settled
2026-05-18,Asia Pacific,Enterprise Licenses,118,29600,11400,18200,Settled
2026-05-25,North America,Cloud Subscriptions,184,26900,9500,17400,Settled`;

const SAMPLE_CHURN_CSV = `AccountID,PlanTier,Region,TenureMonths,MonthlySpend,SupportTickets,WeeklyActiveHours,PaymentFailures,Churned
ACC-101,Enterprise,North America,36,48000,1,24.5,0,No
ACC-102,Starter,Europe,3,4500,6,3.2,2,Yes
ACC-103,Growth,Asia Pacific,18,16500,2,14.8,0,No
ACC-104,Starter,North America,2,4200,7,2.1,3,Yes
ACC-105,Enterprise,Europe,42,52000,0,28.4,0,No
ACC-106,Growth,North America,8,15000,5,6.4,1,Yes
ACC-107,Growth,Europe,24,18200,1,18.9,0,No
ACC-108,Starter,Asia Pacific,5,4800,4,5.0,1,Yes
ACC-109,Enterprise,North America,31,46500,1,22.0,0,No
ACC-110,Growth,Asia Pacific,15,17100,2,15.5,0,No
ACC-111,Starter,Europe,4,4300,6,3.8,2,Yes
ACC-112,Enterprise,Asia Pacific,29,49800,1,26.1,0,No
ACC-113,Growth,North America,6,14800,5,7.1,2,Yes
ACC-114,Starter,North America,14,5200,1,12.2,0,No
ACC-115,Enterprise,Europe,48,55000,0,30.2,0,No
ACC-116,Growth,Europe,9,15600,4,8.0,1,Yes
ACC-117,Starter,Asia Pacific,1,3900,8,1.5,3,Yes
ACC-118,Growth,North America,27,19400,1,20.3,0,No
ACC-119,Enterprise,North America,38,51200,1,25.7,0,No
ACC-120,Starter,Europe,11,5100,2,10.8,0,No
ACC-121,Growth,Asia Pacific,7,14900,5,6.9,2,Yes
ACC-122,Enterprise,Europe,34,47500,1,23.6,0,No
ACC-123,Starter,North America,3,4400,6,2.9,2,Yes
ACC-124,Growth,Europe,21,17800,1,17.4,0,No`;

const SAMPLE_HOUSING_CSV = `PropertyID,CityZone,AreaSqFt,Bedrooms,Bathrooms,PropertyAgeYrs,DistanceCenterKm,Valuation
PROP-01,Metro Core,1450,3,2,4,2.1,9850000
PROP-02,Suburban East,1120,2,2,9,11.5,5600000
PROP-03,Tech Corridor,1820,3,3,2,5.8,12400000
PROP-04,Outer Ring,980,2,1,15,19.2,4150000
PROP-05,Metro Core,2100,4,3,3,1.8,14900000
PROP-06,Tech Corridor,1640,3,2,5,6.4,10800000
PROP-07,Suburban East,1300,3,2,11,12.8,6400000
PROP-08,Outer Ring,890,2,1,18,22.0,3650000
PROP-09,Metro Core,1720,3,3,6,2.9,11900000
PROP-10,Tech Corridor,2250,4,4,1,4.9,16200000
PROP-11,Suburban East,1420,3,2,7,10.2,7250000
PROP-12,Outer Ring,1050,2,2,12,17.5,4700000
PROP-13,Metro Core,1580,3,2,5,2.4,10750000
PROP-14,Tech Corridor,1950,4,3,3,5.2,13600000
PROP-15,Suburban East,1180,2,2,10,13.1,5900000
PROP-16,Outer Ring,940,2,1,16,20.4,3900000
PROP-17,Metro Core,2380,4,4,2,1.5,17400000
PROP-18,Tech Corridor,1510,3,2,6,7.1,9900000
PROP-19,Suburban East,1360,3,2,8,11.0,6950000
PROP-20,Outer Ring,1100,2,2,14,16.8,4950000`;

export type SampleDatasetId = 'retail' | 'churn' | 'housing';

export function loadSampleDataset(sampleId: SampleDatasetId = 'retail'): ParsedDataset {
  const map: Record<SampleDatasetId, { csv: string; fileName: string }> = {
    retail: { csv: SAMPLE_RETAIL_CSV, fileName: 'sample_b2b_operations_2026.csv' },
    churn: { csv: SAMPLE_CHURN_CSV, fileName: 'sample_saas_customer_churn.csv' },
    housing: { csv: SAMPLE_HOUSING_CSV, fileName: 'sample_property_valuation.csv' },
  };
  const chosen = map[sampleId] ?? map.retail;
  const parsed = Papa.parse<RawRow>(chosen.csv, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  return buildDatasetFromRows(parsed.data, {
    fileName: chosen.fileName,
    fileSizeBytes: chosen.csv.length,
    fileType: 'sample',
  });
}
