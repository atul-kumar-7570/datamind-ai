import type {
  CategoryBreakdownItem,
  ForecastResult,
  TimeSeriesPoint,
} from '../types/data';
import { formatCurrency, formatNumber } from './formatters';

function setupCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const scale = 2.5;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for chart rendering.');
  }
  ctx.scale(scale, scale);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

function niceBounds(values: number[]): { min: number; max: number } {
  if (values.length === 0) return { min: 0, max: 100 };
  let min = Math.min(0, ...values);
  let max = Math.max(0, ...values);
  if (min === max) {
    return { min: min - 10, max: max + 10 };
  }
  const pad = (max - min) * 0.12;
  if (min < 0) min -= pad;
  max += pad;
  return { min, max };
}

export function renderTimeSeriesChartImage(
  series: TimeSeriesPoint[],
  opts: { hasSales: boolean; hasExpenses: boolean; hasProfit: boolean }
): string | null {
  if (series.length === 0 || (!opts.hasSales && !opts.hasExpenses && !opts.hasProfit)) {
    return null;
  }

  const width = 780;
  const height = 275;
  const { canvas, ctx } = setupCanvas(width, height);

  const padLeft = 88;
  const padRight = 24;
  const padTop = 36;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues: number[] = [];
  for (const pt of series) {
    if (opts.hasSales) allValues.push(pt.sales);
    if (opts.hasExpenses) allValues.push(pt.expenses);
    if (opts.hasProfit) allValues.push(pt.profit);
  }
  const { min, max } = niceBounds(allValues);
  const range = max - min || 1;

  const toX = (idx: number) =>
    series.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (series.length - 1)) * plotW;
  const toY = (val: number) => padTop + plotH - ((val - min) / range) * plotH;

  // Legend
  const legendItems: Array<{ label: string; color: string }> = [];
  if (opts.hasSales) legendItems.push({ label: 'Sales (Revenue)', color: '#2563EB' });
  if (opts.hasExpenses) legendItems.push({ label: 'Expenses', color: '#7C3AED' });
  if (opts.hasProfit) legendItems.push({ label: 'Net Profit', color: '#059669' });

  ctx.font = '600 11.5px "DejaVu Sans", system-ui, sans-serif';
  let lx = padLeft;
  for (const item of legendItems) {
    ctx.fillStyle = item.color;
    ctx.fillRect(lx, 12, 14, 4);
    ctx.fillStyle = '#1E293B';
    ctx.fillText(item.label, lx + 19, 17);
    lx += ctx.measureText(item.label).width + 40;
  }

  // Horizontal grid lines + Y ticks
  const ticks = 4;
  ctx.font = '10.5px "DejaVu Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= ticks; i++) {
    const val = min + (range * i) / ticks;
    const y = toY(val);
    ctx.strokeStyle = i === 0 ? '#CBD5E1' : '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.fillText(formatCurrency(val, true), padLeft - 10, y);
  }

  // Left axis rule
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padLeft, padTop);
  ctx.lineTo(padLeft, height - padBottom);
  ctx.stroke();

  // Zero baseline if negative values exist
  if (min < 0 && max > 0) {
    const zy = toY(0);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, zy);
    ctx.lineTo(width - padRight, zy);
    ctx.stroke();
  }

  // X-axis labels (max 8 labels)
  const step = Math.max(1, Math.ceil(series.length / 8));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#475569';
  series.forEach((pt, idx) => {
    if (idx % step === 0 || idx === series.length - 1) {
      const label = pt.label.length > 10 ? `${pt.label.slice(0, 9)}…` : pt.label;
      ctx.fillText(label, toX(idx), height - padBottom + 10);
    }
  });

  // Draw series lines
  const drawLine = (getter: (p: TimeSeriesPoint) => number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    series.forEach((pt, idx) => {
      const x = toX(idx);
      const y = toY(getter(pt));
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.fillStyle = color;
    series.forEach((pt, idx) => {
      const x = toX(idx);
      const y = toY(getter(pt));
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  };

  if (opts.hasSales) drawLine((p) => p.sales, '#2563EB');
  if (opts.hasExpenses) drawLine((p) => p.expenses, '#7C3AED');
  if (opts.hasProfit) drawLine((p) => p.profit, '#059669');

  return canvas.toDataURL('image/png');
}

export function renderCategoryChartImage(
  categories: CategoryBreakdownItem[],
  hasSales: boolean
): string | null {
  const items = categories.slice(0, 6);
  if (items.length === 0) return null;

  const width = 780;
  const height = Math.max(160, items.length * 34 + 34);
  const { canvas, ctx } = setupCanvas(width, height);

  const padLeft = 158;
  const padRight = 114;
  const padTop = 16;
  const padBottom = 16;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    1,
    ...items.map((c) => (hasSales ? c.sales : c.count))
  );

  const rowH = plotH / items.length;
  const barH = Math.min(20, rowH * 0.56);

  items.forEach((item, idx) => {
    const val = hasSales ? item.sales : item.count;
    const yCenter = padTop + idx * rowH + rowH / 2;
    const barW = Math.max(2, (val / maxVal) * plotW);

    // Category label
    ctx.font = '11px "DejaVu Sans", system-ui, sans-serif';
    ctx.fillStyle = '#1E293B';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const label = item.category.length > 22 ? `${item.category.slice(0, 21)}…` : item.category;
    ctx.fillText(label, padLeft - 12, yCenter);

    // Bar track
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(padLeft, yCenter - barH / 2, plotW, barH);

    // Bar fill
    ctx.fillStyle = '#4F46E5';
    ctx.fillRect(padLeft, yCenter - barH / 2, barW, barH);

    // Value label
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 10.5px "DejaVu Sans", system-ui, sans-serif';
    const valText = hasSales ? formatCurrency(val) : `${formatNumber(val, 0)} rows`;
    ctx.fillText(valText, padLeft + barW + 10, yCenter);
  });

  return canvas.toDataURL('image/png');
}

export function renderForecastChartImage(forecast: ForecastResult): string | null {
  if (!forecast.available || forecast.points.length === 0) return null;

  const width = 780;
  const height = 260;
  const { canvas, ctx } = setupCanvas(width, height);

  const padLeft = 88;
  const padRight = 24;
  const padTop = 36;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues: number[] = [];
  for (const pt of forecast.points) {
    if (pt.actual !== null) allValues.push(pt.actual);
    if (pt.predicted !== null) allValues.push(pt.predicted);
    if (pt.lowerBound !== null) allValues.push(pt.lowerBound);
    if (pt.upperBound !== null) allValues.push(pt.upperBound);
  }
  const { min, max } = niceBounds(allValues);
  const range = max - min || 1;
  const pts = forecast.points;

  const toX = (idx: number) =>
    pts.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (pts.length - 1)) * plotW;
  const toY = (val: number) => padTop + plotH - ((val - min) / range) * plotH;

  // Legend
  ctx.font = '600 11.5px "DejaVu Sans", system-ui, sans-serif';
  ctx.fillStyle = '#2563EB';
  ctx.fillRect(padLeft, 12, 14, 4);
  ctx.fillStyle = '#1E293B';
  ctx.fillText(`Observed ${forecast.targetLabel}`, padLeft + 19, 17);

  ctx.fillStyle = '#7C3AED';
  ctx.fillRect(padLeft + 165, 12, 14, 4);
  ctx.fillStyle = '#1E293B';
  ctx.fillText(
    forecast.confidenceLabel === 'Low'
      ? 'Directional Trend & 95% Interval (Low Confidence)'
      : 'Projected Trend & 95% Confidence Interval',
    padLeft + 184,
    17
  );

  // Grid & Y ticks
  const ticks = 4;
  ctx.font = '10.5px "DejaVu Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= ticks; i++) {
    const val = min + (range * i) / ticks;
    const y = toY(val);
    ctx.strokeStyle = i === 0 ? '#CBD5E1' : '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.fillText(formatCurrency(val, true), padLeft - 10, y);
  }

  // Left axis rule
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padLeft, padTop);
  ctx.lineTo(padLeft, height - padBottom);
  ctx.stroke();

  // Vertical divider between historical and forecast
  const firstForecastIdx = pts.findIndex((p) => p.isForecast);
  if (firstForecastIdx > 0) {
    const boundaryX = (toX(firstForecastIdx - 1) + toX(firstForecastIdx)) / 2;
    ctx.strokeStyle = '#CBD5E1';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(boundaryX, padTop);
    ctx.lineTo(boundaryX, height - padBottom);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // X labels
  const step = Math.max(1, Math.ceil(pts.length / 8));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#475569';
  pts.forEach((pt, idx) => {
    if (idx % step === 0 || idx === pts.length - 1) {
      ctx.fillText(pt.label, toX(idx), height - padBottom + 10);
    }
  });

  // Shaded 95% confidence band for forecast points
  const bandPoints = pts
    .map((pt, idx) => ({ pt, idx }))
    .filter((item) => item.pt.lowerBound !== null && item.pt.upperBound !== null);

  if (bandPoints.length >= 2) {
    ctx.fillStyle = 'rgba(124, 58, 237, 0.16)';
    ctx.beginPath();
    bandPoints.forEach((item, i) => {
      const x = toX(item.idx);
      const y = toY(item.pt.upperBound!);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    for (let i = bandPoints.length - 1; i >= 0; i--) {
      const item = bandPoints[i];
      ctx.lineTo(toX(item.idx), toY(item.pt.lowerBound!));
    }
    ctx.closePath();
    ctx.fill();
  }

  // Trend / Forecast dashed line
  ctx.strokeStyle = '#7C3AED';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  let startedPred = false;
  pts.forEach((pt, idx) => {
    if (pt.predicted === null) return;
    const x = toX(idx);
    const y = toY(pt.predicted);
    if (!startedPred) {
      ctx.moveTo(x, y);
      startedPred = true;
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();
  ctx.setLineDash([]);

  // Actual solid line
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  let startedActual = false;
  pts.forEach((pt, idx) => {
    if (pt.actual === null) return;
    const x = toX(idx);
    const y = toY(pt.actual);
    if (!startedActual) {
      ctx.moveTo(x, y);
      startedActual = true;
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();

  ctx.fillStyle = '#2563EB';
  pts.forEach((pt, idx) => {
    if (pt.actual === null) return;
    ctx.beginPath();
    ctx.arc(toX(idx), toY(pt.actual), 3.2, 0, Math.PI * 2);
    ctx.fill();
  });

  return canvas.toDataURL('image/png');
}
