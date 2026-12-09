import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  ForecastResult,
  GeminiInsightsResponse,
  MLTrainResult,
  ParsedDataset,
} from '../types/data';
import { formatCurrency, formatNumber, formatPercent, getActiveCurrency } from './formatters';
import {
  renderCategoryChartImage,
  renderForecastChartImage,
  renderTimeSeriesChartImage,
} from './pdfCharts';

let cachedRegularFont: string | null = null;
let cachedBoldFont: string | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binary);
}

async function loadUnicodeFonts(doc: jsPDF): Promise<string> {
  try {
    if (!cachedRegularFont) {
      const res = await fetch('/src/assets/fonts/DejaVuSans.ttf');
      if (res.ok && res.headers.get('content-type')?.includes('text/html') !== true) {
        cachedRegularFont = arrayBufferToBase64(await res.arrayBuffer());
      }
    }
    if (!cachedBoldFont) {
      const res = await fetch('/src/assets/fonts/DejaVuSans-Bold.ttf');
      if (res.ok && res.headers.get('content-type')?.includes('text/html') !== true) {
        cachedBoldFont = arrayBufferToBase64(await res.arrayBuffer());
      }
    }

    if (cachedRegularFont && cachedBoldFont) {
      doc.addFileToVFS('DejaVuSans.ttf', cachedRegularFont);
      doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
      doc.addFileToVFS('DejaVuSans-Bold.ttf', cachedBoldFont);
      doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
      return 'DejaVuSans';
    }
  } catch {
    // Fallback below if fonts fail to load
  }
  return 'helvetica';
}

function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .trim();
}

export interface PdfReportInput {
  dataset: ParsedDataset;
  roles: ColumnRoles;
  analysis: DatasetAnalysis;
  anomalies: AnomalySummary;
  forecast: ForecastResult;
  insights: GeminiInsightsResponse | null;
  insightsError?: string | null;
  mlResults?: MLTrainResult[];
}

