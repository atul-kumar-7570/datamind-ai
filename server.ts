import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { trainMLModel } from './src/utils/mlEngine.ts';
import type { MLTrainRequest } from './src/types/data.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      code: 'GEMINI_KEY_MISSING',
      message: 'Google Gemini API key is not configured. Please set GEMINI_API_KEY in .env on the server.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('400')) {
    return {
      status: 400,
      code: 'GEMINI_AUTH_OR_BAD_REQUEST',
      message: 'Gemini API rejected the request or API key. Check your GEMINI_API_KEY configuration.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      code: 'GEMINI_QUOTA_EXCEEDED',
      message: 'Gemini API quota exceeded. Please wait a moment or check your billing tier.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 502,
      code: 'GEMINI_MODEL_UNAVAILABLE',
      message: 'Configured Gemini model is unavailable or returned 404.',
    };
  }
  if (raw.includes('fetch failed') || raw.includes('ECONNREFUSED') || raw.includes('ETIMEDOUT') || raw.includes('ENOTFOUND')) {
    return {
      status: 502,
      code: 'GEMINI_NETWORK_ERROR',
      message: 'Unable to reach Google Gemini servers. Check server network connectivity.',
    };
  }
  if (err instanceof SyntaxError || raw.includes('Unexpected end of JSON input')) {
    return {
      status: 502,
      code: 'AI_INVALID_JSON',
      message: 'AI provider returned an incomplete or malformed JSON response. Please try again.',
    };
  }
  return {
    status: 500,
    code: 'AI_INTERNAL_ERROR',
    message: raw || 'Unexpected error while generating AI insights.',
  };
}

function sendApiError(
  res: Response,
  status: number,
  message: string,
  code = 'API_ERROR',
  debugErr?: unknown
): void {
  if (!isProduction) {
    const detail = debugErr instanceof Error ? debugErr.message : '';
    console.error(`[API Error] status=${status} code=${code} message="${message}"${detail ? ` detail="${detail}"` : ''}`);
  }
  if (res.headersSent) {
    return;
  }
  res.status(status).json({
    ok: false,
    error: message,
    code,
    status,
  });
}

function stripJsonCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

interface InsightsRequestBody {
  datasetName: string;
  summary: Record<string, unknown>;
}

interface AskDataRequestBody {
  datasetName: string;
  question: string;
  summary: Record<string, unknown>;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

interface ChartExplainRequestBody {
  datasetName: string;
  chartType: string;
  title: string;
  xCol: string;
  yCol?: string;
  sampleData: unknown[];
  summary?: Record<string, unknown>;
}

function buildAskDataInstruction(): string {
  return [
    'You are DataMind AI, a senior data scientist and business intelligence analyst.',
    'Answer clearly using clean Markdown headings, bold metrics, tables, or bullet/numbered lists where helpful.',
    'You can analyze patterns, explain correlations, identify missing values and quality issues, diagnose outliers, recommend visualizations, explain trends simply, and suggest suitable machine learning algorithms.',
    'Only cite numbers, columns, and facts that appear in the provided dataset summary. Never invent unverified figures. If requested data is missing from the summary, explain what is needed.',
  ].join(' ');
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  if (!isProduction) {
    app.use('/api', (req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        console.log(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
      });
      next();
    });
  }

  app.get('/api/health', (_req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    const geminiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    res.json({
      ok: true,
      geminiConfigured,
      mlEngine: 'typescript-node',
      version: '2.0.0',
    });
  });

