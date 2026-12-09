import http from 'node:http';
import { PassThrough } from 'node:stream';
import { createApiApp } from '../../src/server/createApiApp.ts';

const app = createApiApp();

function toNodeHeaders(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}

function toWebHeaders(nodeHeaders: http.OutgoingHttpHeaders): Headers {
  const headers = new Headers();
  for (const [key, val] of Object.entries(nodeHeaders)) {
    if (val === undefined) continue;
    if (Array.isArray(val)) {
      val.forEach((v) => headers.append(key, String(v)));
    } else {
      headers.set(key, String(val));
    }
  }
  return headers;
}

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let targetPath = `${url.pathname}${url.search}`;
  if (targetPath.startsWith('/.netlify/functions/api')) {
    const rest = targetPath.slice('/.netlify/functions/api'.length);
    targetPath = `/api${rest.startsWith('/') || rest === '' || rest.startsWith('?') ? rest : `/${rest}`}`;
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const bodyBuffer = hasBody ? Buffer.from(await request.arrayBuffer()) : null;

  const socket = new PassThrough();
  Object.assign(socket, {
    remoteAddress: request.headers.get('x-nf-client-connection-ip') || '127.0.0.1',
    encrypted: url.protocol === 'https:',
  });

  const nodeReq = new http.IncomingMessage(socket as unknown as import('node:net').Socket);
  nodeReq.method = request.method;
  nodeReq.url = targetPath;
  nodeReq.headers = toNodeHeaders(request.headers);
  if (bodyBuffer && !nodeReq.headers['content-length']) {
    nodeReq.headers['content-length'] = String(bodyBuffer.byteLength);
  }

  if (bodyBuffer && bodyBuffer.byteLength > 0) {
    nodeReq.push(bodyBuffer);
  }
  nodeReq.push(null);

  const nodeRes = new http.ServerResponse(nodeReq);

  return new Promise<Response>((resolve, reject) => {
    let resolved = false;
    let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
    const bufferedChunks: Buffer[] = [];

    const resolveAsStream = () => {
      if (resolved) return;
      resolved = true;
      const webHeaders = toWebHeaders(nodeRes.getHeaders());
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          streamController = controller;
          for (const ch of bufferedChunks) {
            controller.enqueue(new Uint8Array(ch));
          }
          bufferedChunks.length = 0;
        },
      });
      resolve(
        new Response(stream, {
          status: nodeRes.statusCode || 200,
          headers: webHeaders,
        })
      );
    };

    const pushChunk = (chunk: unknown, encoding?: BufferEncoding) => {
      if (!chunk || typeof chunk === 'function') return;
      const buf = Buffer.isBuffer(chunk)
        ? chunk
        : chunk instanceof Uint8Array
          ? Buffer.from(chunk)
          : Buffer.from(String(chunk), encoding || 'utf8');
      if (streamController) {
        streamController.enqueue(new Uint8Array(buf));
      } else {
        bufferedChunks.push(buf);
      }
    };

    const origFlushHeaders = nodeRes.flushHeaders.bind(nodeRes);
    nodeRes.flushHeaders = () => {
      origFlushHeaders();
      resolveAsStream();
    };

    nodeRes.write = ((
      chunk: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void
    ) => {
      const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;
      pushChunk(chunk, encoding);
      if (!resolved) {
        const ct = String(nodeRes.getHeader('content-type') || '');
        if (ct.includes('text/event-stream')) {
          resolveAsStream();
        }
      }
      if (callback) callback();
      return true;
    }) as typeof nodeRes.write;

    nodeRes.end = ((
      chunk?: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void
    ) => {
      const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      const callback =
        typeof chunk === 'function'
          ? (chunk as () => void)
          : typeof encodingOrCb === 'function'
            ? encodingOrCb
            : cb;

      if (chunk && typeof chunk !== 'function') {
        pushChunk(chunk, encoding);
      }

      if (resolved && streamController) {
        streamController.close();
      } else if (!resolved) {
        resolved = true;
        const fullBody = Buffer.concat(bufferedChunks);
        const webHeaders = toWebHeaders(nodeRes.getHeaders());
        resolve(
          new Response(fullBody.byteLength > 0 ? new Uint8Array(fullBody) : null, {
            status: nodeRes.statusCode || 200,
            headers: webHeaders,
          })
        );
      }

      if (callback) callback();
      return nodeRes;
    }) as typeof nodeRes.end;

    nodeRes.on('error', (err) => {
      if (!resolved) {
        reject(err);
      } else if (streamController) {
        streamController.error(err);
      }
    });

    app(nodeReq, nodeRes);
  });
}
