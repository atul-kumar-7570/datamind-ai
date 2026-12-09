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
    fileType: 'csv' | 'xlsx' | 'xls' | 'sample';
    sheetNames?: string[];
    activeSheet?: string;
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
    uploadedAt: new Date().toISOString(),
    columns,
    rows: normalizedRows,
    detectedRoles,
    sheetNames: meta.sheetNames,
    activeSheet: meta.activeSheet,
  };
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
  if (ext !== 'csv' && ext !== 'xlsx' && ext !== 'xls') {
    throw new Error(
      `Unsupported file format ".${ext ?? 'unknown'}". Please upload a valid .csv, .xlsx, or .xls file.`
    );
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

export function loadSampleDataset(): ParsedDataset {
  const parsed = Papa.parse<RawRow>(SAMPLE_RETAIL_CSV, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  return buildDatasetFromRows(parsed.data, {
    fileName: 'sample_b2b_operations_2026.csv',
    fileSizeBytes: SAMPLE_RETAIL_CSV.length,
    fileType: 'sample',
  });
}
