import { Product, CartItem } from '../types';

export interface CartSyncResult {
  syncedItems: CartItem[];
  totalItems: number;
  updatedCount: number;
  priceChangedCount: number;
  priceDiffTotal: number;
  priceChanges: Array<{
    code: string;
    description: string;
    oldPrice: number;
    newPrice: number;
  }>;
}

/**
 * Searches for a product in the catalog/database by code (with fallback to digits without leading zeroes)
 * or barcode.
 */
export const findProductInCatalog = (
  code: string,
  catalog: Product[],
  barcode?: string
): Product | undefined => {
  if (!catalog || catalog.length === 0 || !code) return undefined;

  const cleanCode = String(code).trim();
  const digitsOnly = cleanCode.replace(/^0+/, '');

  // 1. Direct exact code match
  const directMatch = catalog.find((p) => p.code === cleanCode);
  if (directMatch) return directMatch;

  // 2. Digits match (e.g. '051390' vs '51390')
  if (digitsOnly) {
    const digitsMatch = catalog.find((p) => (p.code || '').replace(/^0+/, '') === digitsOnly);
    if (digitsMatch) return digitsMatch;
  }

  // 3. Case-insensitive code match
  const lowerCode = cleanCode.toLowerCase();
  const lowerMatch = catalog.find((p) => (p.code || '').toLowerCase() === lowerCode);
  if (lowerMatch) return lowerMatch;

  // 4. Barcode match
  const targetBc = barcode?.trim();
  if (targetBc) {
    const bcMatch = catalog.find((p) => p.barcode && p.barcode.trim() === targetBc);
    if (bcMatch) return bcMatch;
  }

  return undefined;
};

/**
 * Automatically synchronizes an array of cart items against the active database/catalog.
 * Guarantees that prices, packaging, descriptions, unit prices and statuses are updated
 * to match the latest values in the database, while preserving user quantities.
 */
export const syncCartItemsWithDatabase = (
  items: CartItem[],
  catalog: Product[]
): CartSyncResult => {
  if (!items || items.length === 0) {
    return {
      syncedItems: [],
      totalItems: 0,
      updatedCount: 0,
      priceChangedCount: 0,
      priceDiffTotal: 0,
      priceChanges: [],
    };
  }

  if (!catalog || catalog.length === 0) {
    return {
      syncedItems: items,
      totalItems: items.length,
      updatedCount: 0,
      priceChangedCount: 0,
      priceDiffTotal: 0,
      priceChanges: [],
    };
  }

  // Build high-performance lookup maps for rapid O(1) matching
  const codeMap = new Map<string, Product>();
  const digitsMap = new Map<string, Product>();
  const barcodeMap = new Map<string, Product>();

  for (let i = 0; i < catalog.length; i++) {
    const p = catalog[i];
    if (p.code) {
      const clean = String(p.code).trim();
      codeMap.set(clean, p);
      const digits = clean.replace(/^0+/, '');
      if (digits && !digitsMap.has(digits)) {
        digitsMap.set(digits, p);
      }
    }
    if (p.barcode) {
      const cleanBc = p.barcode.trim();
      if (cleanBc && !barcodeMap.has(cleanBc)) {
        barcodeMap.set(cleanBc, p);
      }
    }
  }

  const findDbProduct = (code: string, barcode?: string): Product | undefined => {
    if (!code) return undefined;
    const clean = String(code).trim();
    if (codeMap.has(clean)) return codeMap.get(clean);
    const digits = clean.replace(/^0+/, '');
    if (digits && digitsMap.has(digits)) return digitsMap.get(digits);
    if (barcode && barcodeMap.has(barcode.trim())) return barcodeMap.get(barcode.trim());
    return undefined;
  };

  let updatedCount = 0;
  let priceChangedCount = 0;
  let priceDiffTotal = 0;
  const priceChanges: Array<{
    code: string;
    description: string;
    oldPrice: number;
    newPrice: number;
  }> = [];

  const syncedItems: CartItem[] = items.map((item) => {
    const dbProd = findDbProduct(item.product.code, item.product.barcode);
    if (!dbProd) {
      return item;
    }

    const oldPrice = typeof item.product.price === 'number' ? item.product.price : 0;
    const newPrice = typeof dbProd.price === 'number' ? dbProd.price : 0;
    const priceChanged = Math.abs(oldPrice - newPrice) > 0.001;

    if (priceChanged) {
      priceChangedCount++;
      priceDiffTotal += (newPrice - oldPrice) * item.quantity;
      priceChanges.push({
        code: dbProd.code,
        description: dbProd.description,
        oldPrice,
        newPrice,
      });
    }

    updatedCount++;

    const updatedProduct: Product = {
      ...item.product,
      ...dbProd,
      price: dbProd.price,
      priceFormatted: dbProd.priceFormatted,
      originalPrice: dbProd.originalPrice,
      originalPriceFormatted: dbProd.originalPriceFormatted,
      unitPrice: dbProd.unitPrice,
      unitPriceFormatted: dbProd.unitPriceFormatted,
      packaging: dbProd.packaging,
      packagingUnits: dbProd.packagingUnits,
      isMultiple: dbProd.isMultiple,
      description: dbProd.description,
      supplier: dbProd.supplier,
      category: dbProd.category,
      status: dbProd.status,
      statuses: dbProd.statuses,
      isFavorite: dbProd.isFavorite,
      imageUrl: dbProd.imageUrl || item.product.imageUrl,
    };

    return {
      ...item,
      product: updatedProduct,
    };
  });

  return {
    syncedItems,
    totalItems: syncedItems.length,
    updatedCount,
    priceChangedCount,
    priceDiffTotal,
    priceChanges,
  };
};
