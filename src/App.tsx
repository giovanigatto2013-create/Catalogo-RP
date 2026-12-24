import React, { useState, useEffect, useMemo, useCallback, useDeferredValue } from 'react';
import { Product, CartItem, FilterState, SortField, ActiveTab, SavedCatalogPdf, Client, CatalogViewMode, CatalogGridColumns, TableViewMode } from './types';
import { normalizeText, formatBRL, cleanSearchQuery, extractSearchableWords } from './utils/parser';
import { useTheme } from './utils/theme';
import { getCachedProducts, saveCachedProducts } from './utils/dbStorage';
import { loadCatalogProducts } from './utils/productService';
import {
  loadSavedPdfs,
  addSavedPdf,
  updateSavedPdf as updateSavedPdfStorage,
  deleteSavedPdf as deleteSavedPdfStorage,
  exportSavedPdfsToJson,
  savePdfsList,
} from './utils/savedPdfsStorage';
import {
  loadClients,
  saveClients,
  addClient as addClientStorage,
  addClientsBulk as addClientsBulkStorage,
  updateClient as updateClientStorage,
  deleteClient as deleteClientStorage,
  addClientAsync,
  updateClientAsync,
  deleteClientAsync,
  syncClientsFromSheet,
  getLastClientsSyncTime,
  testSaveDatabaseRoundtrip,
} from './utils/clientsStorage';
import { getOutOfStockCodes, toggleProductStockStatus, syncStockFromDatabase } from './utils/stockStorage';
import { syncPurchasesFromDatabase, getClientPurchases } from './utils/purchasesStorage';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { CatalogSearchBar } from './components/CatalogSearchBar';
import { ProductCard } from './components/ProductCard';
import { ProductQuickOrderTable } from './components/ProductQuickOrderTable';
import { CartDrawer } from './components/CartDrawer';
import { Pagination } from './components/Pagination';
import { ProductImageModal } from './components/ProductImageModal';
import { SettingsModal } from './components/SettingsModal';
import { CatalogPdfModal } from './components/CatalogPdfModal';
import { OrderPdfModal } from './components/OrderPdfModal';
import { SavedPdfsArchive } from './components/SavedPdfsArchive';
import { ClientsView } from './components/ClientsView';
import { PurchasesView } from './components/PurchasesView';
import { DraftsView } from './components/DraftsView';
import { ClientPurchaseHistoryModal } from './components/ClientPurchaseHistoryModal';
import { PasteCodesCatalogModal } from './components/PasteCodesCatalogModal';
import { ProductScrollNavigator } from './components/ProductScrollNavigator';
import { SmartVocabularyOverlay } from './components/SmartVocabularyOverlay';
import { LoadingState } from './components/LoadingState';
import { ErrorState } from './components/ErrorState';
import { PackageOpen, ShoppingBag, CheckCircle2, FileText, ArrowRight, X, Sparkles, Settings, History } from 'lucide-react';
import { extractStatusOptions, isProductMatchingStatus, getStatusBadges } from './utils/statusBadgeHelper';
import { syncCartItemsWithDatabase, findProductInCatalog } from './utils/cartSync';

const CART_STORAGE_KEY = 'catalogo_reval_cart_v1';

const sortCartByDescription = (items: CartItem[]): CartItem[] => {
  return [...items].sort((a, b) => {
    const cmp = (a.product.description || '').localeCompare(b.product.description || '', 'pt-BR');
    if (cmp !== 0) return cmp;
    return (a.product.code || '').localeCompare(b.product.code || '');
  });
};

