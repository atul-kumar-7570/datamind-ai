export class ApiRequestError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const rawBase =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''
      : '';
  const base = rawBase.trim().replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

function logDevApiDebug(label: string, details: Record<string, unknown>): void {
  if (import.meta.env?.DEV) {
    console.error(`[DataMind API] ${label}`, details);
  }
}

function looksLikeHtml(text: string, contentType: string): boolean {
  const lower = text.trimStart().toLowerCase();
  return (
    contentType.includes('text/html') ||
    lower.startsWith('<!doctype') ||
    lower.startsWith('<html')
  );
}

function parseJsonSafe(rawText: string): { ok: true; data: unknown } | { ok: false; error: unknown } {
  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch (err) {
    return { ok: false, error: err };
  }
}

function extractErrorMessage(
  status: number,
  statusText: string,
  rawText: string,
  contentType: string
): { message: string; code?: string } {
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (status === 404 || status === 405) {
      return {
        message: `API endpoint unavailable (HTTP ${status}). Verify the Express backend server (server.ts) is running and serving /api routes.`,
        code: 'API_UNAVAILABLE',
      };
    }
    if (status === 502 || status === 503 || status === 504) {
      return {
        message: `Backend service unavailable (HTTP ${status} ${statusText || ''}). Please check server logs and try again.`.trim(),
        code: 'BACKEND_UNAVAILABLE',
      };
    }
    return {
      message: `Server returned HTTP ${status}${statusText ? ` (${statusText})` : ''} with an empty response.`,
      code: 'EMPTY_ERROR_RESPONSE',
    };
  }

  if (looksLikeHtml(trimmed, contentType)) {
    return {
      message: `API returned HTML instead of JSON (HTTP ${status}). Ensure the Express backend is running rather than static-only hosting.`,
      code: 'HTML_RESPONSE',
    };
  }

  const parsed = parseJsonSafe(trimmed);
  if (parsed.ok && parsed.data && typeof parsed.data === 'object') {
    const obj = parsed.data as Record<string, unknown>;
    if (typeof obj.error === 'string' && obj.error.trim()) {
      return {
        message: obj.error,
        code: typeof obj.code === 'string' ? obj.code : undefined,
      };
    }
  }

  return {
    message: `Server error (HTTP ${status}): ${trimmed.slice(0, 180)}`,
    code: 'HTTP_ERROR',
  };
}

export async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const targetUrl = resolveApiUrl(url);
  let response: Response;
  try {
    response = await fetch(targetUrl, options);
  } catch (networkErr) {
    logDevApiDebug('Network failure', {
      url: targetUrl,
      error: networkErr instanceof Error ? networkErr.message : String(networkErr),
    });
    throw new ApiRequestError(
      'Unable to reach the backend server. Ensure the server is running and check your network connection.',
      0,
      'NETWORK_ERROR'
    );
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const rawText = await response.text();

  if (!response.ok) {
    const { message, code } = extractErrorMessage(
      response.status,
      response.statusText,
      rawText,
      contentType
    );
    logDevApiDebug('HTTP error response', {
      url,
      status: response.status,
      contentType,
      code,
      bodyPreview: rawText.slice(0, 200),
    });
    throw new ApiRequestError(message, response.status, code);
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    logDevApiDebug('Empty 2xx response body', {
      url,
      status: response.status,
      contentType,
    });
    throw new ApiRequestError(
      'Server returned an empty response instead of expected JSON data.',
      response.status,
      'EMPTY_RESPONSE'
    );
  }

  if (looksLikeHtml(trimmed, contentType)) {
    logDevApiDebug('Unexpected HTML on 2xx API response', {
      url,
      status: response.status,
      contentType,
      bodyPreview: trimmed.slice(0, 160),
    });
    throw new ApiRequestError(
      'Received an HTML page instead of API JSON. Make sure the Express backend (server.ts) is running and handling /api requests.',
      response.status,
      'HTML_RESPONSE'
    );
  }

  const parsed = parseJsonSafe(trimmed);
  if (!parsed.ok) {
    logDevApiDebug('Invalid JSON response', {
      url,
      status: response.status,
      contentType,
      bodyPreview: trimmed.slice(0, 200),
      parseError: parsed.error instanceof Error ? parsed.error.message : String(parsed.error),
    });
    throw new ApiRequestError(
      'Server returned malformed JSON data. Check the server console for details.',
      response.status,
      'INVALID_JSON'
    );
  }

  const obj = parsed.data as Record<string, unknown> | null;
  if (obj && typeof obj === 'object' && obj.ok === false && typeof obj.error === 'string') {
    throw new ApiRequestError(
      obj.error,
      response.status,
      typeof obj.code === 'string' ? obj.code : 'API_ERROR'
    );
  }

  return parsed.data as T;
}

