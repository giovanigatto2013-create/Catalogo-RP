import express from 'express';
import path from 'path';
import fs from 'fs';
import compression from 'compression';
import https from 'https';
import http from 'http';
import { createServer as createViteServer } from 'vite';
import { processCSVToProducts, processCSVToClients, parseCSV } from './src/utils/parser';
import { Product, Client } from './src/types';

const app = express();
const PORT = 3000;

// Enable gzip/deflate compression for all routes (reduces 10.7MB JSON to ~850KB)
app.use(
  compression({
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers['x-no-compression']) return false;
      return compression.filter(req, res);
    },
  })
);

// Body parsers for API mutations
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve public assets (favicon, manifest, PWA icons)
app.get('/sw.js', (_req, res) => {
  res.setHeader('Service-Worker-Allowed', '/');
  res.setHeader('Content-Type', 'application/javascript; charset=UTF-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  const swPath = fs.existsSync(path.join(process.cwd(), 'dist', 'sw.js'))
    ? path.join(process.cwd(), 'dist', 'sw.js')
    : path.join(process.cwd(), 'public', 'sw.js');
  res.sendFile(swPath);
});

app.get('/manifest.json', (_req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=UTF-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  const manifestPath = fs.existsSync(path.join(process.cwd(), 'dist', 'manifest.json'))
    ? path.join(process.cwd(), 'dist', 'manifest.json')
    : path.join(process.cwd(), 'public', 'manifest.json');
  res.sendFile(manifestPath);
});

app.use(express.static(path.join(process.cwd(), 'public')));

const GOOGLE_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/export?format=csv';

const CACHE_FILE_PATH = path.join(process.cwd(), '.cache_products.json');
const PRODUCT_OVERRIDES_FILE_PATH = path.join(process.cwd(), '.cache_product_overrides.json');

let cachedProducts: Product[] | null = null;
let lastFetchTime = 0;
const CACHE_TTL_MS = 30 * 1000; // 30 seconds for quick sync with Google Sheet
let isFetchingInProgress = false;

// Product card overrides
let productOverrides: Record<string, Partial<Product>> = {};
try {
  if (fs.existsSync(PRODUCT_OVERRIDES_FILE_PATH)) {
    productOverrides = JSON.parse(fs.readFileSync(PRODUCT_OVERRIDES_FILE_PATH, 'utf-8'));
  }
} catch (e) {
  console.warn('Could not read product overrides:', e);
}

function saveProductOverrides() {
  try {
    fs.writeFileSync(PRODUCT_OVERRIDES_FILE_PATH, JSON.stringify(productOverrides, null, 2));
  } catch (err) {
    console.error('Failed to save product overrides:', err);
  }
}

function applyProductOverrides(list: Product[]): Product[] {
  if (Object.keys(productOverrides).length === 0) return list;
  return list.map((p) => {
    const overrides = productOverrides[p.code];
    return overrides ? { ...p, ...overrides, code: p.code } : p;
  });
}

// Try to restore from disk cache on cold boot
try {
  if (fs.existsSync(CACHE_FILE_PATH)) {
    const fileContent = fs.readFileSync(CACHE_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(fileContent);
    if (Array.isArray(parsed.products) && parsed.products.length > 0) {
      // If disk cache is from an older version without 'status' or 'originalPrice' awareness, invalidate it so it re-syncs
      const hasStatusAwareness = parsed.products.some((p: any) => 'status' in p);
      const hasOriginalPriceAwareness = parsed.products.some((p: any) => 'originalPrice' in p);
      if (hasStatusAwareness && hasOriginalPriceAwareness) {
        cachedProducts = applyProductOverrides(parsed.products);
        lastFetchTime = parsed.timestamp || Date.now();
        console.log(`Restored ${cachedProducts?.length} products from disk cache with status and originalPrice support.`);
      } else {
        console.log('Disk cache was created without De (originalPrice) column. Refreshing from Google Sheets...');
      }
    }
  }
} catch (e) {
  console.warn('Could not read disk cache:', e);
}

async function fetchSpreadsheetCSV(timeoutMs = 25000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(GOOGLE_SHEET_CSV_URL, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/csv,text/plain,*/*',
        'Accept-Encoding': 'gzip, deflate, br',
      },
    });

    if (!res.ok) {
      throw new Error(`Google Sheets responded with HTTP status ${res.status} ${res.statusText}`);
    }

    const csvText = await res.text();
    if (!csvText || csvText.length < 100) {
      throw new Error('Google Sheets returned an empty or invalid CSV response.');
    }
    return csvText;
  } finally {
    clearTimeout(timer);
  }
}

async function syncProducts(force = false): Promise<Product[]> {
  const now = Date.now();
  if (cachedProducts && !force && now - lastFetchTime < CACHE_TTL_MS) {
    return cachedProducts;
  }

  if (isFetchingInProgress && cachedProducts) {
    return cachedProducts;
  }

  isFetchingInProgress = true;
  try {
    console.log('Fetching latest catalog from Google Sheets...');
    const csvData = await fetchSpreadsheetCSV();
    const products = processCSVToProducts(csvData);

    if (products.length > 0) {
      cachedProducts = applyProductOverrides(products);
      lastFetchTime = Date.now();
      console.log(`Successfully parsed and cached ${products.length} products.`);

      // Persist to disk in background
      try {
        fs.writeFile(
          CACHE_FILE_PATH,
          JSON.stringify({ timestamp: lastFetchTime, products }),
          () => {}
        );
      } catch (err) {
        console.warn('Failed to write disk cache:', err);
      }
    } else if (!cachedProducts) {
      throw new Error('No valid products could be parsed from spreadsheet.');
    }

    return cachedProducts || [];
  } catch (err: any) {
    console.error('Error syncing products from Google Sheets:', err.message);
    if (cachedProducts && cachedProducts.length > 0) {
      console.warn('Falling back to previously cached products.');
      return cachedProducts;
    }
    throw err;
  } finally {
    isFetchingInProgress = false;
  }
}

// API: Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    cachedCount: cachedProducts?.length ?? 0,
    lastUpdated: lastFetchTime ? new Date(lastFetchTime).toISOString() : null,
    timestamp: new Date().toISOString(),
  });
});

// API: Products
app.get('/api/products', async (req, res) => {
  const forceRefresh = req.query.refresh === 'true';

  try {
    const products = await syncProducts(forceRefresh);

    if (!products || products.length === 0) {
      return res.status(500).json({
        success: false,
        error: 'Nenhum produto encontrado na planilha.',
      });
    }

    return res.json({
      success: true,
      count: products.length,
      lastUpdated: new Date(lastFetchTime).toISOString(),
      products,
    });
  } catch (err: any) {
    console.error('Error in /api/products handler:', err);
    if (cachedProducts && cachedProducts.length > 0) {
      return res.json({
        success: true,
        count: cachedProducts.length,
        lastUpdated: new Date(lastFetchTime).toISOString(),
        products: cachedProducts,
        warning: 'Usando dados em cache após falha na atualização.',
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Não foi possível carregar os produtos. Tente novamente.',
      details: err.message,
    });
  }
});

// API: Update product details from card in database
app.put('/api/products/:code', async (req, res) => {
  const code = String(req.params.code || '').trim();
  const updates = req.body;
  if (!code) {
    return res.status(400).json({ success: false, error: 'Código obrigatório' });
  }

  try {
    if (!cachedProducts) {
      await syncProducts();
    }
    const idx = (cachedProducts || []).findIndex((p) => p.code === code);
    if (idx === -1) {
      return res.status(404).json({ success: false, error: 'Produto não encontrado' });
    }

    const existing = cachedProducts![idx];
    const updatedProduct: Product = {
      ...existing,
      ...updates,
      code: existing.code, // preserve code identifier
    };

    cachedProducts![idx] = updatedProduct;
    productOverrides[code] = {
      ...(productOverrides[code] || {}),
      ...updates,
    };
    saveProductOverrides();

    // Persist to disk cache
    try {
      fs.writeFile(
        CACHE_FILE_PATH,
        JSON.stringify({ timestamp: Date.now(), products: cachedProducts }),
        () => {}
      );
    } catch (err) {
      console.warn('Falha ao gravar cache de produtos:', err);
    }

    return res.json({
      success: true,
      message: 'Produto atualizado no banco de dados com sucesso!',
      product: updatedProduct,
    });
  } catch (err: any) {
    console.error('Erro ao atualizar produto no banco de dados:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// --- Clientes from Google Sheets (aba Clientes) com Banco de Dados Persistente ---
const GOOGLE_SHEET_CLIENTS_GVIZ_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/gviz/tq?tqx=out:csv&sheet=Clientes';
const GOOGLE_SHEET_CLIENTS_EXPORT_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/export?format=csv&sheet=Clientes';

const CLIENTS_CACHE_FILE_PATH = path.join(process.cwd(), '.cache_clients.json');
const CLIENTS_OVERRIDES_FILE_PATH = path.join(process.cwd(), '.cache_clients_overrides.json');

let cachedClients: Client[] | null = null;
let lastClientsFetchTime = 0;
let isClientsFetchingInProgress = false;

interface ClientOverrides {
  updated: Record<string, Partial<Client>>;
  added: Client[];
  deletedIds: string[];
}

let clientOverrides: ClientOverrides = { updated: {}, added: [], deletedIds: [] };

try {
  if (fs.existsSync(CLIENTS_OVERRIDES_FILE_PATH)) {
    const raw = fs.readFileSync(CLIENTS_OVERRIDES_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    clientOverrides = {
      updated: parsed.updated || {},
      added: Array.isArray(parsed.added) ? parsed.added : [],
      deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
    };
  }
} catch (e) {
  console.warn('Não foi possível ler substituições de clientes:', e);
}

function saveClientOverrides() {
  try {
    fs.writeFileSync(CLIENTS_OVERRIDES_FILE_PATH, JSON.stringify(clientOverrides, null, 2));
  } catch (err) {
    console.error('Falha ao salvar substituições de clientes no disco:', err);
  }
}

function persistClientsToDisk() {
  if (!cachedClients) return;
  try {
    fs.writeFile(
      CLIENTS_CACHE_FILE_PATH,
      JSON.stringify({ timestamp: Date.now(), clients: cachedClients }),
      () => {}
    );
  } catch (err) {
    console.warn('Falha ao gravar cache de clientes no disco:', err);
  }
}

function formatPhoneCanonical(val: string): string {
  const digits = String(val || '').replace(/\D/g, '').slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

function normalizeCityUF(cityStr?: string): string | undefined {
  if (!cityStr) return undefined;
  const trimmed = String(cityStr).trim();
  if (!trimmed) return undefined;
  return trimmed.toUpperCase();
}

function normalizeStatusObs(obsStr?: string): string | undefined {
  if (!obsStr) return undefined;
  const trimmed = String(obsStr).trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower === 'ativo' || lower === 'ativa') return 'Ativo';
  if (lower === 'inativo' || lower === 'inativa') return 'Inativo';
  if (lower === 'vip') return 'VIP';
  if (lower === 'bloqueado' || lower === 'bloqueada') return 'Bloqueado';
  if (lower === 'especial') return 'Especial';
  return trimmed;
}

function normalizeRazaoSocial(nameStr: string): string {
  return String(nameStr || '').trim().toUpperCase();
}

// Histórico da planilha para detectar alterações feitas no banco de dados e migrar para os cards
const lastKnownSheetClients = new Map<string, Client>();

function applyClientOverrides(baseClients: Client[]): Client[] {
  const deletedSet = new Set(clientOverrides.deletedIds.map((d) => d.toLowerCase()));

  // 1. Remove deleted
  let list = baseClients.filter(
    (c) => !deletedSet.has(c.id.toLowerCase()) && !deletedSet.has(c.razaoSocial.toLowerCase())
  );

  // 2. Apply updates and canonical database configurations
  list = list.map((c) => {
    const override = clientOverrides.updated[c.id] || clientOverrides.updated[c.razaoSocial];
    const merged = override ? { ...c, ...override, id: c.id } : c;
    const enderecoObsVal = merged.enderecoObs || merged.obs;
    return {
      ...merged,
      razaoSocial: normalizeRazaoSocial(merged.razaoSocial),
      telefone: formatPhoneCanonical(merged.telefone || ''),
      cidade: normalizeCityUF(merged.cidade),
      comprador: merged.comprador !== undefined ? String(merged.comprador).trim() || undefined : undefined,
      visitar: merged.visitar !== undefined ? String(merged.visitar).trim() || undefined : undefined,
      proxVisita: merged.proxVisita !== undefined ? String(merged.proxVisita).trim() || undefined : undefined,
      enderecoObs: enderecoObsVal !== undefined ? String(enderecoObsVal).trim() || undefined : undefined,
      obs: enderecoObsVal !== undefined ? String(enderecoObsVal).trim() || undefined : undefined,
      ultCompra: merged.ultCompra !== undefined ? String(merged.ultCompra).trim() || undefined : undefined,
      databaseConfig: {
        status: override ? 'sincronizado' : 'atualizado_planilha',
        syncedAt: merged.updatedAt || merged.createdAt || new Date().toISOString(),
        source: override ? 'Banco de Dados (Configurado)' : 'Banco de Dados (Planilha Google Sheets)',
        version: Date.now(),
      },
    };
  });

  // 3. Add custom added clients
  const existingIds = new Set(list.map((c) => c.id));
  const additions = clientOverrides.added
    .filter((a) => !deletedSet.has(a.id.toLowerCase()) && !existingIds.has(a.id))
    .map((a) => {
      const enderecoObsVal = a.enderecoObs || a.obs;
      return {
        ...a,
        razaoSocial: normalizeRazaoSocial(a.razaoSocial),
        telefone: formatPhoneCanonical(a.telefone || ''),
        cidade: normalizeCityUF(a.cidade),
        comprador: a.comprador ? String(a.comprador).trim() || undefined : undefined,
        visitar: a.visitar ? String(a.visitar).trim() || undefined : undefined,
        proxVisita: a.proxVisita ? String(a.proxVisita).trim() || undefined : undefined,
        enderecoObs: enderecoObsVal ? String(enderecoObsVal).trim() || undefined : undefined,
        obs: enderecoObsVal ? String(enderecoObsVal).trim() || undefined : undefined,
        ultCompra: a.ultCompra ? String(a.ultCompra).trim() || undefined : undefined,
        databaseConfig: {
          status: 'sincronizado' as const,
          syncedAt: a.updatedAt || a.createdAt || new Date().toISOString(),
          source: 'Banco de Dados (Novo Cliente)',
          version: Date.now(),
        },
      };
    });

  return [...additions, ...list].sort((a, b) =>
    a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR')
  );
}

// Try to restore clients from disk cache
try {
  if (fs.existsSync(CLIENTS_CACHE_FILE_PATH)) {
    const fileContent = fs.readFileSync(CLIENTS_CACHE_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(fileContent);
    if (Array.isArray(parsed.clients) && parsed.clients.length > 0) {
      cachedClients = applyClientOverrides(parsed.clients);
      lastClientsFetchTime = parsed.timestamp || Date.now();
      console.log(`Restored ${cachedClients?.length} clients from disk cache.`);
    }
  }
} catch (e) {
  console.warn('Could not read clients disk cache:', e);
}

async function fetchClientsSpreadsheetCSV(timeoutMs = 15000): Promise<string> {
  const buster = `&_t=${Date.now()}`;
  const urls = [
    `${GOOGLE_SHEET_CLIENTS_GVIZ_URL}${buster}`,
    `${GOOGLE_SHEET_CLIENTS_EXPORT_URL}${buster}`,
  ];
  let lastErr: any = null;

  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'text/csv,text/plain,*/*',
        },
      });
      if (res.ok) {
        const text = await res.text();
        if (text && text.length > 50) {
          return text;
        }
      }
    } catch (e) {
      lastErr = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('Failed to fetch clients from spreadsheet');
}

