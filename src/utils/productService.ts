import { Product } from '../types';
import { processCSVToProducts } from './parser';

export const GOOGLE_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/export?format=csv';

export const GOOGLE_SHEET_GVIZ_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/gviz/tq?tqx=out:csv';

export interface FetchProductsResult {
  products: Product[];
  lastUpdated: Date;
  source: 'api' | 'direct_sheet' | 'gviz_sheet' | 'cors_proxy';
}

/**
 * Robust multi-tier fetcher for the Reval catalog.
 * Works across all deployment platforms:
 * 1. Full-stack Node.js / Express containers (calls /api/products)
 * 2. Static Jamstack exports: Vercel, Netlify, GitHub Pages, Firebase Hosting, Cloudflare Pages, S3
 * 3. Standalone PWAs / offline web views
 */
export async function loadCatalogProducts(isManualRefresh = false): Promise<FetchProductsResult> {
  let lastError: Error | null = null;

  // 1. Tier 1: Try internal API endpoint (Full-stack Node/Express)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    const apiRes = await fetch(`/api/products${isManualRefresh ? '?refresh=true' : ''}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    const contentType = apiRes.headers.get('content-type') || '';
    if (apiRes.ok && contentType.includes('application/json')) {
      const data = await apiRes.json();
      if (Array.isArray(data.products) && data.products.length > 0) {
        return {
          products: data.products,
          lastUpdated: data.lastUpdated ? new Date(data.lastUpdated) : new Date(),
          source: 'api',
        };
      }
    }
  } catch (err: any) {
    console.warn('API route /api/products unavailable (likely static export or cold start), falling back to direct sheet:', err.message);
    lastError = err;
  }

  // 2. Tier 2: Direct Google Sheet CSV Export
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const sheetRes = await fetch(
      `${GOOGLE_SHEET_CSV_URL}&_cb=${isManualRefresh ? Date.now() : Math.floor(Date.now() / 300000)}`,
      {
        signal: controller.signal,
        headers: { Accept: 'text/csv,text/plain,*/*' },
      }
    );
    clearTimeout(timer);

    if (sheetRes.ok) {
      const csvText = await sheetRes.text();
      if (csvText && csvText.length > 500 && (csvText.includes('Código') || csvText.includes('Codigo') || csvText.includes('Preço') || csvText.includes('Preco'))) {
        const products = processCSVToProducts(csvText);
        if (products.length > 0) {
          return {
            products,
            lastUpdated: new Date(),
            source: 'direct_sheet',
          };
        }
      }
    }
  } catch (err: any) {
    console.warn('Direct Google Sheets export fetch failed, trying GVIZ:', err.message);
    lastError = err;
  }

  // 3. Tier 3: Google Sheets GVIZ CSV Export
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const gvizRes = await fetch(
      `${GOOGLE_SHEET_GVIZ_URL}&_cb=${isManualRefresh ? Date.now() : Math.floor(Date.now() / 300000)}`,
      {
        signal: controller.signal,
        headers: { Accept: 'text/csv,text/plain,*/*' },
      }
    );
    clearTimeout(timer);

    if (gvizRes.ok) {
      const csvText = await gvizRes.text();
      if (csvText && csvText.length > 500) {
        const products = processCSVToProducts(csvText);
        if (products.length > 0) {
          return {
            products,
            lastUpdated: new Date(),
            source: 'gviz_sheet',
          };
        }
      }
    }
  } catch (err: any) {
    console.warn('GVIZ Google Sheets export fetch failed, trying CORS proxy fallback:', err.message);
    lastError = err;
  }

  // 4. Tier 4: CORS Proxy Fallback (AllOrigins)
  try {
    const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(GOOGLE_SHEET_CSV_URL)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const proxyRes = await fetch(proxyUrl, { signal: controller.signal });
    clearTimeout(timer);

    if (proxyRes.ok) {
      const csvText = await proxyRes.text();
      if (csvText && csvText.length > 500) {
        const products = processCSVToProducts(csvText);
        if (products.length > 0) {
          return {
            products,
            lastUpdated: new Date(),
            source: 'cors_proxy',
          };
        }
      }
    }
  } catch (err: any) {
    console.error('All catalog fetch tiers exhausted:', err.message);
    lastError = err;
  }

  throw (
    lastError ||
    new Error('Não foi possível carregar os produtos do catálogo. Verifique sua conexão e tente novamente.')
  );
}
