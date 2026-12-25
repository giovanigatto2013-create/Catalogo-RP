import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { ShoppingCart, X, CheckCircle2, FileText, PackageX, Search, Settings } from 'lucide-react';
import {
  ActiveTab,
  CartItem,
  CatalogGridColumns,
  CatalogViewMode,
  Client,
  FilterState,
  Product,
  SavedCatalogPdf,
  TableViewMode,
} from './types';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { CatalogSearchBar } from './components/CatalogSearchBar';
import { ProductCard } from './components/ProductCard';
import { ProductQuickOrderTable } from './components/ProductQuickOrderTable';
import { Pagination } from './components/Pagination';
import { CartDrawer } from './components/CartDrawer';
import { OrderPdfModal } from './components/OrderPdfModal';
import { CatalogPdfModal } from './components/CatalogPdfModal';
import { SavedPdfsArchive } from './components/SavedPdfsArchive';
import { ClientsView } from './components/ClientsView';
import { PurchasesView } from './components/PurchasesView';
import { DraftsView } from './components/DraftsView';
import { SettingsModal } from './components/SettingsModal';
import { ProductImageModal } from './components/ProductImageModal';
import { PasteCodesCatalogModal } from './components/PasteCodesCatalogModal';
import { ClientPurchaseHistoryModal } from './components/ClientPurchaseHistoryModal';
import { ProductScrollNavigator } from './components/ProductScrollNavigator';
import { SmartVocabularyOverlay } from './components/SmartVocabularyOverlay';
import { LoadingState } from './components/LoadingState';
import { ErrorState } from './components/ErrorState';
import { loadCatalogProducts } from './utils/productService';
import { getCachedProducts, saveCachedProducts } from './utils/dbStorage';
import { cleanSearchQuery, formatBRL, normalizeText } from './utils/parser';
import { useTheme } from './utils/theme';
import { syncCartItemsWithDatabase } from './utils/cartSync';
import {
  loadSavedPdfs,
  savePdfsList,
  addSavedPdf,
  updateSavedPdf,
  deleteSavedPdf,
  exportSavedPdfsToJson,
} from './utils/savedPdfsStorage';
import {
  loadClients,
  saveClients,
  syncClientsFromSheet,
  getLastClientsSyncTime,
  addClient,
  addClientsBulk,
  updateClient,
  deleteClient,
} from './utils/clientsStorage';
import {
  syncPurchasesFromDatabase,
  getClientPurchases,
} from './utils/purchasesStorage';
import {
  getOutOfStockCodes,
  syncStockFromDatabase,
  toggleProductStockStatus,
} from './utils/stockStorage';
import { extractStatusOptions, isProductMatchingStatus } from './utils/statusBadgeHelper';

const CART_STORAGE_KEY = 'catalogo_reval_cart_v1';
const PAGE_SIZE_STORAGE_KEY = 'catalogo_reval_page_size_v1';
const GRID_COLS_STORAGE_KEY = 'catalogo_reval_grid_columns_v1';
const CATALOG_VIEW_MODE_KEY = 'catalogo_reval_catalog_view_mode_v1';
const ORDERS_VIEW_MODE_KEY = 'catalogo_reval_orders_view_mode_v1';
const CLIENTS_VIEW_MODE_KEY = 'catalogo_reval_clients_view_mode_v1';
const SELECTED_CLIENT_KEY = 'catalogo_reval_selected_client_id_v1';

const DEFAULT_FILTERS: FilterState = {
  search: '',
  priceFilterValue: '',
  priceFilterMode: 'up_to',
  category: '',
  supplier: '',
  selectedSuppliers: [],
  selectedStatuses: [],
  onlyCart: false,
  onlyCustomerHistory: false,
  sort: 'description',
};

function parseFilterPriceInput(raw: string): number | null {
  if (!raw) return null;
  let clean = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (!clean) return null;
  if (clean.includes(',')) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  }
  const n = parseFloat(clean);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialGridColumns(): CatalogGridColumns {
  try {
    const raw = localStorage.getItem(GRID_COLS_STORAGE_KEY);
    const num = Number(raw);
    if (num === 2 || num === 3 || num === 4) return num;
  } catch {
    // ignore
  }
  return 2;
}

function loadInitialPageSize(): number {
  try {
    const raw = localStorage.getItem(PAGE_SIZE_STORAGE_KEY);
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 12 && num <= 200) return num;
  } catch {
    // ignore
  }
  return 24;
}

