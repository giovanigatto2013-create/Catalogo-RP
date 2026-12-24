import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Tag,
  Search,
  X,
  Sparkles,
  Percent,
  Printer,
  Share2,
  SlidersHorizontal,
  Plus,
  Trash2,
  Check,
  RotateCcw,
  Eye,
  Edit3,
  Columns,
  Layers,
  ArrowRight,
  Flame,
  Calendar,
  Building2,
  Package,
  Phone,
  ZoomIn,
  Copy,
  ChevronRight,
  CheckCircle2,
  Loader2,
  Megaphone,
  DollarSign,
  ClipboardList,
  Star,
} from 'lucide-react';
import { Product, PromotionItem, PromotionCatalogConfig } from '../types';
import { formatBRL, parsePrice, normalizeText, cleanSearchQuery, extractSearchableWords } from '../utils/parser';
import {
  extractStatusOptions,
  isProductMatchingStatus,
  getStatusBadges,
} from '../utils/statusBadgeHelper';
import { SearchableSelect } from './SearchableSelect';
import {
  loadPromotions,
  savePromotions,
  loadPromotionConfig,
  savePromotionConfig,
  DEFAULT_PROMOTION_CONFIG,
} from '../utils/promotionsStorage';
import {
  preloadAllPromoImages,
  generateAndDownloadPromotionsPdf,
  createProductCodeSvgPlaceholder,
} from '../utils/promotionsPdfGenerator';
import { REVAL_LOGO_DATA_URI } from '../assets/logoBase64';
import { CatalogDoodles } from './CatalogDoodles';

interface PromotionsViewProps {
  products: Product[];
  categories: string[];
  suppliers: string[];
  onOpenImageModal: (product: Product) => void;
  onNotify: (title: string, subtext?: string) => void;
}

export const PROMO_THEMES = [
  { id: 'red', name: 'Vermelho Promoção', hex: '#ef4444', accent: '#b91c1c', bgLight: '#fef2f2' },
  { id: 'orange', name: 'Laranja Oferta', hex: '#f97316', accent: '#c2410c', bgLight: '#fff7ed' },
  { id: 'amber', name: 'Dourado / Black', hex: '#f59e0b', accent: '#b45309', bgLight: '#fffbeb' },
  { id: 'blue', name: 'Azul Reval', hex: '#1e3a8a', accent: '#1d4ed8', bgLight: '#eff6ff' },
  { id: 'emerald', name: 'Verde Preço Baixo', hex: '#10b981', accent: '#047857', bgLight: '#ecfdf5' },
  { id: 'purple', name: 'Roxo Ofertas VIP', hex: '#8b5cf6', accent: '#6d28d9', bgLight: '#f5f3ff' },
];

