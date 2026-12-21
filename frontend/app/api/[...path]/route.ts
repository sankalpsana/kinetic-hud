import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const ALLOWED_API_PREFIXES = new Set([
  'profile',
  'routine',
  'equipment',
  'sessions',
  'sets',
  'exercises',
  'admin',
  'health',
  'readiness',
]);
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB
const UPSTREAM_TIMEOUT_MS = 60_000;

function isValidPathSegments(segments: string[]): boolean {
  if (!Array.isArray(segments) || segments.length === 0) return false;
  if (!ALLOWED_API_PREFIXES.has(segments[0])) return false;

  for (const raw of segments) {
    if (!raw || raw === '.' || raw === '..') return false;
    if (raw.includes('/') || raw.includes('\\') || raw.includes('..')) return false;
    try {
      const decoded = decodeURIComponent(raw);
      if (decoded.includes('/') || decoded.includes('\\') || decoded.includes('..') || decoded.includes('\0')) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const modalBaseUrl = process.env.MODAL_API_URL?.replace(/\/+$/, '');
  if (!modalBaseUrl) {
    return NextResponse.json(
      { error: 'API gateway is not configured' },
      { status: 500 }
    );
  }

  const { path } = await context.params;
  if (!isValidPathSegments(path)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const targetPath = path.map((seg) => encodeURIComponent(seg)).join('/');
  const incomingUrl = new URL(request.url);
  const targetUrl = `${modalBaseUrl}/api/${targetPath}${incomingUrl.search}`;

  const forwardHeaders = new Headers();
  const authHeader = request.headers.get('authorization');
  if (authHeader) {
    forwardHeaders.set('authorization', authHeader);
  }
  const contentType = request.headers.get('content-type');
  if (contentType) {
    forwardHeaders.set('content-type', contentType);
  }
  const accept = request.headers.get('accept');
  if (accept) {
    forwardHeaders.set('accept', accept);
  }
  const proxySecret = process.env.MODAL_PROXY_SECRET?.trim();
  if (proxySecret) {
    forwardHeaders.set('x-proxy-secret', proxySecret);
  }

  const init: RequestInit = {
    method: request.method,
    headers: forwardHeaders,
    cache: 'no-store',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredLen = Number(contentLengthHeader);
      if (Number.isFinite(declaredLen) && declaredLen > MAX_BODY_BYTES) {
        return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
      }
    }
    const bodyBuffer = await request.arrayBuffer();
    if (bodyBuffer.byteLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
    }
    if (bodyBuffer.byteLength > 0) {
      init.body = bodyBuffer;
    }
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const respHeaders = new Headers();
    const upstreamType = upstream.headers.get('content-type');
    if (upstreamType) {
      respHeaders.set('content-type', upstreamType);
    }
    respHeaders.set('cache-control', 'no-store');

    const respBody = await upstream.arrayBuffer();
    return new NextResponse(respBody, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch (err: unknown) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return NextResponse.json({ error: 'Upstream request timed out' }, { status: 504 });
    }
    console.error('[api-proxy] Upstream request failed:', err instanceof Error ? err.name : 'unknown');
    return NextResponse.json({ error: 'Bad Gateway' }, { status: 502 });
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}

export async function PUT(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, ctx);
}
