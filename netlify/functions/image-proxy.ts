export async function handler(event: any) {
  const rawUrl = event.queryStringParameters?.url || '';

  if (!rawUrl || (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://'))) {
    return {
      statusCode: 400,
      body: 'Invalid image URL',
    };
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
      return {
        statusCode: proxyRes.status || 502,
        body: 'Failed to fetch image from source',
      };
    }

    const contentType = proxyRes.headers.get('content-type') || 'image/jpeg';
    const buffer = await proxyRes.arrayBuffer();

    return {
      statusCode: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=604800, immutable',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      },
      body: Buffer.from(buffer).toString('base64'),
      isBase64Encoded: true,
    };
  } catch (err: any) {
    return {
      statusCode: 500,
      body: 'Error proxying image',
    };
  }
}