export async function generateBusinessPdfReport(input: PdfReportInput): Promise<void> {
  const { dataset, roles, analysis, anomalies, forecast, insights, insightsError, mlResults } = input;
  const { totals, quality } = analysis;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fontFamily = await loadUnicodeFonts(doc);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 15;
  const contentWidth = pageWidth - marginX * 2;
  const topPageMargin = 20;
  const bottomPageMargin = 18;
  let y = 0;

  const getLastTableY = (): number =>
    (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - bottomPageMargin) {
      doc.addPage();
      y = topPageMargin;
    }
  };

  const drawSectionTitle = (title: string, subtitle?: string) => {
    // Reserve space for title + at least initial content block so titles never orphan
    ensureSpace(30);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, marginX, y);
    y += 4.8;

    if (subtitle) {
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(100, 116, 139);
      doc.text(subtitle, marginX, y);
      y += 3.8;
    }

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5;
  };

  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // --- 1. Cover Header Banner (Page 1) ---
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setFillColor(37, 99, 235);
  doc.rect(0, 34, pageWidth / 2, 1.4, 'F');
  doc.setFillColor(124, 58, 237);
  doc.rect(pageWidth / 2, 34, pageWidth / 2, 1.4, 'F');

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(17);
  doc.setTextColor(248, 250, 252);
  doc.text('DataMind AI', marginX, 13.5);

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text('AI-Powered Data Science & Intelligence Report', marginX, 19.5);

  doc.setFontSize(8.2);
  doc.setTextColor(226, 232, 240);
  doc.text(`Dataset: ${dataset.fileName}`, marginX, 28);
  doc.text(`Generated: ${generatedAt}`, pageWidth - marginX, 28, { align: 'right' });

  y = 44;

  // --- 2. Executive Summary ---
  drawSectionTitle('1. Executive Summary');

  const computedSummary = [
    `This report analyzes ${formatNumber(quality.totalRows, 0)} records across ${quality.totalColumns} columns from "${dataset.fileName}".`,
    totals.hasSales
      ? `Total revenue is ${formatCurrency(totals.totalSales)}${
          totals.hasExpenses ? ` against total expenses of ${formatCurrency(totals.totalExpenses)}` : ''
        }${
          totals.hasProfit
            ? `, resulting in a net profit of ${formatCurrency(totals.totalProfit)}${
                totals.profitMarginPct !== null
                  ? ` (${totals.profitMarginPct.toFixed(1)}% profit margin)`
                  : ''
              }`
            : ''
        }.`
      : 'Financial revenue columns were not explicitly mapped in this dataset.',
    `Data quality checks found ${quality.totalMissingCells} missing cells (${quality.missingRatePct.toFixed(
      2
    )}%) and ${quality.duplicateRowCount} duplicate records. Anomaly detection identified ${anomalies.totalAlerts} total alerts across ${anomalies.totalFlaggedRows} unique rows (${anomalies.highSeverityCount} high, ${anomalies.mediumSeverityCount} medium, ${anomalies.lowSeverityCount} low severity).`,
  ].join(' ');

  const execText = insights?.executiveSummary
    ? stripMarkdown(insights.executiveSummary)
    : computedSummary;

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(30, 41, 59);
  const execLines = doc.splitTextToSize(execText, contentWidth);
  ensureSpace(execLines.length * 4.6 + 6);
  doc.text(execLines, marginX, y);
  y += execLines.length * 4.5 + 6;

  // --- 3. Financial Performance & Dataset Health ---
  drawSectionTitle(
    '2. Financial Performance & Dataset Health',
    'All monetary figures formatted in Indian Rupees (INR)'
  );

  const kpiCardW = (contentWidth - 9) / 4;
  const kpiCardH = 22;
  ensureSpace(kpiCardH + 8);

  const kpis = [
    {
      label: 'Total Revenue',
      value: totals.hasSales ? formatCurrency(totals.totalSales) : '—',
      sub: totals.hasSales
        ? `Avg ${formatCurrency(totals.avgSalesPerRecord)} / row`
        : 'Not mapped',
      color: [37, 99, 235] as [number, number, number],
    },
    {
      label: 'Total Expenses',
      value: totals.hasExpenses ? formatCurrency(totals.totalExpenses) : '—',
      sub: totals.hasExpenses
        ? `Avg ${formatCurrency(totals.avgExpensesPerRecord)} / row`
        : 'Not mapped',
      color: [124, 58, 237] as [number, number, number],
    },
    {
      label: 'Total Profit',
      value: totals.hasProfit ? formatCurrency(totals.totalProfit) : '—',
      sub:
        totals.profitMarginPct !== null
          ? `Margin: ${totals.profitMarginPct.toFixed(1)}%`
          : 'Margin unavailable',
      color:
        totals.hasProfit && totals.totalProfit < 0
          ? ([220, 38, 38] as [number, number, number])
          : ([5, 150, 105] as [number, number, number]),
    },
    {
      label: 'Dataset Health',
      value: `${anomalies.totalFlaggedRows} rows flagged`,
      sub: `${anomalies.totalAlerts} alerts · ${quality.totalMissingCells} missing`,
      color: [51, 65, 85] as [number, number, number],
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kpiCardW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, kpiCardW, kpiCardH, 2, 2, 'FD');

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3, y + 5.5);

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, x + 3, y + 12.5);

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(kpi.sub, x + 3, y + 18.5);
  });

  y += kpiCardH + 6;

  autoTable(doc, {
    startY: y,
    margin: { top: topPageMargin, bottom: bottomPageMargin, left: marginX, right: marginX },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    head: [['Dataset Metric', 'Observed Value', 'Context / Notes']],
    body: [
      [
        'Records & Columns',
        `${formatNumber(quality.totalRows, 0)} rows · ${quality.totalColumns} columns`,
        `Time granularity: ${analysis.granularity}`,
      ],
      [
        'Missing Cells',
        `${quality.totalMissingCells} (${quality.missingRatePct.toFixed(2)}%)`,
        quality.missingByColumn
          .filter((m) => m.missingCount > 0)
          .map((m) => `${m.column}: ${m.missingCount}`)
          .join(', ') || 'No missing values detected',
      ],
      [
        'Duplicate Records',
        `${quality.duplicateRowCount}`,
        quality.duplicateRowCount > 0
          ? `Duplicate row indices: ${quality.duplicateRowNumbers.slice(0, 8).join(', ')}${
              quality.duplicateRowNumbers.length > 8 ? '…' : ''
            }`
          : 'All records are unique',
      ],
      [
        'Profit Margin',
        totals.profitMarginPct !== null ? `${totals.profitMarginPct.toFixed(1)}%` : '—',
        totals.profitDerived
          ? 'Computed row-by-row as Sales minus Expenses'
          : roles.profitCol
            ? `Mapped directly from "${roles.profitCol}"`
            : 'Requires Sales/Profit columns',
      ],
    ],
    styles: {
      font: fontFamily,
      fontSize: 8.2,
      cellPadding: 2.6,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 40, fontStyle: 'bold' },
      1: { cellWidth: 48 },
      2: { cellWidth: 'auto' },
    },
    headStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: [15, 23, 42],
      textColor: [248, 250, 252],
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  y = getLastTableY() + 8;

  // --- 4. Visual Financial Analysis ---
  const tsImg = renderTimeSeriesChartImage(analysis.timeSeries, {
    hasSales: totals.hasSales,
    hasExpenses: totals.hasExpenses,
    hasProfit: totals.hasProfit,
  });
  const catImg = renderCategoryChartImage(analysis.categoryBreakdown, totals.hasSales);

  if (tsImg || catImg) {
    drawSectionTitle(
      '3. Visual Financial Analysis',
      `Aggregated by ${analysis.granularity} · Values in INR (₹)`
    );

    if (tsImg) {
      const imgH = (contentWidth * 275) / 780;
      ensureSpace(imgH + 10);
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      doc.text('Revenue, Expenses & Profit Trajectory', marginX, y);
      y += 3;
      doc.addImage(tsImg, 'PNG', marginX, y, contentWidth, imgH);
      y += imgH + 6;
    }

    if (catImg) {
      const catHeightPx = Math.max(160, Math.min(6, analysis.categoryBreakdown.length) * 34 + 34);
      const imgH = (contentWidth * catHeightPx) / 780;
      ensureSpace(imgH + 10);
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      doc.text(
        roles.categoryCol ? `Top Segments by ${roles.categoryCol}` : 'Category Breakdown',
        marginX,
        y
      );
      y += 3;
      doc.addImage(catImg, 'PNG', marginX, y, contentWidth, imgH);
      y += imgH + 8;
    }
  }

  // --- 5. Anomaly Detection Results ---
  drawSectionTitle(
    '4. Anomaly Detection Results',
    `Sensitivity: ${anomalies.thresholdSigma}σ · Unique Flagged Records: ${anomalies.totalFlaggedRows} of ${quality.totalRows} · Total Alerts: ${anomalies.totalAlerts}`
  );

  // Explicit Anomaly Summary Breakdown Table (matching dashboard 1-to-1)
  autoTable(doc, {
    startY: y,
    margin: { top: topPageMargin, bottom: bottomPageMargin, left: marginX, right: marginX },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    head: [[
      'Unique Flagged Rows',
      'Total Anomaly Alerts',
      'High Severity',
      'Medium Severity',
      'Low Severity',
    ]],
    body: [[
      `${anomalies.totalFlaggedRows} / ${quality.totalRows}`,
      `${anomalies.totalAlerts}`,
      `${anomalies.highSeverityCount}`,
      `${anomalies.mediumSeverityCount}`,
      `${anomalies.lowSeverityCount}`,
    ]],
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      cellPadding: 2.6,
      halign: 'center',
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    headStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fontSize: 7.8,
      halign: 'center',
      fillColor: [30, 41, 59],
      textColor: [248, 250, 252],
    },
  });

  y = getLastTableY() + 4;

  if (anomalies.anomalies.length > 0) {
    const displayLimit = 20;
    const anomalyRows = anomalies.anomalies.slice(0, displayLimit).map((a) => [
      `#${a.rowNumber}`,
      a.severity.toUpperCase(),
      a.column,
      a.valueLabel,
      a.expectedRange,
      a.reason,
    ]);

    autoTable(doc, {
      startY: y,
      margin: { top: topPageMargin, bottom: bottomPageMargin, left: marginX, right: marginX },
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      head: [['Row', 'Severity', 'Column', 'Observed', 'Expected Range', 'Explanation']],
      body: anomalyRows,
      styles: {
        font: fontFamily,
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        overflow: 'linebreak',
      },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center' },
        1: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 23 },
        3: { cellWidth: 23, halign: 'right' },
        4: { cellWidth: 28, halign: 'right' },
        5: { cellWidth: 'auto' },
      },
      headStyles: {
        font: fontFamily,
        fontStyle: 'bold',
        fillColor: [15, 23, 42],
        textColor: [248, 250, 252],
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 1) {
          const val = String(data.cell.raw);
          if (val === 'HIGH') data.cell.styles.textColor = [220, 38, 38];
          else if (val === 'MEDIUM') data.cell.styles.textColor = [217, 119, 6];
          else data.cell.styles.textColor = [2, 132, 199];
        }
      },
    });

    y = getLastTableY() + 4;
    if (anomalies.totalAlerts > displayLimit) {
      ensureSpace(6);
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Showing top ${displayLimit} of ${anomalies.totalAlerts} total anomaly alerts (sorted by severity: High, Medium, Low).`,
        marginX,
        y
      );
      y += 5;
    }
    y += 4;
  } else {
    ensureSpace(12);
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `No statistical anomalies or integrity issues detected at the ${anomalies.thresholdSigma}σ threshold.`,
      marginX,
      y
    );
    y += 8;
  }

  // --- 6. Prediction Summary & Confidence ---
  drawSectionTitle('5. Predictive Analytics & Model Reliability');

  if (forecast.available) {
    if (forecast.confidenceLabel === 'Low') {
      const warnTitle = `LOW PREDICTIVE CONFIDENCE WARNING (R² = ${(forecast.rSquared * 100).toFixed(1)}%)`;
      const warnBody = `Historical ${forecast.targetLabel.toLowerCase()} shows high period-to-period volatility or outlier spikes (RMSE: ${formatCurrency(
        forecast.rmse
      )}). A linear model explains less than 40% of historical variance. Treat the projected figures below strictly as directional estimates—not certain outcomes.`;
      const warnLines = doc.splitTextToSize(warnBody, contentWidth - 8);
      const boxH = 11 + warnLines.length * 4;
      ensureSpace(boxH + 6);

      doc.setFillColor(255, 251, 235); // amber-50
      doc.setDrawColor(245, 158, 11); // amber-500
      doc.setLineWidth(0.5);
      doc.roundedRect(marginX, y, contentWidth, boxH, 2, 2, 'FD');

      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(180, 83, 9);
      doc.text(warnTitle, marginX + 4, y + 6);

      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(120, 53, 15);
      doc.text(warnLines, marginX + 4, y + 11);
      y += boxH + 5;
    }

    autoTable(doc, {
      startY: y,
      margin: { top: topPageMargin, bottom: bottomPageMargin, left: marginX, right: marginX },
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      head: [[
        'Metric',
        forecast.confidenceLabel === 'Low'
          ? `Directional Est. (+${forecast.forecastHorizon} Periods)`
          : `Projected (+${forecast.forecastHorizon} Periods)`,
        'Slope / Period',
        'R² Fit',
        'RMSE / MAE',
        'Confidence',
      ]],
      body: [[
        forecast.targetLabel,
        `${formatCurrency(forecast.projectedNextTotal)} (${formatPercent(forecast.projectedChangePct)})`,
        `${forecast.slopePerPeriod >= 0 ? '+' : ''}${formatCurrency(forecast.slopePerPeriod)} / ${forecast.granularity}`,
        `${(forecast.rSquared * 100).toFixed(1)}%`,
        `${formatCurrency(forecast.rmse)} / ${formatCurrency(forecast.mae)}`,
        `${forecast.confidenceLabel} (${forecast.historicalCount} pts)`,
      ]],
      styles: {
        font: fontFamily,
        fontSize: 7.8,
        cellPadding: 2.4,
        textColor: [30, 41, 59],
      },
      headStyles: {
        font: fontFamily,
        fontStyle: 'bold',
        fillColor: [15, 23, 42],
        textColor: [248, 250, 252],
      },
    });
    y = getLastTableY() + 4.5;

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(51, 65, 85);
    const expLines = doc.splitTextToSize(forecast.explanation, contentWidth);
    ensureSpace(expLines.length * 4.4 + 6);
    doc.text(expLines, marginX, y);
    y += expLines.length * 4.3 + 4;

    const forecastImg = renderForecastChartImage(forecast);
    if (forecastImg) {
      const fImgH = (contentWidth * 260) / 780;
      ensureSpace(fImgH + 6);
      doc.addImage(forecastImg, 'PNG', marginX, y, contentWidth, fImgH);
      y += fImgH + 5;
    }

    autoTable(doc, {
      startY: y,
      margin: { top: topPageMargin, bottom: bottomPageMargin, left: marginX, right: marginX },
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      head: [[
        'Future Period',
        forecast.confidenceLabel === 'Low'
          ? `Directional ${forecast.targetLabel}`
          : `Projected ${forecast.targetLabel}`,
        '95% Lower Bound',
        '95% Upper Bound',
      ]],
      body: forecast.points
        .filter((p) => p.isForecast)
        .map((p) => [
          p.label,
          formatCurrency(p.predicted),
          formatCurrency(p.lowerBound),
          formatCurrency(p.upperBound),
        ]),
      styles: {
        font: fontFamily,
        fontSize: 8,
        cellPadding: 2.3,
        textColor: [30, 41, 59],
      },
      columnStyles: {
        0: { cellWidth: 42 },
        1: { halign: 'right', fontStyle: 'bold' },
        2: { halign: 'right' },
        3: { halign: 'right' },
      },
      headStyles: {
        font: fontFamily,
        fontStyle: 'bold',
        fillColor: [30, 41, 59],
        textColor: [248, 250, 252],
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
    y = getLastTableY() + 8;
  } else {
    ensureSpace(14);
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    const reasonLines = doc.splitTextToSize(
      forecast.reasonIfUnavailable ?? 'Insufficient chronological data to generate predictive forecasts.',
      contentWidth
    );
    doc.text(reasonLines, marginX, y);
    y += reasonLines.length * 4.5 + 6;
  }

  // --- 7. Gemini AI Insights & Recommended Actions ---
  drawSectionTitle('6. Gemini AI Insights & Recommended Actions');

  if (insights) {
    if (insights.keyFindings.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { top: topPageMargin, bottom: bottomPageMargin, left: marginX, right: marginX },
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        head: [['Finding', 'Impact', 'Analysis']],
        body: insights.keyFindings.map((f) => [
          stripMarkdown(f.title),
          f.impact.toUpperCase(),
          stripMarkdown(f.detail),
        ]),
        styles: {
          font: fontFamily,
          fontSize: 8,
          cellPadding: 2.4,
          textColor: [30, 41, 59],
        },
        columnStyles: {
          0: { cellWidth: 42, fontStyle: 'bold' },
          1: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
          2: { cellWidth: 'auto' },
        },
        headStyles: {
          font: fontFamily,
          fontStyle: 'bold',
          fillColor: [37, 99, 235],
          textColor: [255, 255, 255],
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });
      y = getLastTableY() + 5;
    }

    const interpText = `${stripMarkdown(insights.anomalyInterpretation)}\n\n${stripMarkdown(
      insights.forecastInterpretation
    )}`;
    const interpLines = doc.splitTextToSize(interpText, contentWidth);
    ensureSpace(Math.min(35, interpLines.length * 4.2 + 12));

    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(30, 41, 59);
    doc.text('Anomaly & Forecast Interpretation', marginX, y);
    y += 4.5;

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(51, 65, 85);
    for (const line of interpLines) {
      ensureSpace(5);
      doc.text(line, marginX, y);
      y += 4.2;
    }
    y += 4;

    if (insights.recommendedActions.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { top: topPageMargin, bottom: bottomPageMargin, left: marginX, right: marginX },
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        head: [['Priority', 'Recommended Action', 'Rationale']],
        body: insights.recommendedActions.map((a) => [
          a.priority.toUpperCase(),
          stripMarkdown(a.action),
          stripMarkdown(a.rationale),
        ]),
        styles: {
          font: fontFamily,
          fontSize: 8,
          cellPadding: 2.4,
          textColor: [30, 41, 59],
        },
        columnStyles: {
          0: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
          1: { cellWidth: 56, fontStyle: 'bold' },
          2: { cellWidth: 'auto' },
        },
        headStyles: {
          font: fontFamily,
          fontStyle: 'bold',
          fillColor: [124, 58, 237],
          textColor: [255, 255, 255],
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });
      y = getLastTableY() + 6;
    }
  } else {
    ensureSpace(14);
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(100, 116, 139);
    const note = insightsError
      ? `Gemini AI Insights could not be included (${insightsError}). Generate insights in AI Data Chat once resolved.`
      : 'Gemini AI Insights have not been generated for this dataset yet. Open AI Data Chat to generate AI recommendations.';
    const noteLines = doc.splitTextToSize(note, contentWidth);
    doc.text(noteLines, marginX, y);
    y += noteLines.length * 4.5 + 4;
  }

  // --- Machine Learning Lab Results (if trained) ---
  if (mlResults && mlResults.length > 0) {
    drawSectionTitle(
      'Machine Learning Lab Results',
      `${mlResults.length} model(s) trained and evaluated on ${dataset.fileName}`
    );
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX, top: topPageMargin, bottom: bottomPageMargin },
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      head: [['Task', 'Algorithm', 'Target', 'Features', 'Split (Tr/Te)', 'Key Metrics']],
      body: mlResults.map((m) => {
        const metricStr =
          m.task === 'regression'
            ? `R²: ${m.metrics.r2 ?? '—'} | RMSE: ${m.metrics.rmse ?? '—'} | MAE: ${m.metrics.mae ?? '—'}`
            : m.task === 'classification'
              ? `Acc: ${((m.metrics.accuracy ?? 0) * 100).toFixed(1)}% | F1: ${((m.metrics.f1 ?? 0) * 100).toFixed(1)}%`
              : `Silhouette: ${m.metrics.silhouetteScore ?? '—'} | Inertia: ${m.metrics.inertia ?? '—'}`;
        return [
          m.task.toUpperCase(),
          m.algorithmLabel,
          m.target ?? '(unsupervised)',
          m.features.join(', '),
          `${m.trainSamples} / ${m.testSamples}`,
          metricStr,
        ];
      }),
      styles: { font: fontFamily, fontSize: 7.5, cellPadding: 2.2, textColor: [30, 41, 59] },
      headStyles: { font: fontFamily, fontStyle: 'bold', fillColor: [37, 99, 235], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
    y = getLastTableY() + 6;
  }

  // --- Running Header (Pages 2..N) & Clean Footer (All Pages) ---
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    if (i > 1) {
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text('DataMind AI — Intelligence Report', marginX, 11);

      doc.setFont(fontFamily, 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(dataset.fileName, pageWidth - marginX, 11, { align: 'right' });

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(marginX, 13.5, pageWidth - marginX, 13.5);
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated ${generatedAt} · Currency: ${getActiveCurrency()}`,
      marginX,
      pageHeight - 8.5
    );
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8.5,
      { align: 'right' }
    );
  }

  const baseName = dataset.fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const dateSlug = new Date().toISOString().slice(0, 10);
  doc.save(`DataMind_AI_Report_${baseName}_${dateSlug}.pdf`);
}
