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

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      message: 'Google Gemini API key is not configured. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('400')) {
    return {
      status: 400,
      message: 'Gemini API rejected the request or API key. Check your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Please wait a moment or check your billing tier in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unexpected error while generating AI insights.',
  };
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
        res.status(400).json({ error: 'Invalid request payload: datasetName and summary are required.' });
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

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ insights: parsed });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ask-data', async (req: Request, res: Response) => {
    try {
      const body = req.body as AskDataRequestBody;
      if (!body || !body.question || !body.summary || typeof body.datasetName !== 'string') {
        res.status(400).json({ error: 'Invalid request: datasetName, question, and summary are required.' });
        return;
      }

      const question = body.question.trim();
      if (!question || question.length > 1000) {
        res.status(400).json({ error: 'Question must be between 1 and 1000 characters.' });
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
        res.status(502).json({ error: 'Gemini returned an empty answer.' });
        return;
      }

      res.json({ answer });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ask-data/stream', async (req: Request, res: Response) => {
    try {
      const body = req.body as AskDataRequestBody;
      if (!body || !body.question || !body.summary || typeof body.datasetName !== 'string') {
        res.status(400).json({ error: 'Invalid request: datasetName, question, and summary are required.' });
        return;
      }

      const question = body.question.trim();
      if (!question || question.length > 1500) {
        res.status(400).json({ error: 'Question must be between 1 and 1500 characters.' });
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

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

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

      for await (const chunk of stream) {
        const text = chunk.text ?? '';
        if (text) {
          res.write(`data: ${JSON.stringify({ chunk: text })}\n\n`);
        }
      }
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(formatted.status).json({ error: formatted.message });
      } else {
        res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/chart-explain', async (req: Request, res: Response) => {
    try {
      const body = req.body as ChartExplainRequestBody;
      if (!body || !body.datasetName || !body.chartType || !body.xCol) {
        res.status(400).json({ error: 'datasetName, chartType, and xCol are required.' });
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
        res.status(502).json({ error: 'Gemini returned an empty chart explanation.' });
        return;
      }
      res.json({ explanation });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ml/train', (req: Request, res: Response) => {
    try {
      const body = req.body as MLTrainRequest;
      if (!body || !body.task || !body.algorithm || !Array.isArray(body.rows)) {
        res.status(400).json({ error: 'Invalid ML training payload.' });
        return;
      }
      const result = trainMLModel(body);
      res.json({ result });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to train machine learning model.';
      res.status(400).json({ error: message });
    }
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
