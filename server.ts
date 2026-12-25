import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const SHEET_ID = '1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE';
const PRODUCTS_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv`;
const PRODUCTS_GVIZ_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv`;
const CLIENTS_GVIZ_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=Clientes`;
const CLIENTS_EXPORT_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&sheet=Clientes`;
const PURCHASES_GVIZ_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=Comprados`;
const PURCHASES_EXPORT_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&sheet=Comprados`;

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_PRODUCTS_FILE = path.join(__dirname, '.cache_products.json');
const CACHE_CLIENTS_FILE = path.join(__dirname, '.cache_clients.json');
const CACHE_CLIENTS_OVERRIDES_FILE = path.join(__dirname, '.cache_clients_overrides.json');
const CACHE_PURCHASES_FILE = path.join(__dirname, '.cache_purchases.json');
const CACHE_STOCK_FILE = path.join(__dirname, '.cache_stock.json');

interface ServerProduct {
  code: string;
  description: string;
  packaging: string;
  supplier: string;
  price: number;
  priceFormatted: string;
  originalPrice?: number | null;
  originalPriceFormatted?: string | null;
  barcode?: string;
  category: string;
  reference?: string;
  imageUrl: string;
  packagingUnits: number;
  isMultiple: boolean;
  unitPrice: number | null;
  unitPriceFormatted: string | null;
  searchStr?: string;
  normDesc?: string;
  status?: string;
  statuses?: string[];
  isFavorite?: boolean;
}

interface ServerClient {
  id: string;
  razaoSocial: string;
  telefone: string;
  cidade?: string;
  comprador?: string;
  visitar?: string;
  proxVisita?: string;
  enderecoObs?: string;
  obs?: string;
  ultCompra?: string;
  createdAt: string;
  updatedAt?: string;
  databaseConfig?: {
    status: 'sincronizado' | 'pendente' | 'atualizado_planilha';
    syncedAt?: string;
    source?: string;
    version?: number;
  };
}

interface ClientOverrides {
  added: ServerClient[];
  updated: Record<string, Partial<ServerClient>>;
  deletedIds: string[];
}

interface ServerPurchasedItem {
  code: string;
  product: string;
  price: number;
  quantity: number;
  subtotal: number;
}

interface ServerPurchaseBatch {
  id: string;
  clientId: string;
  clientName: string;
  date: string;
  createdAt: string;
  items: ServerPurchasedItem[];
  totalItems: number;
  totalQuantity: number;
  totalValue: number;
  notes?: string;
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn(`Could not write cache file ${path.basename(filePath)}:`, err);
  }
}

function normalizeStr(val?: string): string {
  if (!val) return '';
  return val
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function parseBRLNumber(raw: string): number {
  if (!raw) return 0;
  let clean = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (!clean) return 0;
  if (clean.includes(',')) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  }
  const num = parseFloat(clean);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function parseQuantityNumber(raw: string): number {
  if (!raw) return 1;
  let clean = raw.trim().replace(/[^\d.,]/g, '');
  if (!clean) return 1;
  if (clean.includes(',')) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  }
  const num = parseFloat(clean);
  return !Number.isFinite(num) || num <= 0 ? 1 : Math.round(num * 100) / 100;
}

