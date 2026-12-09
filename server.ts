import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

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

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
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
          systemInstruction: [
            'You are a helpful data analyst explaining an uploaded business dataset to a user.',
            'Answer clearly in plain English using clean Markdown headings, bold emphasis, or bullet/numbered lists where helpful.',
            'All financial values are in Indian Rupees (INR). Always format currency figures with the ₹ symbol and Indian number grouping (for example, ₹7,80,435). Never use $ or USD.',
            'Only cite numbers and facts that appear in the provided dataset summary. If a question asks for information not available in the summary, clearly explain what is missing.',
          ].join(' '),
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