export const PromotionsView: React.FC<PromotionsViewProps> = ({
  products,
  categories,
  suppliers,
  onOpenImageModal,
  onNotify,
}) => {
  // Main view mode: 'select' (busca e configuração de produtos) vs 'preview' (catálogo similar ao PDF)
  const [activeSubTab, setActiveSubTab] = useState<'select' | 'preview'>('select');

  // Promotional items state persisted
  const [promotions, setPromotions] = useState<PromotionItem[]>(() => loadPromotions());
  const [config, setConfig] = useState<PromotionCatalogConfig>(() => loadPromotionConfig());

  // Search & Filters state for the products
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [filterMode, setFilterMode] = useState<'all' | 'promoted' | 'unpromoted'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);

  // Extract unique statuses and counts from catalog products
  const { statuses, statusProductCounts } = useMemo(() => {
    return extractStatusOptions(products);
  }, [products]);

  // Quick settings drawer state for the preview
  const [showConfigDrawer, setShowConfigDrawer] = useState(false);
  const [isEditingContactInline, setIsEditingContactInline] = useState(false);

  // Batch paste product codes modal state
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pastedCodesText, setPastedCodesText] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(true);

  // PDF Generation states & references
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState('');
  const [promoImagesMap, setPromoImagesMap] = useState<Record<string, string>>({});
  const printableContainerRef = useRef<HTMLDivElement>(null);

  // Map of promoted item by product code for quick lookup
  const promoMap = useMemo(() => {
    const map = new Map<string, PromotionItem>();
    promotions.forEach((item) => map.set(item.product.code, item));
    return map;
  }, [promotions]);

  // Pagination for A4 Sheets in Preview & PDF
  const promoItemsPerPage = (config.columns || 2) * 3;
  const promoTotalPages = Math.ceil(promotions.length / promoItemsPerPage) || 1;
  const promoPages = useMemo(() => {
    return Array.from({ length: promoTotalPages }, (_, i) =>
      promotions.slice(i * promoItemsPerPage, (i + 1) * promoItemsPerPage)
    );
  }, [promotions, promoItemsPerPage, promoTotalPages]);

  // Preload promotional images as Base64 in background
  useEffect(() => {
    if (promotions.length === 0) return;
    let isMounted = true;
    preloadAllPromoImages(promotions, promoImagesMap).then((updated) => {
      if (isMounted) {
        setPromoImagesMap(updated);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [promotions]);

  // Save changes to storage whenever promotions change
  const updatePromotionsList = (newList: PromotionItem[]) => {
    setPromotions(newList);
    savePromotions(newList);
  };

  const updateConfig = (newConfig: Partial<PromotionCatalogConfig>) => {
    setConfig((prev) => {
      const updated = { ...prev, ...newConfig };
      savePromotionConfig(updated);
      return updated;
    });
  };

  // Add a product to promotions
  const handleAddToPromotion = (product: Product, customDe?: number, customPor?: number) => {
    if (promoMap.has(product.code)) return;

    // Sempre colocar o preço de tabela no campo que está em Promoção (Por R$)
    const defaultPor = customPor !== undefined ? customPor : product.price;
    // Utiliza a coluna "De" do banco de dados como preço original padrão
    const dbDe = product.originalPrice && product.originalPrice > 0 ? product.originalPrice : null;
    const original = customDe !== undefined ? customDe : dbDe;
    const discount = original && original > defaultPor ? Math.round(((original - defaultPor) / original) * 100) : undefined;

    const newItem: PromotionItem = {
      id: product.code,
      product,
      originalPrice: original && original > 0 ? original : null,
      promoPrice: defaultPor > 0 ? defaultPor : product.price,
      discountPercent: discount && discount > 0 ? discount : undefined,
      customBadge: 'OFERTA',
      addedAt: new Date().toISOString(),
    };

    const next = [newItem, ...promotions];
    updatePromotionsList(next);
    onNotify('Item adicionado à Promoção com preço de tabela!', `${product.description} (Cód: ${product.code})`);
  };

  // Remove product from promotions
  const handleRemoveFromPromotion = (productCode: string) => {
    const next = promotions.filter((p) => p.product.code !== productCode);
    updatePromotionsList(next);
    onNotify('Item removido da Promoção.');
  };

  // Update specific fields of a promo item
  const handleUpdatePromoItem = (
    productCode: string,
    field: 'originalPrice' | 'promoPrice' | 'customBadge',
    value: any
  ) => {
    const next = promotions.map((item) => {
      if (item.product.code !== productCode) return item;

      let newOriginal = item.originalPrice;
      let newPor = item.promoPrice;
      let newBadge = item.customBadge;

      if (field === 'originalPrice') {
        newOriginal = typeof value === 'number' && value > 0 ? value : null;
      } else if (field === 'promoPrice') {
        newPor = typeof value === 'number' && value > 0 ? value : 0;
      } else if (field === 'customBadge') {
        newBadge = value;
      }

      let discount: number | undefined = undefined;
      if (newOriginal && newOriginal > 0 && newPor > 0 && newOriginal > newPor) {
        discount = Math.round(((newOriginal - newPor) / newOriginal) * 100);
      }

      return {
        ...item,
        originalPrice: newOriginal,
        promoPrice: newPor,
        discountPercent: discount,
        customBadge: newBadge,
      };
    });

    updatePromotionsList(next);
  };

  // Quick discount applicator for a single product (e.g. -10%, -20%, -30%)
  const handleApplyDiscount = (productCode: string, percent: number) => {
    const item = promoMap.get(productCode);
    if (!item) return;

    // Utiliza o preço original da coluna "De" ou o preço de tabela como base original do desconto
    const dbDe = item.product.originalPrice && item.product.originalPrice > 0 ? item.product.originalPrice : null;
    const basePrice = item.originalPrice && item.originalPrice > 0 ? item.originalPrice : (dbDe || item.product.price);
    const factor = (100 - percent) / 100;
    const newPor = Math.round(item.product.price * factor * 100) / 100;

    handleUpdatePromoItem(productCode, 'originalPrice', basePrice);
    handleUpdatePromoItem(productCode, 'promoPrice', newPor);
  };

  // Clear all promotions
  const handleClearAllPromotions = () => {
    if (promotions.length === 0) return;
    if (window.confirm(`Deseja remover todos os ${promotions.length} itens do catálogo de promoções?`)) {
      updatePromotionsList([]);
      onNotify('Promoções zeradas com sucesso.');
    }
  };

  // Lookup map for fast matching of product codes
  const productCodeMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      if (!p.code) continue;
      const raw = String(p.code).trim();
      map.set(raw, p);
      map.set(raw.toUpperCase(), p);
      const unpadded = raw.replace(/^0+/, '');
      if (unpadded && !map.has(unpadded)) {
        map.set(unpadded, p);
      }
    }
    return map;
  }, [products]);

  // Clean parsed tokens from pasted text
  const parsedPastedCodes = useMemo(() => {
    if (!pastedCodesText.trim()) return [];
    const tokens = pastedCodesText
      .split(/[\r\n,;\t\s]+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    return Array.from(new Set(tokens));
  }, [pastedCodesText]);

  // Products matching the pasted codes
  const matchedProductsFromPaste = useMemo(() => {
    if (parsedPastedCodes.length === 0) return [];
    const found: Product[] = [];
    const seen = new Set<string>();

    for (const token of parsedPastedCodes) {
      const clean = token.toUpperCase();
      const unpadded = clean.replace(/^0+/, '');
      const padded6 = unpadded.padStart(6, '0');

      const matched =
        productCodeMap.get(token) ||
        productCodeMap.get(clean) ||
        productCodeMap.get(unpadded) ||
        productCodeMap.get(padded6);

      if (matched && !seen.has(matched.code)) {
        seen.add(matched.code);
        found.push(matched);
      }
    }
    return found;
  }, [parsedPastedCodes, productCodeMap]);

  // Generate catalog automatically with pasted codes
  const handleGenerateCatalogFromCodes = () => {
    if (matchedProductsFromPaste.length === 0) {
      onNotify('Nenhum produto encontrado', 'Verifique os códigos colados e tente novamente.');
      return;
    }

    const newPromoItems: PromotionItem[] = matchedProductsFromPaste.map((product) => {
      const orig = product.originalPrice && product.originalPrice > 0 ? product.originalPrice : null;
      const defaultPor = product.price;
      const discount = orig && orig > defaultPor ? Math.round(((orig - defaultPor) / orig) * 100) : undefined;
      return {
        id: product.code,
        product,
        originalPrice: orig,
        promoPrice: defaultPor,
        discountPercent: discount && discount > 0 ? discount : undefined,
        customBadge: 'OFERTA',
        addedAt: new Date().toISOString(),
      };
    });

    let finalPromotions: PromotionItem[];
    if (replaceExisting) {
      finalPromotions = newPromoItems;
    } else {
      const currentCodes = new Set(promotions.map((p) => p.product.code));
      const itemsToAdd = newPromoItems.filter((item) => !currentCodes.has(item.product.code));
      finalPromotions = [...promotions, ...itemsToAdd];
    }

    updatePromotionsList(finalPromotions);
    setIsPasteModalOpen(false);
    setPastedCodesText('');
    setActiveSubTab('preview');

    const notFound = parsedPastedCodes.length - matchedProductsFromPaste.length;
    onNotify(
      'Catálogo gerado com sucesso!',
      `${matchedProductsFromPaste.length} produtos adicionados ao catálogo${notFound > 0 ? ` (${notFound} não encontrados)` : ''}`
    );
  };

  // Standard Product Filter & Search
  const filteredProducts = useMemo(() => {
    let result = products;

    // Filter mode
    if (filterMode === 'promoted') {
      result = result.filter((p) => promoMap.has(p.code));
    } else if (filterMode === 'unpromoted') {
      result = result.filter((p) => !promoMap.has(p.code));
    }

    // Category
    if (selectedCategory) {
      result = result.filter((p) => p.category === selectedCategory);
    }

    // Supplier
    if (selectedSupplier) {
      result = result.filter((p) => p.supplier === selectedSupplier);
    }

    // Status Filter (Mais Vendido, Campanha de Vendas, Melhor Preço, Promoção, etc.)
    if (selectedStatuses.length > 0) {
      result = result.filter((p) => isProductMatchingStatus(p, selectedStatuses));
    }

    // Search term
    const rawSearch = searchTerm.trim();
    if (rawSearch) {
      const isDigits = /^\d+$/.test(rawSearch);
      if (isDigits) {
        const clean = rawSearch.replace(/^0+/, '');
        result = result.filter(
          (p) =>
            p.code === rawSearch ||
            p.code.endsWith(clean) ||
            (p.barcode && p.barcode.includes(rawSearch))
        );
      } else {
        const cleaned = cleanSearchQuery(rawSearch);
        const norm = normalizeText(cleaned || rawSearch);
        const rawNorm = normalizeText(rawSearch);
        const tokens = norm.split(/\s+/).filter(Boolean);
        result = result.filter((p) => {
          const pNorm = p.normDesc || normalizeText(p.description);
          const pSupp = normalizeText(p.supplier || '');
          const pCat = normalizeText(p.category || '');
          const allText = `${pNorm} ${pSupp} ${pCat} ${p.code}`;

          if (rawNorm && allText.includes(rawNorm)) return true;
          if (norm && allText.includes(norm)) return true;
          if (norm && allText.replace(/,/g, '.').includes(norm.replace(/,/g, '.'))) return true;
          if (norm && allText.replace(/\s*\/\s*/g, '/').includes(norm.replace(/\s*\/\s*/g, '/'))) return true;

          const allWords = extractSearchableWords(`${p.description} ${pSupp} ${pCat} ${p.code} ${p.packaging || ''}`);
          return tokens.every((tok) => {
            const tokComma = tok.replace(/\./g, ',');
            const tokDot = tok.replace(/,/g, '.');
            const tokNoSlash = tok.replace(/\//g, '');
            return (
              allText.includes(tok) ||
              allText.includes(tokComma) ||
              allText.includes(tokDot) ||
              allWords.some(
                (w) =>
                  w.startsWith(tok) ||
                  w.startsWith(tokComma) ||
                  w.startsWith(tokDot) ||
                  (tokNoSlash && w.startsWith(tokNoSlash))
              )
            );
          });
        });
      }
    }

    return result;
  }, [products, promoMap, filterMode, selectedCategory, selectedSupplier, selectedStatuses, searchTerm]);

  // Pagination
  const totalPages = Math.ceil(filteredProducts.length / pageSize) || 1;
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, currentPage, pageSize]);

  // Bulk discount input state for the search filter
  const [bulkDiscountInput, setBulkDiscountInput] = useState<number>(15);

  // Bulk apply discount to all currently filtered items (updates existing and adds new)
  const handleApplyDiscountToAllFiltered = (discountPercent: number) => {
    if (filteredProducts.length === 0) {
      onNotify('Nenhum produto filtrado para aplicar desconto.');
      return;
    }
    const safePercent = Math.max(1, Math.min(99, Math.round(discountPercent)));
    const factor = (100 - safePercent) / 100;
    const filteredCodesSet = new Set(filteredProducts.map((p) => p.code));

    // 1. Update existing promotions that are in the current filter
    const updatedExisting = promotions.map((item) => {
      if (!filteredCodesSet.has(item.product.code)) return item;
      const dbDe = item.product.originalPrice && item.product.originalPrice > 0 ? item.product.originalPrice : null;
      const basePrice = item.originalPrice && item.originalPrice > 0 ? item.originalPrice : (dbDe || item.product.price);
      const newPor = Math.round(item.product.price * factor * 100) / 100;
      const discount = basePrice > newPor ? Math.round(((basePrice - newPor) / basePrice) * 100) : safePercent;
      return {
        ...item,
        originalPrice: basePrice > 0 ? basePrice : null,
        promoPrice: newPor > 0 ? newPor : basePrice,
        discountPercent: discount,
        customBadge: safePercent >= 30 ? 'SUPER OFERTA' : 'OFERTA',
      };
    });

    // 2. Add filtered items that are not yet in promotions
    const existingPromoCodes = new Set(promotions.map((p) => p.product.code));
    const newItems: PromotionItem[] = filteredProducts
      .filter((p) => !existingPromoCodes.has(p.code))
      .map((p) => {
        const dbDe = p.originalPrice && p.originalPrice > 0 ? p.originalPrice : null;
        const basePrice = dbDe || p.price;
        const newPor = Math.round(p.price * factor * 100) / 100;
        const discount = basePrice > newPor ? Math.round(((basePrice - newPor) / basePrice) * 100) : safePercent;
        return {
          id: p.code,
          product: p,
          originalPrice: basePrice > 0 ? basePrice : null,
          promoPrice: newPor > 0 ? newPor : p.price,
          discountPercent: discount,
          customBadge: safePercent >= 30 ? 'SUPER OFERTA' : 'OFERTA',
          addedAt: new Date().toISOString(),
        };
      });

    const nextList = [...newItems, ...updatedExisting];
    updatePromotionsList(nextList);
    onNotify(
      `Desconto de ${safePercent}% aplicado com sucesso!`,
      `${filteredProducts.length} ${filteredProducts.length === 1 ? 'produto atualizado' : 'produtos atualizados'} no catálogo de promoções.`
    );
  };

  // Remove all currently filtered items from promotions
  const handleRemoveFilteredFromPromotion = () => {
    const filteredCodesSet = new Set(filteredProducts.map((p) => p.code));
    const countBefore = promotions.length;
    const nextList = promotions.filter((p) => !filteredCodesSet.has(p.product.code));
    const removedCount = countBefore - nextList.length;
    if (removedCount === 0) {
      onNotify('Nenhum dos produtos filtrados estava na promoção.');
      return;
    }
    updatePromotionsList(nextList);
    onNotify(`${removedCount} produtos filtrados removidos da promoção.`);
  };

  // Backward compatibility alias
  const handleBulkAddFiltered = (discountPercent: number = 15) => {
    handleApplyDiscountToAllFiltered(discountPercent);
  };

  // WhatsApp Share Generator
  const handleShareWhatsApp = () => {
    if (promotions.length === 0) {
      onNotify('Adicione pelo menos um item à promoção antes de compartilhar.');
      return;
    }

    let text = `🔥 *${config.title.toUpperCase()}*\n`;
    if (config.subtitle) text += `📌 ${config.subtitle}\n`;
    if (config.validityDate) text += `⏳ _${config.validityDate}_\n`;
    text += `\n📦 *CONFIRA NOSSAS PRINCIPAIS OFERTAS:*\n\n`;

    promotions.forEach((item, idx) => {
      const p = item.product;
      const deText = item.originalPrice ? `~${formatBRL(item.originalPrice)}~ ` : '';
      const porText = `*${formatBRL(item.promoPrice)}*`;
      const disc = item.discountPercent ? ` (-${item.discountPercent}%)` : '';
      text += `${idx + 1}. *[Cód: ${p.code}]* ${p.description}\n`;
      text += `   ↳ Embalagem: ${p.packaging}\n`;
      text += `   ↳ Preço: ${deText}por ${porText}${disc}\n\n`;
    });

    const contactInfoText =
      config.contactInfo || 'Agende visita com seu representante ou faça seu pedido pelo WhatsApp';
    text += `📲 *Para pedidos e informações:* ${contactInfoText}\n`;

    const encoded = encodeURIComponent(text);
    const whatsappUrl = `https://api.whatsapp.com/send?text=${encoded}`;
    window.open(whatsappUrl, '_blank');
  };

  // Robust PDF generation and download handler
  const handleGeneratePdf = async () => {
    if (promotions.length === 0) {
      onNotify('Adicione itens à promoção para gerar o catálogo em PDF.');
      return;
    }

    setIsGeneratingPdf(true);
    setPdfProgress('Preparando catálogo para PDF...');

    try {
      // 1. Ensure we switch to preview subtab so printable DOM is mounted
      if (activeSubTab !== 'preview') {
        setActiveSubTab('preview');
        await new Promise((resolve) => setTimeout(resolve, 150));
      }

      // 2. Preload remaining images into Base64 so canvas/PDF has zero CORS issues
      setPdfProgress('Carregando fotos dos produtos...');
      const updatedImages = await preloadAllPromoImages(promotions, promoImagesMap, (loaded, total) => {
        setPdfProgress(`Carregando fotos (${loaded}/${total})...`);
      });
      setPromoImagesMap(updatedImages);

      // Brief wait to allow browser repaint
      await new Promise((resolve) => setTimeout(resolve, 120));

      // 3. Generate and download PDF
      setPdfProgress('Gerando arquivo PDF...');
      const result = await generateAndDownloadPromotionsPdf({
        promotions,
        config,
        containerElement: printableContainerRef.current,
        imagesMap: updatedImages,
        onProgress: (msg) => setPdfProgress(msg),
      });

      onNotify('Catálogo PDF gerado com sucesso!', `Arquivo baixado: ${result.filename}`);

      // Optional: attempt browser print silently without crashing if sandboxed
      try {
        window.print();
      } catch {
        // Silently handled: print dialog is restricted by iframe sandbox
      }
    } catch (err: any) {
      console.error('Erro ao gerar catálogo PDF:', err);
      onNotify('Erro ao gerar PDF', err?.message || 'Tente novamente em instantes.');
    } finally {
      setIsGeneratingPdf(false);
      setPdfProgress('');
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      {/* Top Banner & Sub-Tabs Navigation (Hidden when printing) */}
      <div className="no-print bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs sticky top-12 z-30 transition-colors">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Tab Title & Item Count */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-rose-600 to-amber-500 text-white flex items-center justify-center shadow-md shadow-rose-500/20 shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight">
                  Catálogo de Promoções
                </h1>
                <span className="px-2 py-0.5 rounded-full text-xs font-black bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900">
                  {promotions.length} {promotions.length === 1 ? 'item' : 'itens'}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium">
                Selecione produtos, configure os preços "De R$ / Por R$" e gere o catálogo em PDF
              </p>
            </div>
          </div>

          {/* Right: Sub-Tabs Switcher & Quick Actions */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            {/* View Mode Toggle: Selecionar vs Visualizar Catálogo */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setActiveSubTab('select')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeSubTab === 'select'
                    ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Selecionar & Precificar</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('preview')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeSubTab === 'preview'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Visualizar Catálogo (PDF)</span>
              </button>
            </div>

            {/* Quick Actions (Colar Códigos, Print & WhatsApp) */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(true)}
                title="Colar códigos de produtos para gerar catálogo"
                className="p-2 sm:px-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
              >
                <ClipboardList className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span className="hidden sm:inline">Colar Códigos</span>
              </button>

              <button
                type="button"
                onClick={handleGeneratePdf}
                disabled={promotions.length === 0 || isGeneratingPdf}
                title="Imprimir / Gerar arquivo PDF"
                aria-label="Imprimir ou Gerar arquivo PDF"
                className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  promotions.length > 0 && !isGeneratingPdf
                    ? 'bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 border-slate-800'
                    : 'bg-slate-100 dark:bg-slate-800/50 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                }`}
              >
                {isGeneratingPdf ? (
                  <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                ) : (
                  <Printer className="w-4 h-4 text-amber-400" />
                )}
                <span className="hidden md:inline">
                  {isGeneratingPdf ? 'Gerando PDF...' : 'Imprimir / PDF'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleShareWhatsApp}
                disabled={promotions.length === 0}
                title="Compartilhar lista de ofertas no WhatsApp"
                aria-label="Compartilhar no WhatsApp"
                className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  promotions.length > 0
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800/50 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                }`}
              >
                <Share2 className="w-4 h-4" />
                <span className="hidden md:inline">WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: SELECT & PRICE PRODUCTS */}
      <div
        className={`no-print max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 w-full flex-1 flex flex-col gap-5 ${
          activeSubTab === 'select' ? 'block' : 'hidden'
        }`}
      >
          {/* Search and Filters Section (Matching Standard Products Screen Pattern) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col gap-3">
            {/* Standard Search Bar */}
            <div className="relative flex items-center bg-slate-50 dark:bg-slate-800/70 rounded-xl border-2 border-slate-200 dark:border-slate-700 focus-within:border-rose-500 focus-within:ring-2 focus-within:ring-rose-500/20 transition-all p-1.5">
              <div className="pl-3 pr-2 text-slate-400">
                <Search className="w-5 h-5 text-rose-500" />
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Pesquisar por código, descrição, fornecedor ou categoria..."
                className="flex-1 bg-transparent text-sm sm:text-base font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none px-2 py-1"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 text-xs font-bold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                {filteredProducts.length} itens encontrados
              </span>
            </div>

            {/* Filter Controls Row: Category, Supplier, Mode tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
                {/* Filter Mode Selector */}
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMode('all');
                      setCurrentPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      filterMode === 'all'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Todos ({products.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMode('promoted');
                      setCurrentPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 ${
                      filterMode === 'promoted'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>Na Promoção</span>
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                      {promotions.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMode('unpromoted');
                      setCurrentPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      filterMode === 'unpromoted'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Não Selecionados
                  </button>
                </div>

                {/* Category Dropdown */}
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value="">Todas as Categorias</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                {/* Supplier Dropdown */}
                <select
                  value={selectedSupplier}
                  onChange={(e) => {
                    setSelectedSupplier(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value="">Todos os Fornecedores</option>
                  {suppliers.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                {/* Status Dropdown Filter with SearchableSelect */}
                <div className="w-44 sm:w-52 min-w-0">
                  <SearchableSelect
                    id="select-promo-filter-status"
                    label="Status"
                    hideLabel={true}
                    compact={true}
                    multiple={true}
                    selectedValues={selectedStatuses}
                    options={statuses}
                    optionCounts={statusProductCounts}
                    placeholder="Buscar status..."
                    allOptionLabel={`Status (${statuses.length})`}
                    subtitle={
                      statuses.length > 0
                        ? `Status disponíveis nos produtos (${statuses.length})`
                        : undefined
                    }
                    renderOptionLabel={(opt) => {
                      const badges = getStatusBadges(opt);
                      return (
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          {badges.map((b) => (
                            <span
                              key={b.id}
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${b.cardClass} ${b.cardIconClass}`}
                              title={b.title}
                            >
                              {b.icon === 'plus' && <Plus className="w-2.5 h-2.5 stroke-[3.5]" />}
                              {b.icon === 'megaphone' && <Megaphone className="w-2.5 h-2.5 stroke-[2.4]" />}
                              {b.icon === 'percent' && <Percent className="w-2.5 h-2.5 stroke-[3]" />}
                              {b.icon === 'dollar-sign' && <DollarSign className="w-2.5 h-2.5 stroke-[3]" />}
                              {b.icon === 'star' && <Star className="w-2.5 h-2.5 fill-amber-300 stroke-[2.2]" />}
                            </span>
                          ))}
                          <span className="truncate">{opt}</span>
                        </div>
                      );
                    }}
                    onMultipleChange={(newStatuses) => {
                      setSelectedStatuses(newStatuses);
                      setCurrentPage(1);
                    }}
                  />
                </div>

                {/* Clear Active Filters Button */}
                {(selectedCategory || selectedSupplier || selectedStatuses.length > 0 || searchTerm) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('');
                      setSelectedSupplier('');
                      setSelectedStatuses([]);
                      setSearchTerm('');
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl font-bold flex items-center gap-1 transition-colors border border-rose-200 dark:border-rose-900/50 cursor-pointer"
                    title="Limpar todos os filtros da busca"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Limpar</span>
                  </button>
                )}
              </div>

            </div>

            {/* Bulk Discount Toolbar for Filtered Items */}
            <div className="mt-2 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/40 -mx-4 -mb-4 p-3.5 sm:px-4 rounded-b-2xl">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <Percent className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <span>Desconto nos Itens do Filtro</span>
                    <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                      ({filteredProducts.length} {filteredProducts.length === 1 ? 'produto encontrado' : 'produtos encontrados'})
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Insira ou selecione a % para aplicar a todos os itens da busca atual
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Presets */}
                <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  {[10, 15, 20, 25, 30].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setBulkDiscountInput(preset);
                        handleApplyDiscountToAllFiltered(preset);
                      }}
                      disabled={filteredProducts.length === 0}
                      title={`Aplicar ${preset}% de desconto em todos os itens do filtro`}
                      className={`px-2 py-1 rounded text-xs font-black transition-all cursor-pointer ${
                        bulkDiscountInput === preset
                          ? 'bg-rose-600 text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>

                {/* Custom percentage input */}
                <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1">
                  <input
                    type="number"
                    min="1"
                    max="99"
                    value={bulkDiscountInput}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBulkDiscountInput(val);
                    }}
                    className="w-10 text-xs font-black text-center text-slate-900 dark:text-white bg-transparent focus:outline-none"
                  />
                  <span className="text-xs font-black text-slate-400">%</span>
                </div>

                {/* Apply button */}
                <button
                  type="button"
                  onClick={() => handleApplyDiscountToAllFiltered(bulkDiscountInput)}
                  disabled={filteredProducts.length === 0}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-lg text-xs font-black transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Aplicar Desconto no Filtro</span>
                </button>

                {/* Remove filtered from promo if any are present */}
                {filteredProducts.some((p) => promoMap.has(p.code)) && (
                  <button
                    type="button"
                    onClick={handleRemoveFilteredFromPromotion}
                    title="Remover itens deste filtro da promoção"
                    className="px-2.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 dark:text-slate-300 hover:text-rose-600 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold transition-all cursor-pointer"
                  >
                    Remover do Filtro
                  </button>
                )}

                {/* Clear all promotions button */}
                {promotions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllPromotions}
                    title="Limpar todos os produtos da promoção"
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-all border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Products Grid */}
          {paginatedProducts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {paginatedProducts.map((product) => {
                const promoItem = promoMap.get(product.code);
                const isPromoted = Boolean(promoItem);

                return (
                  <div
                    key={product.code}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border transition-all flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-md ${
                      isPromoted
                        ? 'border-rose-400 dark:border-rose-600 ring-2 ring-rose-500/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {/* Top Row: Code Badge, Supplier & Promo Status Tag */}
                    <div className="p-3 pb-0 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        CÓD: {product.code}
                      </span>
                      {isPromoted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shadow-xs">
                          <Flame className="w-3 h-3" />
                          <span>Na Promoção</span>
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-slate-400 truncate max-w-[120px]">
                          {product.supplier || 'Geral'}
                        </span>
                      )}
                    </div>

                    {/* Product Image & Description */}
                    <div className="p-3 pt-2 flex flex-col items-center">
                      <button
                        type="button"
                        onClick={() => onOpenImageModal(product)}
                        title="Clique para ampliar a imagem"
                        className="w-32 h-32 rounded-xl bg-white p-2 flex items-center justify-center overflow-hidden hover:opacity-90 transition-opacity cursor-pointer mb-2 relative group"
                      >
                        <img
                          src={product.imageUrl}
                          alt={product.description}
                          className="w-full h-full object-contain"
                          loading="lazy"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-xl">
                          <ZoomIn className="w-5 h-5 text-white" />
                        </div>
                      </button>

                      <h3
                        className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2 text-center h-10 w-full"
                        title={product.description}
                      >
                        {product.description}
                      </h3>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-semibold">
                        Embalagem: <strong className="text-slate-700 dark:text-slate-200">{product.packaging}</strong>
                      </div>
                    </div>

                    {/* Pricing Box & Promo Controls */}
                    <div className="p-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30">
                      {isPromoted && promoItem ? (
                        <div className="flex flex-col gap-2">
                          {/* Campo Opcional: Preço "De R$" com risco no meio */}
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              De R$ (com risco):
                            </label>
                            <div className="relative w-28">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={promoItem.originalPrice !== null ? promoItem.originalPrice : ''}
                                onChange={(e) => {
                                  const val = e.target.value === '' ? null : parseFloat(e.target.value);
                                  handleUpdatePromoItem(product.code, 'originalPrice', val);
                                }}
                                placeholder="Ex: 29.90"
                                className="w-full text-right text-xs font-bold px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 focus:ring-1 focus:ring-rose-500"
                              />
                            </div>
                          </div>

                          {/* Preço "Por R$" - Sempre colocar o preço de tabela no campo que está em Promoção */}
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[11px] font-extrabold text-rose-600 dark:text-rose-400">
                              Por R$ (Promoção):
                            </label>
                            <div className="relative w-28">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={
                                  promoItem.promoPrice !== undefined && promoItem.promoPrice !== null
                                    ? promoItem.promoPrice
                                    : product.price
                                }
                                onChange={(e) => {
                                  const val = e.target.value === '' ? product.price : (parseFloat(e.target.value) || 0);
                                  handleUpdatePromoItem(product.code, 'promoPrice', val);
                                }}
                                placeholder={String(product.price)}
                                className="w-full text-right text-xs font-black px-2 py-1 rounded-lg border-2 border-rose-400 dark:border-rose-600 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 focus:ring-2 focus:ring-rose-500"
                              />
                            </div>
                          </div>

                          {/* Visual Price Strikethrough Preview */}
                          <div className="flex items-baseline justify-between pt-1 border-t border-slate-200/60 dark:border-slate-800">
                            <div>
                              {promoItem.originalPrice ? (
                                <span className="line-through text-slate-400 font-semibold text-xs mr-1.5">
                                  De {formatBRL(promoItem.originalPrice)}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">Sem "De R$"</span>
                              )}
                              <span className="text-base font-black text-rose-600 dark:text-rose-400">
                                Por {formatBRL(promoItem.promoPrice || product.price)}
                              </span>
                            </div>

                            {promoItem.discountPercent && promoItem.discountPercent > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-500 text-white">
                                -{promoItem.discountPercent}%
                              </span>
                            )}
                          </div>

                          {/* Quick Discount Shortcut Buttons (Tabela, -10%, -15%, -20%, -30%) */}
                          <div className="flex items-center justify-between gap-1 pt-1">
                            <span className="text-[10px] font-bold text-slate-400">Ajuste:</span>
                            <div className="flex items-center gap-1">
                              <button
                                key="tabela"
                                type="button"
                                onClick={() => {
                                  handleUpdatePromoItem(
                                    product.code,
                                    'originalPrice',
                                    product.originalPrice && product.originalPrice > 0 ? product.originalPrice : null
                                  );
                                  handleUpdatePromoItem(product.code, 'promoPrice', product.price);
                                }}
                                className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                                title={`Colocar Preço de Tabela (${formatBRL(product.price)})`}
                              >
                                Tabela
                              </button>
                              {[10, 15, 20, 30].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => handleApplyDiscount(product.code, pct)}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                                >
                                  -{pct}%
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Remove button */}
                          <button
                            type="button"
                            onClick={() => handleRemoveFromPromotion(product.code)}
                            className="mt-1 w-full py-1 text-center text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                          >
                            Remover da Promoção
                          </button>
                        </div>
                      ) : (
                        /* Not in promotion yet */
                        <div className="flex flex-col gap-2">
                          <div className="flex items-baseline justify-between">
                            <span className="text-[11px] font-bold text-slate-500">
                              {product.originalPrice && product.originalPrice > 0
                                ? 'De / Catálogo:'
                                : 'Preço Catálogo:'}
                            </span>
                            <div className="text-right">
                              {product.originalPrice && product.originalPrice > 0 && (
                                <span className="line-through text-slate-400 font-semibold text-xs mr-1.5">
                                  De {formatBRL(product.originalPrice)}
                                </span>
                              )}
                              <span className="text-sm font-black text-slate-900 dark:text-white">
                                {formatBRL(product.price)}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleAddToPromotion(product)}
                            className="w-full py-2 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-bold transition-all shadow-sm shadow-rose-600/20 flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Adicionar à Promoção</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Empty state */
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center my-6">
              <Tag className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Nenhum produto encontrado
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                Tente ajustar os filtros de categoria, fornecedor ou o termo pesquisado.
              </p>
            </div>
          )}

          {/* Pagination */}
          {filteredProducts.length > pageSize && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500 font-medium">
                Página {currentPage} de {totalPages} ({filteredProducts.length} produtos)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => {
                    setCurrentPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => {
                    setCurrentPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
        </div>

      {/* SUB-TAB 2: PREVIEW PROMOTIONAL CATALOG (SIMILAR AO CATÁLOGO EM PDF) */}
      <div
        className={`flex-1 flex flex-col promo-printable-wrapper ${
          activeSubTab === 'preview' ? 'block' : 'hidden print:block'
        }`}
      >
          {/* Preview Customization Toolbar (Hidden in Print) */}
          <div className="no-print bg-slate-200/80 dark:bg-slate-900/90 border-b border-slate-300 dark:border-slate-800 py-3 px-4 sm:px-8">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
              {/* Left: Quick options */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-4">
                {/* Columns Selector */}
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <Columns className="w-4 h-4 text-slate-400" />
                  <span>Colunas:</span>
                  <div className="flex bg-white dark:bg-slate-800 rounded-lg p-0.5 border border-slate-300 dark:border-slate-700">
                    {([2, 3, 4] as const).map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => updateConfig({ columns: col })}
                        className={`px-2 py-0.5 rounded text-xs font-black transition-all ${
                          config.columns === col
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                        }`}
                      >
                        {col}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Theme Selector */}
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span>Tema:</span>
                  <div className="flex items-center gap-1">
                    {PROMO_THEMES.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() =>
                          updateConfig({
                            themeColorHex: th.hex,
                            accentColorHex: th.accent,
                          })
                        }
                        title={th.name}
                        className={`w-5 h-5 rounded-full transition-transform cursor-pointer border ${
                          config.themeColorHex === th.hex
                            ? 'ring-2 ring-offset-2 ring-slate-800 dark:ring-white scale-110'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: th.hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Toggle Show Original Price */}
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showOriginalPrice}
                    onChange={(e) => updateConfig({ showOriginalPrice: e.target.checked })}
                    className="rounded text-rose-600 focus:ring-rose-500"
                  />
                  <span>Exibir "De R$"</span>
                </label>

                {/* Toggle Show Doodles */}
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showDoodles}
                    onChange={(e) => updateConfig({ showDoodles: e.target.checked })}
                    className="rounded text-rose-600 focus:ring-rose-500"
                  />
                  <span>Doodles Papelaria</span>
                </label>
              </div>

              {/* Right: Toggle Settings Drawer */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowConfigDrawer(!showConfigDrawer)}
                  className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Personalizar Cabeçalho</span>
                </button>

                <button
                  type="button"
                  onClick={handleGeneratePdf}
                  disabled={promotions.length === 0 || isGeneratingPdf}
                  className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-600/20 cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Printer className="w-3.5 h-3.5" />
                  )}
                  <span>{isGeneratingPdf ? (pdfProgress || 'Gerando PDF...') : 'Imprimir / Gerar PDF'}</span>
                </button>
              </div>
            </div>

            {/* Expandable Settings Drawer */}
            {showConfigDrawer && (
              <div className="max-w-7xl mx-auto mt-3 pt-3 border-t border-slate-300/80 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-fade-in">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Título do Encarte:
                  </label>
                  <input
                    type="text"
                    value={config.title}
                    onChange={(e) => updateConfig({ title: e.target.value })}
                    className="w-full text-xs font-bold p-2 bg-white dark:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-1 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Subtítulo / Destaque:
                  </label>
                  <input
                    type="text"
                    value={config.subtitle || ''}
                    onChange={(e) => updateConfig({ subtitle: e.target.value })}
                    className="w-full text-xs font-bold p-2 bg-white dark:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-1 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Validade das Ofertas:
                  </label>
                  <input
                    type="text"
                    value={config.validityDate || ''}
                    onChange={(e) => updateConfig({ validityDate: e.target.value })}
                    placeholder="Ex: Ofertas válidas até 30/11 ou enquanto durarem os estoques"
                    className="w-full text-xs font-bold p-2 bg-white dark:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-1 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Mensagem de Contato / Pedidos:
                  </label>
                  <input
                    type="text"
                    value={config.contactInfo || ''}
                    onChange={(e) => updateConfig({ contactInfo: e.target.value })}
                    placeholder="Agende visita com seu representante ou faça seu pedido pelo WhatsApp"
                    className="w-full text-xs font-bold p-2 bg-white dark:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-1 focus:ring-rose-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Encarte Canvas / Printable PDF Container (Exact styling like CatalogPdfModal) */}
          <div className="flex-1 p-4 sm:p-8 flex justify-center overflow-auto">
            {promotions.length > 0 ? (
              <div
                ref={printableContainerRef}
                id="promotional-catalog-printable"
                className="w-full flex flex-col items-center gap-8"
              >
                {promoPages.map((pageItems, pageIndex) => (
                  <div
                    key={pageIndex}
                    className="promo-a4-sheet bg-white text-slate-900 rounded-xl shadow-2xl p-4 sm:p-5 border border-slate-200 relative transition-all flex flex-col justify-between overflow-hidden"
                    style={{
                      width: '794px',
                      height: '1123px',
                      minHeight: '1123px',
                      maxHeight: '1123px',
                      boxSizing: 'border-box',
                    }}
                  >
                    {/* Optional Stationery Doodles Background */}
                    {config.showDoodles && (
                      <div className="absolute inset-0 pointer-events-none opacity-[0.05] overflow-hidden">
                        <CatalogDoodles color="#000000" />
                      </div>
                    )}

                    <div className="flex-1 flex flex-col justify-between min-h-0">
                      {/* Encarte Header Banner (Full on Page 1, Compact on Page 2+) */}
                      {pageIndex === 0 ? (
                        <div
                          className="rounded-xl px-4 py-2.5 text-white mb-2 relative overflow-hidden shadow-sm shrink-0"
                          style={{
                            backgroundColor: config.themeColorHex,
                            backgroundImage: `linear-gradient(135deg, ${config.themeColorHex} 0%, ${config.accentColorHex} 100%)`,
                            minHeight: '72px',
                            maxHeight: '78px',
                          }}
                        >
                          <div className="relative z-10 flex items-center justify-between gap-3 h-full">
                            {/* Brand Logo & Info */}
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-12 h-12 bg-white rounded-xl p-1 shadow-md flex items-center justify-center shrink-0">
                                <img
                                  src={REVAL_LOGO_DATA_URI}
                                  alt="Logo Reval"
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="text-left min-w-0">
                                <h2 className="text-base sm:text-lg font-black uppercase tracking-tight leading-tight text-white drop-shadow-xs truncate">
                                  {config.title}
                                </h2>
                                {config.subtitle && (
                                  <p className="text-[11px] font-bold text-white/95 leading-tight truncate">
                                    {config.subtitle}
                                  </p>
                                )}
                                {isEditingContactInline ? (
                                  <div className="mt-0.5 flex items-center gap-1.5 no-print">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={config.contactInfo ?? 'Agende visita com seu representante ou faça seu pedido pelo WhatsApp'}
                                      onChange={(e) => updateConfig({ contactInfo: e.target.value })}
                                      onBlur={() => setIsEditingContactInline(false)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                          setIsEditingContactInline(false);
                                        }
                                      }}
                                      placeholder="Agende visita com seu representante ou faça seu pedido pelo WhatsApp"
                                      className="text-[9px] text-slate-900 font-bold px-2 py-0.5 rounded bg-white shadow-xs border border-rose-300 focus:outline-none focus:ring-1 focus:ring-rose-500 w-[330px] max-w-full"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setIsEditingContactInline(false)}
                                      className="p-1 bg-white hover:bg-emerald-50 text-emerald-600 rounded shadow-xs text-[9px] font-bold flex items-center gap-0.5 cursor-pointer"
                                      title="Salvar"
                                    >
                                      <Check className="w-2.5 h-2.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div
                                    onClick={() => setIsEditingContactInline(true)}
                                    title="Clique para editar este texto"
                                    className="group/contact flex items-center gap-1 cursor-pointer mt-0.5 max-w-[420px]"
                                  >
                                    <p className="text-[9px] text-white/90 font-medium leading-tight truncate group-hover/contact:text-white group-hover/contact:underline">
                                      {config.companyName ? `${config.companyName} • ` : ''}
                                      {config.contactInfo || 'Agende visita com seu representante ou faça seu pedido pelo WhatsApp'}
                                    </p>
                                    <Edit3 className="w-2.5 h-2.5 text-white/60 group-hover/contact:text-white opacity-0 group-hover/contact:opacity-100 transition-opacity shrink-0 no-print" />
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Validity Date Badge */}
                            {config.validityDate && (
                              <div className="bg-white/15 backdrop-blur-xs border border-white/30 rounded-xl px-3 py-1 text-center shrink-0">
                                <div className="text-[8px] font-bold uppercase tracking-wider text-amber-300 leading-tight">
                                  Período Promocional
                                </div>
                                <div className="text-[11px] font-black text-white leading-tight">
                                  {config.validityDate}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div
                          className="rounded-lg px-3.5 py-1.5 text-white mb-2 relative overflow-hidden shadow-xs flex items-center justify-between shrink-0"
                          style={{
                            backgroundColor: config.themeColorHex,
                            backgroundImage: `linear-gradient(135deg, ${config.themeColorHex} 0%, ${config.accentColorHex} 100%)`,
                            minHeight: '36px',
                            maxHeight: '40px',
                          }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 bg-white rounded-lg p-0.5 shadow-xs flex items-center justify-center shrink-0">
                              <img
                                src={REVAL_LOGO_DATA_URI}
                                alt="Logo Reval"
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="truncate">
                              <span className="text-xs font-black uppercase tracking-tight text-white">
                                {config.title}
                              </span>
                              {config.subtitle && (
                                <span className="text-[9.5px] text-white/80 ml-2 font-medium">
                                  • {config.subtitle}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] font-bold text-white/90 shrink-0 ml-2">
                            Página {pageIndex + 1} de {promoTotalPages}
                          </span>
                        </div>
                      )}

                      {/* Promotional Products Grid with strict 3 equal rows */}
                      <div
                        className={`flex-1 min-h-0 my-1 grid ${
                          config.columns === 2
                            ? 'grid-cols-2 gap-3'
                            : config.columns === 4
                            ? 'grid-cols-4 gap-1.5'
                            : 'grid-cols-3 gap-2'
                        }`}
                        style={{
                          gridTemplateRows: 'repeat(3, minmax(0, 1fr))',
                        }}
                      >
                        {pageItems.map((item) => {
                          const p = item.product;
                          const imgSrc = promoImagesMap[p.code] || p.imageUrl;
                          return (
                            <div
                              key={item.product.code}
                              className="bg-white rounded-xl border border-slate-200/90 p-2 sm:p-2.5 flex flex-col justify-between shadow-2xs relative overflow-hidden h-full min-h-0"
                            >
                              {/* Top Meta: Code & Packaging */}
                              <div className="h-4 sm:h-4.5 flex items-center justify-between gap-1 text-[9px] font-bold text-slate-500 mb-0.5 shrink-0">
                                <span
                                  className="font-black px-1.5 py-0.2 rounded bg-slate-100 text-slate-700"
                                  style={{ color: config.accentColorHex }}
                                >
                                  CÓD: {p.code}
                                </span>
                                {config.showPackaging && (
                                  <span className="truncate uppercase max-w-[110px] font-bold text-slate-500 text-right text-[8.5px]">
                                    {p.packaging}
                                  </span>
                                )}
                              </div>

                              {/* Product Photo Container */}
                              <div className="w-full flex-1 min-h-0 bg-white flex items-center justify-center p-1 my-0.5 overflow-hidden">
                                <img
                                  src={imgSrc}
                                  alt={p.description}
                                  className="max-h-full max-w-full w-auto h-auto object-contain transition-transform"
                                  loading="eager"
                                  onError={(e) => {
                                    const target = e.currentTarget;
                                    target.onerror = null;
                                    target.src = createProductCodeSvgPlaceholder(p);
                                  }}
                                />
                              </div>

                              {/* Description & Category */}
                              <div className="min-h-[36px] max-h-[42px] flex flex-col justify-center mb-1 shrink-0">
                                <h4
                                  className="text-[10px] sm:text-[10.5px] font-bold text-slate-900 leading-[1.25] line-clamp-2"
                                  title={p.description}
                                >
                                  {p.description}
                                </h4>
                                {config.showCategory && (
                                  <span className="text-[8px] sm:text-[8.5px] font-medium text-slate-400 block truncate leading-tight mt-0.5">
                                    {p.category || 'Geral'}
                                  </span>
                                )}
                              </div>

                              {/* Promotional Price Box */}
                              <div
                                className="rounded-xl py-1 px-2 text-center border relative overflow-hidden mt-auto shrink-0 flex flex-col justify-center items-center"
                                style={{
                                  borderColor: `${config.themeColorHex}40`,
                                  backgroundColor: `${config.themeColorHex}08`,
                                  minHeight: '62px',
                                  maxHeight: '68px',
                                }}
                              >
                                {/* Diagonal Discount Tag */}
                                {item.discountPercent && item.discountPercent > 0 && (
                                  <div className="absolute -top-1 -right-1 overflow-hidden w-11 h-11 pointer-events-none z-10">
                                    <div
                                      className="absolute top-1.5 -right-5 w-16 py-0.5 text-center text-[8px] font-black text-white shadow-2xs rotate-45 transform"
                                      style={{ backgroundColor: config.themeColorHex }}
                                    >
                                      -{item.discountPercent}%
                                    </div>
                                  </div>
                                )}

                                {/* Strikethrough Price "De R$" */}
                                {config.showOriginalPrice && item.originalPrice && item.originalPrice > 0 ? (
                                  <div className="text-[9.5px] font-bold text-slate-400 line-through decoration-rose-500 decoration-1 leading-none mb-0.5">
                                    DE {formatBRL(item.originalPrice)}
                                  </div>
                                ) : (
                                  <div className="text-[9.5px] font-bold invisible leading-none mb-0.5 select-none">
                                    DE R$ 0,00
                                  </div>
                                )}

                                {/* Promotional Price "Por R$" */}
                                <div className="flex items-center justify-center gap-1.5 leading-none my-0.5">
                                  <span
                                    className="text-[10px] font-black uppercase tracking-tight"
                                    style={{ color: config.accentColorHex }}
                                  >
                                    POR
                                  </span>
                                  <span
                                    className="text-lg sm:text-[21px] font-black tracking-tight leading-none"
                                    style={{ color: config.themeColorHex }}
                                  >
                                    {formatBRL(item.promoPrice)}
                                  </span>
                                </div>

                                {/* Unit price */}
                                {p.isMultiple && p.packagingUnits > 1 ? (
                                  <div className="text-[8.5px] font-bold text-slate-700 bg-yellow-100 border border-yellow-300 rounded px-1.5 py-0.2 inline-block leading-tight mt-0.5">
                                    {formatBRL(item.promoPrice / p.packagingUnits)} / un
                                  </div>
                                ) : (
                                  <div className="text-[8.5px] font-bold invisible px-1.5 py-0.2 inline-block leading-tight mt-0.5 select-none">
                                    R$ 0,00 / un
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Footer Notes & Legal */}
                    <div className="pt-1.5 pb-0.5 border-t border-slate-200 flex flex-wrap items-center justify-between text-[9px] text-slate-400 font-medium shrink-0">
                      <span>Reval Atacado de Papelaria • Fotos meramente ilustrativas. Preços e condições sujeitos a alteração sem aviso prévio.</span>
                      <span className="font-bold">
                        Página {pageIndex + 1} de {promoTotalPages}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* No promotions added */
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center max-w-md my-12">
                <Tag className="w-16 h-16 text-rose-500 mx-auto mb-4" />
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Nenhum produto no catálogo de promoções
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 mb-6">
                  Volte para a aba "Selecionar & Precificar" e adicione os itens que farão parte deste catálogo.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 mt-6">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('select')}
                    className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-rose-600/20 cursor-pointer"
                  >
                    Selecionar Produtos Agora
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPasteModalOpen(true)}
                    className="px-5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <ClipboardList className="w-4 h-4 text-rose-600" />
                    <span>Colar Códigos</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

      {/* Modal: Colar Códigos e Gerar Catálogo */}
      {isPasteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs no-print">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center">
                  <ClipboardList className="w-4 h-4" />
                </div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Colar Códigos
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 flex flex-col gap-3">
              <textarea
                rows={7}
                value={pastedCodesText}
                onChange={(e) => setPastedCodesText(e.target.value)}
                placeholder="Cole os códigos dos produtos aqui (linhas, vírgulas ou espaços)..."
                className="w-full text-xs font-mono p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500 text-slate-900 dark:text-white placeholder:text-slate-400 resize-none"
                autoFocus
              />

              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 select-none">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="w-4 h-4 text-rose-600 rounded border-slate-300 focus:ring-rose-500 cursor-pointer"
                  />
                  <span>Substituir catálogo atual</span>
                </label>

                {parsedPastedCodes.length > 0 && (
                  <span className="font-bold text-rose-600 dark:text-rose-400">
                    {matchedProductsFromPaste.length} de {parsedPastedCodes.length} encontrados
                  </span>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleGenerateCatalogFromCodes}
                disabled={matchedProductsFromPaste.length === 0}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-rose-600/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                <span>Gerar Catálogo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Styles for Flawless A4 PDF Output */}
      <style>{`
        @media print {
          html, body, #root, main, div {
            overflow: visible !important;
            height: auto !important;
            min-height: 0 !important;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
          }
          .no-print, header, nav, footer, aside, #btn-cart-mobile, #sticky-cart-filter-footer {
            display: none !important;
          }
          #promotional-catalog-printable {
            display: block !important;
            border: none !important;
            box-shadow: none !important;
            max-width: 100% !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            gap: 0 !important;
          }
          .promo-a4-sheet {
            display: flex !important;
            border: none !important;
            box-shadow: none !important;
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            min-height: 297mm !important;
            padding: 8mm 10mm !important;
            margin: 0 !important;
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            box-sizing: border-box !important;
          }
          .promo-a4-sheet:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          @page {
            size: A4 portrait;
            margin: 0;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  );
};