function parsePackagingUnits(description: string, packaging: string): number {
  const combined = `${packaging || ''} ${description || ''}`.toUpperCase();
  const match = combined.match(/(?:C\/|COM\s+|CX\s*C\/|PCT\s*C\/|DP\s*C\/|FD\s*C\/)\s*(\d+)/);
  if (match) {
    const n = parseInt(match[1], 10);
    if (Number.isFinite(n) && n > 1 && n < 10000) return n;
  }
  const numMatch = (packaging || '').match(/(\d+)\s*(?:UN|UNID|PC|PCS|FL|FLS)?$/i);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    if (Number.isFinite(n) && n > 1 && n < 10000) return n;
  }
  return 1;
}

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentField += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function splitStatus(status?: string | null): string[] {
  if (!status) return [];
  return status
    .split(/[;|,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseProductsCSV(csvText: string): ServerProduct[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => normalizeStr(h));
  const findCol = (preds: string[], fallback = -1): number => {
    const idx = header.findIndex((h) => preds.some((p) => h.includes(p)));
    return idx >= 0 ? idx : fallback;
  };

  const codeIdx = findCol(['codigo', 'cod.', 'cod'], 0);
  const descIdx = findCol(['descricao', 'produto', 'nome'], 1);
  const packIdx = findCol(['embalagem', 'emb'], 2);
  const supIdx = findCol(['fornecedor', 'marca', 'fabricante'], 3);
  const priceIdx = findCol(['preco', 'valor'], 4);
  const origPriceIdx = findCol(['preco de', 'original', 'tabela'], -1);
  const barcodeIdx = findCol(['barras', 'ean', 'gtin', 'bar'], -1);
  const catIdx = findCol(['categoria', 'departamento', 'secao', 'grupo'], -1);
  const refIdx = findCol(['referencia', 'ref'], -1);
  const imgIdx = findCol(['imagem', 'foto', 'url', 'link'], -1);
  const statusIdx = findCol(['status', 'destaque', 'classificacao', 'selo'], -1);

  const products: ServerProduct[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const code = (r[codeIdx] || '').trim();
    const description = (r[descIdx] || '').trim();
    if (!code || !description) continue;

    const packaging = packIdx >= 0 ? (r[packIdx] || '').trim() : '';
    const supplier = supIdx >= 0 ? (r[supIdx] || '').trim() : '';
    const price = priceIdx >= 0 ? parseBRLNumber(r[priceIdx] || '') : 0;
    const originalPriceVal = origPriceIdx >= 0 ? parseBRLNumber(r[origPriceIdx] || '') : 0;
    const originalPrice = originalPriceVal > price && price > 0 ? originalPriceVal : null;
    const barcode = barcodeIdx >= 0 ? (r[barcodeIdx] || '').trim() : undefined;
    const category = catIdx >= 0 ? (r[catIdx] || '').trim() : '';
    const reference = refIdx >= 0 ? (r[refIdx] || '').trim() : undefined;
    let imageUrl = imgIdx >= 0 ? (r[imgIdx] || '').trim() : '';
    if (!imageUrl && /^\d+$/.test(code)) {
      imageUrl = `https://www.reval.net/images/produtos/gg/${code.padStart(6, '0')}.jpg`;
    }
    const status = statusIdx >= 0 ? (r[statusIdx] || '').trim() : '';
    const statuses = splitStatus(status);
    const isFavorite = normalizeStr(status).includes('favorit');
    const packagingUnits = parsePackagingUnits(description, packaging);
    const isMultiple = packagingUnits > 1;
    const unitPrice = isMultiple && price > 0 ? Math.round((price / packagingUnits) * 100) / 100 : null;

    products.push({
      code,
      description,
      packaging,
      supplier,
      price,
      priceFormatted: formatBRL(price),
      originalPrice,
      originalPriceFormatted: originalPrice ? formatBRL(originalPrice) : null,
      barcode: barcode || undefined,
      category,
      reference: reference || undefined,
      imageUrl,
      packagingUnits,
      isMultiple,
      unitPrice,
      unitPriceFormatted: unitPrice !== null ? formatBRL(unitPrice) : null,
      status: status || undefined,
      statuses,
      isFavorite,
      normDesc: normalizeStr(description),
      searchStr: normalizeStr(`${code} ${description} ${supplier} ${category} ${barcode || ''} ${reference || ''}`),
    });
  }

  return products;
}

function parseClientsCSV(csvText: string): ServerClient[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => normalizeStr(h));
  const findCol = (preds: string[], fallback = -1): number => {
    const idx = header.findIndex((h) => preds.some((p) => h.includes(p)));
    return idx >= 0 ? idx : fallback;
  };

  const nameIdx = findCol(['razao', 'cliente', 'nome'], 0);
  const phoneIdx = findCol(['telefone', 'fone', 'whats', 'cel', 'contato'], 1);
  const cityIdx = findCol(['cidade', 'municipio'], -1);
  const buyerIdx = findCol(['comprador', 'responsavel'], -1);
  const visitIdx = findCol(['visitar'], -1);
  const nextVisitIdx = findCol(['prox', 'proxima'], -1);
  const obsIdx = findCol(['endereco', 'obs', 'observacao'], -1);
  const lastBuyIdx = findCol(['ult', 'ultima'], -1);

  const clients: ServerClient[] = [];
  const now = new Date().toISOString();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const razaoSocial = (r[nameIdx] || '').trim();
    if (!razaoSocial) continue;
    const slug = normalizeStr(razaoSocial).replace(/[^a-z0-9]+/g, '-').slice(0, 48);
    const enderecoObs = obsIdx >= 0 ? (r[obsIdx] || '').trim() : '';

    clients.push({
      id: `sheet-cli-${slug || i}`,
      razaoSocial,
      telefone: phoneIdx >= 0 ? (r[phoneIdx] || '').trim() : '',
      cidade: cityIdx >= 0 ? (r[cityIdx] || '').trim() || undefined : undefined,
      comprador: buyerIdx >= 0 ? (r[buyerIdx] || '').trim() || undefined : undefined,
      visitar: visitIdx >= 0 ? (r[visitIdx] || '').trim() || undefined : undefined,
      proxVisita: nextVisitIdx >= 0 ? (r[nextVisitIdx] || '').trim() || undefined : undefined,
      enderecoObs: enderecoObs || undefined,
      obs: enderecoObs || undefined,
      ultCompra: lastBuyIdx >= 0 ? (r[lastBuyIdx] || '').trim() || undefined : undefined,
      createdAt: now,
      databaseConfig: {
        status: 'sincronizado',
        syncedAt: now,
        source: 'google_sheets',
        version: 1,
      },
    });
  }

  return clients;
}

