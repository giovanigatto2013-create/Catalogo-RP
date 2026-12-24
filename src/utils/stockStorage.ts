const OUT_OF_STOCK_STORAGE_KEY = 'catalogo_reval_out_of_stock_codes_v1';

/**
 * Loads the list of product codes that are currently marked as out of stock ("Sem Estoque").
 */
export function getOutOfStockCodes(): Set<string> {
  try {
    const raw = localStorage.getItem(OUT_OF_STOCK_STORAGE_KEY);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set<string>(parsed);
    }
    return new Set<string>();
  } catch (err) {
    console.error('Falha ao ler status de estoque do localStorage:', err);
    return new Set<string>();
  }
}

/**
 * Sincroniza códigos sem estoque com o banco de dados do backend (/api/stock).
 */
export async function syncStockFromDatabase(): Promise<Set<string>> {
  try {
    const res = await fetch('/api/stock');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.codes)) {
        const local = getOutOfStockCodes();
        // Mescla códigos do banco de dados com locais
        const merged = new Set<string>([...Array.from(local), ...data.codes]);
        try {
          localStorage.setItem(OUT_OF_STOCK_STORAGE_KEY, JSON.stringify(Array.from(merged)));
        } catch {
          // ignore
        }
        return merged;
      }
    }
  } catch (err) {
    console.warn('Não foi possível sincronizar estoque do banco de dados:', err);
  }
  return getOutOfStockCodes();
}

/**
 * Checks if a specific product code is classified as out of stock.
 */
export function isProductOutOfStock(code: string): boolean {
  return getOutOfStockCodes().has(code);
}

/**
 * Updates the out of stock status for a specific product code and saves to database.
 */
export function setProductStockStatus(code: string, isOutOfStock: boolean): Set<string> {
  const current = getOutOfStockCodes();
  if (isOutOfStock) {
    current.add(code);
  } else {
    current.delete(code);
  }
  try {
    localStorage.setItem(OUT_OF_STOCK_STORAGE_KEY, JSON.stringify(Array.from(current)));
  } catch (err) {
    console.error('Falha ao salvar status de estoque no localStorage:', err);
  }

  // Altera automaticamente no banco de dados
  fetch('/api/stock/toggle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  }).catch((err) => {
    console.warn('Falha ao sincronizar status de estoque no banco de dados:', err);
  });

  return current;
}

/**
 * Toggles the out of stock status for a product. Returns true if now out of stock, false otherwise.
 */
export function toggleProductStockStatus(code: string): boolean {
  const current = getOutOfStockCodes();
  const willBeOutOfStock = !current.has(code);
  setProductStockStatus(code, willBeOutOfStock);
  return willBeOutOfStock;
}