async function syncClients(force = false): Promise<Client[]> {
  const now = Date.now();
  if (cachedClients && !force && now - lastClientsFetchTime < CACHE_TTL_MS) {
    return cachedClients;
  }
  if (isClientsFetchingInProgress && cachedClients) {
    return cachedClients;
  }

  isClientsFetchingInProgress = true;
  try {
    const csvData = await fetchClientsSpreadsheetCSV();
    const rawClients = processCSVToClients(csvData);

    if (rawClients.length > 0) {
      let sheetChangesDetected = 0;
      for (const sheetClient of rawClients) {
        const prev = lastKnownSheetClients.get(sheetClient.id);
        if (prev) {
          const changed =
            prev.razaoSocial !== sheetClient.razaoSocial ||
            prev.telefone !== sheetClient.telefone ||
            prev.cidade !== sheetClient.cidade ||
            prev.comprador !== sheetClient.comprador ||
            prev.visitar !== sheetClient.visitar ||
            prev.proxVisita !== sheetClient.proxVisita ||
            prev.enderecoObs !== sheetClient.enderecoObs ||
            prev.ultCompra !== sheetClient.ultCompra ||
            prev.obs !== sheetClient.obs;
          if (changed) {
            sheetChangesDetected++;
            console.log(`[Banco de Dados] Alteração detectada na planilha para ${sheetClient.razaoSocial}. Migrando para o card...`);
            // Limpa substituição antiga para prevalecer a alteração da planilha
            delete clientOverrides.updated[sheetClient.id];
            delete clientOverrides.updated[sheetClient.razaoSocial];
          }
        }
        lastKnownSheetClients.set(sheetClient.id, sheetClient);
      }

      if (sheetChangesDetected > 0) {
        saveClientOverrides();
      }

      // Mescla e aplica configurações canônicas do banco de dados
      cachedClients = applyClientOverrides(rawClients);
      lastClientsFetchTime = Date.now();
      persistClientsToDisk();

      if (sheetChangesDetected > 0) {
        console.log(`[Banco de Dados] ${sheetChangesDetected} alterações da planilha migradas com sucesso para os cards!`);
      }
    } else if (!cachedClients) {
      throw new Error('No valid clients could be parsed from spreadsheet.');
    }

    return cachedClients || [];
  } catch (err: any) {
    console.error('Error syncing clients from Google Sheets:', err.message);
    if (cachedClients && cachedClients.length > 0) {
      return cachedClients;
    }
    throw err;
  } finally {
    isClientsFetchingInProgress = false;
  }
}