export default function App() {
  const { theme, setTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<ActiveTab>('catalog');
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(loadInitialPageSize);
  const [catalogGridColumns, setCatalogGridColumns] =
    useState<CatalogGridColumns>(loadInitialGridColumns);

  const [catalogViewMode, setCatalogViewMode] = useState<CatalogViewMode>(() => {
    try {
      const saved = localStorage.getItem(CATALOG_VIEW_MODE_KEY);
      return saved === 'quick_table' ? 'quick_table' : 'full_list';
    } catch {
      return 'full_list';
    }
  });
  const [ordersViewMode, setOrdersViewMode] = useState<TableViewMode>(() => {
    try {
      const saved = localStorage.getItem(ORDERS_VIEW_MODE_KEY);
      return saved === 'table' ? 'table' : 'full_list';
    } catch {
      return 'full_list';
    }
  });
  const [clientsViewMode, setClientsViewMode] = useState<TableViewMode>(() => {
    try {
      const saved = localStorage.getItem(CLIENTS_VIEW_MODE_KEY);
      return saved === 'table' ? 'table' : 'full_list';
    } catch {
      return 'full_list';
    }
  });

  const [savedPdfs, setSavedPdfs] = useState<SavedCatalogPdf[]>(() => loadSavedPdfs());
  const [editingPdf, setEditingPdf] = useState<SavedCatalogPdf | null>(null);

  const [clients, setClients] = useState<Client[]>(() => loadClients());
  const [isSyncingClients, setIsSyncingClients] = useState<boolean>(false);
  const [lastClientsSync, setLastClientsSync] = useState<string | null>(() =>
    getLastClientsSyncTime()
  );
  const [selectedOrderClientId, setSelectedOrderClientId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SELECTED_CLIENT_KEY);
    } catch {
      return null;
    }
  });
  const [selectedPurchasesClientId, setSelectedPurchasesClientId] = useState<string | null>(null);
  const [purchasesVersion, setPurchasesVersion] = useState<number>(0);

  const [outOfStockCodes, setOutOfStockCodes] = useState<Set<string>>(() => getOutOfStockCodes());
  const [excludedProductCodes, setExcludedProductCodes] = useState<Set<string>>(
    () => new Set<string>()
  );

  // Modals & Drawers
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isOrderPdfModalOpen, setIsOrderPdfModalOpen] = useState<boolean>(false);
  const [isCatalogPdfModalOpen, setIsCatalogPdfModalOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isPasteCodesModalOpen, setIsPasteCodesModalOpen] = useState<boolean>(false);
  const [isClientHistoryModalOpen, setIsClientHistoryModalOpen] = useState<boolean>(false);
  const [modalProduct, setModalProduct] = useState<Product | null>(null);

  // Toast notifications
  const [notification, setNotification] = useState<{ text: string; subtext?: string } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleShowNotification = useCallback((text: string, subtext?: string) => {
    setNotification({ text, subtext });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setNotification(null);
    }, 3200);
  }, []);

  // Persist cart & preferences
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(pageSize));
    } catch {
      // ignore
    }
  }, [pageSize]);

  useEffect(() => {
    try {
      localStorage.setItem(GRID_COLS_STORAGE_KEY, String(catalogGridColumns));
    } catch {
      // ignore
    }
  }, [catalogGridColumns]);

  useEffect(() => {
    try {
      if (selectedOrderClientId) {
        localStorage.setItem(SELECTED_CLIENT_KEY, selectedOrderClientId);
      } else {
        localStorage.removeItem(SELECTED_CLIENT_KEY);
      }
    } catch {
      // ignore
    }
  }, [selectedOrderClientId]);

  const applyProductsData = useCallback((loaded: Product[], updatedAt: Date) => {
    setProducts(loaded);
    setLastUpdated(updatedAt);
    setError(null);
    setCart((prev) => {
      if (prev.length === 0) return prev;
      const result = syncCartItemsWithDatabase(prev, loaded);
      return result.syncedItems;
    });
  }, []);

  const fetchProducts = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setIsRefreshing(true);
      } else if (products.length === 0) {
        setIsLoading(true);
      }
      setError(null);

      try {
        const result = await loadCatalogProducts(isManualRefresh);
        applyProductsData(result.products, result.lastUpdated);
        saveCachedProducts(result.products).catch(() => undefined);
        if (isManualRefresh) {
          handleShowNotification(
            'Catálogo atualizado!',
            `${result.products.length.toLocaleString('pt-BR')} produtos sincronizados.`
          );
        }
      } catch (err: any) {
        if (products.length === 0) {
          setError(err?.message || 'Não foi possível carregar os produtos.');
        } else if (isManualRefresh) {
          handleShowNotification(
            'Falha ao atualizar catálogo',
            'Exibindo última cópia disponível.'
          );
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [applyProductsData, handleShowNotification, products.length]
  );

  // Initial data load (IndexedDB cache first, then live sync)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cached = await getCachedProducts();
        if (!cancelled && cached && cached.products.length > 0) {
          applyProductsData(cached.products, new Date(cached.timestamp));
          setIsLoading(false);
        }
      } catch {
        // ignore cache errors
      }
      if (!cancelled) {
        await fetchProducts(false);
      }
    })();

    // Background sync stock, clients, and purchases
    syncStockFromDatabase()
      .then((codes) => {
        if (!cancelled) setOutOfStockCodes(codes);
      })
      .catch(() => undefined);

    syncClientsFromSheet(false)
      .then((res) => {
        if (!cancelled) {
          setClients(res.clients);
          setLastClientsSync(res.lastUpdated.toISOString());
        }
        return syncPurchasesFromDatabase(res.clients, false);
      })
      .then(() => {
        if (!cancelled) setPurchasesVersion((v) => v + 1);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Selected client & purchase history codes
  const selectedOrderClient = useMemo(
    () => clients.find((c) => c.id === selectedOrderClientId) || null,
    [clients, selectedOrderClientId]
  );

  const customerPurchasedCodes = useMemo(() => {
    void purchasesVersion;
    if (!selectedOrderClient) return new Set<string>();
    const batches = getClientPurchases(selectedOrderClient.id, selectedOrderClient.razaoSocial);
    const set = new Set<string>();
    for (const batch of batches) {
      for (const item of batch.items || []) {
        if (item.code) {
          const clean = String(item.code).trim();
          set.add(clean);
          const unpadded = clean.replace(/^0+/, '');
          if (unpadded) set.add(unpadded);
        }
      }
    }
    return set;
  }, [selectedOrderClient, purchasesVersion]);

  // Derived filter options
  const { categories, suppliers, supplierProductCounts, statuses, statusProductCounts } =
    useMemo(() => {
      const catSet = new Set<string>();
      const supCounts: Record<string, number> = {};
      for (let i = 0; i < products.length; i++) {
        const p = products[i];
        if (p.category) catSet.add(p.category);
        if (p.supplier) {
          supCounts[p.supplier] = (supCounts[p.supplier] || 0) + 1;
        }
      }
      const statusInfo = extractStatusOptions(products);

      return {
        categories: Array.from(catSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
        suppliers: Object.keys(supCounts).sort((a, b) => a.localeCompare(b, 'pt-BR')),
        supplierProductCounts: supCounts,
        statuses: statusInfo.statuses,
        statusProductCounts: statusInfo.statusProductCounts,
      };
    }, [products]);

  const cartMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.product.code, item.quantity);
    }
    return map;
  }, [cart]);

  const cartTotalCount = useMemo(
    () => cart.reduce((acc, item) => acc + item.quantity, 0),
    [cart]
  );

  const cartTotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0),
    [cart]
  );

  // Filtered and sorted products
  const filteredProducts = useMemo(() => {
    const cleanedSearch = cleanSearchQuery(filters.search || '');
    const searchNorm = normalizeText(cleanedSearch);
    const searchTokens = searchNorm ? searchNorm.split(/\s+/).filter(Boolean) : [];
    const selectedSups =
      filters.selectedSuppliers && filters.selectedSuppliers.length > 0
        ? new Set(filters.selectedSuppliers)
        : filters.supplier
        ? new Set([filters.supplier])
        : null;
    const selectedStats =
      filters.selectedStatuses && filters.selectedStatuses.length > 0
        ? filters.selectedStatuses
        : null;
    const priceThreshold = parseFilterPriceInput(filters.priceFilterValue);

    const list = products.filter((p) => {
      if (excludedProductCodes.has(p.code)) return false;
      if (filters.onlyCart && !cartMap.has(p.code)) return false;
      if (
        filters.onlyCustomerHistory &&
        selectedOrderClient &&
        !customerPurchasedCodes.has(String(p.code).trim()) &&
        !customerPurchasedCodes.has(String(p.code).trim().replace(/^0+/, ''))
      ) {
        return false;
      }
      if (filters.category && p.category !== filters.category) return false;
      if (selectedSups && !selectedSups.has(p.supplier)) return false;
      if (selectedStats && !isProductMatchingStatus(p, selectedStats)) {
        return false;
      }

      if (priceThreshold !== null) {
        if (filters.priceFilterMode === 'unit_up_to') {
          const val = p.unitPrice !== null ? p.unitPrice : p.price;
          if (val > priceThreshold) return false;
        } else if (filters.priceFilterMode === 'from') {
          if (p.price < priceThreshold) return false;
        } else {
          if (p.price > priceThreshold) return false;
        }
      }

      if (searchTokens.length > 0) {
        const hay =
          p.searchStr ||
          normalizeText(
            `${p.code} ${p.description} ${p.supplier} ${p.category} ${p.barcode || ''} ${p.reference || ''}`
          );
        for (let i = 0; i < searchTokens.length; i++) {
          if (!hay.includes(searchTokens[i])) return false;
        }
      }

      return true;
    });

    list.sort((a, b) => {
      switch (filters.sort) {
        case 'code':
          return (Number(a.code) || 0) - (Number(b.code) || 0) || a.code.localeCompare(b.code);
        case 'price-asc':
          return a.price - b.price;
        case 'price-desc':
          return b.price - a.price;
        case 'unit-price-asc': {
          const ua = a.unitPrice !== null ? a.unitPrice : a.price;
          const ub = b.unitPrice !== null ? b.unitPrice : b.price;
          return ua - ub;
        }
        case 'most-ordered': {
          const aBest = normalizeText(a.status || '').includes('mais vendido') ? 0 : 1;
          const bBest = normalizeText(b.status || '').includes('mais vendido') ? 0 : 1;
          if (aBest !== bBest) return aBest - bBest;
          return a.description.localeCompare(b.description, 'pt-BR');
        }
        case 'category':
          return a.category.localeCompare(b.category, 'pt-BR');
        case 'supplier':
          return a.supplier.localeCompare(b.supplier, 'pt-BR');
        case 'description':
        default:
          return a.description.localeCompare(b.description, 'pt-BR');
      }
    });

    return list;
  }, [products, filters, excludedProductCodes, cartMap, selectedOrderClient, customerPurchasedCodes]);

  const lowestUnitPriceCodes = useMemo(() => {
    const set = new Set<string>();
    if (!filters.search?.trim() || filteredProducts.length < 2) return set;
    let minVal = Infinity;
    for (const p of filteredProducts) {
      const val = p.unitPrice !== null ? p.unitPrice : p.price;
      if (val > 0 && val < minVal) minVal = val;
    }
    if (!Number.isFinite(minVal)) return set;
    for (const p of filteredProducts) {
      const val = p.unitPrice !== null ? p.unitPrice : p.price;
      if (Math.abs(val - minVal) < 0.0001) {
        set.add(p.code);
      }
    }
    return set;
  }, [filteredProducts, filters.search]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedProducts = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, safeCurrentPage, pageSize]);

  const filteredNotInCartCount = useMemo(() => {
    let count = 0;
    for (const p of filteredProducts) {
      if (!cartMap.has(p.code)) count++;
    }
    return count;
  }, [filteredProducts, cartMap]);

  const isAllFilteredInCart = filteredProducts.length > 0 && filteredNotInCartCount === 0;

  // Cart handlers
  const handleAddToCart = useCallback((product: Product, quantity = 1) => {
    const addQty = Math.max(1, Math.floor(quantity));
    setCart((prev) => {
      const idx = prev.findIndex((it) => it.product.code === product.code);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], product, quantity: next[idx].quantity + addQty };
        return next;
      }
      return [...prev, { product, quantity: addQty }];
    });
  }, []);

  const handleSetQuantity = useCallback((code: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((it) => it.product.code !== code));
      return;
    }
    setCart((prev) =>
      prev.map((it) => (it.product.code === code ? { ...it, quantity: Math.floor(quantity) } : it))
    );
  }, []);

  const handleUpdateQuantity = useCallback((code: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((it) =>
          it.product.code === code ? { ...it, quantity: Math.max(0, it.quantity + delta) } : it
        )
        .filter((it) => it.quantity > 0)
    );
  }, []);

  const handleRemoveItem = useCallback((code: string) => {
    setCart((prev) => prev.filter((it) => it.product.code !== code));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
    handleShowNotification('Carrinho limpo', 'Todos os itens foram removidos.');
  }, [handleShowNotification]);

  const handleAddAllFilteredToCart = useCallback(() => {
    if (filteredProducts.length === 0) return;
    let addedCount = 0;
    setCart((prev) => {
      const existing = new Set(prev.map((it) => it.product.code));
      const toAdd: CartItem[] = [];
      for (const p of filteredProducts) {
        if (!existing.has(p.code)) {
          toAdd.push({ product: p, quantity: 1 });
          addedCount++;
        }
      }
      return toAdd.length > 0 ? [...prev, ...toAdd] : prev;
    });
    if (addedCount > 0) {
      handleShowNotification(
        'Produtos adicionados!',
        `${addedCount} ${addedCount === 1 ? 'item adicionado' : 'itens adicionados'} ao carrinho.`
      );
    } else {
      handleShowNotification('Itens já estão no carrinho', 'Todos os resultados já foram adicionados.');
    }
  }, [filteredProducts, handleShowNotification]);

  const handleAddFilteredPagesToCart = useCallback(
    (pagesCount: number | 'all') => {
      const targetProducts =
        pagesCount === 'all'
          ? filteredProducts
          : filteredProducts.slice(0, Math.max(1, pagesCount) * pageSize);
      if (targetProducts.length === 0) return;
      let addedCount = 0;
      setCart((prev) => {
        const existing = new Set(prev.map((it) => it.product.code));
        const toAdd: CartItem[] = [];
        for (const p of targetProducts) {
          if (!existing.has(p.code)) {
            toAdd.push({ product: p, quantity: 1 });
            addedCount++;
          }
        }
        return toAdd.length > 0 ? [...prev, ...toAdd] : prev;
      });
      handleShowNotification(
        'Adicionados ao carrinho',
        addedCount > 0
          ? `${addedCount} ${addedCount === 1 ? 'produto adicionado' : 'produtos adicionados'}.`
          : 'Todos os produtos selecionados já estavam no carrinho.'
      );
    },
    [filteredProducts, pageSize, handleShowNotification]
  );

  // Filter handlers
  const handleFilterChange = useCallback((patch: Partial<FilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setCurrentPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setExcludedProductCodes(new Set<string>());
    setCurrentPage(1);
  }, []);

  const handleExcludeFromFilter = useCallback(
    (code: string) => {
      setExcludedProductCodes((prev) => {
        const next = new Set(prev);
        next.add(code);
        return next;
      });
      handleShowNotification('Produto ocultado', 'Use "Restaurar" na barra de filtros para exibi-lo novamente.');
    },
    [handleShowNotification]
  );

  const handleRestoreExcluded = useCallback(() => {
    setExcludedProductCodes(new Set<string>());
    handleShowNotification('Produtos restaurados', 'Todos os itens ocultados voltaram a aparecer.');
  }, [handleShowNotification]);

  // Stock toggle handler
  const handleToggleOutOfStock = useCallback(
    (code: string) => {
      const willBeOut = toggleProductStockStatus(code);
      setOutOfStockCodes((prev) => {
        const next = new Set(prev);
        if (willBeOut) next.add(code);
        else next.delete(code);
        return next;
      });
      handleShowNotification(
        willBeOut ? 'Marcado como Sem Estoque' : 'Estoque restaurado',
        `Código ${code}`
      );
    },
    [handleShowNotification]
  );

  // View mode handlers
  const currentTabEffectiveViewMode: CatalogViewMode = useMemo(() => {
    if (activeTab === 'saved_pdfs') {
      return ordersViewMode === 'table' ? 'quick_table' : 'full_list';
    }
    if (activeTab === 'clients') {
      return clientsViewMode === 'table' ? 'quick_table' : 'full_list';
    }
    return catalogViewMode;
  }, [activeTab, catalogViewMode, ordersViewMode, clientsViewMode]);

  const handleViewModeChange = useCallback(
    (mode: CatalogViewMode) => {
      if (activeTab === 'saved_pdfs') {
        const mapped: TableViewMode = mode === 'quick_table' ? 'table' : 'full_list';
        setOrdersViewMode(mapped);
        try {
          localStorage.setItem(ORDERS_VIEW_MODE_KEY, mapped);
        } catch {
          // ignore
        }
        return;
      }
      if (activeTab === 'clients') {
        const mapped: TableViewMode = mode === 'quick_table' ? 'table' : 'full_list';
        setClientsViewMode(mapped);
        try {
          localStorage.setItem(CLIENTS_VIEW_MODE_KEY, mapped);
        } catch {
          // ignore
        }
        return;
      }
      setCatalogViewMode(mode);
      try {
        localStorage.setItem(CATALOG_VIEW_MODE_KEY, mode);
      } catch {
        // ignore
      }
    },
    [activeTab]
  );

  const handleOrdersViewModeChange = useCallback((mode: TableViewMode) => {
    setOrdersViewMode(mode);
    try {
      localStorage.setItem(ORDERS_VIEW_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  const handleClientsViewModeChange = useCallback((mode: TableViewMode) => {
    setClientsViewMode(mode);
    try {
      localStorage.setItem(CLIENTS_VIEW_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  // Saved PDFs handlers
  const handleSavePdfToArchive = useCallback(
    (pdfData: SavedCatalogPdf) => {
      const saved = addSavedPdf(pdfData);
      setSavedPdfs(loadSavedPdfs());
      setEditingPdf(saved);
      handleShowNotification('Catálogo salvo!', saved.title);
    },
    [handleShowNotification]
  );

  const handleOpenSavedPdf = useCallback((pdf: SavedCatalogPdf) => {
    setEditingPdf(pdf);
    setIsCatalogPdfModalOpen(true);
  }, []);

  const handleOpenNewPdf = useCallback(() => {
    setEditingPdf(null);
    setIsCatalogPdfModalOpen(true);
  }, []);

  const handleLoadPdfIntoCart = useCallback(
    (items: CartItem[], mode: 'replace' | 'append') => {
      if (mode === 'replace') {
        setCart(items);
      } else {
        setCart((prev) => {
          const map = new Map<string, CartItem>();
          for (const it of prev) map.set(it.product.code, it);
          for (const it of items) {
            const existing = map.get(it.product.code);
            if (existing) {
              map.set(it.product.code, {
                product: it.product,
                quantity: existing.quantity + it.quantity,
              });
            } else {
              map.set(it.product.code, it);
            }
          }
          return Array.from(map.values());
        });
      }
      setActiveTab('catalog');
      handleShowNotification('Itens carregados no carrinho!', `${items.length} produto(s).`);
    },
    [handleShowNotification]
  );

  const handleDeletePdf = useCallback(
    (id: string) => {
      deleteSavedPdf(id);
      setSavedPdfs(loadSavedPdfs());
      handleShowNotification('Catálogo removido');
    },
    [handleShowNotification]
  );

  const handleUpdatePdf = useCallback((id: string, updates: Partial<SavedCatalogPdf>) => {
    updateSavedPdf(id, updates);
    setSavedPdfs(loadSavedPdfs());
  }, []);

  const handleDuplicatePdf = useCallback(
    (pdf: SavedCatalogPdf) => {
      addSavedPdf({
        ...pdf,
        id: undefined,
        createdAt: undefined,
        title: `${pdf.title} (Cópia)`,
      });
      setSavedPdfs(loadSavedPdfs());
      handleShowNotification('Catálogo duplicado!');
    },
    [handleShowNotification]
  );

  const handleExportJson = useCallback(() => {
    exportSavedPdfsToJson();
    handleShowNotification('Backup exportado!');
  }, [handleShowNotification]);

  const handleImportJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '[]'));
          if (Array.isArray(parsed)) {
            savePdfsList(parsed);
            setSavedPdfs(loadSavedPdfs());
            handleShowNotification('Backup importado!', `${parsed.length} catálogo(s).`);
          }
        } catch {
          handleShowNotification('Arquivo inválido', 'Não foi possível importar o JSON.');
        }
      };
      reader.readAsText(file);
    },
    [handleShowNotification]
  );

  // Clients handlers
  const handleAddClient = useCallback(
    (data: Parameters<typeof addClient>[0]) => {
      addClient(data);
      setClients(loadClients());
      handleShowNotification('Cliente adicionado!', data.razaoSocial);
    },
    [handleShowNotification]
  );

  const handleAddClientsBulk = useCallback(
    (list: Parameters<typeof addClientsBulk>[0]) => {
      const added = addClientsBulk(list);
      setClients(loadClients());
      handleShowNotification('Clientes importados!', `${added.length} adicionado(s).`);
    },
    [handleShowNotification]
  );

  const handleUpdateClient = useCallback(
    (id: string, data: Parameters<typeof updateClient>[1]) => {
      updateClient(id, data);
      setClients(loadClients());
      handleShowNotification('Cliente atualizado!', data.razaoSocial);
    },
    [handleShowNotification]
  );

  const handleDeleteClient = useCallback(
    (id: string) => {
      deleteClient(id);
      const next = loadClients();
      setClients(next);
      saveClients(next);
      if (selectedOrderClientId === id) {
        setSelectedOrderClientId(null);
      }
      handleShowNotification('Cliente removido');
    },
    [selectedOrderClientId, handleShowNotification]
  );

  const handleSyncClients = useCallback(
    async (isManual = false) => {
      setIsSyncingClients(true);
      try {
        const res = await syncClientsFromSheet(isManual);
        setClients(res.clients);
        setLastClientsSync(res.lastUpdated.toISOString());
        await syncPurchasesFromDatabase(res.clients, isManual).catch(() => undefined);
        setPurchasesVersion((v) => v + 1);
        if (isManual) {
          handleShowNotification(
            'Clientes sincronizados!',
            `${res.clients.length} clientes carregados.`
          );
        }
      } catch {
        if (isManual) {
          handleShowNotification('Erro ao sincronizar clientes', 'Tente novamente em instantes.');
        }
      } finally {
        setIsSyncingClients(false);
      }
    },
    [handleShowNotification]
  );

  const handleSelectClientForOrder = useCallback(
    (client: Client) => {
      setSelectedOrderClientId(client.id);
      setActiveTab('catalog');
      handleShowNotification('Cliente selecionado!', client.razaoSocial);
    },
    [handleShowNotification]
  );

  const handleOpenPurchasesForClient = useCallback((client: Client) => {
    setSelectedPurchasesClientId(client.id);
    setIsClientHistoryModalOpen(false);
    setActiveTab('purchases');
  }, []);

  const handleClearSelectedClient = useCallback(() => {
    setSelectedOrderClientId(null);
    setFilters((prev) => ({ ...prev, onlyCustomerHistory: false }));
    handleShowNotification('Seleção de cliente removida.', 'O catálogo voltou à exibição padrão.');
  }, [handleShowNotification]);

  // Paste codes modal handler
  const handleGenerateCatalogFromCodes = useCallback(
    (matchedProducts: Product[], replaceExisting: boolean) => {
      const items: CartItem[] = matchedProducts.map((p) => ({ product: p, quantity: 1 }));
      if (replaceExisting) {
        setCart(items);
      } else {
        setCart((prev) => {
          const existing = new Set(prev.map((it) => it.product.code));
          return [...prev, ...items.filter((it) => !existing.has(it.product.code))];
        });
      }
      setIsPasteCodesModalOpen(false);
      setEditingPdf(null);
      setIsCatalogPdfModalOpen(true);
    },
    []
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F5F9] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 font-sans antialiased selection:bg-blue-600 selection:text-white transition-colors">
      {/* Header with Tabs and Cart Trigger */}
      <Header
        cartCount={cartTotalCount}
        cartTotal={cartTotal}
        onOpenCart={() => setIsCartOpen(true)}
        onRefreshData={() => fetchProducts(true)}
        isRefreshing={isRefreshing}
        totalProductsCount={products.length}
        onOpenSettings={() => setIsSettingsOpen(true)}
        theme={theme}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        savedPdfsCount={savedPdfs.length}
        clientsCount={clients.length}
        catalogViewMode={currentTabEffectiveViewMode}
        onViewModeChange={handleViewModeChange}
      />

      {/* Loading / Error / Tab Views */}
      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchProducts(false)} isRetrying={isLoading} />
      ) : activeTab === 'saved_pdfs' ? (
        <main className="flex-1 flex flex-col">
          <SavedPdfsArchive
            savedPdfs={savedPdfs}
            onOpenPdf={handleOpenSavedPdf}
            onLoadIntoCart={handleLoadPdfIntoCart}
            onDeletePdf={handleDeletePdf}
            onUpdatePdf={handleUpdatePdf}
            onDuplicatePdf={handleDuplicatePdf}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onOpenNewPdfModal={handleOpenNewPdf}
            cartCount={cart.length}
            viewMode={ordersViewMode}
            onViewModeChange={handleOrdersViewModeChange}
          />
        </main>
      ) : activeTab === 'clients' ? (
        <main className="flex-1 flex flex-col">
          <ClientsView
            clients={clients}
            onAddClient={handleAddClient}
            onAddClientsBulk={handleAddClientsBulk}
            onUpdateClient={handleUpdateClient}
            onDeleteClient={handleDeleteClient}
            onSelectClientForOrder={handleSelectClientForOrder}
            onSyncClientsFromSheet={handleSyncClients}
            isSyncingClients={isSyncingClients}
            lastSyncTime={lastClientsSync}
            viewMode={clientsViewMode}
            onViewModeChange={handleClientsViewModeChange}
            onOpenPurchasesForClient={handleOpenPurchasesForClient}
          />
        </main>
      ) : activeTab === 'purchases' ? (
        <main className="flex-1 flex flex-col">
          <PurchasesView
            clients={clients}
            products={products}
            initialSelectedClientId={selectedPurchasesClientId}
            onSelectClientForOrder={handleSelectClientForOrder}
            onNavigateToClients={() => setActiveTab('clients')}
          />
        </main>
      ) : activeTab === 'drafts' ? (
        <main className="flex-1 flex flex-col">
          <DraftsView clients={clients} />
        </main>
      ) : (
        <main className="flex-1 flex flex-col">
          {/* Active client banner (when selected from Clientes tab) */}
          {selectedOrderClient && (
            <div className="bg-cyan-50 dark:bg-cyan-950/40 border-b border-cyan-200 dark:border-cyan-900/60 px-4 sm:px-6 lg:px-8 py-2">
              <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 truncate text-cyan-900 dark:text-cyan-200 font-semibold">
                  Cliente ativo: <strong className="font-black">{selectedOrderClient.razaoSocial}</strong>
                  {customerPurchasedCodes.size > 0 && (
                    <span className="ml-2 text-cyan-700 dark:text-cyan-300">
                      ({customerPurchasedCodes.size} itens no histórico)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleClearSelectedClient}
                  className="shrink-0 p-1 rounded-lg text-cyan-700 dark:text-cyan-300 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 transition-colors cursor-pointer"
                  title="Remover cliente selecionado"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Filters Bar */}
          <FilterBar
            filters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
            categories={categories}
            suppliers={suppliers}
            supplierProductCounts={supplierProductCounts}
            statuses={statuses}
            statusProductCounts={statusProductCounts}
            totalResults={filteredProducts.length}
            totalProducts={products.length}
            pageSize={pageSize}
            totalPages={totalPages}
            onAddFilteredPagesToCart={handleAddFilteredPagesToCart}
            cartCount={cart.length}
            cartTotal={cartTotal}
            onAddAllFiltered={handleAddAllFilteredToCart}
            filteredNotInCartCount={filteredNotInCartCount}
            isAllFilteredInCart={isAllFilteredInCart}
            excludedCount={excludedProductCodes.size}
            onRestoreExcluded={handleRestoreExcluded}
            onOpenPasteCodesModal={() => setIsPasteCodesModalOpen(true)}
            hasSelectedClient={Boolean(selectedOrderClient)}
            selectedClientName={selectedOrderClient?.razaoSocial}
            customerPurchasedCount={customerPurchasedCodes.size}
          />

          {/* Sticky Search Bar positioned directly above product containers for easy access */}
          <CatalogSearchBar
            value={filters.search}
            onChange={(value) => handleFilterChange({ search: value })}
            totalResults={filteredProducts.length}
            totalProducts={products.length}
            products={products}
            onAddAllFiltered={handleAddAllFilteredToCart}
            hasSelectedClient={Boolean(selectedOrderClient)}
            selectedClientName={selectedOrderClient?.razaoSocial}
            customerPurchasedCount={customerPurchasedCodes.size}
            onlyCustomerHistory={Boolean(filters.onlyCustomerHistory)}
            onToggleCustomerHistory={() =>
              handleFilterChange({ onlyCustomerHistory: !filters.onlyCustomerHistory })
            }
            onOpenClientPurchases={() => {
              if (selectedOrderClient) {
                setIsClientHistoryModalOpen(true);
              }
            }}
            isUnitPriceSortActive={filters.sort === 'unit-price-asc'}
            onToggleUnitPriceSort={() =>
              handleFilterChange({
                sort: filters.sort === 'unit-price-asc' ? 'description' : 'unit-price-asc',
              })
            }
            isMostOrderedSortActive={filters.sort === 'most-ordered'}
            onToggleMostOrderedSort={() =>
              handleFilterChange({
                sort: filters.sort === 'most-ordered' ? 'description' : 'most-ordered',
              })
            }
          />

          {/* Main Catalog View */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-6 sm:pb-8 flex-1 w-full flex flex-col justify-between">
            {paginatedProducts.length > 0 ? (
              <>
                {catalogViewMode === 'full_list' ? (
                  <div
                    id="products-catalog-grid"
                    className={`grid ${
                      catalogGridColumns === 4
                        ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5 lg:gap-4 items-stretch'
                        : catalogGridColumns === 3
                        ? 'grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 lg:gap-5 items-stretch'
                        : 'grid-cols-1 md:grid-cols-2 gap-8 items-start'
                    }`}
                  >
                    {paginatedProducts.map((product) => (
                      <ProductCard
                        key={product.code}
                        product={product}
                        inCartQty={cartMap.get(product.code) || 0}
                        isLowestUnitPrice={lowestUnitPriceCodes.has(product.code)}
                        isOutOfStock={outOfStockCodes.has(product.code)}
                        isPurchasedByCustomer={customerPurchasedCodes.has(
                          String(product.code).trim()
                        )}
                        gridColumns={catalogGridColumns}
                        onAddToCart={handleAddToCart}
                        onUpdateQty={handleSetQuantity}
                        onRemoveFromCart={handleRemoveItem}
                        onOpenImageModal={setModalProduct}
                        onNotify={handleShowNotification}
                        onExcludeFromFilter={handleExcludeFromFilter}
                      />
                    ))}
                  </div>
                ) : (
                  <ProductQuickOrderTable
                    products={paginatedProducts}
                    cartMap={cartMap}
                    lowestUnitPriceCodes={lowestUnitPriceCodes}
                    outOfStockCodes={outOfStockCodes}
                    customerPurchasedCodes={customerPurchasedCodes}
                    onAddToCart={handleAddToCart}
                    onUpdateQty={handleSetQuantity}
                    onRemoveFromCart={handleRemoveItem}
                    onOpenImageModal={setModalProduct}
                    onNotify={(msg) => handleShowNotification(msg)}
                    onOpenCart={() => setIsCartOpen(true)}
                  />
                )}

                <div className="mt-8">
                  <Pagination
                    currentPage={safeCurrentPage}
                    totalPages={totalPages}
                    pageSize={pageSize}
                    totalItems={filteredProducts.length}
                    onPageChange={(p) => {
                      setCurrentPage(p);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onPageSizeChange={(size) => {
                      setPageSize(size);
                      setCurrentPage(1);
                    }}
                  />
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-16 px-6 text-center">
                <div className="w-16 h-16 rounded-2xl bg-slate-200/80 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 mb-4">
                  {filters.onlyCart ? (
                    <PackageX className="w-8 h-8" />
                  ) : (
                    <Search className="w-8 h-8" />
                  )}
                </div>
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">
                  {filters.onlyCart ? 'Seu carrinho está vazio' : 'Nenhum produto encontrado'}
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 max-w-md">
                  {filters.onlyCart
                    ? 'Adicione itens do catálogo para vê-los listados aqui.'
                    : 'Tente ajustar os termos de pesquisa ou limpar os filtros ativos.'}
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold transition-all shadow-md shadow-blue-200 dark:shadow-none cursor-pointer"
                >
                  {filters.onlyCart ? 'Exibir todos os produtos' : 'Limpar todos os filtros'}
                </button>
              </div>
            )}
          </div>

          {/* Sticky Quick-Action Footer when Somente Carrinho filter is active */}
          {filters.onlyCart && cart.length > 0 && (
            <div
              id="sticky-cart-filter-footer"
              className="sticky bottom-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-xl px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3 animate-fade-in"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <ShoppingCart className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    Itens no Carrinho:{' '}
                    <strong className="text-slate-800 dark:text-slate-200 font-bold">
                      {cartTotalCount} un. ({cart.length}{' '}
                      {cart.length === 1 ? 'produto' : 'produtos'})
                    </strong>
                  </div>
                  <div className="text-base sm:text-lg font-black text-blue-700 dark:text-blue-400 leading-tight">
                    Total: {formatBRL(cartTotal)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCartOpen(true)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-all cursor-pointer border border-slate-300 dark:border-slate-700"
                >
                  Abrir Carrinho
                </button>
                <button
                  type="button"
                  onClick={() => setIsOrderPdfModalOpen(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-emerald-600/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  Gerar Pedido
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {/* Footer with Configurações button */}
      <footer className="w-full py-6 px-4 sm:px-6 lg:px-8 border-t border-slate-200/80 dark:border-slate-800/80 bg-[#F1F5F9] dark:bg-slate-950 transition-colors">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <button
            id="btn-open-settings-footer"
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            aria-label="Configurações"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 shadow-xs text-sm font-bold transition-all active:scale-95 cursor-pointer"
          >
            <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
            <span>Configurações</span>
          </button>
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            BASE DE DADOS: PLANILHA REVAL ATIVA
          </span>
        </div>
      </footer>

      {/* Drawers & Modals */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onSetQuantity={handleSetQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onOpenImageModal={setModalProduct}
        onOpenPdfCatalog={() => {
          setIsCartOpen(false);
          setEditingPdf(null);
          setIsCatalogPdfModalOpen(true);
        }}
        onOpenOrderPdf={() => {
          setIsCartOpen(false);
          setIsOrderPdfModalOpen(true);
        }}
      />

      <OrderPdfModal
        isOpen={isOrderPdfModalOpen}
        onClose={() => setIsOrderPdfModalOpen(false)}
        items={cart}
      />

      <CatalogPdfModal
        isOpen={isCatalogPdfModalOpen}
        onClose={() => setIsCatalogPdfModalOpen(false)}
        items={editingPdf ? editingPdf.items : cart}
        initialPdf={editingPdf}
        onSaveToArchive={handleSavePdfToArchive}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        theme={theme}
        onThemeChange={setTheme}
        onRefreshData={() => fetchProducts(true)}
        isRefreshing={isRefreshing}
        totalProducts={products.length}
        lastUpdated={lastUpdated}
        onSyncClientsFromSheet={() => handleSyncClients(true)}
        isSyncingClients={isSyncingClients}
        totalClients={clients.length}
        lastClientsSync={lastClientsSync}
        onOpenPasteCodesModal={() => {
          setIsSettingsOpen(false);
          setIsPasteCodesModalOpen(true);
        }}
        gridColumns={catalogGridColumns}
        onGridColumnsChange={setCatalogGridColumns}
      />

      <ProductImageModal
        product={modalProduct}
        isLowestUnitPrice={modalProduct ? lowestUnitPriceCodes.has(modalProduct.code) : false}
        isOutOfStock={modalProduct ? outOfStockCodes.has(modalProduct.code) : false}
        onToggleOutOfStock={handleToggleOutOfStock}
        onClose={() => setModalProduct(null)}
        onNotify={handleShowNotification}
      />

      <PasteCodesCatalogModal
        isOpen={isPasteCodesModalOpen}
        onClose={() => setIsPasteCodesModalOpen(false)}
        products={products}
        onGenerateCatalog={handleGenerateCatalogFromCodes}
      />

      <ClientPurchaseHistoryModal
        client={selectedOrderClient}
        isOpen={isClientHistoryModalOpen}
        purchasesVersion={purchasesVersion}
        onClose={() => setIsClientHistoryModalOpen(false)}
        onOpenPurchasesForClient={handleOpenPurchasesForClient}
        onPurchasesChanged={() => setPurchasesVersion((v) => v + 1)}
      />

      <ProductScrollNavigator activeTab={activeTab} />
      <SmartVocabularyOverlay />

      {/* Toast Notification */}
      {notification && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-70 max-w-sm bg-slate-900 dark:bg-slate-800 text-white rounded-2xl p-4 shadow-2xl border border-slate-700 flex items-start gap-3 animate-fade-in"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold leading-snug">{notification.text}</p>
            {notification.subtext && (
              <p className="text-xs text-slate-300 mt-0.5 leading-snug">{notification.subtext}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
