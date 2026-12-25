import React, { useState, useEffect, useRef } from 'react';
import { Search, X, Sparkles, Check, History, ArrowUpNarrowWide, Plus } from 'lucide-react';
import { Product } from '../types';

interface CatalogSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  totalResults: number;
  totalProducts: number;
  products?: Product[];
  onAddAllFiltered?: () => void;
  onSelectSuggestion?: (text: string) => void;
  hasSelectedClient?: boolean;
  selectedClientName?: string;
  customerPurchasedCount?: number;
  onlyCustomerHistory?: boolean;
  onToggleCustomerHistory?: () => void;
  onOpenClientPurchases?: () => void;
  isUnitPriceSortActive?: boolean;
  onToggleUnitPriceSort?: () => void;
  isMostOrderedSortActive?: boolean;
  onToggleMostOrderedSort?: () => void;
}

export const CatalogSearchBar: React.FC<CatalogSearchBarProps> = ({
  value,
  onChange,
  totalResults,
  totalProducts,
  onAddAllFiltered,
  hasSelectedClient = false,
  selectedClientName,
  customerPurchasedCount = 0,
  onlyCustomerHistory = false,
  onToggleCustomerHistory,
  onOpenClientPurchases,
  isUnitPriceSortActive = false,
  onToggleUnitPriceSort,
  isMostOrderedSortActive = false,
  onToggleMostOrderedSort,
}) => {
  const [localVal, setLocalVal] = useState<string>(value);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stickyWrapperRef = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState<number>(() => {
    if (typeof document !== 'undefined') {
      const header = document.querySelector('header');
      if (header) return Math.max(0, Math.floor(header.getBoundingClientRect().height));
    }
    return typeof window !== 'undefined' && window.innerWidth < 640 ? 96 : 58;
  });
  const [isStuck, setIsStuck] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Keep sticky top offset flush below the sticky <header> on all screen sizes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const headerEl = document.querySelector('header');

    const updateHeaderHeight = () => {
      if (headerEl) {
        setHeaderHeight(Math.max(0, Math.floor(headerEl.getBoundingClientRect().height)));
      }
    };

    updateHeaderHeight();

    let observer: ResizeObserver | null = null;
    if (headerEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateHeaderHeight);
      observer.observe(headerEl);
    }

    window.addEventListener('resize', updateHeaderHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateHeaderHeight);
    };
  }, []);

  // Track when the search bar is pinned so we can apply a crisp bottom separator
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleScroll = () => {
      const el = stickyWrapperRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setIsStuck(window.scrollY > 4 && rect.top <= headerHeight + 1);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [headerHeight]);

  // Sync with external changes (e.g. clear filters)
  useEffect(() => {
    setLocalVal(value);
  }, [value]);

  const handleInputChange = (newVal: string) => {
    setLocalVal(newVal);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    if (!newVal.trim()) {
      onChange('');
      return;
    }
    debounceTimerRef.current = setTimeout(() => {
      onChange(newVal);
    }, 150);
  };

  const handleClear = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    setLocalVal('');
    onChange('');
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      onChange(localVal);
    } else if (e.key === 'Escape') {
      handleClear();
    }
  };

  const hasTopActionButtons =
    (localVal.trim() !== '' && Boolean(onToggleUnitPriceSort || onToggleMostOrderedSort)) ||
    (hasSelectedClient && Boolean(onToggleCustomerHistory));

  return (
    <div
      ref={stickyWrapperRef}
      style={{ top: `${headerHeight}px` }}
      className={`sticky z-20 w-full transition-[background-color,box-shadow,border-color] duration-150 ${
        isStuck
          ? 'bg-[#F1F5F9]/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 shadow-sm'
          : 'bg-[#F1F5F9] dark:bg-slate-950 border-b border-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
        {/* Row 2 on mobile (order-2), Left on desktop (sm:order-1): Search bar + compact mobile count beside it */}
        <div className="order-2 sm:order-1 flex items-center gap-1.5 sm:gap-0 flex-1 min-w-0">
        <div
          id="catalog-search-bar-container"
          className="relative flex-1 min-w-0 flex items-center bg-white dark:bg-slate-900 rounded-2xl border-2 border-slate-200/90 dark:border-slate-800 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/15 transition-all p-1.5 sm:p-2 z-20"
        >
          {/* Search Icon with active accent */}
          <div className="pl-2.5 sm:pl-3 pr-1.5 sm:pr-2 text-slate-400 group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 flex items-center justify-center shrink-0">
            <Search className="w-4 h-4 sm:w-5 sm:h-5 transition-colors" />
          </div>

          {/* Search Input Field */}
          <input
            ref={inputRef}
            id="input-product-search-catalog"
            type="text"
            value={localVal}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isMobile
                ? 'Pesquisar produto, código...'
                : 'Pesquisar por código, descrição, fornecedor ou categoria...'
            }
            className="flex-1 min-w-0 w-full bg-transparent text-sm sm:text-base font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-normal focus:outline-none px-1.5 sm:px-2 py-1 sm:py-1.5"
            autoComplete="off"
            aria-label="Barra de pesquisa do catálogo de produtos"
          />

          {/* Action Controls: Clear Button and Results Count */}
          <div className="flex items-center gap-1.5 pr-1 sm:pr-1.5 shrink-0">
            {/* Clear Button */}
            {localVal && (
              <button
                id="btn-clear-catalog-search"
                type="button"
                onClick={handleClear}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Limpar pesquisa (Esc)"
                aria-label="Limpar pesquisa"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* Quick Results Badge / Total Catalog Count (Desktop/Tablet only) */}
            {localVal ? (
              <button
                id="search-results-badge"
                type="button"
                onClick={totalResults > 0 ? onAddAllFiltered : undefined}
                title={
                  totalResults > 0
                    ? 'Adicionar todos os resultados filtrados à sacola'
                    : undefined
                }
                aria-label={
                  totalResults > 0
                    ? 'Adicionar todos os resultados filtrados à sacola'
                    : undefined
                }
                disabled={totalResults === 0}
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold transition-all border ${
                  totalResults > 0
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-900/60 hover:bg-blue-100 dark:hover:bg-blue-900/80 hover:border-blue-300 dark:hover:border-blue-700 cursor-pointer active:scale-95 group'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-default'
                }`}
              >
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 stroke-[2.5] group-hover:scale-110 transition-transform shrink-0" />
                <span>
                  {totalResults} {totalResults === 1 ? 'resultado' : 'resultados'}
                </span>
              </button>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>{totalProducts.toLocaleString('pt-BR')} itens</span>
              </span>
            )}
          </div>
        </div>

        {/* Mobile-only compact filtered products count beside the search field */}
        {localVal.trim() !== '' ? (
          <button
            id="mobile-filtered-count-badge"
            type="button"
            onClick={totalResults > 0 ? onAddAllFiltered : undefined}
            disabled={totalResults === 0}
            title={
              totalResults > 0
                ? 'Adicionar todos os resultados filtrados à sacola'
                : 'Nenhum produto encontrado'
            }
            aria-label={`${totalResults} produtos filtrados`}
            className={`sm:hidden shrink-0 h-9 px-2 rounded-xl text-[11px] font-bold transition-all border inline-flex items-center gap-1 shadow-2xs ${
              totalResults > 0
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-900/60 active:scale-95 cursor-pointer'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 cursor-default'
            }`}
          >
            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 stroke-[2.5] shrink-0" />
            <span className="tabular-nums">{totalResults.toLocaleString('pt-BR')}</span>
          </button>
        ) : (
          <span
            id="mobile-filtered-count-badge"
            aria-label={`${totalResults} produtos filtrados`}
            className="sm:hidden shrink-0 h-9 px-2 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/90 dark:border-slate-800 inline-flex items-center gap-1 shadow-2xs"
          >
            <span className="tabular-nums">{totalResults.toLocaleString('pt-BR')}</span>
            <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              {totalResults === 1 ? 'item' : 'itens'}
            </span>
          </span>
        )}
      </div>

      {/* Row 1 on mobile (order-1), Right on desktop (sm:order-2): Sort & History buttons */}
      {hasTopActionButtons && (
        <div className="order-1 sm:order-2 flex items-center gap-2 sm:gap-2.5 shrink-0 flex-wrap">
          {localVal.trim() !== '' && onToggleUnitPriceSort && (
            <button
              id="btn-sort-unit-price-asc"
              type="button"
              onClick={onToggleUnitPriceSort}
              aria-pressed={isUnitPriceSortActive}
              aria-label={
                isUnitPriceSortActive
                  ? 'Ordenando do menor para o maior preço unitário. Clique para voltar à ordem padrão.'
                  : 'Ordenar resultados por preço unitário (menor para maior)'
              }
              className={`shrink-0 w-10 sm:w-11 h-10 sm:h-11 rounded-xl transition-all cursor-pointer border select-none flex items-center justify-center shadow-xs ${
                isUnitPriceSortActive
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500 ring-2 ring-emerald-400/40'
                  : 'bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200 border-slate-200/90 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700'
              }`}
              title={
                isUnitPriceSortActive
                  ? 'Ordenando do menor para o maior preço unitário. Clique para voltar à ordem padrão.'
                  : 'Ordenar resultados por preço unitário (menor para maior)'
              }
            >
              <ArrowUpNarrowWide
                className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 stroke-[2.2] ${
                  isUnitPriceSortActive ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
            </button>
          )}

          {localVal.trim() !== '' && onToggleMostOrderedSort && (
            <button
              id="btn-sort-most-ordered"
              type="button"
              onClick={onToggleMostOrderedSort}
              aria-pressed={isMostOrderedSortActive}
              aria-label={
                isMostOrderedSortActive
                  ? 'Ordenando pelos produtos mais vendidos de acordo com a classificação no banco de dados. Clique para voltar à ordem padrão.'
                  : 'Ordenar resultados pelos produtos mais vendidos de acordo com a classificação no banco de dados'
              }
              className={`shrink-0 w-10 sm:w-11 h-10 sm:h-11 rounded-xl transition-all cursor-pointer border select-none flex items-center justify-center shadow-xs ${
                isMostOrderedSortActive
                  ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-500 ring-2 ring-blue-400/40'
                  : 'bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-700 dark:text-slate-200 border-slate-200/90 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700'
              }`}
              title={
                isMostOrderedSortActive
                  ? 'Ordenando pelos produtos mais vendidos de acordo com a classificação no banco de dados. Clique para voltar à ordem padrão.'
                  : 'Ordenar resultados pelos produtos mais vendidos de acordo com a classificação no banco de dados'
              }
            >
              <Plus
                className={`w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 stroke-[2.6] ${
                  isMostOrderedSortActive ? 'text-white' : 'text-blue-600 dark:text-blue-400'
                }`}
              />
            </button>
          )}

          {hasSelectedClient && onToggleCustomerHistory && (
            <div
              className={`shrink-0 h-10 sm:h-11 pl-1.5 pr-2.5 sm:pr-3 rounded-xl text-xs font-bold transition-all border select-none flex items-center gap-1.5 shadow-xs whitespace-nowrap ${
                onlyCustomerHistory
                  ? 'bg-cyan-600 hover:bg-cyan-700 text-white border-cyan-500 ring-2 ring-cyan-400/40'
                  : 'bg-cyan-50/80 dark:bg-cyan-950/40 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 text-cyan-800 dark:text-cyan-200 border-cyan-300 dark:border-cyan-700/80'
              }`}
            >
              <button
                id="btn-customer-history-peek"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenClientPurchases?.();
                }}
                aria-label={`Abrir produtos comprados por ${selectedClientName || 'cliente'}`}
                title={`Abrir produtos comprados por ${selectedClientName || 'cliente'}`}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 active:scale-95 text-white shadow-xs flex items-center justify-center transition-all cursor-pointer shrink-0"
              >
                <History className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.2]" />
              </button>
              <button
                id="btn-quick-filter-history"
                type="button"
                onClick={onToggleCustomerHistory}
                className="flex items-center gap-1.5 h-full cursor-pointer"
                title={
                  onlyCustomerHistory
                    ? `Filtro ativo: mostrando somente itens do histórico de ${selectedClientName || 'cliente'}. Clique para mostrar todos os produtos.`
                    : `Filtrar catálogo: mostrar somente itens que ${selectedClientName || 'o cliente'} já comprou no histórico`
                }
              >
                <span>Histórico</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black leading-tight ${
                    onlyCustomerHistory
                      ? 'bg-white text-cyan-800'
                      : 'bg-cyan-600 text-white'
                  }`}
                >
                  {customerPurchasedCount}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
};