function parsePurchasesCSV(csvText: string): ServerPurchaseBatch[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => normalizeStr(h));
  const findCol = (preds: string[], fallback: number): number => {
    const idx = header.findIndex((h) => preds.some((p) => h.includes(p)));
    return idx >= 0 ? idx : fallback;
  };

  const cIdx = findCol(['client'], 0);
  const cdIdx = findCol(['codigo', 'cod'], 1);
  const prIdx = findCol(['prod', 'descri'], 2);
  const pcIdx = findCol(['prec', 'valor'], 3);
  const qtIdx = findCol(['quant', 'qtd'], 4);
  const stIdx = findCol(['subtotal', 'total'], 5);

  const clientMap = new Map<string, ServerPurchasedItem[]>();
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const clientName = (r[cIdx] || '').trim();
    if (!clientName) continue;
    const code = (r[cdIdx] || '').trim() || `PRD-${i}`;
    const product = (r[prIdx] || '').trim() || `Produto ${code}`;
    const price = parseBRLNumber(r[pcIdx] || '');
    const quantity = parseQuantityNumber(r[qtIdx] || '');
    let subtotal = parseBRLNumber(r[stIdx] || '');
    if (subtotal === 0 && price > 0) {
      subtotal = Math.round(price * quantity * 100) / 100;
    }

    if (!clientMap.has(clientName)) clientMap.set(clientName, []);
    clientMap.get(clientName)!.push({ code, product, price, quantity, subtotal });
  }

  const now = new Date().toISOString();
  const batches: ServerPurchaseBatch[] = [];
  clientMap.forEach((items, clientName) => {
    const totalQuantity = items.reduce((acc, it) => acc + it.quantity, 0);
    const totalValue = Math.round(items.reduce((acc, it) => acc + it.subtotal, 0) * 100) / 100;
    batches.push({
      id: `db-batch-${normalizeStr(clientName).replace(/[^a-z0-9]/g, '-')}`,
      clientId: clientName,
      clientName,
      date: '2026-10-15',
      createdAt: now,
      items,
      totalItems: items.length,
      totalQuantity,
      totalValue,
      notes: 'Banco de Dados (Planilha Comprados)',
    });
  });

  return batches;
}

