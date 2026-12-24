import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Client, ClientPurchaseBatch, Product, PurchasedItem } from '../types';
import { cleanSearchQuery, extractSearchableWords, formatBRL, normalizeText } from '../utils/parser';
import { SearchableSelect } from './SearchableSelect';
import {
  parsePurchasedColumns,
  saveClientPurchaseBatch,
  getClientPurchases,
  deletePurchaseBatch,
  loadAllPurchases,
  syncPurchasesFromDatabase,
} from '../utils/purchasesStorage';
import {
  ShoppingBag,
  Search,
  ClipboardPaste,
  CheckCircle2,
  Trash2,
  Calendar,
  Building2,
  ChevronRight,
  Clock,
  MapPin,
  Phone,
  AlertCircle,
  FileSpreadsheet,
  X,
  Plus,
  ArrowUpDown,
  History,
  Layers,
  ChevronDown,
  FileText,
  RefreshCw,
  Package,
  Users,
} from 'lucide-react';

interface PurchasesViewProps {
  clients: Client[];
  products?: Product[];
  initialSelectedClientId?: string | null;
  onSelectClientForOrder?: (client: Client) => void;
  onNavigateToClients?: () => void;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  clients,
  products = [],
  initialSelectedClientId,
  onSelectClientForOrder,
  onNavigateToClients,
}) => {
  // Client selection
  const [selectedClient, setSelectedClient] = useState<Client | null>(() => {
    if (initialSelectedClientId) {
      return clients.find((c) => c.id === initialSelectedClientId) || null;
    }
    return null;
  });

  const [clientSearchTerm, setClientSearchTerm] = useState('');
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
  const clientDropdownRef = useRef<HTMLDivElement>(null);

  // Paste & form state
  const [pastedText, setPastedText] = useState('');
  const [purchaseDate, setPurchaseDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [parsedItems, setParsedItems] = useState<PurchasedItem[]>([]);
  const [parserHeaderDetected, setParserHeaderDetected] = useState(false);
  const [parserIgnoredRows, setParserIgnoredRows] = useState(0);
  const [isDraftExpanded, setIsDraftExpanded] = useState<boolean>(true);

  const handleClearDraft = () => {
    setPastedText('');
    setParsedItems([]);
    setPurchaseNotes('');
    setParserHeaderDetected(false);
    setParserIgnoredRows(0);
  };

  // View state for history
  const [allBatches, setAllBatches] = useState<ClientPurchaseBatch[]>(() => loadAllPurchases());
  const [historySearchTerm, setHistorySearchTerm] = useState('');
  const [historyTab, setHistoryTab] = useState<'batches' | 'aggregated'>('batches');
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [batchToDelete, setBatchToDelete] = useState<ClientPurchaseBatch | null>(null);
  const [isSyncingDatabase, setIsSyncingDatabase] = useState(false);

  // Reverse search: search product by code, supplier or description to find clients who purchased it
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [selectedProductSuppliers, setSelectedProductSuppliers] = useState<string[]>([]);
  const [selectedFilterProductCode, setSelectedFilterProductCode] = useState<string>('');
  const [expandedProductClients, setExpandedProductClients] = useState<Set<string>>(new Set());
  const clientHistorySectionRef = useRef<HTMLDivElement>(null);

  // Sync purchases from Google Sheets database on mount and when clients change
  const handleSyncDatabase = useCallback(async (isManual = false) => {
    setIsSyncingDatabase(true);
    try {
      const res = await syncPurchasesFromDatabase(clients, isManual);
      setAllBatches(loadAllPurchases());
      if (isManual) {
        setSuccessMessage(`Banco de dados sincronizado com sucesso (${res.batches.length} cliente(s) com compras).`);
        setTimeout(() => setSuccessMessage(null), 4000);
      }
    } catch (err) {
      console.warn('Erro ao sincronizar compras do banco de dados:', err);
    } finally {
      setIsSyncingDatabase(false);
    }
  }, [clients]);

  useEffect(() => {
    handleSyncDatabase(false);
  }, [handleSyncDatabase]);

  // Update selected client if prop changes
  useEffect(() => {
    if (initialSelectedClientId) {
      const found = clients.find((c) => c.id === initialSelectedClientId);
      if (found) {
        setSelectedClient(found);
      }
    }
  }, [initialSelectedClientId, clients]);

  // Close client dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setIsClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter clients for dropdown
  const filteredClients = useMemo(() => {
    if (!clientSearchTerm.trim()) {
      return clients.slice(0, 30);
    }
    const norm = normalizeText(clientSearchTerm);
    return clients
      .filter((c) => {
        return (
          normalizeText(c.razaoSocial).includes(norm) ||
          normalizeText(c.telefone).includes(norm) ||
          (c.cidade && normalizeText(c.cidade).includes(norm)) ||
          (c.comprador && normalizeText(c.comprador).includes(norm)) ||
          (c.enderecoObs && normalizeText(c.enderecoObs).includes(norm))
        );
      })
      .slice(0, 50);
  }, [clients, clientSearchTerm]);

  // Refresh client history batches whenever selectedClient or allBatches changes
  const clientBatches = useMemo(() => {
    if (!selectedClient) return [];
    return getClientPurchases(selectedClient.id, selectedClient.razaoSocial);
  }, [selectedClient, allBatches]);

  // Clients with purchases registered (for quick suggestions)
  const clientsWithPurchases = useMemo(() => {
    const clientIdsSet = new Set<string>();
    const clientNamesSet = new Set<string>();

    allBatches.forEach((b) => {
      if (b.clientId) clientIdsSet.add(b.clientId);
      if (b.clientName) clientNamesSet.add(normalizeText(b.clientName));
    });

    return clients.filter((c) => {
      return clientIdsSet.has(c.id) || clientNamesSet.has(normalizeText(c.razaoSocial));
    });
  }, [clients, allBatches]);

  // Catalog lookup by code (supports exact, case-insensitive, and leading-zero stripped codes)
  const catalogProductByCode = useMemo(() => {
    const map = new Map<string, Product>();
    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      if (!p.code) continue;
      const trimmed = p.code.trim();
      map.set(trimmed, p);
      map.set(trimmed.toLowerCase(), p);
      const noZeros = trimmed.replace(/^0+/, '');
      if (noZeros && !map.has(noZeros)) {
        map.set(noZeros, p);
      }
    }
    return map;
  }, [products]);

  const findCatalogProduct = useCallback(
    (code?: string): Product | undefined => {
      if (!code) return undefined;
      const trimmed = code.trim();
      return (
        catalogProductByCode.get(trimmed) ||
        catalogProductByCode.get(trimmed.toLowerCase()) ||
        catalogProductByCode.get(trimmed.replace(/^0+/, ''))
      );
    },
    [catalogProductByCode]
  );

  // Fast client resolver for purchase batches
  const resolveClientForBatch = useMemo(() => {
    const byId = new Map<string, Client>();
    const byNormName = new Map<string, Client>();
    const prefixPairs: { prefix: string; client: Client }[] = [];

    for (let i = 0; i < clients.length; i++) {
      const c = clients[i];
      if (c.id) byId.set(c.id, c);
      if (c.razaoSocial) {
        byNormName.set(normalizeText(c.razaoSocial), c);
        const prefix = c.razaoSocial.split(/[-\s]/)[0]?.trim();
        if (prefix && prefix.length >= 4) {
          prefixPairs.push({ prefix, client: c });
        }
      }
    }

    return (batch: ClientPurchaseBatch): { client: Client; isRegistered: boolean } => {
      const directId = batch.clientId ? byId.get(batch.clientId) : undefined;
      if (directId) return { client: directId, isRegistered: true };

      const normBatchName = normalizeText(batch.clientName || '');
      const byName =
        (normBatchName && byNormName.get(normBatchName)) ||
        (batch.clientId ? byNormName.get(normalizeText(batch.clientId)) : undefined);
      if (byName) return { client: byName, isRegistered: true };

      const batchPrefix = batch.clientName ? batch.clientName.split(/[-\s]/)[0]?.trim() : '';
      for (let i = 0; i < prefixPairs.length; i++) {
        const { prefix, client } = prefixPairs[i];
        if (
          (batch.clientName && batch.clientName.includes(prefix)) ||
          (batch.clientId && batch.clientId.includes(prefix))
        ) {
          return { client, isRegistered: true };
        }
        if (batchPrefix && batchPrefix.length >= 4 && client.razaoSocial.includes(batchPrefix)) {
          return { client, isRegistered: true };
        }
      }

      return {
        client: {
          id: batch.clientId || batch.clientName,
          razaoSocial: batch.clientName || batch.clientId || 'Cliente sem identificação',
          telefone: '',
          createdAt: batch.createdAt || '',
        },
        isRegistered: false,
      };
    };
  }, [clients]);

  // Flat index of all purchased item entries enriched with catalog metadata
  const allPurchasedEntries = useMemo(() => {
    interface EnrichedPurchaseEntry {
      clientKey: string;
      client: Client;
      isRegistered: boolean;
      batchId: string;
      date: string;
      code: string;
      codeKey: string;
      description: string;
      supplier: string;
      category: string;
      reference: string;
      barcode: string;
      price: number;
      quantity: number;
      subtotal: number;
    }

    const entries: EnrichedPurchaseEntry[] = [];

    for (let i = 0; i < allBatches.length; i++) {
      const batch = allBatches[i];
      const { client, isRegistered } = resolveClientForBatch(batch);
      const clientKey = isRegistered
        ? `reg-${client.id}`
        : `unreg-${normalizeText(client.razaoSocial)}`;

      const items = batch.items || [];
      for (let j = 0; j < items.length; j++) {
        const item = items[j];
        const catProd = findCatalogProduct(item.code);
        const code = (item.code || catProd?.code || '').trim();
        const codeKey = (code.replace(/^0+/, '') || normalizeText(item.product || '')).toLowerCase();
        const description = (item.product || catProd?.description || `Produto ${code}`).trim();

        entries.push({
          clientKey,
          client,
          isRegistered,
          batchId: batch.id,
          date: batch.date || '',
          code,
          codeKey,
          description,
          supplier: catProd?.supplier || '',
          category: catProd?.category || '',
          reference: catProd?.reference || '',
          barcode: catProd?.barcode || '',
          price: item.price || 0,
          quantity: item.quantity || 0,
          subtotal: item.subtotal || (item.price || 0) * (item.quantity || 0),
        });
      }
    }

    return entries;
  }, [allBatches, resolveClientForBatch, findCatalogProduct]);

  const hasReverseProductFilter =
    productSearchQuery.trim() !== '' ||
    selectedProductSuppliers.length > 0 ||
    selectedFilterProductCode !== '';

  // Filter purchased entries using the same smart search semantics as the Produtos tab
  const queryMatchingPurchaseEntries = useMemo(() => {
    const rawSearch = productSearchQuery.trim();
    if (!rawSearch) return allPurchasedEntries;

    const codeCandidate = rawSearch.replace(/^(c[oó]digo|cod\.?|#)\s*/i, '').trim();
    const isPureDigits = /^\d+$/.test(codeCandidate);
    const cleanDigits = codeCandidate.replace(/^0+/, '');

    // 1. Exact code match if found
    const exactMatches = allPurchasedEntries.filter((e) => {
      const eCodeClean = e.code.replace(/^0+/, '');
      return (
        e.code === codeCandidate ||
        (cleanDigits && eCodeClean === cleanDigits) ||
        e.code.toLowerCase() === codeCandidate.toLowerCase()
      );
    });
    if (exactMatches.length > 0) {
      return exactMatches;
    }

    // 2. Numeric prefix / barcode search
    if (isPureDigits && cleanDigits) {
      const prefixMatches = allPurchasedEntries.filter((e) => {
        const eCodeClean = e.code.replace(/^0+/, '');
        return (
          e.code.startsWith(codeCandidate) ||
          (cleanDigits && eCodeClean.startsWith(cleanDigits))
        );
      });
      if (prefixMatches.length > 0) return prefixMatches;

      if (codeCandidate.length >= 8) {
        return allPurchasedEntries.filter((e) => {
          if (!e.barcode) return false;
          const cleanBc = e.barcode.replace(/[\s.-]/g, '');
          return cleanBc === codeCandidate || cleanBc.includes(codeCandidate);
        });
      }
      return [];
    }

    // 3. Textual search (description, supplier, code, category, reference)
    const cleanedQuery = cleanSearchQuery(rawSearch);
    const normalizedSearch = normalizeText(cleanedQuery || rawSearch);
    const rawNormalizedSearch = normalizeText(rawSearch);
    const searchTokens = normalizedSearch.split(/\s+/).filter(Boolean);

    if (searchTokens.length === 0) return allPurchasedEntries;

    return allPurchasedEntries.filter((e) => {
      const normDesc = normalizeText(e.description);
      const normSupplier = normalizeText(e.supplier);

      if (rawNormalizedSearch && (normDesc.includes(rawNormalizedSearch) || normSupplier.includes(rawNormalizedSearch))) {
        return true;
      }
      if (normalizedSearch && (normDesc.includes(normalizedSearch) || normSupplier.includes(normalizedSearch))) {
        return true;
      }

      const normDescDot = normDesc.replace(/,/g, '.');
      const searchDot = normalizedSearch.replace(/,/g, '.');
      if (searchDot && normDescDot.includes(searchDot)) return true;

      const normDescSlashNoSpace = normDesc.replace(/\s*\/\s*/g, '/');
      const searchSlashNoSpace = normalizedSearch.replace(/\s*\/\s*/g, '/');
      if (searchSlashNoSpace && normDescSlashNoSpace.includes(searchSlashNoSpace)) return true;

      const descWords = extractSearchableWords(e.description);
      const otherWords = extractSearchableWords(
        `${e.code} ${e.supplier} ${e.category} ${e.reference} ${e.barcode}`
      );
      const allWords = descWords.concat(otherWords);

      return searchTokens.every((tok) => {
        const tokComma = tok.replace(/\./g, ',');
        const tokDot = tok.replace(/,/g, '.');
        const tokNoSlash = tok.replace(/\//g, '');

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

        if (e.code && e.code.toLowerCase().includes(tok)) return true;
        if (e.barcode && e.barcode.includes(tok)) return true;
        if (e.reference && normalizeText(e.reference).includes(tok)) return true;
        return false;
      });
    });
  }, [allPurchasedEntries, productSearchQuery]);

  // Extract suppliers present in purchased items matching current query (same UX as Produtos tab)
  const { purchaseSuppliers, purchaseSupplierCounts } = useMemo(() => {
    const codeSets = new Map<string, Set<string>>();
    for (let i = 0; i < queryMatchingPurchaseEntries.length; i++) {
      const e = queryMatchingPurchaseEntries[i];
      if (!e.supplier) continue;
      let set = codeSets.get(e.supplier);
      if (!set) {
        set = new Set<string>();
        codeSets.set(e.supplier, set);
      }
      set.add(e.codeKey);
    }

    // Fallback to catalog suppliers when purchases are still syncing/empty
    if (codeSets.size === 0 && !productSearchQuery.trim() && products.length > 0) {
      const catalogSetMap = new Map<string, Set<string>>();
      for (let i = 0; i < products.length; i++) {
        const p = products[i];
        if (!p.supplier) continue;
        let set = catalogSetMap.get(p.supplier);
        if (!set) {
          set = new Set<string>();
          catalogSetMap.set(p.supplier, set);
        }
        set.add(p.code);
      }
      const counts: Record<string, number> = {};
      catalogSetMap.forEach((s, supp) => {
        counts[supp] = s.size;
      });
      return {
        purchaseSuppliers: Array.from(catalogSetMap.keys()).sort((a, b) => a.localeCompare(b, 'pt-BR')),
        purchaseSupplierCounts: counts,
      };
    }

    const counts: Record<string, number> = {};
    codeSets.forEach((set, supp) => {
      counts[supp] = set.size;
    });
    return {
      purchaseSuppliers: Array.from(codeSets.keys()).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      purchaseSupplierCounts: counts,
    };
  }, [queryMatchingPurchaseEntries, productSearchQuery, products]);

  // Apply supplier filter
  const supplierFilteredPurchaseEntries = useMemo(() => {
    if (selectedProductSuppliers.length === 0) return queryMatchingPurchaseEntries;
    const suppSet = new Set(selectedProductSuppliers);
    return queryMatchingPurchaseEntries.filter((e) => e.supplier && suppSet.has(e.supplier));
  }, [queryMatchingPurchaseEntries, selectedProductSuppliers]);

  // Distinct products matching search + supplier (for optional single-product narrowing)
  const matchedProductsList = useMemo(() => {
    if (!hasReverseProductFilter) return [];
    const prodMap = new Map<
      string,
      {
        codeKey: string;
        code: string;
        description: string;
        supplier: string;
        clientsSet: Set<string>;
        totalQty: number;
      }
    >();

    for (let i = 0; i < supplierFilteredPurchaseEntries.length; i++) {
      const e = supplierFilteredPurchaseEntries[i];
      const existing = prodMap.get(e.codeKey);
      if (!existing) {
        prodMap.set(e.codeKey, {
          codeKey: e.codeKey,
          code: e.code,
          description: e.description,
          supplier: e.supplier,
          clientsSet: new Set([e.clientKey]),
          totalQty: e.quantity,
        });
      } else {
        existing.clientsSet.add(e.clientKey);
        existing.totalQty += e.quantity;
        if (!existing.supplier && e.supplier) existing.supplier = e.supplier;
      }
    }

    return Array.from(prodMap.values())
      .map((item) => ({
        codeKey: item.codeKey,
        code: item.code,
        description: item.description,
        supplier: item.supplier,
        clientsCount: item.clientsSet.size,
        totalQty: item.totalQty,
      }))
      .sort((a, b) => b.clientsCount - a.clientsCount || a.description.localeCompare(b.description, 'pt-BR'));
  }, [supplierFilteredPurchaseEntries, hasReverseProductFilter]);

  // Clear specific product selection if no longer in filtered products
  useEffect(() => {
    if (
      selectedFilterProductCode &&
      !matchedProductsList.some((p) => p.codeKey === selectedFilterProductCode)
    ) {
      setSelectedFilterProductCode('');
    }
  }, [matchedProductsList, selectedFilterProductCode]);

  // Final list of clients who have the searched product(s) in their purchase history
  const matchingClientsForProductSearch = useMemo(() => {
    if (!hasReverseProductFilter) return [];

    const finalEntries = selectedFilterProductCode
      ? supplierFilteredPurchaseEntries.filter((e) => e.codeKey === selectedFilterProductCode)
      : supplierFilteredPurchaseEntries;

    interface ClientProductMatch {
      codeKey: string;
      code: string;
      description: string;
      supplier: string;
      totalQty: number;
      totalValue: number;
      lastPrice: number;
      lastDate: string;
      purchasesCount: number;
    }

    interface ClientMatchResult {
      clientKey: string;
      client: Client;
      isRegistered: boolean;
      totalQty: number;
      totalValue: number;
      lastDate: string;
      batchIds: Set<string>;
      productsMap: Map<string, ClientProductMatch>;
    }

    const clientMap = new Map<string, ClientMatchResult>();

    for (let i = 0; i < finalEntries.length; i++) {
      const e = finalEntries[i];
      let cEntry = clientMap.get(e.clientKey);
      if (!cEntry) {
        cEntry = {
          clientKey: e.clientKey,
          client: e.client,
          isRegistered: e.isRegistered,
          totalQty: 0,
          totalValue: 0,
          lastDate: e.date,
          batchIds: new Set<string>(),
          productsMap: new Map<string, ClientProductMatch>(),
        };
        clientMap.set(e.clientKey, cEntry);
      }

      cEntry.totalQty += e.quantity;
      cEntry.totalValue += e.subtotal;
      cEntry.batchIds.add(e.batchId);
      if (e.date && (!cEntry.lastDate || e.date > cEntry.lastDate)) {
        cEntry.lastDate = e.date;
      }

      const existingProd = cEntry.productsMap.get(e.codeKey);
      if (!existingProd) {
        cEntry.productsMap.set(e.codeKey, {
          codeKey: e.codeKey,
          code: e.code,
          description: e.description,
          supplier: e.supplier,
          totalQty: e.quantity,
          totalValue: e.subtotal,
          lastPrice: e.price,
          lastDate: e.date,
          purchasesCount: 1,
        });
      } else {
        existingProd.totalQty += e.quantity;
        existingProd.totalValue += e.subtotal;
        existingProd.purchasesCount += 1;
        if (e.date && (!existingProd.lastDate || e.date > existingProd.lastDate)) {
          existingProd.lastDate = e.date;
          existingProd.lastPrice = e.price;
        }
      }
    }

    return Array.from(clientMap.values())
      .map((c) => ({
        clientKey: c.clientKey,
        client: c.client,
        isRegistered: c.isRegistered,
        totalQty: Math.round(c.totalQty * 100) / 100,
        totalValue: Math.round(c.totalValue * 100) / 100,
        lastDate: c.lastDate,
        purchasesCount: c.batchIds.size,
        matchedProducts: Array.from(c.productsMap.values()).sort(
          (a, b) => b.totalQty - a.totalQty || a.description.localeCompare(b.description, 'pt-BR')
        ),
      }))
      .sort(
        (a, b) =>
          b.totalQty - a.totalQty ||
          (b.lastDate || '').localeCompare(a.lastDate || '') ||
          a.client.razaoSocial.localeCompare(b.client.razaoSocial, 'pt-BR')
      );
  }, [hasReverseProductFilter, supplierFilteredPurchaseEntries, selectedFilterProductCode]);

  // History KPIs for selected client
  const clientHistoryStats = useMemo(() => {
    if (clientBatches.length === 0) {
      return { totalBatches: 0, totalItems: 0, totalQuantity: 0, totalSpent: 0, lastDate: null };
    }
    const totalBatches = clientBatches.length;
    const totalItems = clientBatches.reduce((acc, b) => acc + (b.items?.length || 0), 0);
    const totalQuantity = clientBatches.reduce((acc, b) => acc + (b.totalQuantity || 0), 0);
    const totalSpent = clientBatches.reduce((acc, b) => acc + (b.totalValue || 0), 0);
    const lastDate = clientBatches[0]?.date || null;

    return { totalBatches, totalItems, totalQuantity, totalSpent, lastDate };
  }, [clientBatches]);

  // Aggregated products across all batches for the selected client
  const aggregatedProducts = useMemo(() => {
    const map = new Map<
      string,
      { code: string; product: string; totalQty: number; lastPrice: number; lastDate: string; purchasesCount: number; totalSpent: number }
    >();

    clientBatches.forEach((b) => {
      (b.items || []).forEach((item) => {
        const key = item.code || item.product;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            code: item.code,
            product: item.product,
            totalQty: item.quantity,
            lastPrice: item.price,
            lastDate: b.date,
            purchasesCount: 1,
            totalSpent: item.subtotal || item.price * item.quantity,
          });
        } else {
          existing.totalQty += item.quantity;
          existing.purchasesCount += 1;
          existing.totalSpent += item.subtotal || item.price * item.quantity;
          if (b.date > existing.lastDate) {
            existing.lastDate = b.date;
            existing.lastPrice = item.price;
          }
        }
      });
    });

    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [clientBatches]);

  // Filtered aggregated products by search term
  const filteredAggregated = useMemo(() => {
    if (!historySearchTerm.trim()) return aggregatedProducts;
    const norm = normalizeText(historySearchTerm);
    return aggregatedProducts.filter(
      (p) => normalizeText(p.code).includes(norm) || normalizeText(p.product).includes(norm)
    );
  }, [aggregatedProducts, historySearchTerm]);

  // Filtered batches by search term
  const filteredBatches = useMemo(() => {
    if (!historySearchTerm.trim()) return clientBatches;
    const norm = normalizeText(historySearchTerm);
    return clientBatches.filter((b) => {
      const matchBatch =
        (b.notes && normalizeText(b.notes).includes(norm)) ||
        b.date.includes(norm);
      const matchItems = b.items?.some(
        (it) => normalizeText(it.code).includes(norm) || normalizeText(it.product).includes(norm)
      );
      return matchBatch || matchItems;
    });
  }, [clientBatches, historySearchTerm]);

  // Handle paste change
  const handlePastedTextChange = (text: string) => {
    setPastedText(text);
    if (!text.trim()) {
      setParsedItems([]);
      setParserHeaderDetected(false);
      setParserIgnoredRows(0);
      return;
    }

    const { items, headerDetected, ignoredRowCount } = parsePurchasedColumns(text);
    setParsedItems(items);
    setParserHeaderDetected(headerDetected);
    setParserIgnoredRows(ignoredRowCount);
  };

  // Remove single parsed item from preview
  const handleRemoveParsedItem = (idx: number) => {
    setParsedItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Save current parsed items to client purchase history
  const handleSavePurchase = () => {
    setFormError(null);
    if (!selectedClient) {
      setFormError('Por favor, selecione primeiro o cliente.');
      return;
    }
    if (parsedItems.length === 0) {
      setFormError('Nenhum item válido encontrado no texto colado. Verifique os dados e tente novamente.');
      return;
    }

    saveClientPurchaseBatch({
      clientId: selectedClient.id,
      clientName: selectedClient.razaoSocial,
      date: purchaseDate,
      items: parsedItems,
      notes: purchaseNotes.trim() || undefined,
    });

    // Refresh state
    setAllBatches(loadAllPurchases());
    setPastedText('');
    setParsedItems([]);
    setPurchaseNotes('');
    setFormError(null);

    // Success banner
    setSuccessMessage(
      `Histórico salvo com sucesso! ${parsedItems.length} produtos registrados para "${selectedClient.razaoSocial}".`
    );
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  // Confirm delete of a batch
  const handleConfirmDeleteBatch = () => {
    if (!batchToDelete) return;
    deletePurchaseBatch(batchToDelete.id);
    setAllBatches(loadAllPurchases());
    if (expandedBatchId === batchToDelete.id) {
      setExpandedBatchId(null);
    }
    const deletedDate = batchToDelete.date;
    setBatchToDelete(null);
    setSuccessMessage(`Registro de compra (${deletedDate}) excluído com sucesso.`);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  // Total preview metrics
  const previewTotalQty = parsedItems.reduce((acc, curr) => acc + (curr.quantity || 0), 0);
  const previewTotalValue = parsedItems.reduce((acc, curr) => acc + (curr.subtotal || 0), 0);

  return (
    <div className="flex-1 bg-slate-50 dark:bg-slate-950 transition-colors py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Header Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-400 rounded-2xl border border-blue-100 dark:border-blue-900/40 shrink-0">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                    Comprados
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 dark:bg-blue-950 text-[#1E3A8A] dark:text-blue-300 border border-blue-200 dark:border-blue-900/60">
                    Histórico de Produtos por Cliente
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Selecione o cliente, cole a tabela de itens comprados e acompanhe o histórico completo.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
              <button
                type="button"
                onClick={() => handleSyncDatabase(true)}
                disabled={isSyncingDatabase}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 rounded-xl transition-all cursor-pointer disabled:opacity-50"
                title="Sincronizar produtos comprados do Banco de Dados (Planilha Comprados)"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingDatabase ? 'animate-spin' : ''}`} />
                <span>{isSyncingDatabase ? 'Sincronizando...' : 'Sincronizar Banco'}</span>
              </button>

              {/* Link to Clientes if needed */}
              {onNavigateToClients && (
                <button
                  type="button"
                  onClick={onNavigateToClients}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-[#1E3A8A] dark:text-blue-400 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/50 rounded-xl transition-all cursor-pointer"
                >
                  <span>Ver Todos os Clientes</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Success Alert Banner */}
        {successMessage && (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-xs sm:text-sm font-semibold">{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Error Alert Banner */}
        {formError && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              <span className="text-xs sm:text-sm font-semibold">{formError}</span>
            </div>
            <button
              type="button"
              onClick={() => setFormError(null)}
              className="text-rose-600 hover:text-rose-800 dark:text-rose-400 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Product Search -> Clients with Purchased History */}
        <div
          id="purchased-product-search-section"
          className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-400 border border-blue-100 dark:border-blue-900/40 shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Pesquisar Produto no Histórico dos Clientes
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pesquise por código, fornecedor ou descrição para ver quais clientes já compraram o item.
                </p>
              </div>
            </div>

            {hasReverseProductFilter && (
              <button
                type="button"
                onClick={() => {
                  setProductSearchQuery('');
                  setSelectedProductSuppliers([]);
                  setSelectedFilterProductCode('');
                  setExpandedProductClients(new Set());
                }}
                className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Limpar Pesquisa</span>
              </button>
            )}
          </div>

          {/* Search input + Fornecedor SearchableSelect (same style as Produtos tab) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="input-search-product-in-purchases"
                type="text"
                autoComplete="off"
                value={productSearchQuery}
                onChange={(e) => {
                  setProductSearchQuery(e.target.value);
                  setSelectedFilterProductCode('');
                }}
                placeholder="Pesquisar por código do produto, fornecedor ou descrição..."
                className="w-full h-10 pl-10 pr-9 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all font-semibold"
              />
              {productSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setProductSearchQuery('');
                    setSelectedFilterProductCode('');
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 absolute right-2 top-1/2 -translate-y-1/2"
                  title="Limpar texto"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="w-full sm:w-72 shrink-0">
              <SearchableSelect
                id="select-filter-supplier-purchases"
                label="Fornecedor"
                hideLabel={true}
                compact={false}
                multiple={true}
                selectedValues={selectedProductSuppliers}
                options={purchaseSuppliers}
                optionCounts={purchaseSupplierCounts}
                placeholder="Buscar fornecedor..."
                allOptionLabel={`Fornecedor (${purchaseSuppliers.length})`}
                subtitle={
                  productSearchQuery.trim()
                    ? `Fornecedores encontrados na pesquisa (${purchaseSuppliers.length})`
                    : purchaseSuppliers.length > 0
                    ? `Fornecedores no histórico de compras (${purchaseSuppliers.length})`
                    : undefined
                }
                onMultipleChange={(nextSuppliers) => {
                  setSelectedProductSuppliers(nextSuppliers);
                  setSelectedFilterProductCode('');
                }}
              />
            </div>
          </div>

          {/* Matching results */}
          {hasReverseProductFilter && (
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* Matched Products narrow-down chips (when 2+ products match) */}
              {matchedProductsList.length > 1 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Produtos encontrados ({matchedProductsList.length}) — clique para filtrar um específico:
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                    <button
                      type="button"
                      onClick={() => setSelectedFilterProductCode('')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                        !selectedFilterProductCode
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750'
                      }`}
                    >
                      Todos ({matchedProductsList.length})
                    </button>
                    {matchedProductsList.slice(0, 40).map((prod) => {
                      const isActive = selectedFilterProductCode === prod.codeKey;
                      return (
                        <button
                          key={prod.codeKey}
                          type="button"
                          onClick={() =>
                            setSelectedFilterProductCode(isActive ? '' : prod.codeKey)
                          }
                          title={`${prod.code} - ${prod.description}${prod.supplier ? ` (${prod.supplier})` : ''}`}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer inline-flex items-center gap-1.5 max-w-full ${
                            isActive
                              ? 'bg-blue-600 text-white border-blue-600 font-bold shadow-2xs'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50/60 dark:hover:bg-blue-950/30'
                          }`}
                        >
                          <span className={`font-mono font-bold shrink-0 ${isActive ? 'text-blue-100' : 'text-blue-600 dark:text-blue-400'}`}>
                            {prod.code}
                          </span>
                          <span className="truncate max-w-[200px] sm:max-w-[260px]">
                            {prod.description}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-bold shrink-0 ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {prod.clientsCount} {prod.clientsCount === 1 ? 'cliente' : 'clientes'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Results Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1E3A8A] dark:text-blue-400" />
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    {matchingClientsForProductSearch.length}{' '}
                    {matchingClientsForProductSearch.length === 1
                      ? 'cliente possui este produto no histórico'
                      : 'clientes possuem este produto no histórico'}
                  </span>
                </div>
              </div>

              {/* Clients Cards List */}
              {matchingClientsForProductSearch.length > 0 ? (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {matchingClientsForProductSearch.map((entry) => {
                    const isItemsExpanded = expandedProductClients.has(entry.clientKey);
                    const visibleItems = isItemsExpanded
                      ? entry.matchedProducts
                      : entry.matchedProducts.slice(0, 3);
                    const hiddenCount = entry.matchedProducts.length - visibleItems.length;

                    return (
                      <div
                        key={entry.clientKey}
                        className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Building2 className="w-4 h-4 text-[#1E3A8A] dark:text-blue-400 shrink-0" />
                              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {entry.client.razaoSocial}
                              </h3>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-[#1E3A8A] dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                {entry.totalQty} {entry.totalQty === 1 ? 'un.' : 'uns.'} compradas
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                {formatBRL(entry.totalValue)}
                              </span>
                            </div>

                            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                              {entry.client.cidade && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-rose-500" />
                                  {entry.client.cidade}
                                </span>
                              )}
                              {entry.client.telefone && (
                                <span className="inline-flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-emerald-600" />
                                  {entry.client.telefone}
                                </span>
                              )}
                              {entry.client.comprador && (
                                <span>Comprador: {entry.client.comprador}</span>
                              )}
                              {entry.lastDate && (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="w-3 h-3 text-blue-500" />
                                  Última compra: {entry.lastDate}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClient(entry.client);
                                setIsClientDropdownOpen(false);
                                if (productSearchQuery.trim()) {
                                  setHistorySearchTerm(productSearchQuery.trim());
                                }
                                setTimeout(() => {
                                  clientHistorySectionRef.current?.scrollIntoView({
                                    behavior: 'smooth',
                                    block: 'start',
                                  });
                                }, 80);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>Ver Histórico</span>
                            </button>

                            {onSelectClientForOrder && entry.isRegistered && (
                              <button
                                type="button"
                                onClick={() => onSelectClientForOrder(entry.client)}
                                className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                              >
                                Gerar Pedido
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Matched items bought by this client */}
                        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-700/70 overflow-hidden">
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
                              <thead>
                                <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200/80 dark:border-slate-700/70">
                                  <th className="py-1.5 px-2.5 whitespace-nowrap">Código</th>
                                  <th className="py-1.5 px-2.5">Produto</th>
                                  <th className="py-1.5 px-2.5 whitespace-nowrap">Fornecedor</th>
                                  <th className="py-1.5 px-2.5 text-center whitespace-nowrap">Qtd.</th>
                                  <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Últ. Preço</th>
                                  <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {visibleItems.map((mp) => (
                                  <tr key={mp.codeKey} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                                    <td className="py-1.5 px-2.5 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                                      {mp.code}
                                    </td>
                                    <td className="py-1.5 px-2.5 font-medium text-slate-800 dark:text-slate-200">
                                      {mp.description}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                      {mp.supplier || '-'}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-center font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                      {mp.totalQty}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                      {formatBRL(mp.lastPrice)}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                      {formatBRL(mp.totalValue)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {(hiddenCount > 0 || isItemsExpanded) && entry.matchedProducts.length > 3 && (
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedProductClients((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(entry.clientKey)) {
                                    next.delete(entry.clientKey);
                                  } else {
                                    next.add(entry.clientKey);
                                  }
                                  return next;
                                });
                              }}
                              className="w-full py-1.5 px-3 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50/60 dark:hover:bg-slate-800 border-t border-slate-100 dark:border-slate-800 transition-colors cursor-pointer"
                            >
                              {isItemsExpanded
                                ? 'Mostrar menos itens'
                                : `Ver mais ${hiddenCount} ${hiddenCount === 1 ? 'produto comprado' : 'produtos comprados'}`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-6 text-center rounded-xl bg-slate-50 dark:bg-slate-850 border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
                  <Package className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Nenhum cliente possui este produto pesquisado no histórico de compras.
                  </p>
                  {allBatches.length === 0 && (
                    <button
                      type="button"
                      onClick={() => handleSyncDatabase(true)}
                      disabled={isSyncingDatabase}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncingDatabase ? 'animate-spin' : ''}`} />
                      <span>Sincronizar Banco de Comprados</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 1: Client Selection */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-6 h-6 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center text-xs font-black shrink-0">
              1
            </span>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Selecione o Cliente
            </h2>
          </div>

          <div className="relative" ref={clientDropdownRef}>
            {/* Client Search / Selector Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="input-search-client-purchases"
                type="text"
                autoComplete="off"
                value={selectedClient ? selectedClient.razaoSocial : clientSearchTerm}
                onChange={(e) => {
                  setSelectedClient(null);
                  setClientSearchTerm(e.target.value);
                  setIsClientDropdownOpen(true);
                }}
                onFocus={() => setIsClientDropdownOpen(true)}
                placeholder="Pesquisar cliente por Razão Social, Cidade, Telefone, Comprador..."
                className="w-full pl-10 pr-24 py-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all font-semibold"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {(selectedClient || clientSearchTerm) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClient(null);
                      setClientSearchTerm('');
                    }}
                    className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                    title="Limpar seleção"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsClientDropdownOpen((prev) => !prev)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                  title="Ver lista de clientes"
                >
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isClientDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </div>

            {/* Dropdown with matching clients */}
            {isClientDropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/60">
                {filteredClients.length > 0 ? (
                  filteredClients.map((client) => {
                    const hasHistory = allBatches.some(
                      (b) => b.clientId === client.id || normalizeText(b.clientName) === normalizeText(client.razaoSocial)
                    );
                    const isSelected = selectedClient?.id === client.id;

                    return (
                      <button
                        key={client.id}
                        type="button"
                        onClick={() => {
                          setSelectedClient(client);
                          setClientSearchTerm('');
                          setIsClientDropdownOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 dark:bg-blue-900/40 text-[#1E3A8A] dark:text-blue-200'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs sm:text-sm truncate">{client.razaoSocial}</span>
                            {hasHistory && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-blue-100 dark:bg-blue-950 text-[#1E3A8A] dark:text-blue-300 border border-blue-200 dark:border-blue-900/60 shrink-0">
                                Com histórico
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 flex-wrap">
                            {client.cidade && <span>{client.cidade}</span>}
                            {client.telefone && <span>{client.telefone}</span>}
                            {client.comprador && <span>Comprador: {client.comprador}</span>}
                          </div>
                        </div>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
                      </button>
                    );
                  })
                ) : (
                  <div className="px-4 py-6 text-center text-xs text-slate-400">
                    Nenhum cliente encontrado para "{clientSearchTerm}".
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick list of clients with registered purchases (if no client selected) */}
          {!selectedClient && clientsWithPurchases.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-2">
                Clientes com Compras Já Registradas:
              </span>
              <div className="flex flex-wrap gap-2">
                {clientsWithPurchases.slice(0, 10).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedClient(c);
                      setIsClientDropdownOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 dark:bg-slate-800 dark:hover:bg-blue-950/60 text-slate-700 hover:text-[#1E3A8A] dark:text-slate-300 dark:hover:text-blue-300 border border-slate-200 dark:border-slate-700 text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span className="truncate max-w-[200px]">{c.razaoSocial}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected Client Card Details */}
          {selectedClient && (
            <div className="mt-4 p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/60">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#1E3A8A] dark:text-blue-400 shrink-0" />
                    <h3 className="font-extrabold text-slate-900 dark:text-white text-sm sm:text-base truncate">
                      {selectedClient.razaoSocial}
                    </h3>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400 flex-wrap">
                    {selectedClient.cidade && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-rose-500" />
                        {selectedClient.cidade}
                      </span>
                    )}
                    {selectedClient.telefone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        {selectedClient.telefone}
                      </span>
                    )}
                    {selectedClient.comprador && (
                      <span>
                        <strong>Comprador:</strong> {selectedClient.comprador}
                      </span>
                    )}
                    {selectedClient.ultCompra && (
                      <span>
                        <strong>Última Compra (Planilha):</strong> {selectedClient.ultCompra}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onSelectClientForOrder && (
                    <button
                      type="button"
                      onClick={() => onSelectClientForOrder(selectedClient)}
                      className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold transition-all cursor-pointer shadow-2xs"
                      title="Iniciar pedido para este cliente"
                    >
                      Gerar Pedido
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClient(null);
                      setClientSearchTerm('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-all cursor-pointer"
                  >
                    Trocar Cliente
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Card Rascunho (similar ao modelo em anexo, sem os textos contidos) */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs bg-white dark:bg-slate-900 transition-colors">
          <div
            onClick={() => setIsDraftExpanded((prev) => !prev)}
            className="p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-400">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white">
                  Rascunho
                </span>
                {parsedItems.length > 0 && (
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-0.5">
                    <span>{parsedItems.length} {parsedItems.length === 1 ? 'produto' : 'produtos'}</span>
                    <span>·</span>
                    <span>{previewTotalQty} peças</span>
                    <span>·</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatBRL(previewTotalValue)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleClearDraft();
                }}
                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
                title="Limpar rascunho"
                aria-label="Limpar rascunho"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                  isDraftExpanded ? 'rotate-180' : ''
                }`}
              />
            </div>
          </div>

          {/* Rascunho Collapsible Body */}
          {isDraftExpanded && (
            <div className="border-t border-slate-100 dark:border-slate-800 p-4 sm:p-6 bg-white dark:bg-slate-900 space-y-4">
              {/* Explanation badge of columns */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Formato de colunas reconhecido:</span>
                </div>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200/60 dark:border-slate-700/60 overflow-x-auto whitespace-nowrap">
                  Foto &nbsp;·&nbsp; <strong className="text-blue-600 dark:text-blue-400">Código</strong> &nbsp;·&nbsp;{' '}
                  <strong className="text-blue-600 dark:text-blue-400">Produto</strong> &nbsp;·&nbsp; Cód. Bar. &nbsp;·&nbsp; Cód. Bar. Mas. &nbsp;·&nbsp; Ref. &nbsp;·&nbsp; Emb. &nbsp;·&nbsp;{' '}
                  <strong className="text-blue-600 dark:text-blue-400">Preço</strong> &nbsp;·&nbsp;{' '}
                  <strong className="text-blue-600 dark:text-blue-400">Quant.</strong> &nbsp;·&nbsp; ST &nbsp;·&nbsp; Subtotal
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  * O sistema extrairá automaticamente apenas as colunas: <strong>Código</strong>, <strong>Produto</strong>, <strong>Preço</strong> e <strong>Quantidade</strong>.
                </p>
              </div>

              {/* Textarea for pasting */}
              <div className="relative">
                <textarea
                  id="textarea-paste-purchased"
                  rows={4}
                  value={pastedText}
                  onChange={(e) => handlePastedTextChange(e.target.value)}
                  placeholder="Cole os dados da planilha aqui (Ctrl+V)..."
                  disabled={!selectedClient}
                  className={`w-full p-3.5 bg-slate-50 dark:bg-slate-800/80 border rounded-xl text-xs sm:text-sm font-mono transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 ${
                    !selectedClient
                      ? 'border-slate-200 dark:border-slate-700 opacity-60 cursor-not-allowed'
                      : 'border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white'
                  }`}
                />
                {!selectedClient && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-100/70 dark:bg-slate-900/70 rounded-xl backdrop-blur-xs">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 px-3.5 py-1.5 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
                      Selecione um cliente no Passo 1 para colar os produtos
                    </span>
                  </div>
                )}
              </div>

              {/* Form details when items are parsed */}
              {parsedItems.length > 0 && selectedClient && (
                <div className="space-y-4 pt-2">
                  {/* Date & Note Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Data da Compra:
                      </label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="date"
                          value={purchaseDate}
                          onChange={(e) => setPurchaseDate(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Observação / Identificador (Opcional):
                      </label>
                      <input
                        type="text"
                        value={purchaseNotes}
                        onChange={(e) => setPurchaseNotes(e.target.value)}
                        placeholder="Ex: Pedido #9872, Planilha Outubro..."
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {/* Preview Table */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs">
                    <div className="p-3 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        Pré-visualização dos Itens Filtrados ({parsedItems.length})
                      </span>
                      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 font-semibold">
                        <span>Qtd Total: <strong>{previewTotalQty}</strong></span>
                        <span>·</span>
                        <span>Valor Total: <strong className="text-emerald-600 dark:text-emerald-400">{formatBRL(previewTotalValue)}</strong></span>
                      </div>
                    </div>

                    <div className="max-h-64 overflow-y-auto overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700 font-bold">
                            <th className="py-2 px-3 w-10 text-center">#</th>
                            <th className="py-2 px-3 whitespace-nowrap">Código</th>
                            <th className="py-2 px-3">Produto</th>
                            <th className="py-2 px-3 text-right whitespace-nowrap">Preço</th>
                            <th className="py-2 px-3 text-center whitespace-nowrap">Quant.</th>
                            <th className="py-2 px-3 text-right whitespace-nowrap">Subtotal</th>
                            <th className="py-2 px-3 w-10 text-center"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {parsedItems.map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="py-2 px-3 text-center text-slate-400">{idx + 1}</td>
                              <td className="py-2 px-3 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                                {item.code}
                              </td>
                              <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 min-w-[200px]">
                                {item.product}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {formatBRL(item.price)}
                              </td>
                              <td className="py-2 px-3 text-center font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {item.quantity}
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                {formatBRL(item.subtotal)}
                              </td>
                              <td className="py-2 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveParsedItem(idx)}
                                  className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                                  title="Remover linha"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleClearDraft}
                      className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white text-xs font-bold transition-all cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSavePurchase}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg active:scale-95 transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Salvar no Histórico do Cliente</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 3: Histórico de Compras do Cliente Selecionado */}
        {selectedClient && (
          <div
            ref={clientHistorySectionRef}
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 dark:border-slate-800 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Histórico de Compras: {selectedClient.razaoSocial}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {clientBatches.length > 0
                      ? `${clientBatches.length} lote(s) registrado(s) · ${clientHistoryStats.totalQuantity} peças compradas`
                      : 'Nenhuma compra registrada para este cliente ainda.'}
                  </p>
                </div>
              </div>

              {/* KPI Summary badges */}
              {clientBatches.length > 0 && (
                <div className="flex items-center gap-2 sm:gap-4 flex-wrap">
                  <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Comprado</span>
                    <span className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                      {formatBRL(clientHistoryStats.totalSpent)}
                    </span>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-right">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Última Compra</span>
                    <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                      {clientHistoryStats.lastDate || '-'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {clientBatches.length > 0 ? (
              <div className="space-y-4">
                {/* Search within client history & Tab Switch */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={historySearchTerm}
                      onChange={(e) => setHistorySearchTerm(e.target.value)}
                      placeholder="Pesquisar nos itens comprados por código ou nome..."
                      className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {historySearchTerm && (
                      <button
                        type="button"
                        onClick={() => setHistorySearchTerm('')}
                        className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Tabs: Por Lote vs Consolidado por Produto */}
                  <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setHistoryTab('batches')}
                      className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        historyTab === 'batches'
                          ? 'bg-white dark:bg-slate-700 text-[#1E3A8A] dark:text-blue-300 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      Por Lote ({clientBatches.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryTab('aggregated')}
                      className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        historyTab === 'aggregated'
                          ? 'bg-white dark:bg-slate-700 text-[#1E3A8A] dark:text-blue-300 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      Produtos Consolidados ({aggregatedProducts.length})
                    </button>
                  </div>
                </div>

                {/* View: Por Lote */}
                {historyTab === 'batches' && (
                  <div className="space-y-3">
                    {filteredBatches.map((batch) => {
                      const isExpanded = expandedBatchId === batch.id;
                      return (
                        <div
                          key={batch.id}
                          className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs bg-white dark:bg-slate-900 transition-colors"
                        >
                          <div
                            onClick={() => setExpandedBatchId(isExpanded ? null : batch.id)}
                            className="p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-400">
                                <Calendar className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white">
                                    Compra em {batch.date}
                                  </span>
                                  {batch.notes && (
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      · {batch.notes}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-0.5">
                                  <span>{batch.items?.length || 0} produtos</span>
                                  <span>·</span>
                                  <span>{batch.totalQuantity} peças</span>
                                  <span>·</span>
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                    {formatBRL(batch.totalValue)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  setBatchToDelete(batch);
                                }}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
                                title="Excluir este lote de compra"
                                aria-label={`Excluir compra realizada em ${batch.date}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                              <ChevronDown
                                className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </div>
                          </div>

                          {/* Expanded Table */}
                          {isExpanded && (
                            <div className="border-t border-slate-100 dark:border-slate-800 p-3 bg-slate-50/50 dark:bg-slate-850/50 overflow-x-auto">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-700">
                                    <th className="py-2 px-3">Código</th>
                                    <th className="py-2 px-3">Produto</th>
                                    <th className="py-2 px-3 text-right">Preço</th>
                                    <th className="py-2 px-3 text-center">Quant.</th>
                                    <th className="py-2 px-3 text-right">Subtotal</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {batch.items.map((it, idx) => (
                                    <tr key={idx} className="hover:bg-white dark:hover:bg-slate-800">
                                      <td className="py-2 px-3 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                                        {it.code}
                                      </td>
                                      <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{it.product}</td>
                                      <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                        {formatBRL(it.price)}
                                      </td>
                                      <td className="py-2 px-3 text-center font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                        {it.quantity}
                                      </td>
                                      <td className="py-2 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                        {formatBRL(it.subtotal)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* View: Consolidado por Produto */}
                {historyTab === 'aggregated' && (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-extrabold border-b border-slate-200 dark:border-slate-700 uppercase tracking-wider text-[11px]">
                            <th className="py-3 px-3">Código</th>
                            <th className="py-3 px-3">Produto</th>
                            <th className="py-3 px-3 text-right">Último Preço</th>
                            <th className="py-3 px-3 text-center">Qtd Acumulada</th>
                            <th className="py-3 px-3 text-right">Total Gasto</th>
                            <th className="py-3 px-3 text-center">Última Compra</th>
                            <th className="py-3 px-3 text-center">Vezes Comprado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {filteredAggregated.map((prod) => (
                            <tr key={prod.code} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                              <td className="py-2.5 px-3 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                                {prod.code}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{prod.product}</td>
                              <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {formatBRL(prod.lastPrice)}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {prod.totalQty}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                {formatBRL(prod.totalSpent)}
                              </td>
                              <td className="py-2.5 px-3 text-center text-slate-500 whitespace-nowrap">{prod.lastDate}</td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[10px]">
                                  {prod.purchasesCount}x
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-850 border border-dashed border-slate-200 dark:border-slate-800">
                <ShoppingBag className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Nenhum histórico de compras salvo para este cliente.
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                  Utilize o campo acima para colar os produtos comprados e clicar em "Salvar no Histórico do Cliente".
                </p>
              </div>
            )}
          </div>
        )}

        {/* Delete Batch Confirmation Modal */}
        {batchToDelete && (
          <div
            id="modal-delete-batch-backdrop"
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
            onClick={() => setBatchToDelete(null)}
          >
            <div
              className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-6 h-6 stroke-[2.5]" />
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white text-center mb-1">
                Excluir Compra?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-5 leading-relaxed">
                Tem certeza que deseja excluir o registro de compra de{' '}
                <strong className="text-slate-900 dark:text-white">{batchToDelete.date}</strong> (
                {batchToDelete.items?.length || 0} produtos · {formatBRL(batchToDelete.totalValue)})? Essa ação não pode ser desfeita.
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setBatchToDelete(null)}
                  className="flex-1 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteBatch}
                  className="flex-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
                >
                  Excluir
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
