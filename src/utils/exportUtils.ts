import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { DatasetAnalysis, MLTrainResult, ParsedDataset } from '../types/data';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function baseName(fileName: string): string {
  return fileName.replace(/\.(csv|xlsx|xls|json)$/i, '');
}

export function exportDatasetCsv(dataset: ParsedDataset, suffix = 'export'): void {
  const csv = Papa.unparse(dataset.rows, {
    columns: dataset.columns.map((c) => c.name),
  });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${baseName(dataset.fileName)}_${suffix}.csv`);
}

export function exportDatasetExcel(
  dataset: ParsedDataset,
  analysis?: DatasetAnalysis,
  mlResults?: MLTrainResult[]
): void {
  const wb = XLSX.utils.book_new();
  const dataSheet = XLSX.utils.json_to_sheet(dataset.rows, {
    header: dataset.columns.map((c) => c.name),
  });
  XLSX.utils.book_append_sheet(wb, dataSheet, 'Dataset');

  if (analysis && analysis.numericStats.length > 0) {
    const statsRows = analysis.numericStats.map((s) => ({
      Column: s.column,
      Count: s.count,
      Missing: s.missing,
      Sum: Number(s.sum.toFixed(2)),
      Mean: Number(s.mean.toFixed(4)),
      Median: Number(s.median.toFixed(4)),
      StdDev: Number(s.stdDev.toFixed(4)),
      Min: s.min,
      Q1: s.q1,
      Q3: s.q3,
      Max: s.max,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(statsRows), 'Summary Stats');
  }

  if (analysis && analysis.correlations.strongestPairs.length > 0) {
    const corrRows = analysis.correlations.strongestPairs.map((p) => ({
      ColumnA: p.colA,
      ColumnB: p.colB,
      PearsonR: p.r,
      PairCount: p.pairCount,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(corrRows), 'Correlations');
  }

  if (mlResults && mlResults.length > 0) {
    const mlRows = mlResults.map((m) => ({
      Task: m.task,
      Algorithm: m.algorithmLabel,
      Target: m.target ?? '(unsupervised)',
      Features: m.features.join(', '),
      TrainSamples: m.trainSamples,
      TestSamples: m.testSamples,
      R2: m.metrics.r2 ?? '',
      RMSE: m.metrics.rmse ?? '',
      MAE: m.metrics.mae ?? '',
      Accuracy: m.metrics.accuracy ?? '',
      Precision: m.metrics.precision ?? '',
      Recall: m.metrics.recall ?? '',
      F1: m.metrics.f1 ?? '',
      Silhouette: m.metrics.silhouetteScore ?? '',
      TrainedAt: m.trainedAt,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mlRows), 'ML Models');
  }

  const wbArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbArray], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `${baseName(dataset.fileName)}_workbook.xlsx`);
}

export function exportAnalysisJson(
  dataset: ParsedDataset,
  analysis: DatasetAnalysis,
  mlResults: MLTrainResult[]
): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    dataset: {
      fileName: dataset.fileName,
      rows: dataset.rows.length,
      columns: dataset.columns,
      detectedRoles: dataset.detectedRoles,
    },
    analysis,
    mlResults,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${baseName(dataset.fileName)}_analysis.json`);
}

export async function downloadChartAsPng(
  container: HTMLElement | null,
  filename: string,
  backgroundColor = '#0D1322'
): Promise<void> {
  if (!container) {
    throw new Error('Chart element not found.');
  }
  const svg = container.querySelector('svg');
  if (!svg) {
    throw new Error('No vector chart found to export.');
  }

  const rect = svg.getBoundingClientRect();
  const width = Math.max(Math.round(rect.width), 600);
  const height = Math.max(Math.round(rect.height), 340);

  const cloned = svg.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));

  const svgStr = new XMLSerializer().serializeToString(cloned);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to render chart image.'));
      image.src = url;
    });

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.scale(scale, scale);
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PNG encoding failed.'));
      }, 'image/png');
    });
    triggerDownload(pngBlob, filename.endsWith('.png') ? filename : `${filename}.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