export default function App() {
  const { theme, setTheme } = useTheme();
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Active Tab state: 'catalog' or 'saved_pdfs'
  const [activeTab, setActiveTab] = useState<ActiveTab>('catalog');

  // View mode states: Modo Lista Completa ('full_list') vs Modo Tabela ('quick_table' / 'table')
  const [catalogViewMode, setCatalogViewMode] = useState<CatalogViewMode>(() => {
    try {
      const saved = localStorage.getItem('catalogo_reval_catalog_view_mode');
      return (saved as CatalogViewMode) || 'full_list';
    } catch {
      return 'full_list';
    }
  });

  const [catalogGridColumns, setCatalogGridColumns] = useState<CatalogGridColumns>(() => {
    try {
      const saved = localStorage.getItem('catalogo_reval_catalog_grid_columns');
      if (saved === '3') return 3;
      if (saved === '4') return 4;
      return 2;
    } catch {
      return 2;
    }
  });

  const handleCatalogGridColumnsChange = useCallback((cols: CatalogGridColumns) => {
    setCatalogGridColumns(cols);
    try {
      localStorage.setItem('catalogo_reval_catalog_grid_columns', String(cols));
    } catch {
      // ignore storage errors
    }
  }, []);

  const [ordersViewMode, setOrdersViewMode] = useState<TableViewMode>(() => {
    try {
      const saved = localStorage.getItem('catalogo_reval_orders_view_mode');
      return (saved as TableViewMode) || 'full_list';
    } catch {
      return 'full_list';
    }
  });

  const [clientsViewMode, setClientsViewMode] = useState<TableViewMode>(() => {
    try {
      const saved = localStorage.getItem('catalogo_reval_clients_view_mode');
      return (saved as TableViewMode) || 'full_list';
    } catch {
      return 'full_list';
    }
  });

  const handleViewModeChange = (mode: CatalogViewMode | TableViewMode) => {
    if (activeTab === 'catalog') {
      const targetMode: CatalogViewMode = mode === 'table' ? 'quick_table' : (mode as CatalogViewMode);
      setCatalogViewMode(targetMode);
      try {
        localStorage.setItem('catalogo_reval_catalog_view_mode', targetMode);
      } catch {}
    } else if (activeTab === 'saved_pdfs') {
      const targetMode: TableViewMode = (mode === 'quick_table' || mode === 'table') ? 'table' : 'full_list';
      setOrdersViewMode(targetMode);
      try {
        localStorage.setItem('catalogo_reval_orders_view_mode', targetMode);
      } catch {}
    } else if (activeTab === 'clients') {
      const targetMode: TableViewMode = (mode === 'quick_table' || mode === 'table') ? 'table' : 'full_list';
      setClientsViewMode(targetMode);
      try {
        localStorage.setItem('catalogo_reval_clients_view_mode', targetMode);
      } catch {}
    }
  };

  const handleOrdersViewModeChange = (mode: TableViewMode) => {
    setOrdersViewMode(mode);
    try {
      localStorage.setItem('catalogo_reval_orders_view_mode', mode);
    } catch {}
  };

  const handleClientsViewModeChange = (mode: TableViewMode) => {
    setClientsViewMode(mode);
    try {
      localStorage.setItem('catalogo_reval_clients_view_mode', mode);
    } catch {}
  };

  const currentTabEffectiveViewMode: CatalogViewMode =
    activeTab === 'catalog'
      ? catalogViewMode
      : activeTab === 'saved_pdfs'
      ? (ordersViewMode === 'table' ? 'quick_table' : 'full_list')
      : (clientsViewMode === 'table' ? 'quick_table' : 'full_list');

  // Saved PDFs archive state
  const [savedPdfs, setSavedPdfs] = useState<SavedCatalogPdf[]>(() => loadSavedPdfs());
  const [activePdfForModal, setActivePdfForModal] = useState<SavedCatalogPdf | null>(null);
  const [pdfModalItems, setPdfModalItems] = useState<CartItem[]>([]);

  // Clients state persisted to localStorage
  const [clients, setClients] = useState<Client[]>(() => loadClients());
  const [isSyncingClients, setIsSyncingClients] = useState(false);
  const [lastClientsSync, setLastClientsSync] = useState<string | null>(() => getLastClientsSyncTime());

  // Out of stock product codes persisted to localStorage and server database
  const [outOfStockCodes, setOutOfStockCodes] = useState<Set<string>>(() => getOutOfStockCodes());

  // Selected client for generating orders and displaying neon blue border on historical purchases
  const [selectedOrderClient, setSelectedOrderClient] = useState<Client | null>(() => {
    try {
      const savedId = localStorage.getItem('catalogo_reval_order_customer_id');
      const savedName = localStorage.getItem('catalogo_reval_order_customer_name');
      if (!savedId && !savedName) return null;
      const allClients = loadClients();
      if (savedId) {
        const found = allClients.find((c) => c.id === savedId);
        if (found) return found;
      }
      if (savedName) {
        const found = allClients.find((c) => c.razaoSocial === savedName);
        if (found) return found;
        return {
          id: savedId || 'temp-client',
          razaoSocial: savedName,
          nomeFantasia: savedName,
          cnpjCpf: '',
          telefone: localStorage.getItem('catalogo_reval_order_customer_phone') || '',
          email: '',
          cidade: '',
          estado: '',
          status: 'Ativo',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      return null;
    } catch {
      return null;
    }
  });

  const [purchasesVersion, setPurchasesVersion] = useState<number>(0);
  const [isClientHistoryModalOpen, setIsClientHistoryModalOpen] = useState(false);

  // Computa os códigos de produtos já comprados pelo cliente ativo usando a aba/dados de Comprados
  const customerPurchasedCodes = useMemo(() => {
    if (!selectedOrderClient) return new Set<string>();
    const batches = getClientPurchases(selectedOrderClient.id, selectedOrderClient.razaoSocial);
    const rawCodes = new Set<string>();
    const noZeroCodes = new Set<string>();
    batches.forEach((batch) => {
      batch.items?.forEach((item) => {
        if (item.code) {
          const trimmed = String(item.code).trim();
          rawCodes.add(trimmed);
          const stripped = trimmed.replace(/^0+/, '');
          if (stripped) noZeroCodes.add(stripped);
        }
      });
    });

    if (products.length === 0) return rawCodes;

    const matchedProductCodes = new Set<string>();
    for (let i = 0; i < products.length; i++) {
      const pCode = String(products[i].code || '').trim();
      if (!pCode) continue;
      const pStripped = pCode.replace(/^0+/, '');
      if (rawCodes.has(pCode) || (pStripped && noZeroCodes.has(pStripped))) {
        matchedProductCodes.add(pCode);
      }
    }
    return matchedProductCodes;
  }, [selectedOrderClient, purchasesVersion, clients, products]);

  // Selected client for Comprados tab
  const [selectedPurchasesClientId, setSelectedPurchasesClientId] = useState<string | null>(null);

  const handleOpenPurchasesForClient = (client: Client) => {
    setSelectedPurchasesClientId(client.id);
    setActiveTab('purchases');
  };

  useEffect(() => {
    syncStockFromDatabase().then((codes) => {
      if (codes && codes.size > 0) {
        setOutOfStockCodes(codes);
      }
    });
  }, []);

  // Set of product codes temporarily excluded from the current filter
  const [excludedProductCodes, setExcludedProductCodes] = useState<Set<string>>(new Set());

  // Cart state persisted to localStorage
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? sortCartByDescription(parsed) : [];
    } catch {
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [isOrderPdfModalOpen, setIsOrderPdfModalOpen] = useState(false);
  const [isPasteCodesModalOpen, setIsPasteCodesModalOpen] = useState(false);
  const [modalProduct, setModalProduct] = useState<Product | null>(null);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    subtext?: string;
    count?: number;
    type?: 'success' | 'info';
    showCartActions?: boolean;
  } | null>(null);

  const handleShowNotification = (text: string, subtext?: string) => {
    setToastMessage({
      text,
      subtext,
      showCartActions: false,
    });
    setTimeout(() => {
      setToastMessage((cur) => (cur?.text === text ? null : cur));
    }, 4000);
  };

  // Filter state
  const [filters, setFilters] = useState<FilterState>({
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
  });

  // Defer search and price filter for silky-smooth UI responsiveness
  const deferredSearch = useDeferredValue(filters.search);
  const deferredPriceFilterValue = useDeferredValue(filters.priceFilterValue);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);

  // Save cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (e) {
      console.warn('Failed to save cart to localStorage:', e);
    }
  }, [cart]);

  // Sincronização automática contínua: atualiza os preços e dados dos produtos na sacola conforme o banco de dados
  useEffect(() => {
    if (products.length === 0 || cart.length === 0) return;

    setCart((prevCart) => {
      const { syncedItems, priceChangedCount } = syncCartItemsWithDatabase(prevCart, products);
      if (priceChangedCount > 0) {
        console.log(`[Sacola] Sincronização automática com banco de dados: ${priceChangedCount} produto(s) atualizados.`);
        return sortCartByDescription(syncedItems);
      }
      const isDifferent = prevCart.some((it, idx) => {
        const synced = syncedItems[idx];
        if (!synced) return true;
        return (
          it.product.price !== synced.product.price ||
          it.product.unitPrice !== synced.product.unitPrice ||
          it.product.packaging !== synced.product.packaging ||
          it.product.description !== synced.product.description
        );
      });
      return isDifferent ? sortCartByDescription(syncedItems) : prevCart;
    });
  }, [products]);

  // Load from IndexedDB on initial mount for instant load if available
  useEffect(() => {
    let isMounted = true;
    getCachedProducts().then((cached) => {
      if (isMounted && cached && cached.products.length > 0) {
        const sorted = [...cached.products].sort((a, b) =>
          a.description.localeCompare(b.description, 'pt-BR')
        );
        setProducts(sorted);
        setLastUpdated(new Date(cached.timestamp));
        setIsLoading(false);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch products with multi-tier fallback and IndexedDB persistence
  const fetchProducts = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    } else if (products.length === 0) {
      setIsLoading(true);
    }
    setError(null);

    try {
      const result = await loadCatalogProducts(isManualRefresh);
      if (result.products && result.products.length > 0) {
        const sorted = [...result.products].sort((a, b) =>
          a.description.localeCompare(b.description, 'pt-BR')
        );
        setProducts(sorted);
        setLastUpdated(result.lastUpdated);
        setError(null);
        setIsLoading(false);
        setIsRefreshing(false);

        // Save to IndexedDB asynchronously
        saveCachedProducts(result.products).catch((err) => {
          console.warn('Failed to save to IndexedDB:', err);
        });
        return;
      } else {
        throw new Error('Nenhum produto válido encontrado no catálogo.');
      }
    } catch (err: any) {
      console.error('Error loading products catalog:', err);

      // If we already have products in memory or IndexedDB, do not lock the screen with error
      if (products.length > 0) {
        setToastMessage({
          text: 'Não foi possível atualizar com os dados mais recentes.',
          subtext: 'Exibindo dados armazenados anteriormente.',
          type: 'info',
        });
        setTimeout(() => setToastMessage(null), 4000);
      } else {
        setError(
          err?.message ||
            'Não foi possível carregar os produtos do catálogo. Verifique sua conexão e tente novamente.'
        );
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [products.length]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  // Extract unique categories from catalog
  const categories = useMemo(() => {
    const cats = new Set<string>();
    for (let i = 0; i < products.length; i++) {
      if (products[i].category) cats.add(products[i].category);
    }
    return Array.from(cats).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [products]);

  // Base products filtered by search query, category, barcode, onlyCart (before supplier filter)
  const searchMatchingProducts = useMemo(() => {
    let result = filters.onlyCart
      ? cart
          .filter((item) => item.quantity > 0 && item.product && item.product.code)
          .map((item) => item.product)
      : products;
    const rawSearch = deferredSearch.trim();

    // Search filter - contains all terms regardless of order, with special support for numeric code searches
    if (rawSearch) {
      const codeCandidate = rawSearch.replace(/^(c[oó]digo|cod\.?|#)\s*/i, '').trim();
      const isPureDigits = /^\d+$/.test(codeCandidate);
      const cleanDigits = codeCandidate.replace(/^0+/, '');

      // Ao digitar um código no campo de pesquisa: se houver correspondência exata de código, mostra SOMENTE o item pertencente ao código
      const exactCodeMatches = result.filter((p) => {
        const pCodeClean = (p.code || '').replace(/^0+/, '');
        return (
          p.code === codeCandidate ||
          (cleanDigits && pCodeClean === cleanDigits) ||
          p.code.toLowerCase() === codeCandidate.toLowerCase()
        );
      });

      if (exactCodeMatches.length > 0) {
        result = exactCodeMatches;
      } else if (isPureDigits && cleanDigits) {
        // 2. Se o usuário estiver digitando o início de um código: filtra apenas produtos cujo código começa com os dígitos
        const prefixCodeMatches = result.filter((p) => {
          const pCodeClean = (p.code || '').replace(/^0+/, '');
          return (
            (p.code && p.code.startsWith(codeCandidate)) ||
            (cleanDigits && pCodeClean.startsWith(cleanDigits))
          );
        });

        if (prefixCodeMatches.length > 0) {
          result = prefixCodeMatches;
        } else if (codeCandidate.length >= 8) {
          // 3. Se for código de barras longo (EAN/GTIN >= 8 dígitos)
          const barcodeMatches = result.filter((p) => {
            if (!p.barcode) return false;
            const cleanBc = p.barcode.replace(/[\s.-]/g, '');
            return cleanBc === codeCandidate || cleanBc.includes(codeCandidate);
          });
          result = barcodeMatches;
        } else {
          // Código numérico não encontrado
          result = [];
        }
      } else {
        // Busca textual por palavras/termos (com suporte nativo a '/', ',' e decimais)
        const cleanedQuery = cleanSearchQuery(rawSearch);
        const normalizedSearch = normalizeText(cleanedQuery || rawSearch);
        const rawNormalizedSearch = normalizeText(rawSearch);
        const searchTokens = normalizedSearch.split(/\s+/).filter(Boolean);

        if (searchTokens.length > 0) {
          result = result.filter((p) => {
            const normDesc = p.normDesc || normalizeText(p.description);

            // 1. Correspondência direta se a frase pesquisada completa estiver na descrição
            if (rawNormalizedSearch && normDesc.includes(rawNormalizedSearch)) return true;
            if (normalizedSearch && normDesc.includes(normalizedSearch)) return true;

            // 1.1. Correspondência com variantes de vírgula e ponto (ex: 2,5 vs 2.5)
            const normDescDot = normDesc.replace(/,/g, '.');
            const searchDot = normalizedSearch.replace(/,/g, '.');
            if (searchDot && normDescDot.includes(searchDot)) return true;

            // 1.2. Correspondência com espaços flexíveis ao redor de barra (ex: "1/4" casa com "1 / 4")
            const normDescSlashNoSpace = normDesc.replace(/\s*\/\s*/g, '/');
            const searchSlashNoSpace = normalizedSearch.replace(/\s*\/\s*/g, '/');
            if (searchSlashNoSpace && normDescSlashNoSpace.includes(searchSlashNoSpace)) return true;

            // 2. Extração inteligente de palavras preservando '/', ',' e '.'
            const descWords = extractSearchableWords(p.description);
            const otherWords = extractSearchableWords(
              `${p.code} ${p.supplier} ${p.category} ${p.packaging} ${p.reference || ''} ${p.barcode || ''}`
            );
            const allWords = descWords.concat(otherWords);

            return searchTokens.every((tok) => {
              const tokComma = tok.replace(/\./g, ',');
              const tokDot = tok.replace(/,/g, '.');
              const tokNoSlash = tok.replace(/\//g, '');

              // Uma palavra deve começar com o termo pesquisado (ou suas variantes com vírgula/ponto/barra)
              if (
                allWords.some(
                  (w) =>
                    w.startsWith(tok) ||
                    w.startsWith(tokComma) ||
                    w.startsWith(tokDot) ||
                    (tokNoSlash && w.startsWith(tokNoSlash))
                )
              ) {
                return true;
              }

              if (p.code && p.code.toLowerCase().includes(tok)) return true;
              if (p.barcode && p.barcode.includes(tok)) return true;
              if (p.reference && normalizeText(p.reference).includes(tok)) return true;
              return false;
            });
          });
        }
      }
    }

    // Category filter
    if (filters.category) {
      result = result.filter((p) => p.category === filters.category);
    }

    // Price value filter ("até determinado valor", "unitário até", or "a partir de")
    const rawPriceInput = deferredPriceFilterValue.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
    if (rawPriceInput) {
      let normalizedPrice = rawPriceInput;
      if (normalizedPrice.includes(',') && normalizedPrice.includes('.')) {
        normalizedPrice = normalizedPrice.replace(/\./g, '').replace(',', '.');
      } else if (normalizedPrice.includes(',')) {
        normalizedPrice = normalizedPrice.replace(',', '.');
      }
      const targetPrice = parseFloat(normalizedPrice);
      if (!isNaN(targetPrice) && targetPrice >= 0) {
        if (filters.priceFilterMode === 'from') {
          result = result.filter((p) => p.price >= targetPrice);
        } else if (filters.priceFilterMode === 'unit_up_to') {
          result = result.filter((p) => {
            const unitP = typeof p.unitPrice === 'number' && p.unitPrice > 0 ? p.unitPrice : p.price;
            return unitP > 0 && unitP <= targetPrice;
          });
        } else {
          result = result.filter((p) => p.price <= targetPrice);
        }
      }
    }

    // Garantia estrita: se onlyCart estiver selecionado, NENHUM produto fora da sacola pode passar
    if (filters.onlyCart) {
      const activeCartCodes = new Set(
        cart
          .filter((item) => item.quantity > 0 && item.product && item.product.code)
          .map((item) => String(item.product.code).trim())
      );
      result = result.filter(
        (p) => p && p.code && activeCartCodes.has(String(p.code).trim())
      );
    }

    // Filtro Histórico: mostra somente os itens que o cliente selecionado já comprou em seu histórico
    if (filters.onlyCustomerHistory && selectedOrderClient) {
      result = result.filter(
        (p) => p && p.code && customerPurchasedCodes.has(String(p.code).trim())
      );
    }

    return result;
  }, [
    products,
    cart,
    filters.onlyCart,
    filters.onlyCustomerHistory,
    selectedOrderClient,
    customerPurchasedCodes,
    deferredSearch,
    filters.category,
    filters.priceFilterMode,
    deferredPriceFilterValue,
  ]);

  // Extract suppliers / brands dynamically belonging to the products matching current search
  const { suppliers, supplierProductCounts } = useMemo(() => {
    const suppCounts: Record<string, number> = {};
    for (let i = 0; i < searchMatchingProducts.length; i++) {
      const supp = searchMatchingProducts[i].supplier;
      if (supp) {
        suppCounts[supp] = (suppCounts[supp] || 0) + 1;
      }
    }

    const suppList = Object.keys(suppCounts).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return {
      suppliers: suppList,
      supplierProductCounts: suppCounts,
    };
  }, [searchMatchingProducts]);

  // Extract statuses dynamically belonging to the products matching current search
  const { statuses, statusProductCounts } = useMemo(() => {
    return extractStatusOptions(searchMatchingProducts);
  }, [searchMatchingProducts]);

  // Filter and sort products (applies multi-supplier and multi-status secondary filters and sorting)
  const filteredProducts = useMemo(() => {
    let result = searchMatchingProducts;
    const rawSearch = deferredSearch.trim();

    // Secondary filter: Fornecedor (supports multi-selection of suppliers)
    const activeSuppliers =
      filters.selectedSuppliers && filters.selectedSuppliers.length > 0
        ? filters.selectedSuppliers
        : filters.supplier
        ? [filters.supplier]
        : [];

    if (activeSuppliers.length > 0) {
      const supplierSet = new Set(activeSuppliers);
      result = result.filter((p) => p.supplier && supplierSet.has(p.supplier));
    }

    // Secondary filter: Status (supports multi-selection of statuses)
    if (filters.selectedStatuses && filters.selectedStatuses.length > 0) {
      result = result.filter((p) =>
        isProductMatchingStatus(p, filters.selectedStatuses!)
      );
    }

    // Exclude manually excluded products from the current filter
    if (excludedProductCodes.size > 0) {
      result = result.filter((p) => !excludedProductCodes.has(p.code));
    }

    // Sorting & Relevance Ranking
    const isPureDigits = /^\d+$/.test(rawSearch);
    const cleanDigits = rawSearch.replace(/^0+/, '');
    const cleanedSearch = cleanSearchQuery(rawSearch);
    const normalizedSearch = cleanedSearch ? normalizeText(cleanedSearch) : (rawSearch ? normalizeText(rawSearch) : '');
    const rawNormalizedSearch = rawSearch ? normalizeText(rawSearch) : '';
    const searchTokens = normalizedSearch ? normalizedSearch.split(/\s+/).filter(Boolean) : [];

    const getEffectiveUnitPrice = (p: Product): number =>
      typeof p.unitPrice === 'number' && p.unitPrice > 0 ? p.unitPrice : p.price;

    const isDatabaseBestSeller = (p: Product): boolean => {
      if (p.status && getStatusBadges(p.status).some((b) => b.id === 'mais_vendido')) {
        return true;
      }
      return Boolean(p.statuses && p.statuses.some((s) => /mais\s*vendid/i.test(s)));
    };

    // Helper for secondary sort order (chosen by the user or default Descrição A-Z)
    const compareSecondary = (a: Product, b: Product, sortField: SortField) => {
      switch (sortField) {
        case 'description': {
          const cmp = a.description.localeCompare(b.description, 'pt-BR');
          if (cmp !== 0) return cmp;
          return a.code.localeCompare(b.code);
        }
        case 'code': {
          const numA = parseInt(a.code, 10);
          const numB = parseInt(b.code, 10);
          if (!isNaN(numA) && !isNaN(numB) && numA !== numB) return numA - numB;
          return a.code.localeCompare(b.code);
        }
        case 'unit-price-asc': {
          const unitA = getEffectiveUnitPrice(a);
          const unitB = getEffectiveUnitPrice(b);
          const validA = unitA > 0 ? 0 : 1;
          const validB = unitB > 0 ? 0 : 1;
          if (validA !== validB) return validA - validB;
          if (Math.abs(unitA - unitB) >= 0.0001) return unitA - unitB;
          return a.description.localeCompare(b.description, 'pt-BR');
        }
        case 'most-ordered': {
          const bestA = isDatabaseBestSeller(a) ? 0 : 1;
          const bestB = isDatabaseBestSeller(b) ? 0 : 1;
          if (bestA !== bestB) return bestA - bestB;
          return a.description.localeCompare(b.description, 'pt-BR');
        }
        case 'price-asc':
          return a.price - b.price || a.description.localeCompare(b.description, 'pt-BR');
        case 'price-desc':
          return b.price - a.price || a.description.localeCompare(b.description, 'pt-BR');
        case 'category':
          return a.category.localeCompare(b.category, 'pt-BR') || a.description.localeCompare(b.description, 'pt-BR');
        case 'supplier':
          return a.supplier.localeCompare(b.supplier, 'pt-BR') || a.description.localeCompare(b.description, 'pt-BR');
        default:
          return a.description.localeCompare(b.description, 'pt-BR');
      }
    };

    const sorted = [...result];

    // Ao digitar no campo de busca / filtro de pesquisa:
    if (rawSearch) {
      if (!isPureDigits && searchTokens.length > 0) {
        // Priorização inteligente:
        // Quando digitado "Cola Escolar", mostrar primeiramente em ordem A-Z os respectivos produtos
        const getSearchPriority = (p: Product) => {
          const normDesc = p.normDesc || normalizeText(p.description);
          const descWords = extractSearchableWords(p.description);

          // Nível 1: Descrição começa exatamente com a expressão pesquisada (ex.: "Cola Escolar 40g...")
          if (
            (rawNormalizedSearch && normDesc.startsWith(rawNormalizedSearch)) ||
            (normalizedSearch && normDesc.startsWith(normalizedSearch))
          ) {
            return 1;
          }

          // Nível 2: Descrição contém a expressão pesquisada completa em qualquer posição (ex.: "... Cola Escolar ...")
          if (
            (rawNormalizedSearch && normDesc.includes(rawNormalizedSearch)) ||
            (normalizedSearch && normDesc.includes(normalizedSearch)) ||
            (normalizedSearch && normDesc.replace(/,/g, '.').includes(normalizedSearch.replace(/,/g, '.'))) ||
            (normalizedSearch && normDesc.replace(/\s*\/\s*/g, '/').includes(normalizedSearch.replace(/\s*\/\s*/g, '/')))
          ) {
            return 2;
          }

          // Nível 3: Descrição começa com o primeiro termo (ex.: "Cola", "1/4", "2,5") e contém todos os outros termos na descrição
          const firstTok = searchTokens[0];
          const allInDesc = searchTokens.every((tok) => {
            const tokComma = tok.replace(/\./g, ',');
            const tokDot = tok.replace(/,/g, '.');
            const tokNoSlash = tok.replace(/\//g, '');
            return descWords.some(
              (w) =>
                w.startsWith(tok) ||
                w.startsWith(tokComma) ||
                w.startsWith(tokDot) ||
                (tokNoSlash && w.startsWith(tokNoSlash))
            );
          });
          const firstInDesc =
            descWords.length > 0 &&
            firstTok &&
            (descWords[0].startsWith(firstTok) ||
              descWords[0].startsWith(firstTok.replace(/\./g, ',')) ||
              descWords[0].startsWith(firstTok.replace(/,/g, '.')));
          if (firstInDesc && allInDesc) {
            return 3;
          }

          // Nível 4: Todos os termos da pesquisa estão presentes nas palavras da descrição
          if (allInDesc) return 4;

          // Nível 5: Termos encontrados em outros campos (fornecedor, categoria, referência, etc.)
          return 5;
        };

        if (filters.sort === 'unit-price-asc') {
          sorted.sort((a, b) => {
            const unitA = getEffectiveUnitPrice(a);
            const unitB = getEffectiveUnitPrice(b);
            const validA = unitA > 0 ? 0 : 1;
            const validB = unitB > 0 ? 0 : 1;
            if (validA !== validB) return validA - validB;
            if (Math.abs(unitA - unitB) >= 0.0001) return unitA - unitB;
            const priA = getSearchPriority(a);
            const priB = getSearchPriority(b);
            if (priA !== priB) return priA - priB;
            return a.description.localeCompare(b.description, 'pt-BR');
          });
          return sorted;
        }

        if (filters.sort === 'most-ordered') {
          sorted.sort((a, b) => {
            const bestA = isDatabaseBestSeller(a) ? 0 : 1;
            const bestB = isDatabaseBestSeller(b) ? 0 : 1;
            if (bestA !== bestB) return bestA - bestB;
            const priA = getSearchPriority(a);
            const priB = getSearchPriority(b);
            if (priA !== priB) return priA - priB;
            return a.description.localeCompare(b.description, 'pt-BR');
          });
          return sorted;
        }

        sorted.sort((a, b) => {
          const priA = getSearchPriority(a);
          const priB = getSearchPriority(b);
          if (priA !== priB) return priA - priB;
          return compareSecondary(a, b, filters.sort);
        });
        return sorted;
      }

      // Se for busca numérica/código, ordena pela comparação padrão
      sorted.sort((a, b) => compareSecondary(a, b, filters.sort));
      return sorted;
    }

    // Sempre classificar o catálogo em ordem alfabética Descrição (A → Z) por padrão
    sorted.sort((a, b) => compareSecondary(a, b, filters.sort));
    return sorted;
  }, [
    searchMatchingProducts,
    deferredSearch,
    filters.selectedSuppliers,
    filters.selectedStatuses,
    filters.supplier,
    filters.sort,
    excludedProductCodes,
  ]);

  // Reset to page 1 whenever filters change
  const handleFilterChange = (newFilters: Partial<FilterState>) => {
    setFilters((prev) => {
      const updated = { ...prev, ...newFilters };

      // Ao digitar no campo de pesquisa, classificar em ordem Descrição (A → Z),
      // preservando a escolha caso o usuário já tenha ativado ordenação rápida de busca
      if (newFilters.search !== undefined && newFilters.search.trim() !== '') {
        if (prev.sort !== 'unit-price-asc' && prev.sort !== 'most-ordered') {
          updated.sort = 'description';
        }
      }

      // Ao apagar texto presente no campo de pesquisa,
      // limpa automaticamente os fornecedores filtrados na última pesquisa
      const isSearchCleared =
        newFilters.search !== undefined &&
        newFilters.search.trim() === '' &&
        (prev.search.trim() !== '' ||
          (prev.selectedSuppliers && prev.selectedSuppliers.length > 0) ||
          Boolean(prev.supplier));

      if (isSearchCleared) {
        updated.selectedSuppliers = [];
        updated.supplier = '';
        if (prev.sort === 'unit-price-asc' || prev.sort === 'most-ordered') {
          updated.sort = 'description';
        }
      }

      return updated;
    });
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setFilters({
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
    });
    setExcludedProductCodes(new Set());
    setCurrentPage(1);
  };

  // Paginated items
  const totalPages = Math.ceil(filteredProducts.length / pageSize) || 1;
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, currentPage, pageSize]);

  // Identifica o menor preço unitário dentre os 12 primeiros resultados quando pesquisado algum produto
  const lowestUnitPriceCodes = useMemo(() => {
    const isSearchActive = Boolean(filters.search && filters.search.trim().length > 0);
    const isPriceFilterActive = Boolean(filters.priceFilterValue && filters.priceFilterValue.trim().length > 0);
    const isFilterActive = isSearchActive || isPriceFilterActive;

    if (!isFilterActive || filteredProducts.length === 0) {
      return new Set<string>();
    }

    // Avalia estritamente os 12 primeiros resultados
    const top12 = filteredProducts.slice(0, 12);
    let minPrice = Infinity;

    for (const p of top12) {
      const effectiveUnitPrice =
        typeof p.unitPrice === 'number' && p.unitPrice > 0 ? p.unitPrice : p.price;
      if (effectiveUnitPrice > 0 && effectiveUnitPrice < minPrice) {
        minPrice = effectiveUnitPrice;
      }
    }

    if (minPrice === Infinity) return new Set<string>();

    const codes = new Set<string>();
    for (const p of top12) {
      const effectiveUnitPrice =
        typeof p.unitPrice === 'number' && p.unitPrice > 0 ? p.unitPrice : p.price;
      if (Math.abs(effectiveUnitPrice - minPrice) < 0.001) {
        codes.add(p.code);
      }
    }

    return codes;
  }, [filteredProducts, filters.search, filters.priceFilterValue]);

  // Cart operations
  const cartMap = useMemo(() => {
    const map = new Map<string, number>();
    cart.forEach((item) => {
      map.set(item.product.code, item.quantity);
    });
    return map;
  }, [cart]);

  const cartTotal = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  }, [cart]);

  const cartTotalCount = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.quantity, 0);
  }, [cart]);

  const filteredNotInCartCount = useMemo(() => {
    return filteredProducts.filter((p) => !cartMap.has(p.code)).length;
  }, [filteredProducts, cartMap]);

  const isAllFilteredInCart = useMemo(() => {
    return filteredProducts.length > 0 && filteredNotInCartCount === 0;
  }, [filteredProducts.length, filteredNotInCartCount]);


  const handleAddAllFilteredToCart = useCallback(() => {
    if (filteredProducts.length === 0) return;

    const countTotal = filteredProducts.length;
    const notInCart = filteredProducts.filter((p) => !cartMap.has(p.code));

    setCart((prev) => {
      const existingMap = new Map(prev.map((item) => [item.product.code, item]));
      const result = [...prev];

      if (notInCart.length > 0) {
        // Add all missing items to cart with quantity 1 (using fresh database product info)
        notInCart.forEach((product) => {
          const dbProduct = findProductInCatalog(product.code, products) || product;
          const newItem = { product: dbProduct, quantity: 1 };
          result.push(newItem);
          existingMap.set(dbProduct.code, newItem);
        });
      } else {
        // If all are already in cart, increment each by +1 while ensuring latest db prices
        return sortCartByDescription(
          prev.map((item) => {
            const isFiltered = filteredProducts.some((p) => p.code === item.product.code);
            const dbProduct = findProductInCatalog(item.product.code, products) || item.product;
            return isFiltered ? { ...item, product: dbProduct, quantity: item.quantity + 1 } : item;
          })
        );
      }
      return sortCartByDescription(result);
    });

    const feedbackText =
      notInCart.length > 0
        ? `${notInCart.length} ${notInCart.length === 1 ? 'produto adicionado' : 'produtos adicionados'} à sacola!`
        : `+1 unidade adicionada em todos os ${countTotal} produtos!`;

    setToastMessage({
      text: feedbackText,
      subtext: `Total na sacola: ${cartTotalCount + (notInCart.length > 0 ? notInCart.length : countTotal)} itens`,
      count: notInCart.length > 0 ? notInCart.length : countTotal,
      type: 'success',
    });

    setTimeout(() => {
      setToastMessage((cur) => (cur?.text === feedbackText ? null : cur));
    }, 4000);
  }, [filteredProducts, cartMap, cartTotalCount, products]);

  const handleAddFilteredPagesToCart = useCallback(
    (pagesCount: number | 'all') => {
      if (filteredProducts.length === 0) return;

      const appliedPages =
        pagesCount === 'all'
          ? totalPages
          : Math.max(1, Math.min(pagesCount, totalPages));

      const targetProducts =
        pagesCount === 'all'
          ? filteredProducts
          : filteredProducts.slice(0, appliedPages * pageSize);

      if (targetProducts.length === 0) return;

      const targetCodes = new Set(targetProducts.map((p) => p.code));
      const notInCart = targetProducts.filter((p) => !cartMap.has(p.code));
      const countTotal = targetProducts.length;

      setCart((prev) => {
        const result = [...prev];

        if (notInCart.length > 0) {
          notInCart.forEach((product) => {
            const dbProduct = findProductInCatalog(product.code, products) || product;
            result.push({ product: dbProduct, quantity: 1 });
          });
          return sortCartByDescription(result);
        }

        return sortCartByDescription(
          prev.map((item) => {
            const isTarget = targetCodes.has(item.product.code);
            const dbProduct = findProductInCatalog(item.product.code, products) || item.product;
            return isTarget ? { ...item, product: dbProduct, quantity: item.quantity + 1 } : item;
          })
        );
      });

      const pageLabel =
        pagesCount === 'all'
          ? `todas as ${totalPages} ${totalPages === 1 ? 'página' : 'páginas'}`
          : `${appliedPages} ${appliedPages === 1 ? 'página' : 'páginas'}`;

      const feedbackText =
        notInCart.length > 0
          ? `${notInCart.length} ${notInCart.length === 1 ? 'produto adicionado' : 'produtos adicionados'} à cesta!`
          : `+1 unidade adicionada nos ${countTotal} produtos selecionados!`;

      setToastMessage({
        text: feedbackText,
        subtext: `Incluído (${pageLabel}) • Total na sacola: ${cartTotalCount + (notInCart.length > 0 ? notInCart.length : countTotal)} itens`,
        count: notInCart.length > 0 ? notInCart.length : countTotal,
        type: 'success',
      });

      setTimeout(() => {
        setToastMessage((cur) => (cur?.text === feedbackText ? null : cur));
      }, 4000);
    },
    [filteredProducts, pageSize, totalPages, cartMap, cartTotalCount, products]
  );

  const handleAddToCart = (product: Product, quantityToAdd = 1) => {
    const qty = Math.max(1, quantityToAdd);
    // Garante que o produto adicionado ou retornado à sacola contenha sempre o preço atualizado do banco de dados
    const dbProduct = findProductInCatalog(product.code, products) || product;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.code === dbProduct.code);
      if (existing) {
        return sortCartByDescription(
          prev.map((item) =>
            item.product.code === dbProduct.code
              ? { ...item, product: dbProduct, quantity: item.quantity + qty }
              : item
          )
        );
      }
      return sortCartByDescription([...prev, { product: dbProduct, quantity: qty }]);
    });
  };

  const handleUpdateQuantity = (code: string, delta: number) => {
    setCart((prev) => {
      return prev
        .map((item) => {
          if (item.product.code === code) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const handleSetQuantity = (code: string, quantity: number) => {
    if (quantity <= 0) {
      handleRemoveItem(code);
      return;
    }
    const dbProduct = findProductInCatalog(code, products);
    setCart((prev) => {
      const existing = prev.some((item) => item.product.code === code);
      if (existing) {
        return sortCartByDescription(
          prev.map((item) =>
            item.product.code === code ? { ...item, product: dbProduct || item.product, quantity } : item
          )
        );
      }
      if (dbProduct) {
        return sortCartByDescription([...prev, { product: dbProduct, quantity }]);
      }
      return prev;
    });
  };

  const handleRemoveItem = (code: string) => {
    setCart((prev) => prev.filter((item) => item.product.code !== code));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  // Toggle out-of-stock classification for products
  const handleToggleOutOfStock = useCallback((code: string) => {
    const isNowOutOfStock = toggleProductStockStatus(code);
    setOutOfStockCodes(getOutOfStockCodes());
    const prod = products.find((p) => p.code === code);
    const desc = prod ? prod.description : '';
    handleShowNotification(
      isNowOutOfStock ? 'Produto classificado como Sem Estoque (salvo no banco de dados)!' : 'Produto reclassificado como Em Estoque (salvo no banco de dados)!',
      `CÓD: ${code}${desc ? ` • ${desc}` : ''}`
    );
  }, [products]);

  // Exclude product from the current filter
  const handleExcludeFromFilter = useCallback((code: string) => {
    setExcludedProductCodes((prev) => {
      const next = new Set(prev);
      next.add(code);
      return next;
    });

    const prod = products.find((p) => p.code === code);
    const desc = prod ? prod.description : '';
    setToastMessage({
      text: 'Item excluído do filtro atual',
      subtext: `CÓD: ${code}${desc ? ` • ${desc}` : ''}`,
      type: 'info',
    });
    setTimeout(() => setToastMessage(null), 3500);
  }, [products]);

  // Restore all excluded products back to current filter
  const handleRestoreExcluded = useCallback(() => {
    const count = excludedProductCodes.size;
    setExcludedProductCodes(new Set());
    setToastMessage({
      text: `${count} ${count === 1 ? 'item restaurado' : 'itens restaurados'} ao filtro!`,
      type: 'success',
    });
    setTimeout(() => setToastMessage(null), 3000);
  }, [excludedProductCodes.size]);

  // Saved PDFs handlers
  const handleSavePdfToArchive = (pdfData: SavedCatalogPdf) => {
    const saved = addSavedPdf(pdfData);
    setSavedPdfs(loadSavedPdfs());
    setToastMessage({
      text: `Catálogo "${saved.title}" salvo no arquivo!`,
      subtext: `${saved.items.length} produtos arquivados com sucesso.`,
      type: 'success',
    });
    setTimeout(() => {
      setToastMessage((cur) => (cur?.text.includes(saved.title) ? null : cur));
    }, 4000);
  };

  const handleOpenSavedPdf = (pdf: SavedCatalogPdf) => {
    setActivePdfForModal(pdf);
    setPdfModalItems(pdf.items);
    setIsPdfModalOpen(true);
  };

  const handleOpenNewPdf = () => {
    setActivePdfForModal(null);
    setPdfModalItems(cart);
    setIsPdfModalOpen(true);
  };

  const handleGenerateCatalogFromPastedCodes = (matchedProducts: Product[], replaceExisting: boolean) => {
    const now = new Date().toISOString();
    let newCart: CartItem[];

    if (replaceExisting) {
      newCart = matchedProducts.map((p) => ({
        product: p,
        quantity: 1,
        addedAt: now,
      }));
    } else {
      const existingCodes = new Set(cart.map((c) => c.product.code));
      const itemsToAdd: CartItem[] = matchedProducts
        .filter((p) => !existingCodes.has(p.code))
        .map((p) => ({
          product: p,
          quantity: 1,
          addedAt: now,
        }));
      newCart = [...cart, ...itemsToAdd];
    }

    const sortedNewCart = sortCartByDescription(newCart);
    setCart(sortedNewCart);

    // Abre o catálogo com os itens selecionados para visualização e geração de PDF
    setActivePdfForModal(null);
    setPdfModalItems(sortedNewCart);
    setIsPdfModalOpen(true);

    handleShowNotification(
      'Catálogo gerado com sucesso!',
      `${matchedProducts.length} ${matchedProducts.length === 1 ? 'produto adicionado' : 'produtos adicionados'} ao catálogo.`
    );
  };

  const handleLoadPdfIntoCart = (items: CartItem[], mode: 'replace' | 'append') => {
    // Sincroniza e atualiza automaticamente todos os preços conforme o banco de dados
    const { syncedItems, updatedCount, priceChangedCount } = syncCartItemsWithDatabase(items, products);

    if (mode === 'replace') {
      setCart(sortCartByDescription(syncedItems));
    } else {
      setCart((prev) => {
        const existingMap = new Map<string, number>(prev.map((it) => [it.product.code, it.quantity]));
        const result = [...prev];
        syncedItems.forEach((it) => {
          if (existingMap.has(it.product.code)) {
            const currentQty = existingMap.get(it.product.code) ?? 0;
            const idx = result.findIndex((r) => r.product.code === it.product.code);
            result[idx] = { ...it, quantity: currentQty + it.quantity };
          } else {
            result.push(it);
          }
        });
        return sortCartByDescription(result);
      });
    }

    let subtext = 'Preços atualizados conforme o banco de dados.';
    if (priceChangedCount > 0) {
      subtext = `${priceChangedCount} ${priceChangedCount === 1 ? 'produto teve seu preço atualizado' : 'produtos tiveram seus preços atualizados'} pelo banco de dados.`;
    } else if (updatedCount > 0) {
      subtext = 'Preços 100% conferidos e sincronizados com o catálogo atual.';
    }

    setToastMessage({
      text: `${syncedItems.length} ${syncedItems.length === 1 ? 'produto retornado' : 'produtos retornados'} à sacola!`,
      subtext,
      type: 'success',
    });
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleDeletePdf = (id: string) => {
    deleteSavedPdfStorage(id);
    setSavedPdfs(loadSavedPdfs());
    setToastMessage({
      text: 'Catálogo removido do arquivo.',
      type: 'info',
    });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleUpdatePdf = (id: string, updates: Partial<SavedCatalogPdf>) => {
    updateSavedPdfStorage(id, updates);
    setSavedPdfs(loadSavedPdfs());
    setToastMessage({
      text: 'Informações do catálogo atualizadas com sucesso!',
      type: 'success',
    });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleDuplicatePdf = (pdf: SavedCatalogPdf) => {
    const duplicated: Omit<SavedCatalogPdf, 'id' | 'createdAt'> = {
      ...pdf,
      title: `${pdf.title} (Cópia)`,
      notes: pdf.notes ? `${pdf.notes} [Cópia]` : '',
    };
    const saved = addSavedPdf(duplicated);
    setSavedPdfs(loadSavedPdfs());
    setToastMessage({
      text: `Cópia criada: "${saved.title}"`,
      type: 'success',
    });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleExportJson = () => {
    exportSavedPdfsToJson();
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          const currentList = loadSavedPdfs();
          const merged = [...parsed, ...currentList.filter((c) => !parsed.some((p) => p.id === c.id))];
          savePdfsList(merged);
          setSavedPdfs(merged);
          setToastMessage({
            text: `${parsed.length} catálogos importados com sucesso!`,
            type: 'success',
          });
        } else {
          alert('Arquivo JSON inválido para backup de catálogos.');
        }
      } catch (err) {
        console.error('Erro ao ler JSON de backup:', err);
        alert('Não foi possível ler o arquivo JSON selecionado.');
      }
    };
    reader.readAsText(file);
  };

  // Client management handlers with Google Sheets & Database sync
  const handleSyncClients = useCallback(async (isManual = false) => {
    if (isManual) {
      setIsSyncingClients(true);
    }
    try {
      const result = await syncClientsFromSheet(isManual);
      setClients(result.clients);
      setLastClientsSync(new Date().toISOString());
      if (isManual) {
        handleShowNotification(
          'Clientes atualizados com sucesso!',
          `${result.clients.length} clientes sincronizados da aba Clientes da planilha e banco de dados.`
        );
      }
    } catch (err: any) {
      console.warn('Erro ao sincronizar clientes:', err);
      if (isManual) {
        handleShowNotification(
          'Não foi possível atualizar a lista online.',
          'Exibindo dados locais de clientes armazenados.'
        );
      }
    } finally {
      if (isManual) {
        setIsSyncingClients(false);
      }
    }
  }, []);

  // Sincronização contínua e em tempo real (Vice-versa: Banco de Dados -> Card de Clientes)
  useEffect(() => {
    // 1. Sincronização inicial
    handleSyncClients(false);
    syncPurchasesFromDatabase(clients)
      .then(() => setPurchasesVersion((v) => v + 1))
      .catch(() => {});

    // 2. Polling periódico a cada 5 segundos para migrar alterações da planilha/banco de dados imediatamente
    const interval = setInterval(() => {
      handleSyncClients(false);
    }, 5000);

    // 3. Ao focar na janela ou voltar a visibilidade da aba
    const onFocus = () => {
      handleSyncClients(false);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleSyncClients(false);
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [handleSyncClients]);

  // Atualiza a lista de itens comprados ao retornar para a aba de Produtos
  useEffect(() => {
    if (activeTab === 'catalog') {
      setPurchasesVersion((v) => v + 1);
    }
  }, [activeTab]);

  const handleAddClient = async (data: {
    razaoSocial: string;
    telefone: string;
    cidade?: string;
    comprador?: string;
    visitar?: string;
    proxVisita?: string;
    enderecoObs?: string;
    obs?: string;
    ultCompra?: string;
  }) => {
    // 1. Otimista imediato
    addClientStorage(data);
    setClients(loadClients());

    // 2. Confirmação assíncrona com configurações do banco de dados
    try {
      const created = await addClientAsync(data);
      if (created) {
        const current = loadClients();
        const merged = current.map((c) => (c.id === created.id ? created : c));
        saveClients(merged);
        setClients(merged);
      } else {
        setClients(loadClients());
      }
      handleShowNotification('Cliente cadastrado com configurações do banco de dados!', created.razaoSocial);
    } catch (err) {
      console.warn('Erro ao confirmar cadastro no banco de dados:', err);
    }
  };

  const handleAddClientsBulk = (
    list: Array<{ razaoSocial: string; telefone: string; cidade?: string; obs?: string }>
  ) => {
    const created = addClientsBulkStorage(list);
    setClients(loadClients());
    handleShowNotification(
      `${created.length} clientes cadastrados no banco de dados com sucesso!`,
      'Todos os clientes já estão salvos e sincronizados.'
    );
  };

  const handleUpdateClient = async (
    id: string,
    data: {
      razaoSocial: string;
      telefone: string;
      cidade?: string;
      comprador?: string;
      visitar?: string;
      proxVisita?: string;
      enderecoObs?: string;
      obs?: string;
      ultCompra?: string;
    }
  ) => {
    // 1. Otimista imediato no card
    updateClientStorage(id, data);
    setClients(loadClients());

    // 2. Gravação e adoção das configurações canônicas efetuadas pelo banco de dados
    try {
      const dbClient = await updateClientAsync(id, data);
      if (dbClient) {
        // O card de cliente acompanha imediatamente as configurações efetuadas no banco de dados
        const current = loadClients();
        const merged = current.map((c) => (c.id === id || c.id === dbClient.id ? dbClient : c));
        saveClients(merged);
        setClients(merged);
      } else {
        setClients(loadClients());
      }
      handleShowNotification('Card salvo com as configurações do banco de dados!', data.razaoSocial);
    } catch (err) {
      console.warn('Erro ao confirmar atualização no banco de dados:', err);
    }
  };

  const handleDeleteClient = async (id: string) => {
    deleteClientStorage(id);
    setClients(loadClients());
    try {
      await deleteClientAsync(id);
      setClients(loadClients());
      handleShowNotification('Cliente removido do banco de dados com sucesso.');
    } catch (err) {
      console.warn('Erro ao confirmar remoção no banco de dados:', err);
    }
  };

  const handleSelectClientForOrder = (client: Client) => {
    setSelectedOrderClient(client);
    localStorage.setItem('catalogo_reval_order_customer_name', client.razaoSocial);
    localStorage.setItem('catalogo_reval_order_customer_id', client.id);
    if (client.telefone) {
      localStorage.setItem('catalogo_reval_order_customer_phone', client.telefone);
    }
    setPurchasesVersion((v) => v + 1);

    if (cart.length > 0) {
      setIsOrderPdfModalOpen(true);
    } else {
      setActiveTab('catalog');
      handleShowNotification(
        `Cliente "${client.razaoSocial}" selecionado!`,
        'Produtos do histórico de compras foram destacados com borda azul neon.'
      );
    }
  };

  const handleClearSelectedOrderClient = () => {
    setSelectedOrderClient(null);
    localStorage.removeItem('catalogo_reval_order_customer_id');
    setFilters((prev) => ({ ...prev, onlyCustomerHistory: false }));
    handleShowNotification('Seleção de cliente removida.', 'O catálogo voltou à exibição padrão.');
  };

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

      {/* Loading state */}
      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState onRetry={() => fetchProducts(false)} isRetrying={isLoading} />
      ) : activeTab === 'saved_pdfs' ? (
        /* Saved PDFs Archive Tab */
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
        /* Clientes Tab */
        <main className="flex-1 flex flex-col">
          <ClientsView
            clients={clients}
            onAddClient={handleAddClient}
            onAddClientsBulk={handleAddClientsBulk}
            onUpdateClient={handleUpdateClient}
            onDeleteClient={handleDeleteClient}
            onSelectClientForOrder={handleSelectClientForOrder}
            onSyncClientsFromSheet={handleSyncClients}
            onTestSaveDatabase={testSaveDatabaseRoundtrip}
            isSyncingClients={isSyncingClients}
            lastSyncTime={lastClientsSync}
            viewMode={clientsViewMode}
            onViewModeChange={handleClientsViewModeChange}
            onOpenPurchasesForClient={handleOpenPurchasesForClient}
          />
        </main>
      ) : activeTab === 'purchases' ? (
        /* Comprados Tab */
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
        /* Rascunho Tab (Estilo Excel) */
        <main className="flex-1 flex flex-col">
          <DraftsView clients={clients} />
        </main>
      ) : (
        /* Main Catalog Tab */
        <main className="flex-1 flex flex-col">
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

          {/* Main Catalog View */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1 w-full flex flex-col justify-between">
            {/* Search Bar positioned directly above product containers for easy access */}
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

            {paginatedProducts.length > 0 ? (
              <>
                {catalogViewMode === 'full_list' ? (
                  /* Modo Lista Completa: 2, 3 ou 4 colunas configuráveis */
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
                        isPurchasedByCustomer={customerPurchasedCodes.has(String(product.code).trim())}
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
                  /* Modo Tabela Pedido Rápido: tabela ágil para digitação rápida de pedidos */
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

                {/* Pagination Controls */}
                <div id="pagination-catalog" className="mt-8">
                  <Pagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    pageSize={pageSize}
                    totalItems={filteredProducts.length}
                    onPageChange={(p) => {
                      setCurrentPage(p);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onPageSizeChange={(newSize) => {
                      setPageSize(newSize);
                      setCurrentPage(1);
                    }}
                  />
                </div>
              </>
            ) : (
              /* Empty Search / Filter results */
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-md my-8">
                <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 mb-4">
                  <PackageOpen className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
                  {filters.onlyCart
                    ? cart.length === 0
                      ? 'Nenhum item na sacola ainda'
                      : 'Nenhum item da sacola corresponde a esta busca'
                    : 'Nenhum produto encontrado'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6">
                  {filters.onlyCart
                    ? cart.length === 0
                      ? 'Adicione produtos à sua sacola no catálogo para visualizá-los e filtrá-los aqui.'
                      : 'Tente ajustar os termos de pesquisa ou limpar os outros filtros para ver os itens da sacola.'
                    : 'Não encontramos nenhum item correspondente aos filtros selecionados. Tente ajustar os termos de busca ou remover alguns filtros.'}
                </p>


                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold transition-all shadow-md shadow-blue-200 dark:shadow-none cursor-pointer"
                >
                  {filters.onlyCart
                    ? 'Exibir todos os produtos'
                    : 'Limpar todos os filtros'}
                </button>
              </div>
            )}
          </div>

          {/* Sticky Quick-Action Footer when Somente Sacola filter is active */}
          {filters.onlyCart && cart.length > 0 && (
            <div
              id="sticky-cart-filter-footer"
              className="sticky bottom-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-xl px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3 animate-fade-in"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <ShoppingBag className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    Itens na Sacola:{' '}
                    <strong className="text-slate-800 dark:text-slate-200 font-bold">
                      {cartTotalCount} un. ({cart.length} {cart.length === 1 ? 'produto' : 'produtos'})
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
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-all cursor-pointer border border-slate-300 dark:border-slate-700"
                >
                  Abrir Sacola Detalhada
                </button>
                <button
                  type="button"
                  onClick={() => setIsOrderPdfModalOpen(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-emerald-600/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Gerar Pedido</span>
                </button>
              </div>
            </div>
          )}

        </main>
      )}

      {/* Page Footer with Settings Button */}
      <footer className="px-4 sm:px-8 py-2.5 bg-slate-200 dark:bg-slate-900 border-t border-slate-300 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-center text-[11px] text-slate-500 dark:text-slate-400 font-bold tracking-tight gap-2.5 transition-colors shrink-0">
        <div className="flex items-center gap-3">
          <button
            id="btn-settings-footer"
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="px-3.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold flex items-center gap-2 shadow-2xs hover:border-slate-400 transition-all cursor-pointer active:scale-95"
            title="Abrir Configurações do Catálogo"
          >
            <Settings className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            <span>Configurações</span>
          </button>
          <span className="uppercase text-[10.5px]">Base de Dados: Planilha Reval Ativa</span>
        </div>
        <div className="flex items-center gap-4 text-[10.5px] uppercase">
          <span>Total Produtos: {products.length.toLocaleString('pt-BR')}</span>
          <span>Sincronizado via Google Sheets</span>
        </div>
      </footer>

      {/* Cart Drawer Panel */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateQuantity}
        onSetQuantity={handleSetQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onOpenImageModal={setModalProduct}
        onOpenPdfCatalog={handleOpenNewPdf}
        onOpenOrderPdf={() => setIsOrderPdfModalOpen(true)}
      />

      {/* Formal Customer Order PDF Generator Modal */}
      <OrderPdfModal
        isOpen={isOrderPdfModalOpen}
        onClose={() => setIsOrderPdfModalOpen(false)}
        items={cart}
      />

      {/* Catalog PDF Generator Modal */}
      <CatalogPdfModal
        isOpen={isPdfModalOpen}
        onClose={() => {
          setIsPdfModalOpen(false);
          setActivePdfForModal(null);
        }}
        items={pdfModalItems.length > 0 ? pdfModalItems : cart}
        initialPdf={activePdfForModal}
        onSaveToArchive={handleSavePdfToArchive}
      />

      {/* Image Modal for High-Res Zoom */}
      <ProductImageModal
        product={modalProduct}
        isLowestUnitPrice={modalProduct ? lowestUnitPriceCodes.has(modalProduct.code) : false}
        isOutOfStock={modalProduct ? outOfStockCodes.has(modalProduct.code) : false}
        onToggleOutOfStock={handleToggleOutOfStock}
        onClose={() => setModalProduct(null)}
        onNotify={handleShowNotification}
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
        onOpenPasteCodesModal={() => setIsPasteCodesModalOpen(true)}
        gridColumns={catalogGridColumns}
        onGridColumnsChange={handleCatalogGridColumnsChange}
      />

      {/* Modal: Colar Códigos e Gerar Catálogo na Aba de Produtos */}
      <PasteCodesCatalogModal
        isOpen={isPasteCodesModalOpen}
        onClose={() => setIsPasteCodesModalOpen(false)}
        products={products}
        onGenerateCatalog={handleGenerateCatalogFromPastedCodes}
      />

      {/* Modal: Histórico de Compras do Cliente Selecionado */}
      <ClientPurchaseHistoryModal
        client={selectedOrderClient}
        isOpen={isClientHistoryModalOpen}
        purchasesVersion={purchasesVersion}
        onClose={() => setIsClientHistoryModalOpen(false)}
        onOpenPurchasesForClient={(client) => {
          setIsClientHistoryModalOpen(false);
          handleOpenPurchasesForClient(client);
        }}
        onPurchasesChanged={() => setPurchasesVersion((v) => v + 1)}
      />

      {/* Floating scroll navigator appearing when clicking/interacting with scrollbar */}
      <ProductScrollNavigator activeTab={activeTab} />

      {/* Global Smart Vocabulary overlay for real-time word/phrase suggestions */}
      <SmartVocabularyOverlay />

      {/* Floating Toast Notification */}
      {toastMessage && (
        <aside
          aria-label="Notificação do Sistema"
          className="fixed bottom-6 right-6 z-70 max-w-sm bg-slate-900 dark:bg-slate-800 text-white rounded-2xl p-4 shadow-2xl border border-slate-700 flex items-start gap-3 animate-fade-in"
        >
          <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl shrink-0">
            <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-white leading-tight">
              {toastMessage.text}
            </h4>
            {toastMessage.subtext && (
              <p className="text-[11px] text-slate-300 dark:text-slate-400 mt-0.5 font-medium">
                {toastMessage.subtext}
              </p>
            )}
            {toastMessage.showCartActions !== false && (
              <div className="flex items-center gap-3 mt-2 pt-1.5 border-t border-slate-700/80">
                <button
                  type="button"
                  onClick={() => {
                    setIsCartOpen(true);
                    setToastMessage(null);
                  }}
                  className="text-xs font-black text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
                >
                  <span>Abrir Sacola</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <span className="text-slate-600 dark:text-slate-500">•</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOrderPdfModalOpen(true);
                    setToastMessage(null);
                  }}
                  className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3 h-3" />
                  <span>Gerar Pedido</span>
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
            title="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </aside>
      )}
    </div>
  );
}
