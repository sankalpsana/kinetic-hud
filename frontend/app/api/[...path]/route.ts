import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const modalBaseUrl = process.env.MODAL_API_URL?.replace(/\/+$/, '');
  if (!modalBaseUrl) {
    return NextResponse.json(
      { error: 'MODAL_API_URL environment variable is not configured' },
      { status: 500 }
    );
  }

  const { path } = await context.params;
  const targetPath = path.join('/');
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

  const init: RequestInit = {
    method: request.method,
    headers: forwardHeaders,
    cache: 'no-store',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const bodyBuffer = await request.arrayBuffer();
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

    const respBody = await upstream.arrayBuffer();
    return new NextResponse(respBody, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Upstream proxy error';
    return NextResponse.json({ error: message }, { status: 502 });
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