export async function apiStreamRequest(
  url: string,
  options: RequestInit,
  onChunk: (chunk: string) => void
): Promise<string> {
  const targetUrl = resolveApiUrl(url);
  let response: Response;
  try {
    response = await fetch(targetUrl, options);
  } catch (networkErr) {
    logDevApiDebug('Stream network failure', {
      url: targetUrl,
      error: networkErr instanceof Error ? networkErr.message : String(networkErr),
    });
    throw new ApiRequestError(
      'Unable to reach the backend server for AI streaming.',
      0,
      'NETWORK_ERROR'
    );
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();

  if (!response.ok) {
    const rawText = await response.text();
    const { message, code } = extractErrorMessage(
      response.status,
      response.statusText,
      rawText,
      contentType
    );
    logDevApiDebug('Stream HTTP error', {
      url,
      status: response.status,
      contentType,
      code,
      bodyPreview: rawText.slice(0, 200),
    });
    throw new ApiRequestError(message, response.status, code);
  }

  if (!contentType.includes('text/event-stream') || !response.body) {
    const rawText = await response.text();
    const trimmed = rawText.trim();
    if (!trimmed) {
      throw new ApiRequestError('Server returned an empty response.', response.status, 'EMPTY_RESPONSE');
    }
    if (looksLikeHtml(trimmed, contentType)) {
      throw new ApiRequestError(
        'Received HTML instead of an AI stream. Verify server.ts is running.',
        response.status,
        'HTML_RESPONSE'
      );
    }
    const parsed = parseJsonSafe(trimmed);
    if (!parsed.ok || !parsed.data || typeof parsed.data !== 'object') {
      throw new ApiRequestError('Unexpected non-JSON response from AI endpoint.', response.status, 'INVALID_JSON');
    }
    const obj = parsed.data as { answer?: string; error?: string };
    if (obj.error) throw new ApiRequestError(obj.error, response.status);
    const ans = (obj.answer ?? '').trim();
    if (!ans) throw new ApiRequestError('AI returned an empty answer.', response.status, 'EMPTY_RESPONSE');
    onChunk(ans);
    return ans;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullAnswer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmedLine = line.trim();
      if (!trimmedLine.startsWith('data:')) continue;
      const jsonStr = trimmedLine.slice(5).trim();
      if (!jsonStr) continue;
      const parsed = parseJsonSafe(jsonStr);
      if (!parsed.ok || !parsed.data || typeof parsed.data !== 'object') {
        logDevApiDebug('Malformed SSE chunk ignored', { url, jsonStr: jsonStr.slice(0, 120) });
        continue;
      }
      const payload = parsed.data as { chunk?: string; done?: boolean; error?: string };
      if (payload.error) {
        throw new ApiRequestError(payload.error, response.status, 'STREAM_ERROR');
      }
      if (payload.chunk) {
        fullAnswer += payload.chunk;
        onChunk(fullAnswer);
      }
    }
  }

  if (buffer.trim().startsWith('data:')) {
    const jsonStr = buffer.trim().slice(5).trim();
    const parsed = parseJsonSafe(jsonStr);
    if (parsed.ok && parsed.data && typeof parsed.data === 'object') {
      const payload = parsed.data as { chunk?: string; error?: string };
      if (payload.error) throw new ApiRequestError(payload.error, response.status, 'STREAM_ERROR');
      if (payload.chunk) {
        fullAnswer += payload.chunk;
        onChunk(fullAnswer);
      }
    }
  }

  if (!fullAnswer.trim()) {
    throw new ApiRequestError('Gemini returned an empty response.', 502, 'AI_EMPTY_RESPONSE');
  }

  return fullAnswer.trim();
}