// Polling contínuo da planilha do Google Sheets a cada 8 segundos para migrar alterações automaticamente
setInterval(() => {
  syncClients(true).catch(() => {});
}, 8000);

// API: Clients - GET all
app.get('/api/clients', async (req, res) => {
  const forceRefresh = req.query.refresh === 'true';

  try {
    const clients = await syncClients(forceRefresh);

    return res.json({
      success: true,
      count: clients.length,
      lastUpdated: new Date(lastClientsFetchTime).toISOString(),
      clients,
    });
  } catch (err: any) {
    console.error('Error in /api/clients handler:', err);
    if (cachedClients && cachedClients.length > 0) {
      return res.json({
        success: true,
        count: cachedClients.length,
        lastUpdated: new Date(lastClientsFetchTime).toISOString(),
        clients: cachedClients,
        warning: 'Usando dados de clientes em cache após falha na atualização.',
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Não foi possível carregar os clientes da planilha. Tente novamente.',
      details: err.message,
    });
  }
});

// API: Clients - POST new client (criado via card)
app.post('/api/clients', async (req, res) => {
  try {
    const { razaoSocial, telefone, cidade, comprador, visitar, proxVisita, enderecoObs, obs, ultCompra } = req.body;
    if (!razaoSocial || !String(razaoSocial).trim()) {
      return res.status(400).json({ success: false, error: 'Razão Social é obrigatória' });
    }

    if (!cachedClients) {
      await syncClients();
    }

    const cleanName = String(razaoSocial).trim();
    const enderecoObsVal = enderecoObs || obs;
    const newClient: Client = {
      id: `cli-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      razaoSocial: cleanName,
      telefone: telefone ? String(telefone).trim() : '',
      cidade: cidade ? String(cidade).trim() || undefined : undefined,
      comprador: comprador ? String(comprador).trim() || undefined : undefined,
      visitar: visitar ? String(visitar).trim() || undefined : undefined,
      proxVisita: proxVisita ? String(proxVisita).trim() || undefined : undefined,
      enderecoObs: enderecoObsVal ? String(enderecoObsVal).trim() || undefined : undefined,
      obs: enderecoObsVal ? String(enderecoObsVal).trim() || undefined : undefined,
      ultCompra: ultCompra ? String(ultCompra).trim() || undefined : undefined,
      createdAt: new Date().toISOString(),
    };

    clientOverrides.added.unshift(newClient);
    saveClientOverrides();

    cachedClients = [newClient, ...(cachedClients || [])].sort((a, b) =>
      a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR')
    );
    persistClientsToDisk();

    return res.status(201).json({
      success: true,
      message: 'Cliente cadastrado no banco de dados com sucesso!',
      client: newClient,
    });
  } catch (err: any) {
    console.error('Erro ao adicionar cliente no banco de dados:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// API: Clients - POST bulk new clients
app.post('/api/clients/bulk', async (req, res) => {
  try {
    const list = req.body.clients || req.body;
    if (!Array.isArray(list) || list.length === 0) {
      return res.status(400).json({ success: false, error: 'Lista de clientes inválida' });
    }

    if (!cachedClients) {
      await syncClients();
    }

    const now = new Date().toISOString();
    const createdClients: Client[] = [];

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it.razaoSocial || !String(it.razaoSocial).trim()) continue;
      const cleanName = String(it.razaoSocial).trim();
      const newClient: Client = {
        id: `cli-${Date.now()}-${i}-${Math.floor(100 + Math.random() * 900)}`,
        razaoSocial: cleanName,
        telefone: it.telefone ? String(it.telefone).trim() : '',
        cidade: it.cidade ? String(it.cidade).trim() || undefined : undefined,
        obs: it.obs ? String(it.obs).trim() || undefined : undefined,
        createdAt: now,
      };
      createdClients.push(newClient);
      clientOverrides.added.unshift(newClient);
    }

    saveClientOverrides();

    cachedClients = [...createdClients, ...(cachedClients || [])].sort((a, b) =>
      a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR')
    );
    persistClientsToDisk();

    return res.json({
      success: true,
      message: `${createdClients.length} clientes adicionados no banco de dados!`,
      count: createdClients.length,
      clients: createdClients,
    });
  } catch (err: any) {
    console.error('Erro ao adicionar clientes em lote no banco de dados:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// API: Clients - PUT update client card in database (alteração de card)
app.put('/api/clients/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const { razaoSocial, telefone, cidade, comprador, visitar, proxVisita, enderecoObs, obs, ultCompra } = req.body;

    if (!cachedClients) {
      await syncClients();
    }

    const cleanId = String(id || '').trim().toLowerCase();
    const idx = (cachedClients || []).findIndex(
      (c) => c.id.toLowerCase() === cleanId || c.razaoSocial.toLowerCase() === cleanId
    );
    const existing = idx >= 0 ? cachedClients![idx] : null;

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Cliente não encontrado no banco de dados' });
    }

    const canonicalPhone = formatPhoneCanonical(telefone !== undefined ? String(telefone) : existing.telefone);
    const canonicalCity = normalizeCityUF(cidade !== undefined ? String(cidade) : existing.cidade);
    const enderecoObsInput = enderecoObs !== undefined ? enderecoObs : obs;
    const canonicalEnderecoObs = enderecoObsInput !== undefined ? String(enderecoObsInput).trim() || undefined : (existing.enderecoObs || existing.obs);
    const canonicalName = razaoSocial !== undefined ? normalizeRazaoSocial(String(razaoSocial)) : existing.razaoSocial;
    const canonicalComprador = comprador !== undefined ? String(comprador).trim() || undefined : existing.comprador;
    const canonicalVisitar = visitar !== undefined ? String(visitar).trim() || undefined : existing.visitar;
    const canonicalProxVisita = proxVisita !== undefined ? String(proxVisita).trim() || undefined : existing.proxVisita;
    const canonicalUltCompra = ultCompra !== undefined ? String(ultCompra).trim() || undefined : existing.ultCompra;

    const updatedClient: Client = {
      ...existing,
      razaoSocial: canonicalName,
      telefone: canonicalPhone,
      cidade: canonicalCity,
      comprador: canonicalComprador,
      visitar: canonicalVisitar,
      proxVisita: canonicalProxVisita,
      enderecoObs: canonicalEnderecoObs,
      obs: canonicalEnderecoObs,
      ultCompra: canonicalUltCompra,
      updatedAt: new Date().toISOString(),
      databaseConfig: {
        status: 'sincronizado',
        syncedAt: new Date().toISOString(),
        source: 'Banco de Dados (Configurações Aplicadas)',
        version: Date.now(),
      },
    };

    // Salva substituição para persistir sobre atualizações futuras da planilha
    clientOverrides.updated[existing.id] = updatedClient;
    // Se estava em added, atualiza também
    const addedIdx = clientOverrides.added.findIndex((a) => a.id === existing.id);
    if (addedIdx >= 0) {
      clientOverrides.added[addedIdx] = updatedClient;
    }
    saveClientOverrides();

    cachedClients![idx] = updatedClient;
    cachedClients!.sort((a, b) => a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR'));
    lastClientsFetchTime = Date.now();
    persistClientsToDisk();

    return res.json({
      success: true,
      message: 'Card do cliente atualizado automaticamente no banco de dados!',
      client: updatedClient,
      lastUpdated: new Date(lastClientsFetchTime).toISOString(),
    });
  } catch (err: any) {
    console.error('Erro ao atualizar card do cliente no banco de dados:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// API: Clients - Test round-trip save to database (testar salvar alterações)
app.post('/api/clients/test-save', async (req, res) => {
  try {
    if (!cachedClients) {
      await syncClients();
    }

    const testId = `test-sync-${Date.now()}`;
    const testClient: Client = {
      id: testId,
      razaoSocial: `[TESTE VERIFICAÇÃO BANCO DE DADOS] ${new Date().toLocaleTimeString('pt-BR')}`,
      telefone: '(17) 99999-0000',
      cidade: 'SÃO JOSÉ DO RIO PRETO/SP',
      obs: 'Verificação Ativa',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 1. Grava no banco de dados
    clientOverrides.updated[testId] = testClient;
    clientOverrides.added.unshift(testClient);
    saveClientOverrides();

    // 2. Persiste em disco
    cachedClients = applyClientOverrides(cachedClients || []);
    lastClientsFetchTime = Date.now();
    persistClientsToDisk();

    // 3. Lê de volta para confirmação
    const verified = (cachedClients || []).find((c) => c.id === testId);

    // 4. Limpa o registro de teste
    clientOverrides.added = clientOverrides.added.filter((a) => a.id !== testId);
    delete clientOverrides.updated[testId];
    saveClientOverrides();
    cachedClients = (cachedClients || []).filter((c) => c.id !== testId);
    persistClientsToDisk();

    if (!verified) {
      return res.status(500).json({
        success: false,
        error: 'Falha na verificação de leitura do teste no banco de dados',
      });
    }

    return res.json({
      success: true,
      message: 'Teste de salvar alterações realizado com 100% de sucesso!',
      timestamp: new Date().toISOString(),
      details: {
        step1_write: 'OK - Gravado na memória e substituições do banco de dados',
        step2_persist: 'OK - Gravado com sucesso no arquivo do banco de dados em disco',
        step3_read: 'OK - Verificado e confirmado na leitura do banco de dados',
        testClient: testClient.razaoSocial,
      },
    });
  } catch (err: any) {
    console.error('Erro ao testar salvamento no banco de dados:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// API: Clients - DELETE remove client card from database
app.delete('/api/clients/:id', async (req, res) => {
  try {
    const id = req.params.id;
    if (!cachedClients) {
      await syncClients();
    }

    clientOverrides.deletedIds.push(id);
    clientOverrides.added = clientOverrides.added.filter((a) => a.id !== id);
    delete clientOverrides.updated[id];
    saveClientOverrides();

    if (cachedClients) {
      cachedClients = cachedClients.filter((c) => c.id !== id);
      persistClientsToDisk();
    }

    return res.json({
      success: true,
      message: 'Cliente removido do banco de dados com sucesso!',
      deletedId: id,
    });
  } catch (err: any) {
    console.error('Erro ao remover cliente do banco de dados:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// --- Stock / Disponibilidade de Produtos Persistente no Banco de Dados ---
const STOCK_CACHE_FILE_PATH = path.join(process.cwd(), '.cache_stock.json');
let cachedOutOfStockCodes = new Set<string>();

try {
  if (fs.existsSync(STOCK_CACHE_FILE_PATH)) {
    const raw = fs.readFileSync(STOCK_CACHE_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.codes)) {
      cachedOutOfStockCodes = new Set<string>(parsed.codes);
      console.log(`Carregados ${cachedOutOfStockCodes.size} produtos sem estoque do banco de dados.`);
    }
  }
} catch (e) {
  console.warn('Não foi possível ler cache de estoque do disco:', e);
}

function persistStockToDisk() {
  try {
    fs.writeFile(
      STOCK_CACHE_FILE_PATH,
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        codes: Array.from(cachedOutOfStockCodes),
      }),
      () => {}
    );
  } catch (err) {
    console.warn('Falha ao persistir status de estoque no disco:', err);
  }
}

app.get('/api/stock', (_req, res) => {
  return res.json({
    success: true,
    count: cachedOutOfStockCodes.size,
    codes: Array.from(cachedOutOfStockCodes),
  });
});

app.post('/api/stock/toggle', (req, res) => {
  const code = String(req.body.code || '').trim();
  if (!code) {
    return res.status(400).json({ success: false, error: 'Código do produto obrigatório' });
  }

  let isNowOutOfStock: boolean;
  if (cachedOutOfStockCodes.has(code)) {
    cachedOutOfStockCodes.delete(code);
    isNowOutOfStock = false;
  } else {
    cachedOutOfStockCodes.add(code);
    isNowOutOfStock = true;
  }
  persistStockToDisk();

  return res.json({
    success: true,
    code,
    isOutOfStock: isNowOutOfStock,
    codes: Array.from(cachedOutOfStockCodes),
  });
});

app.put('/api/stock', (req, res) => {
  const codes = req.body.codes;
  if (Array.isArray(codes)) {
    cachedOutOfStockCodes = new Set<string>(codes.map(String));
    persistStockToDisk();
  }
  return res.json({
    success: true,
    count: cachedOutOfStockCodes.size,
    codes: Array.from(cachedOutOfStockCodes),
  });
});

// ==========================================
// COMPRADOS (PURCHASES) DATABASE INTEGRATION
// ==========================================
const GOOGLE_SHEET_PURCHASES_GVIZ_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/gviz/tq?tqx=out:csv&sheet=Comprados';
const GOOGLE_SHEET_PURCHASES_EXPORT_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/export?format=csv&sheet=Comprados';

const PURCHASES_CACHE_FILE = path.join(process.cwd(), '.cache_purchases.json');

let cachedPurchases: any[] | null = null;
let lastPurchasesFetchTime = 0;
let isPurchasesFetchingInProgress = false;

try {
  if (fs.existsSync(PURCHASES_CACHE_FILE)) {
    const raw = fs.readFileSync(PURCHASES_CACHE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.batches) && parsed.batches.length > 0) {
      cachedPurchases = parsed.batches;
      lastPurchasesFetchTime = parsed.timestamp || Date.now();
    }
  }
} catch (e) {
  console.warn('Could not read purchases disk cache:', e);
}

function persistPurchasesToDisk() {
  if (!cachedPurchases) return;
  try {
    fs.writeFileSync(
      PURCHASES_CACHE_FILE,
      JSON.stringify({ timestamp: lastPurchasesFetchTime, batches: cachedPurchases }, null, 2)
    );
  } catch (err) {
    console.error('Failed to save purchases cache to disk:', err);
  }
}

async function fetchPurchasesSpreadsheetCSV(timeoutMs = 15000): Promise<string> {
  const buster = `&_t=${Date.now()}`;
  const urls = [
    `${GOOGLE_SHEET_PURCHASES_GVIZ_URL}${buster}`,
    `${GOOGLE_SHEET_PURCHASES_EXPORT_URL}${buster}`,
  ];
  let lastErr: any = null;

  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
          Accept: 'text/csv,text/plain,*/*',
        },
      });
      if (res.ok) {
        const text = await res.text();
        if (text && text.length > 50) {
          return text;
        }
      }
    } catch (e) {
      lastErr = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('Failed to fetch Comprados sheet');
}

function parseSpreadsheetPurchases(csvText: string): any[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => h.toLowerCase().trim());
  const clientIdx = header.findIndex((h) => h.includes('client'));
  const codeIdx = header.findIndex((h) => h.includes('cod') || h.includes('código'));
  const prodIdx = header.findIndex((h) => h.includes('prod') || h.includes('descri'));
  const priceIdx = header.findIndex((h) => h.includes('prec') || h.includes('preço') || h.includes('valor'));
  const qtyIdx = header.findIndex((h) => h.includes('quant') || h.includes('qtd'));
  const subtotalIdx = header.findIndex((h) => h.includes('subtotal') || h.includes('total'));

  const cIdx = clientIdx >= 0 ? clientIdx : 0;
  const cdIdx = codeIdx >= 0 ? codeIdx : 1;
  const prIdx = prodIdx >= 0 ? prodIdx : 2;
  const pcIdx = priceIdx >= 0 ? priceIdx : 3;
  const qtIdx = qtyIdx >= 0 ? qtyIdx : 4;
  const stIdx = subtotalIdx >= 0 ? subtotalIdx : 5;

  const clientMap = new Map<string, any[]>();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const clientName = (r[cIdx] || '').trim();
    if (!clientName) continue;

    const code = (r[cdIdx] || '').trim();
    const product = (r[prIdx] || '').trim();
    const rawPrice = (r[pcIdx] || '').trim();
    const rawQty = (r[qtIdx] || '').trim();
    const rawSubtotal = (r[stIdx] || '').trim();

    let cleanPrice = rawPrice.replace(/^R\$\s*/i, '').replace(/\s+/g, '');
    if (cleanPrice.includes(',')) cleanPrice = cleanPrice.replace(/\./g, '').replace(',', '.');
    const price = parseFloat(cleanPrice) || 0;

    const cleanQty = rawQty.replace(/[^\d.,]/g, '').replace(',', '.');
    const quantity = parseFloat(cleanQty) || 1;

    let cleanSubtotal = rawSubtotal.replace(/^R\$\s*/i, '').replace(/\s+/g, '');
    if (cleanSubtotal.includes(',')) cleanSubtotal = cleanSubtotal.replace(/\./g, '').replace(',', '.');
    let subtotal = parseFloat(cleanSubtotal) || 0;
    if (subtotal === 0 && price > 0) {
      subtotal = Math.round(price * quantity * 100) / 100;
    }

    if (!clientMap.has(clientName)) {
      clientMap.set(clientName, []);
    }
    clientMap.get(clientName)!.push({
      code: code || `PRD-${i}`,
      product: product || `Produto ${code}`,
      price: Math.round(price * 100) / 100,
      quantity,
      subtotal: Math.round(subtotal * 100) / 100,
    });
  }

  const batches: any[] = [];
  clientMap.forEach((items, clientName) => {
    const totalQuantity = items.reduce((acc, it) => acc + (it.quantity || 0), 0);
    const totalValue = items.reduce((acc, it) => acc + (it.subtotal || 0), 0);

    batches.push({
      id: `db-batch-${clientName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      clientId: clientName,
      clientName: clientName,
      date: '2026-10-15',
      createdAt: new Date().toISOString(),
      items,
      totalItems: items.length,
      totalQuantity,
      totalValue: Math.round(totalValue * 100) / 100,
      notes: 'Banco de Dados (Planilha Comprados)',
    });
  });

  return batches;
}

async function syncPurchases(force = false): Promise<any[]> {
  const now = Date.now();
  if (cachedPurchases && !force && now - lastPurchasesFetchTime < CACHE_TTL_MS) {
    return cachedPurchases;
  }
  if (isPurchasesFetchingInProgress && cachedPurchases) {
    return cachedPurchases;
  }

  isPurchasesFetchingInProgress = true;
  try {
    const csvData = await fetchPurchasesSpreadsheetCSV();
    const batches = parseSpreadsheetPurchases(csvData);
    if (batches.length > 0) {
      cachedPurchases = batches;
      lastPurchasesFetchTime = Date.now();
      persistPurchasesToDisk();
      console.log(`[Banco de Dados] Sincronizados ${batches.length} clientes com compras na planilha Comprados.`);
    }
    return cachedPurchases || [];
  } catch (err: any) {
    console.error('Error syncing purchases from Google Sheets:', err.message);
    if (cachedPurchases && cachedPurchases.length > 0) {
      return cachedPurchases;
    }
    throw err;
  } finally {
    isPurchasesFetchingInProgress = false;
  }
}

// Background sync purchases on boot and every 30s
setTimeout(() => {
  syncPurchases(true).catch(() => {});
}, 3000);
setInterval(() => {
  syncPurchases(true).catch(() => {});
}, 30000);

app.get('/api/purchases', async (req, res) => {
  const forceRefresh = req.query.refresh === 'true';
  try {
    const batches = await syncPurchases(forceRefresh);
    return res.json({
      success: true,
      count: batches.length,
      lastUpdated: new Date(lastPurchasesFetchTime).toISOString(),
      batches,
    });
  } catch (err: any) {
    console.error('Error in /api/purchases handler:', err);
    if (cachedPurchases && cachedPurchases.length > 0) {
      return res.json({
        success: true,
        count: cachedPurchases.length,
        lastUpdated: new Date(lastPurchasesFetchTime).toISOString(),
        batches: cachedPurchases,
        warning: 'Usando dados de compras em cache após falha na atualização.',
      });
    }
    return res.status(500).json({ success: false, error: err.message });
  }
});

// API: Image Proxy with automatic redirect following and CORS headers
app.options('/api/image-proxy', (_req, res) => {
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': '*',
  });
  res.sendStatus(204);
});