  app.post('/api/insights', async (req: Request, res: Response) => {
    try {
      const body = req.body as InsightsRequestBody;
      if (!body || !body.summary || typeof body.datasetName !== 'string') {
        sendApiError(res, 400, 'Invalid request payload: datasetName and summary are required.', 'INVALID_PAYLOAD');
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        `Analyze the following real business dataset statistics for "${body.datasetName}".`,
        `All numbers provided below are exact calculations from the uploaded file. Do not invent any numbers not grounded in this data.`,
        '',
        JSON.stringify(body.summary, null, 2),
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: [
            'You are a senior business data intelligence analyst.',
            'Write clear, beginner-friendly, executive-ready insights based strictly on the provided dataset statistics, anomalies, and predictive trend metrics.',
            'Every insight and recommended action must reference concrete figures, column names, categories, or patterns from the supplied JSON.',
            'All financial values are in Indian Rupees (INR). Always format currency figures with the ₹ symbol and Indian number grouping (for example, ₹7,80,435). Never use $ or USD.',
            'Be concise, practical, and honest about data limitations (such as missing values, duplicates, or insufficient history for forecasting).',
          ].join(' '),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description: '2-3 sentence plain-English summary of overall business performance and data health.',
              },
              keyFindings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    impact: { type: Type.STRING, description: 'positive, warning, critical, or neutral' },
                  },
                  required: ['title', 'detail', 'impact'],
                },
              },
              anomalyInterpretation: {
                type: Type.STRING,
                description: 'Plain-English explanation of what the flagged anomalies suggest operationally or financially.',
              },
              forecastInterpretation: {
                type: Type.STRING,
                description: 'Plain-English explanation of the predictive trend and confidence, or why more data is needed.',
              },
              recommendedActions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    priority: { type: Type.STRING, description: 'High, Medium, or Low' },
                    action: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                  },
                  required: ['priority', 'action', 'rationale'],
                },
              },
            },
            required: [
              'executiveSummary',
              'keyFindings',
              'anomalyInterpretation',
              'forecastInterpretation',
              'recommendedActions',
            ],
          },
        },
      });

      const rawText = stripJsonCodeFence(response.text ?? '');
      if (!rawText) {
        sendApiError(res, 502, 'Gemini returned an empty response.', 'AI_EMPTY_RESPONSE');
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch (parseErr) {
        sendApiError(
          res,
          502,
          'AI provider returned incomplete or invalid JSON. Please try again.',
          'AI_INVALID_JSON',
          parseErr
        );
        return;
      }
      res.json({ ok: true, insights: parsed });
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendApiError(res, formatted.status, formatted.message, formatted.code, err);
    }
  });

  app.post('/api/ask-data', async (req: Request, res: Response) => {
    try {
      const body = req.body as AskDataRequestBody;
      if (!body || !body.question || !body.summary || typeof body.datasetName !== 'string') {
        sendApiError(res, 400, 'Invalid request: datasetName, question, and summary are required.', 'INVALID_PAYLOAD');
        return;
      }

      const question = body.question.trim();
      if (!question || question.length > 1000) {
        sendApiError(res, 400, 'Question must be between 1 and 1000 characters.', 'INVALID_QUESTION');
        return;
      }

      const ai = getGeminiClient();
      const recentHistory = (body.history ?? []).slice(-6).map((item) => ({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: item.text }],
      }));

      const contextMessage = [
        `Dataset: "${body.datasetName}"`,
        'Computed Analytics Summary (strict ground truth):',
        JSON.stringify(body.summary, null, 2),
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          { role: 'user', parts: [{ text: contextMessage }] },
          { role: 'model', parts: [{ text: 'Understood. I will answer strictly using the computed statistics, columns, anomalies, and forecast metrics from this dataset.' }] },
          ...recentHistory,
          { role: 'user', parts: [{ text: question }] },
        ],
        config: {
          systemInstruction: buildAskDataInstruction(),
        },
      });

      const answer = (response.text ?? '').trim();
      if (!answer) {
        sendApiError(res, 502, 'Gemini returned an empty answer.', 'AI_EMPTY_RESPONSE');
        return;
      }

      res.json({ ok: true, answer });
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendApiError(res, formatted.status, formatted.message, formatted.code, err);
    }
  });

  app.post('/api/ask-data/stream', async (req: Request, res: Response) => {
    try {
      const body = req.body as AskDataRequestBody;
      if (!body || !body.question || !body.summary || typeof body.datasetName !== 'string') {
        sendApiError(res, 400, 'Invalid request: datasetName, question, and summary are required.', 'INVALID_PAYLOAD');
        return;
      }

      const question = body.question.trim();
      if (!question || question.length > 1500) {
        sendApiError(res, 400, 'Question must be between 1 and 1500 characters.', 'INVALID_QUESTION');
        return;
      }

      const ai = getGeminiClient();
      const recentHistory = (body.history ?? []).slice(-8).map((item) => ({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: item.text }],
      }));

      const contextMessage = [
        `Dataset: "${body.datasetName}"`,
        'Computed Analytics Summary (strict ground truth):',
        JSON.stringify(body.summary, null, 2),
      ].join('\n');

      // Establish the Gemini stream BEFORE committing SSE headers so auth/config errors return JSON
      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents: [
          { role: 'user', parts: [{ text: contextMessage }] },
          { role: 'model', parts: [{ text: 'Understood. I will answer strictly using the computed statistics, columns, correlations, anomalies, and forecast metrics from this dataset.' }] },
          ...recentHistory,
          { role: 'user', parts: [{ text: question }] },
        ],
        config: {
          systemInstruction: buildAskDataInstruction(),
        },
      });

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      let chunkCount = 0;
      for await (const chunk of stream) {
        const text = chunk.text ?? '';
        if (text) {
          chunkCount++;
          res.write(`data: ${JSON.stringify({ chunk: text })}\n\n`);
        }
      }
      if (chunkCount === 0) {
        res.write(`data: ${JSON.stringify({ error: 'Gemini returned an empty response.' })}\n\n`);
      } else {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      }
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (!res.headersSent) {
        sendApiError(res, formatted.status, formatted.message, formatted.code, err);
      } else {
        res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/chart-explain', async (req: Request, res: Response) => {
    try {
      const body = req.body as ChartExplainRequestBody;
      if (!body || !body.datasetName || !body.chartType || !body.xCol || !Array.isArray(body.sampleData)) {
        sendApiError(res, 400, 'datasetName, chartType, xCol, and sampleData array are required.', 'INVALID_PAYLOAD');
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        `Explain this ${body.chartType} chart titled "${body.title}" from dataset "${body.datasetName}".`,
        `X-axis / Dimension: ${body.xCol}${body.yCol ? `, Y-axis / Metric: ${body.yCol}` : ''}.`,
        'Chart Data Points (aggregated/sampled from real uploaded data):',
        JSON.stringify(body.sampleData.slice(0, 40), null, 2),
        body.summary ? `\nDataset Context:\n${JSON.stringify(body.summary, null, 2)}` : '',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a data visualization specialist. Provide a concise 3-4 bullet interpretation of the plotted chart values: highlight top/bottom points, spread, trend, or notable outliers using only the provided data.',
        },
      });

      const explanation = (response.text ?? '').trim();
      if (!explanation) {
        sendApiError(res, 502, 'Gemini returned an empty chart explanation.', 'AI_EMPTY_RESPONSE');
        return;
      }
      res.json({ ok: true, explanation });
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendApiError(res, formatted.status, formatted.message, formatted.code, err);
    }
  });

  app.post('/api/ml/train', (req: Request, res: Response) => {
    try {
      const body = req.body as MLTrainRequest;
      if (!body || !body.task || !body.algorithm || !Array.isArray(body.rows)) {
        sendApiError(res, 400, 'Invalid ML training payload.', 'INVALID_ML_PAYLOAD');
        return;
      }
      const result = trainMLModel(body);
      res.json({ ok: true, result });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to train machine learning model.';
      sendApiError(res, 400, message, 'ML_TRAINING_ERROR', err);
    }
  });

  // Ensure unmatched /api/* routes always return structured JSON (never HTML or empty body)
  app.use('/api', (_req: Request, res: Response) => {
    sendApiError(res, 404, 'API endpoint not found.', 'NOT_FOUND');
  });

  // Catch Express JSON parser / payload-too-large / middleware errors as JSON
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    const errObj = err as { status?: number; type?: string; message?: string };
    if (errObj?.type === 'entity.too.large' || errObj?.status === 413) {
      sendApiError(res, 413, 'Request payload exceeds the 10 MB server limit.', 'PAYLOAD_TOO_LARGE', err);
      return;
    }
    if (err instanceof SyntaxError || errObj?.type === 'entity.parse.failed') {
      sendApiError(res, 400, 'Request body contains invalid JSON.', 'INVALID_REQUEST_JSON', err);
      return;
    }
    sendApiError(res, errObj?.status || 500, errObj?.message || 'Internal server error.', 'INTERNAL_ERROR', err);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
