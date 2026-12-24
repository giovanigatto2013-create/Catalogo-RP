import type { IncomingMessage, ServerResponse } from 'http';

export default async function handler(req: IncomingMessage & { query?: any }, res: ServerResponse) {
  // Extract query param
  let rawUrl = '';
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      rawUrl = parsed.searchParams.get('url') || '';
    } catch {
      // ignore
    }
  }

  if (!rawUrl || (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://'))) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain');
    res.end('Invalid image URL');
    return;
  }

  const targetUrl = rawUrl.trim().replace(/^http:\/\//i, 'https://');

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    const proxyRes = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Referer: 'https://www.reval.net/',
        Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      },
      redirect: 'follow',
    });
    clearTimeout(timeout);

    if (!proxyRes.ok) {
      res.statusCode = proxyRes.status || 502;
      res.end('Failed to fetch image from source');
      return;
    }

    const contentType = proxyRes.headers.get('content-type') || 'image/jpeg';
    const buffer = await proxyRes.arrayBuffer();

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buffer.byteLength));
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    res.end(Buffer.from(buffer));
  } catch (err: any) {
    res.statusCode = 500;
    res.end('Error proxying image');
  }
}