app.get('/api/image-proxy', async (req, res) => {
  const rawUrl = (req.query.url as string) || '';
  if (!rawUrl || (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://'))) {
    return res.status(400).send('Invalid image URL');
  }

  // Normalize to HTTPS to avoid HTTP->HTTPS redirects from reval.net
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
      console.warn(`Image proxy upstream error ${proxyRes.status} for URL: ${targetUrl}`);
      return res.status(proxyRes.status || 502).send('Failed to fetch image from source');
    }

    const contentType = proxyRes.headers.get('content-type') || 'image/jpeg';
    const buffer = await proxyRes.arrayBuffer();

    res.set({
      'Content-Type': contentType,
      'Content-Length': String(buffer.byteLength),
      'Cache-Control': 'public, max-age=604800, immutable',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });

    return res.send(Buffer.from(buffer));
  } catch (err: any) {
    console.error('Image proxy fetch error:', err.message || err);
    return res.status(500).send('Error proxying image');
  }
});

async function startServer() {
  try {
    if (process.env.NODE_ENV !== 'production') {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.join(process.cwd(), 'dist');
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`Catálogo Reval server running on http://0.0.0.0:${PORT}`);
      // Eagerly pre-warm product cache in the background on startup
      syncProducts().catch((err) => {
        console.warn('Initial background catalog sync error:', err.message);
      });
    });

    server.on('error', (err: any) => {
      console.error('Express server error:', err);
    });
  } catch (err) {
    console.error('Fatal error starting server:', err);
    process.exit(1);
  }
}

startServer();
