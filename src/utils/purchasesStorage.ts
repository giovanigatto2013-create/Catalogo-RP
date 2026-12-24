import { ClientPurchaseBatch, PurchasedItem, Client } from '../types';
import { parseCSV, normalizeText } from './parser';

const PURCHASES_STORAGE_KEY = 'catalogo_reval_client_purchases_v1';
const PURCHASES_SYNC_TIME_KEY = 'catalogo_reval_purchases_sync_time';

export const GOOGLE_SHEET_PURCHASES_GVIZ_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/gviz/tq?tqx=out:csv&sheet=Comprados';

export const GOOGLE_SHEET_PURCHASES_EXPORT_URL =
  'https://docs.google.com/spreadsheets/d/1iUQHt8WCpXhWK3e4Rbol-Ug-BjE41HVTXaXXEaxfDdE/export?format=csv&sheet=Comprados';

/**
 * Loads all client purchase batches from localStorage
 */
export function loadAllPurchases(): ClientPurchaseBatch[] {
  try {
    const raw = localStorage.getItem(PURCHASES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Erro ao carregar compras de clientes:', err);
    return [];
  }
}

/**
 * Saves all client purchase batches to localStorage
 */
export function saveAllPurchases(batches: ClientPurchaseBatch[]): void {
  try {
    localStorage.setItem(PURCHASES_STORAGE_KEY, JSON.stringify(batches));
  } catch (err) {
    console.error('Erro ao salvar compras de clientes:', err);
  }
}

/**
 * Gets last sync time for purchases from database
 */
export function getLastPurchasesSyncTime(): string | null {
  try {
    return localStorage.getItem(PURCHASES_SYNC_TIME_KEY);
  } catch {
    return null;
  }
}

/**
 * Sets last sync time for purchases from database
 */
export function setLastPurchasesSyncTime(iso: string): void {
  try {
    localStorage.setItem(PURCHASES_SYNC_TIME_KEY, iso);
  } catch {}
}

/**
 * Parses raw CSV from Google Sheet "Comprados" with columns:
 * Cliente | Código | Produto | Preço | Quant | Subtotal
 */
export function processCSVToPurchases(csvText: string, clients?: Client[]): ClientPurchaseBatch[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => normalizeStr(h));
  const clientIdx = header.findIndex((h) => h.includes('client'));
  const codeIdx = header.findIndex((h) => h.includes('cod') || h.includes('codigo'));
  const prodIdx = header.findIndex((h) => h.includes('prod') || h.includes('descri'));
  const priceIdx = header.findIndex((h) => h.includes('prec') || h.includes('preco') || h.includes('valor'));
  const qtyIdx = header.findIndex((h) => h.includes('quant') || h.includes('qtd'));
  const subtotalIdx = header.findIndex((h) => h.includes('subtotal') || h.includes('total'));

  const cIdx = clientIdx >= 0 ? clientIdx : 0;
  const cdIdx = codeIdx >= 0 ? codeIdx : 1;
  const prIdx = prodIdx >= 0 ? prodIdx : 2;
  const pcIdx = priceIdx >= 0 ? priceIdx : 3;
  const qtIdx = qtyIdx >= 0 ? qtyIdx : 4;
  const stIdx = subtotalIdx >= 0 ? subtotalIdx : 5;

  const clientMap = new Map<string, PurchasedItem[]>();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const clientName = (r[cIdx] || '').trim();
    if (!clientName) continue;

    const code = (r[cdIdx] || '').trim();
    const product = (r[prIdx] || '').trim();
    const rawPrice = (r[pcIdx] || '').trim();
    const rawQty = (r[qtIdx] || '').trim();
    const rawSubtotal = (r[stIdx] || '').trim();

    const price = parseBRLNumber(rawPrice);
    const quantity = parseQuantityNumber(rawQty);
    let subtotal = parseBRLNumber(rawSubtotal);
    if (subtotal === 0 && price > 0) {
      subtotal = Math.round(price * quantity * 100) / 100;
    }

    if (!clientMap.has(clientName)) {
      clientMap.set(clientName, []);
    }
    clientMap.get(clientName)!.push({
      code: code || `PRD-${i}`,
      product: product || `Produto ${code}`,
      price,
      quantity,
      subtotal,
    });
  }

  const batches: ClientPurchaseBatch[] = [];

  clientMap.forEach((items, clientName) => {
    // Attempt to match with client in clients list
    let matchedClient: Client | undefined;
    if (clients && clients.length > 0) {
      const normTarget = normalizeStr(clientName);
      const prefix = clientName.split(/[-\s]/)[0]?.trim();

      matchedClient = clients.find((c) => {
        if (c.razaoSocial === clientName) return true;
        if (normalizeStr(c.razaoSocial) === normTarget) return true;
        if (prefix && prefix.length >= 4 && c.razaoSocial.includes(prefix)) return true;
        return false;
      });
    }

    const totalQuantity = items.reduce((acc, it) => acc + (it.quantity || 0), 0);
    const totalValue = items.reduce((acc, it) => acc + (it.subtotal || 0), 0);

    // Format purchase date: prefer client's ultCompra if available, otherwise fixed standard date
    let purchaseDate = '2026-10-15';
    if (matchedClient?.ultCompra) {
      const parts = matchedClient.ultCompra.split('/');
      if (parts.length === 3) {
        purchaseDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      }
    }

    batches.push({
      id: `db-batch-${normalizeStr(clientName).replace(/[^a-z0-9]/g, '-')}`,
      clientId: matchedClient ? matchedClient.id : clientName,
      clientName: matchedClient ? matchedClient.razaoSocial : clientName,
      date: purchaseDate,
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

/**
 * Sincroniza os produtos comprados do Banco de Dados (Planilha Comprados)
 */
export async function syncPurchasesFromDatabase(
  clients?: Client[],
  isManual = false
): Promise<{ batches: ClientPurchaseBatch[]; lastUpdated: Date; source: string }> {
  let dbBatches: ClientPurchaseBatch[] = [];
  let source = 'api';

  // 1. Tier 1: Try /api/purchases endpoint
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    const apiRes = await fetch(`/api/purchases${isManual ? '?refresh=true' : ''}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    const contentType = apiRes.headers.get('content-type') || '';
    if (apiRes.ok && contentType.includes('application/json')) {
      const data = await apiRes.json();
      if (Array.isArray(data.batches) && data.batches.length > 0) {
        dbBatches = data.batches;
        source = 'api';
      }
    }
  } catch (err: any) {
    console.warn('API /api/purchases indisponível, tentando download direto do Google Sheets:', err.message);
  }

  // 2. Tier 2: Direct Google Sheets GVIZ CSV fallback if API failed
  if (dbBatches.length === 0) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);

      const gvizRes = await fetch(
        `${GOOGLE_SHEET_PURCHASES_GVIZ_URL}&_cb=${isManual ? Date.now() : Math.floor(Date.now() / 60000)}`,
        {
          signal: controller.signal,
          headers: { Accept: 'text/csv,text/plain,*/*' },
        }
      );
      clearTimeout(timer);

      if (gvizRes.ok) {
        const csvText = await gvizRes.text();
        if (csvText && csvText.length > 50) {
          dbBatches = processCSVToPurchases(csvText, clients);
          source = 'gviz_sheet';
        }
      }
    } catch (err: any) {
      console.warn('Google Sheets GVIZ fetch failed for Comprados, trying direct export:', err.message);
    }
  }

  // 3. Tier 3: Direct Export CSV fallback
  if (dbBatches.length === 0) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);

      const exportRes = await fetch(
        `${GOOGLE_SHEET_PURCHASES_EXPORT_URL}&_cb=${isManual ? Date.now() : Math.floor(Date.now() / 60000)}`,
        {
          signal: controller.signal,
          headers: { Accept: 'text/csv,text/plain,*/*' },
        }
      );
      clearTimeout(timer);

      if (exportRes.ok) {
        const csvText = await exportRes.text();
        if (csvText && csvText.length > 50) {
          dbBatches = processCSVToPurchases(csvText, clients);
          source = 'direct_sheet';
        }
      }
    } catch (err: any) {
      console.warn('Direct export failed for Comprados:', err.message);
    }
  }

  // If clients are provided, match client IDs for all database batches
  if (clients && clients.length > 0 && dbBatches.length > 0) {
    dbBatches = dbBatches.map((batch) => {
      const normTarget = normalizeStr(batch.clientName);
      const prefix = batch.clientName ? batch.clientName.split(/[-\s]/)[0]?.trim() : '';

      const matched = clients.find((c) => {
        if (c.id === batch.clientId) return true;
        if (c.razaoSocial === batch.clientName) return true;
        if (normalizeStr(c.razaoSocial) === normTarget) return true;
        if (prefix && prefix.length >= 4 && c.razaoSocial.includes(prefix)) return true;
        return false;
      });

      if (matched) {
        return {
          ...batch,
          clientId: matched.id,
          clientName: matched.razaoSocial,
        };
      }
      return batch;
    });
  }

  // Merge with existing user-created local batches (id starting with "batch-")
  const current = loadAllPurchases();
  const userBatches = current.filter((b) => b.id.startsWith('batch-'));

  const merged = [...dbBatches, ...userBatches];
  saveAllPurchases(merged);
  setLastPurchasesSyncTime(new Date().toISOString());

  return {
    batches: merged,
    lastUpdated: new Date(),
    source,
  };
}

/**
 * Normalizes text for reliable comparison
 */
function normalizeStr(val?: string): string {
  if (!val) return '';
  return val
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Retrieves all purchase batches for a specific client (matched by ID, normalized name, or code prefix)
 */
export function getClientPurchases(clientId: string, clientName?: string): ClientPurchaseBatch[] {
  const all = loadAllPurchases();
  const normName = normalizeStr(clientName);
  const clientPrefix = clientName ? clientName.split(/[-\s]/)[0]?.trim() : '';

  return all
    .filter((batch) => {
      if (batch.clientId && batch.clientId === clientId) return true;
      if (clientName && batch.clientId === clientName) return true;
      if (normName && normalizeStr(batch.clientName) === normName) return true;

      // Match by client code prefix (e.g. "063111" or "050672")
      const batchPrefix = batch.clientName ? batch.clientName.split(/[-\s]/)[0]?.trim() : '';
      if (
        clientPrefix &&
        clientPrefix.length >= 4 &&
        (batch.clientName?.includes(clientPrefix) || batch.clientId?.includes(clientPrefix))
      ) {
        return true;
      }
      if (
        batchPrefix &&
        batchPrefix.length >= 4 &&
        (clientName?.includes(batchPrefix) || clientId?.includes(batchPrefix))
      ) {
        return true;
      }

      return false;
    })
    .sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime());
}

/**
 * Aggregates summary of purchases per client ID and client Name
 */
export function getPurchaseCountsByClient(): Record<
  string,
  { batchesCount: number; totalItems: number; totalQuantity: number; totalValue: number; lastDate?: string }
> {
  const all = loadAllPurchases();
  const summary: Record<
    string,
    { batchesCount: number; totalItems: number; totalQuantity: number; totalValue: number; lastDate?: string }
  > = {};

  all.forEach((batch) => {
    const keys = [batch.clientId, normalizeStr(batch.clientName)];
    const prefix = batch.clientName ? batch.clientName.split(/[-\s]/)[0]?.trim() : '';
    if (prefix && prefix.length >= 4) {
      keys.push(prefix);
    }

    keys.forEach((key) => {
      if (!key) return;

      if (!summary[key]) {
        summary[key] = {
          batchesCount: 0,
          totalItems: 0,
          totalQuantity: 0,
          totalValue: 0,
          lastDate: batch.date,
        };
      }

      summary[key].batchesCount += 1;
      summary[key].totalItems += batch.items?.length || 0;
      summary[key].totalQuantity += batch.totalQuantity || 0;
      summary[key].totalValue += batch.totalValue || 0;

      if (batch.date && (!summary[key].lastDate || batch.date > summary[key].lastDate!)) {
        summary[key].lastDate = batch.date;
      }
    });
  });

  return summary;
}

/**
 * Saves a new purchase batch for a client
 */
export function saveClientPurchaseBatch(params: {
  clientId: string;
  clientName: string;
  date?: string;
  items: PurchasedItem[];
  notes?: string;
}): ClientPurchaseBatch {
  const all = loadAllPurchases();

  const totalQuantity = params.items.reduce((acc, curr) => acc + (curr.quantity || 0), 0);
  const totalValue = params.items.reduce((acc, curr) => acc + (curr.subtotal || curr.price * curr.quantity || 0), 0);

  const newBatch: ClientPurchaseBatch = {
    id: `batch-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    clientId: params.clientId,
    clientName: params.clientName,
    date: params.date || new Date().toISOString().split('T')[0],
    createdAt: new Date().toISOString(),
    items: params.items,
    totalItems: params.items.length,
    totalQuantity,
    totalValue: Math.round(totalValue * 100) / 100,
    notes: params.notes,
  };

  const updated = [newBatch, ...all];
  saveAllPurchases(updated);
  return newBatch;
}

/**
 * Deletes a specific purchase batch by ID
 */
export function deletePurchaseBatch(batchId: string): void {
  const all = loadAllPurchases();
  const updated = all.filter((b) => b.id !== batchId);
  saveAllPurchases(updated);
}

/**
 * Deletes all purchase batches for a client
 */
export function clearClientPurchases(clientId: string, clientName?: string): void {
  const all = loadAllPurchases();
  const normName = normalizeStr(clientName);
  const updated = all.filter((b) => {
    if (b.clientId === clientId) return false;
    if (normName && normalizeStr(b.clientName) === normName) return false;
    return true;
  });
  saveAllPurchases(updated);
}

/**
 * Parses numeric price from Brazilian format (e.g. "R$ 1.234,56", "12,50", "12.50")
 */
export function parseBRLNumber(raw: string): number {
  if (!raw) return 0;
  let clean = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (!clean) return 0;

  // If contains comma as decimal separator: e.g. "1.234,56" or "12,50"
  if (clean.includes(',')) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  }

  const num = parseFloat(clean);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

/**
 * Parses quantity from string (handles e.g. "10", "10,0", "5 cx", etc.)
 */
export function parseQuantityNumber(raw: string): number {
  if (!raw) return 1;
  const clean = raw.trim().replace(/[^\d.,]/g, '');
  if (!clean) return 1;

  let formatted = clean;
  if (formatted.includes(',')) {
    formatted = formatted.replace(/\./g, '').replace(',', '.');
  }

  const num = parseFloat(formatted);
  return isNaN(num) || num <= 0 ? 1 : Math.round(num * 100) / 100;
}

/**
 * Smart parser for pasted spreadsheet columns.
 * Specifically handles the user's columns:
 * Foto | Código | Produto | Cód. Bar. | Cód. Bar. Mas. | Ref. | Emb. | Preço | Quant. | ST | Subtotal
 *
 * Considering only: Código, Produto, Preço and Quant.
 */
export function parsePurchasedColumns(text: string): {
  items: PurchasedItem[];
  headerDetected: boolean;
  ignoredRowCount: number;
} {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) {
    return { items: [], headerDetected: false, ignoredRowCount: 0 };
  }

  let codeIdx = 1;
  let prodIdx = 2;
  let priceIdx = 7;
  let qtyIdx = 8;
  let headerDetected = false;
  let startIndex = 0;

  // Check if first row is a header row
  const firstLine = lines[0];
  const firstParts = firstLine.split(/\t/).map((p) => p.trim());
  const lowerFirst = firstParts.map((p) => normalizeStr(p));

  const hasCodeHeader = lowerFirst.some((h) => h.includes('cod') || h.includes('codigo'));
  const hasProdHeader = lowerFirst.some((h) => h.includes('prod') || h.includes('descri'));
  const hasPriceHeader = lowerFirst.some((h) => h.includes('preco') || h.includes('valor') || h.includes('unit'));
  const hasQtyHeader = lowerFirst.some((h) => h.includes('quant') || h.includes('qtd'));

  if (hasCodeHeader || hasProdHeader || hasPriceHeader || hasQtyHeader) {
    headerDetected = true;
    startIndex = 1;

    // Detect exact indices from header row
    const foundCode = lowerFirst.findIndex((h) => h.includes('cod') || h.includes('codigo'));
    const foundProd = lowerFirst.findIndex((h) => h.includes('prod') || h.includes('descri'));
    const foundPrice = lowerFirst.findIndex((h) => h.includes('preco') || h.includes('valor') || h.includes('unit'));
    const foundQty = lowerFirst.findIndex((h) => h.includes('quant') || h.includes('qtd'));

    if (foundCode !== -1) codeIdx = foundCode;
    if (foundProd !== -1) prodIdx = foundProd;
    if (foundPrice !== -1) priceIdx = foundPrice;
    if (foundQty !== -1) qtyIdx = foundQty;
  } else {
    // If no header, check column count on first data row
    const sampleParts = firstLine.includes('\t')
      ? firstLine.split('\t')
      : firstLine.includes(';')
      ? firstLine.split(';')
      : firstLine.split(/\s{2,}/);

    if (sampleParts.length >= 8) {
      // Standard requested layout:
      // 0: Foto, 1: Código, 2: Produto, 3: Cód. Bar., 4: Cód. Bar. Mas., 5: Ref., 6: Emb., 7: Preço, 8: Quant.
      codeIdx = 1;
      prodIdx = 2;
      priceIdx = 7;
      qtyIdx = 8;
    } else if (sampleParts.length === 4) {
      // Directly: Código | Produto | Preço | Quant
      codeIdx = 0;
      prodIdx = 1;
      priceIdx = 2;
      qtyIdx = 3;
    }
  }

  const items: PurchasedItem[] = [];
  let ignoredRowCount = 0;

  for (let i = startIndex; i < lines.length; i++) {
    const rawLine = lines[i];
    if (!rawLine) continue;

    // Split by tab primarily (standard spreadsheet clipboard)
    let parts: string[] = [];
    if (rawLine.includes('\t')) {
      parts = rawLine.split('\t').map((p) => p.trim());
    } else if (rawLine.includes(';')) {
      parts = rawLine.split(';').map((p) => p.trim());
    } else {
      // Split by 2 or more spaces
      parts = rawLine.split(/\s{2,}/).map((p) => p.trim());
    }

    // Skip repeat headers if pasted multiple times
    const lineLower = parts.map((p) => normalizeStr(p)).join(' ');
    if (
      (lineLower.includes('codigo') || lineLower.includes('cod.')) &&
      (lineLower.includes('produto') || lineLower.includes('preco'))
    ) {
      ignoredRowCount++;
      continue;
    }

    let code = (parts[codeIdx] || '').replace(/['"]/g, '').trim();
    let product = (parts[prodIdx] || '').replace(/['"]/g, '').trim();
    const rawPrice = parts[priceIdx] || '';
    const rawQty = parts[qtyIdx] || '';

    // Fallback if parts didn't line up exactly with codeIdx / prodIdx:
    // If code is empty but parts[0] has code
    if (!code && parts[0] && /^\d+$/.test(parts[0])) {
      code = parts[0];
    }
    // If product is empty but parts[1] has descriptive text
    if (!product && parts[1] && parts[1].length > 3) {
      product = parts[1];
    }

    // Must have at least a code or a product name to be valid
    if (!code && !product) {
      ignoredRowCount++;
      continue;
    }

    // If code is missing, use abbreviation of product or sequential
    if (!code && product) {
      code = `PRD-${items.length + 1}`;
    }

    // If product is missing, use code
    if (!product && code) {
      product = `Produto ${code}`;
    }

    const price = parseBRLNumber(rawPrice);
    const quantity = parseQuantityNumber(rawQty);
    const subtotal = Math.round(price * quantity * 100) / 100;

    items.push({
      code,
      product,
      price,
      quantity,
      subtotal,
    });
  }

  return { items, headerDetected, ignoredRowCount };
}
