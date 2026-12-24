import { Product } from '../types';

const DB_NAME = 'CatalogoRevalDB';
const DB_VERSION = 1;
const STORE_NAME = 'catalog_cache';
const CACHE_KEY = 'products_dataset';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported'));
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getCachedProducts(): Promise<{ timestamp: number; products: Product[] } | null> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(CACHE_KEY);

      request.onsuccess = () => {
        const result = request.result;
        if (result && Array.isArray(result.products) && result.products.length > 0) {
          // If the cached version was saved prior to De (originalPrice) or Favoritos column support, invalidate cache to refresh
          const hasStatusKey = result.products.some((p: any) => 'status' in p);
          const hasOriginalPriceKey = result.products.some((p: any) => 'originalPrice' in p);
          const hasIsFavoriteKey = result.products.some((p: any) => 'isFavorite' in p);
          if (hasStatusKey && hasOriginalPriceKey && hasIsFavoriteKey) {
            resolve(result);
          } else {
            console.log('IndexedDB cache missing isFavorite or originalPrice field. Invalidating to fetch fresh data...');
            resolve(null);
          }
        } else {
          resolve(null);
        }
      };

      request.onerror = () => {
        resolve(null);
      };
    });
  } catch (e) {
    console.warn('Could not read from IndexedDB:', e);
    return null;
  }
}

export async function saveCachedProducts(products: Product[]): Promise<void> {
  if (!products || products.length === 0) return;
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const data = {
        timestamp: Date.now(),
        products,
      };
      const request = store.put(data, CACHE_KEY);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (e) {
    console.warn('Could not save to IndexedDB:', e);
  }
}

export async function clearCachedProducts(): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(CACHE_KEY);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    });
  } catch (e) {
    console.warn('Could not clear IndexedDB:', e);
  }
}