async function fetchTextWithTimeout(url: string, timeoutMs = 15000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'text/csv,text/plain,*/*' },
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function mergeClientOverrides(baseClients: ServerClient[], overrides: ClientOverrides): ServerClient[] {
  const deletedSet = new Set(overrides.deletedIds || []);
  const result: ServerClient[] = [];

  for (const c of overrides.added || []) {
    if (deletedSet.has(c.id)) continue;
    const patch = overrides.updated?.[c.id];
    result.push(patch ? { ...c, ...patch } : c);
  }

  const addedIds = new Set(result.map((c) => c.id));
  for (const c of baseClients) {
    if (deletedSet.has(c.id) || addedIds.has(c.id)) continue;
    const patch = overrides.updated?.[c.id];
    result.push(patch ? { ...c, ...patch } : c);
  }

  return result;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  let productsCache = readJsonFile<{ timestamp: number; products: ServerProduct[] } | null>(
    CACHE_PRODUCTS_FILE,
    null
  );
  let clientsCache = readJsonFile<{ timestamp: number; clients: ServerClient[] } | null>(
    CACHE_CLIENTS_FILE,
    null
  );
  let clientOverrides = readJsonFile<ClientOverrides>(CACHE_CLIENTS_OVERRIDES_FILE, {
    added: [],
    updated: {},
    deletedIds: [],
  });
  let purchasesCache = readJsonFile<{ timestamp: number; batches: ServerPurchaseBatch[] } | null>(
    CACHE_PURCHASES_FILE,
    null
  );
  let stockCodes = readJsonFile<string[]>(CACHE_STOCK_FILE, []);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.options('/api/image-proxy', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.status(204).end();
  });

  app.get('/api/image-proxy', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl || (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://'))) {
        res.status(400).send('Invalid image URL');
        return;
      }
      const targetUrl = rawUrl.replace(/^http:\/\//i, 'https://');
      const parsed = new URL(targetUrl);
      const hostname = parsed.hostname.toLowerCase();
      if (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname === '0.0.0.0' ||
        hostname.startsWith('10.') ||
        hostname.startsWith('192.168.') ||
        hostname === '169.254.169.254'
      ) {
        res.status(403).send('Blocked host');
        return;
      }

      const proxyRes = await fetch(targetUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Referer: 'https://www.reval.net/',
          Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        },
        redirect: 'follow',
      });

      if (!proxyRes.ok) {
        res.status(proxyRes.status || 502).send('Failed to fetch image');
        return;
      }

      const contentType = proxyRes.headers.get('content-type') || 'image/jpeg';
      const buffer = Buffer.from(await proxyRes.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.send(buffer);
    } catch {
      res.status(500).send('Error proxying image');
    }
  });

  app.get('/api/products', async (req: Request, res: Response) => {
    const refresh = req.query.refresh === 'true';
    const isFresh =
      productsCache &&
      Array.isArray(productsCache.products) &&
      productsCache.products.length > 0 &&
      Date.now() - productsCache.timestamp < CACHE_TTL_MS;

    if (!refresh && isFresh && productsCache) {
      res.json({
        products: productsCache.products,
        lastUpdated: new Date(productsCache.timestamp).toISOString(),
        source: 'cache',
      });
      return;
    }

    try {
      let csvText = '';
      try {
        csvText = await fetchTextWithTimeout(`${PRODUCTS_CSV_URL}&_cb=${Date.now()}`);
      } catch {
        csvText = await fetchTextWithTimeout(`${PRODUCTS_GVIZ_URL}&_cb=${Date.now()}`);
      }
      const products = parseProductsCSV(csvText);
      if (products.length > 0) {
        productsCache = { timestamp: Date.now(), products };
        writeJsonFile(CACHE_PRODUCTS_FILE, productsCache);
        res.json({
          products,
          lastUpdated: new Date(productsCache.timestamp).toISOString(),
          source: 'google_sheets',
        });
        return;
      }
    } catch (err) {
      console.warn('Could not refresh products from Google Sheets:', err);
    }

    if (productsCache && productsCache.products.length > 0) {
      res.json({
        products: productsCache.products,
        lastUpdated: new Date(productsCache.timestamp).toISOString(),
        source: 'stale_cache',
      });
      return;
    }

    res.status(503).json({ error: 'Produtos indisponíveis no momento.' });
  });

  app.get('/api/clients', async (req: Request, res: Response) => {
    const refresh = req.query.refresh === 'true';
    const isFresh =
      clientsCache &&
      Array.isArray(clientsCache.clients) &&
      clientsCache.clients.length > 0 &&
      Date.now() - clientsCache.timestamp < CACHE_TTL_MS;

    if (!refresh && isFresh && clientsCache) {
      res.json({
        clients: mergeClientOverrides(clientsCache.clients, clientOverrides),
        lastUpdated: new Date(clientsCache.timestamp).toISOString(),
        source: 'cache',
      });
      return;
    }

    try {
      let csvText = '';
      try {
        csvText = await fetchTextWithTimeout(`${CLIENTS_GVIZ_URL}&_cb=${Date.now()}`);
      } catch {
        csvText = await fetchTextWithTimeout(`${CLIENTS_EXPORT_URL}&_cb=${Date.now()}`);
      }
      const clients = parseClientsCSV(csvText);
      if (clients.length > 0) {
        clientsCache = { timestamp: Date.now(), clients };
        writeJsonFile(CACHE_CLIENTS_FILE, clientsCache);
        res.json({
          clients: mergeClientOverrides(clients, clientOverrides),
          lastUpdated: new Date(clientsCache.timestamp).toISOString(),
          source: 'google_sheets',
        });
        return;
      }
    } catch (err) {
      console.warn('Could not refresh clients from Google Sheets:', err);
    }

    res.json({
      clients: mergeClientOverrides(clientsCache?.clients || [], clientOverrides),
      lastUpdated: clientsCache ? new Date(clientsCache.timestamp).toISOString() : new Date().toISOString(),
      source: 'local',
    });
  });

  app.post('/api/clients', (req: Request, res: Response) => {
    const body = req.body || {};
    const razaoSocial = typeof body.razaoSocial === 'string' ? body.razaoSocial.trim() : '';
    if (!razaoSocial) {
      res.status(400).json({ error: 'Razão social é obrigatória.' });
      return;
    }
    const now = new Date().toISOString();
    const obsVal = typeof body.enderecoObs === 'string' ? body.enderecoObs : body.obs;
    const client: ServerClient = {
      id: `cli-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      razaoSocial,
      telefone: typeof body.telefone === 'string' ? body.telefone.trim() : '',
      cidade: typeof body.cidade === 'string' ? body.cidade.trim() || undefined : undefined,
      comprador: typeof body.comprador === 'string' ? body.comprador.trim() || undefined : undefined,
      visitar: typeof body.visitar === 'string' ? body.visitar.trim() || undefined : undefined,
      proxVisita: typeof body.proxVisita === 'string' ? body.proxVisita.trim() || undefined : undefined,
      enderecoObs: typeof obsVal === 'string' ? obsVal.trim() || undefined : undefined,
      obs: typeof obsVal === 'string' ? obsVal.trim() || undefined : undefined,
      ultCompra: typeof body.ultCompra === 'string' ? body.ultCompra.trim() || undefined : undefined,
      createdAt: now,
      updatedAt: now,
      databaseConfig: {
        status: 'sincronizado',
        syncedAt: now,
        source: 'api',
        version: 1,
      },
    };
    clientOverrides.added.unshift(client);
    writeJsonFile(CACHE_CLIENTS_OVERRIDES_FILE, clientOverrides);
    res.status(201).json({ client });
  });

  app.post('/api/clients/bulk', (req: Request, res: Response) => {
    const list = Array.isArray(req.body?.clients) ? req.body.clients : [];
    const now = new Date().toISOString();
    const added: ServerClient[] = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i] || {};
      const razaoSocial = typeof c.razaoSocial === 'string' ? c.razaoSocial.trim() : '';
      if (!razaoSocial) continue;
      added.push({
        id: `cli-${Date.now()}-${i}-${Math.floor(100 + Math.random() * 900)}`,
        razaoSocial,
        telefone: typeof c.telefone === 'string' ? c.telefone.trim() : '',
        cidade: typeof c.cidade === 'string' ? c.cidade.trim() || undefined : undefined,
        obs: typeof c.obs === 'string' ? c.obs.trim() || undefined : undefined,
        createdAt: now,
        updatedAt: now,
      });
    }
    clientOverrides.added = [...added, ...clientOverrides.added];
    writeJsonFile(CACHE_CLIENTS_OVERRIDES_FILE, clientOverrides);
    res.status(201).json({ clients: added, count: added.length });
  });

  app.post('/api/clients/test-save', (_req: Request, res: Response) => {
    const timestamp = new Date().toISOString();
    writeJsonFile(CACHE_CLIENTS_OVERRIDES_FILE, clientOverrides);
    res.json({
      success: true,
      message: 'Banco de dados local gravado e lido com sucesso.',
      timestamp,
    });
  });

  app.put('/api/clients/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const body = req.body || {};
    const now = new Date().toISOString();
    const obsVal = body.enderecoObs !== undefined ? body.enderecoObs : body.obs;
    const patch: Partial<ServerClient> = {
      updatedAt: now,
      databaseConfig: {
        status: 'sincronizado',
        syncedAt: now,
        source: 'api',
        version: 1,
      },
    };
    if (typeof body.razaoSocial === 'string') patch.razaoSocial = body.razaoSocial.trim();
    if (typeof body.telefone === 'string') patch.telefone = body.telefone.trim();
    if (typeof body.cidade === 'string') patch.cidade = body.cidade.trim() || undefined;
    if (typeof body.comprador === 'string') patch.comprador = body.comprador.trim() || undefined;
    if (typeof body.visitar === 'string') patch.visitar = body.visitar.trim() || undefined;
    if (typeof body.proxVisita === 'string') patch.proxVisita = body.proxVisita.trim() || undefined;
    if (typeof obsVal === 'string') {
      patch.enderecoObs = obsVal.trim() || undefined;
      patch.obs = obsVal.trim() || undefined;
    }
    if (typeof body.ultCompra === 'string') patch.ultCompra = body.ultCompra.trim() || undefined;

    clientOverrides.updated[id] = { ...(clientOverrides.updated[id] || {}), ...patch };
    writeJsonFile(CACHE_CLIENTS_OVERRIDES_FILE, clientOverrides);

    const baseList = mergeClientOverrides(clientsCache?.clients || [], clientOverrides);
    const updated = baseList.find((c) => c.id === id) || null;
    res.json({ client: updated });
  });

  app.delete('/api/clients/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!clientOverrides.deletedIds.includes(id)) {
      clientOverrides.deletedIds.push(id);
    }
    clientOverrides.added = clientOverrides.added.filter((c) => c.id !== id);
    delete clientOverrides.updated[id];
    writeJsonFile(CACHE_CLIENTS_OVERRIDES_FILE, clientOverrides);
    res.json({ ok: true, id });
  });

  app.get('/api/purchases', async (req: Request, res: Response) => {
    const refresh = req.query.refresh === 'true';
    const isFresh =
      purchasesCache &&
      Array.isArray(purchasesCache.batches) &&
      purchasesCache.batches.length > 0 &&
      Date.now() - purchasesCache.timestamp < CACHE_TTL_MS;

    if (!refresh && isFresh && purchasesCache) {
      res.json({
        batches: purchasesCache.batches,
        lastUpdated: new Date(purchasesCache.timestamp).toISOString(),
        source: 'cache',
      });
      return;
    }

    try {
      let csvText = '';
      try {
        csvText = await fetchTextWithTimeout(`${PURCHASES_GVIZ_URL}&_cb=${Date.now()}`);
      } catch {
        csvText = await fetchTextWithTimeout(`${PURCHASES_EXPORT_URL}&_cb=${Date.now()}`);
      }
      const batches = parsePurchasesCSV(csvText);
      if (batches.length > 0) {
        purchasesCache = { timestamp: Date.now(), batches };
        writeJsonFile(CACHE_PURCHASES_FILE, purchasesCache);
        res.json({
          batches,
          lastUpdated: new Date(purchasesCache.timestamp).toISOString(),
          source: 'google_sheets',
        });
        return;
      }
    } catch (err) {
      console.warn('Could not refresh purchases from Google Sheets:', err);
    }

    res.json({
      batches: purchasesCache?.batches || [],
      lastUpdated: purchasesCache ? new Date(purchasesCache.timestamp).toISOString() : new Date().toISOString(),
      source: 'local',
    });
  });

  app.get('/api/stock', (_req: Request, res: Response) => {
    res.json({ codes: stockCodes });
  });

  app.post('/api/stock/toggle', (req: Request, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!code) {
      res.status(400).json({ error: 'Código obrigatório.' });
      return;
    }
    const set = new Set(stockCodes);
    let isOutOfStock = false;
    if (set.has(code)) {
      set.delete(code);
      isOutOfStock = false;
    } else {
      set.add(code);
      isOutOfStock = true;
    }
    stockCodes = Array.from(set);
    writeJsonFile(CACHE_STOCK_FILE, stockCodes);
    res.json({ code, isOutOfStock, codes: stockCodes });
  });

  const distDir = path.join(__dirname, 'dist');
  let usingViteDev = false;

  if (!IS_PROD) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      usingViteDev = true;
    } catch (err) {
      console.warn('Vite dev server unavailable, falling back to static dist/:', err);
    }
  }

  if (!usingViteDev) {
    app.use(express.static(distDir));
    app.use((req: Request, res: Response) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        res.sendFile(path.join(distDir, 'index.html'));
        return;
      }
      res.status(404).json({ error: 'Not found' });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
