import React, { useState, useEffect } from 'react';
import { Filter, SlidersHorizontal, ChevronDown, ChevronUp, X, ShoppingCart, Check, Plus, Megaphone, Percent, DollarSign, Star, History } from 'lucide-react';
import { FilterState, PriceFilterMode, SortField } from '../types';
import { SearchableSelect } from './SearchableSelect';
import { getStatusBadges } from '../utils/statusBadgeHelper';
import { formatBRL } from '../utils/parser';

interface FilterBarProps {
  filters: FilterState;
  onFilterChange: (newFilters: Partial<FilterState>) => void;
  onResetFilters: () => void;
  categories: string[];
  suppliers: string[];
  supplierProductCounts?: Record<string, number>;
  statuses?: string[];
  statusProductCounts?: Record<string, number>;
  totalResults: number;
  totalProducts: number;
  pageSize?: number;
  totalPages?: number;
  onAddFilteredPagesToCart?: (pagesCount: number | 'all') => void;
  cartCount?: number;
  cartTotal?: number;
  onAddAllFiltered?: () => void;
  filteredNotInCartCount?: number;
  isAllFilteredInCart?: boolean;
  excludedCount?: number;
  onRestoreExcluded?: () => void;
  onOpenPasteCodesModal?: () => void;
  hasSelectedClient?: boolean;
  selectedClientName?: string;
  customerPurchasedCount?: number;
}

const COLLAPSED_STORAGE_KEY = 'catalogo_reval_filters_collapsed';

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  onFilterChange,
  onResetFilters,
  categories,
  suppliers,
  supplierProductCounts,
  statuses = [],
  statusProductCounts,
  totalResults,
  totalProducts,
  pageSize = 24,
  totalPages = 1,
  onAddFilteredPagesToCart,
  cartCount = 0,
  cartTotal = 0,
  onAddAllFiltered,
  filteredNotInCartCount = 0,
  isAllFilteredInCart = false,
  excludedCount = 0,
  onRestoreExcluded,
  onOpenPasteCodesModal,
  hasSelectedClient = false,
  selectedClientName,
  customerPurchasedCount = 0,
}) => {
  const [pagesIncludeMode, setPagesIncludeMode] = useState<'all' | 'count'>('all');
  const [pagesQuantityInput, setPagesQuantityInput] = useState<string>('1');

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(COLLAPSED_STORAGE_KEY);
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(isCollapsed));
    } catch {
      // ignore
    }
  }, [isCollapsed]);

  // Selected suppliers count (from array or fallback string)
  const selectedSuppliersCount =
    (filters.selectedSuppliers && filters.selectedSuppliers.length) ||
    (filters.supplier ? 1 : 0);

  // Selected statuses count
  const selectedStatusesCount =
    (filters.selectedStatuses && filters.selectedStatuses.length) || 0;

  // Count active filters in the collapsible panel
  const activeCollapsibleCount = [
    Boolean(filters.category),
    selectedSuppliersCount > 0,
    selectedStatusesCount > 0,
    Boolean(filters.priceFilterValue?.trim()),
    filters.sort !== 'description',
  ].filter(Boolean).length;

  const hasSearchOrFilterCriteria =
    Boolean(filters.search?.trim()) ||
    Boolean(filters.category) ||
    selectedSuppliersCount > 0 ||
    selectedStatusesCount > 0 ||
    Boolean(filters.priceFilterValue?.trim()) ||
    Boolean(filters.onlyCustomerHistory && hasSelectedClient) ||
    excludedCount > 0;

  const hasActiveFilters =
    Boolean(filters.search) ||
    Boolean(filters.category) ||
    selectedSuppliersCount > 0 ||
    selectedStatusesCount > 0 ||
    Boolean(filters.priceFilterValue?.trim()) ||
    filters.onlyCart ||
    Boolean(filters.onlyCustomerHistory && hasSelectedClient) ||
    filters.sort !== 'description' ||
    excludedCount > 0;

  const parsedPagesQty = parseInt(pagesQuantityInput, 10);
  const isCustomPagesValid = !isNaN(parsedPagesQty) && parsedPagesQty >= 1;
  const effectivePagesCount =
    pagesIncludeMode === 'all'
      ? totalPages
      : isCustomPagesValid
      ? Math.min(parsedPagesQty, totalPages)
      : 0;
  const targetPagesItemsCount =
    pagesIncludeMode === 'all'
      ? totalResults
      : effectivePagesCount > 0
      ? Math.min(effectivePagesCount * pageSize, totalResults)
      : 0;

  const handleIncludePagesSubmit = () => {
    if (!onAddFilteredPagesToCart || totalResults === 0) return;
    if (pagesIncludeMode === 'all') {
      onAddFilteredPagesToCart('all');
      return;
    }
    if (!isCustomPagesValid) return;
    onAddFilteredPagesToCart(effectivePagesCount);
  };

  return (
    <nav className="relative z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5">
        {/* Top bar with 2-column controls: Mostrar Filtros + Somente Sacola with partial total */}
        <div className="w-full">
          <div className="grid grid-cols-2 gap-2 sm:gap-2.5 w-full">
            {/* 1. Toggle Button */}
            <button
              id="btn-toggle-filters-collapse"
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              className={`w-full h-9 flex items-center justify-between px-2.5 sm:px-3 rounded-lg text-xs font-bold transition-all cursor-pointer border select-none min-w-0 ${
                isCollapsed
                  ? 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                  : 'bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
              }`}
              title={isCollapsed ? 'Exibir mais campos de filtros' : 'Recolher campos de filtros'}
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isCollapsed ? 'Mostrar Filtros' : 'Recolher Filtros'}</span>
              </div>

              <div className="flex items-center gap-1 shrink-0 ml-1">
                {activeCollapsibleCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-blue-600 text-white">
                    {activeCollapsibleCount}
                  </span>
                )}
                {isCollapsed ? (
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 opacity-70" />
                )}
              </div>
            </button>

            {/* 2. Quick Filter: Somente Itens da Sacola + Valor Parcial */}
            <button
              id="btn-quick-filter-cart"
              type="button"
              onClick={() => onFilterChange({ onlyCart: !filters.onlyCart })}
              className={`w-full h-9 flex items-center justify-between px-2.5 sm:px-3.5 rounded-lg text-xs font-bold transition-all cursor-pointer border select-none min-w-0 gap-1.5 ${
                filters.onlyCart
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-xs ring-2 ring-emerald-500/30'
                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
              title={
                filters.onlyCart
                  ? 'Filtro ativo: mostrando somente itens do carrinho. Clique para mostrar todos os produtos.'
                  : 'Filtrar catálogo: mostrar somente itens do carrinho'
              }
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <ShoppingCart
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 stroke-[2.2] ${
                    filters.onlyCart ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                />
                <span className="truncate">Somente Carrinho</span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-1">
                <span
                  id="filter-bar-cart-subtotal"
                  className={`text-[11px] sm:text-xs font-black tabular-nums whitespace-nowrap ${
                    filters.onlyCart
                      ? 'text-white'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatBRL(cartTotal)}
                </span>
                {cartCount > 0 ? (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                      filters.onlyCart
                        ? 'bg-white text-emerald-800'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {cartCount}
                  </span>
                ) : (
                  <span
                    className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px] font-black border transition-colors ${
                      filters.onlyCart
                        ? 'bg-white text-emerald-700 border-white shadow-2xs'
                        : 'border-slate-300 dark:border-slate-600 text-slate-400 bg-white/60 dark:bg-slate-700/60'
                    }`}
                  >
                    {filters.onlyCart ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : '0'}
                  </span>
                )}
              </div>
            </button>
          </div>
        </div>

        {/* Filters Selectors Row (Collapsible) */}
        {!isCollapsed && (
          <div className="animate-fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              {/* Categoria */}
              <SearchableSelect
                id="select-filter-category"
                label="Categoria"
                value={filters.category}
                options={categories}
                placeholder="Digite o nome da categoria..."
                allOptionLabel={`Todas as Categorias (${categories.length})`}
                onChange={(val) => onFilterChange({ category: val })}
              />

              {/* Fornecedor com seleção múltipla */}
              <SearchableSelect
                id="select-filter-supplier"
                label="Fornecedor"
                multiple={true}
                selectedValues={filters.selectedSuppliers || (filters.supplier ? [filters.supplier] : [])}
                options={suppliers}
                optionCounts={supplierProductCounts}
                placeholder="Buscar fornecedor..."
                allOptionLabel={`Fornecedor (${suppliers.length})`}
                subtitle={
                  filters.search.trim()
                    ? `Fornecedores encontrados na pesquisa atual (${suppliers.length})`
                    : suppliers.length > 0
                    ? `Fornecedores disponíveis (${suppliers.length})`
                    : undefined
                }
                onMultipleChange={(newSuppliers) => {
                  onFilterChange({
                    selectedSuppliers: newSuppliers,
                    supplier: newSuppliers.length === 1 ? newSuppliers[0] : '',
                  });
                }}
              />

              {/* Status com seleção múltipla */}
              <SearchableSelect
                id="select-filter-status"
                label="Status"
                multiple={true}
                selectedValues={filters.selectedStatuses || []}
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
                  onFilterChange({
                    selectedStatuses: newStatuses,
                  });
                }}
              />

              {/* Filtro de Valores */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="input-filter-price-value"
                    className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 flex items-center gap-1"
                  >
                    <DollarSign className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Filtro de Valor
                  </label>
                  <select
                    id="select-price-filter-mode"
                    value={filters.priceFilterMode || 'up_to'}
                    onChange={(e) => onFilterChange({ priceFilterMode: e.target.value as PriceFilterMode })}
                    className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-transparent hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer outline-none transition-colors"
                    title="Tipo de filtro de valor"
                  >
                    <option value="up_to" className="bg-white dark:bg-slate-850 text-slate-800 dark:text-slate-200">
                      Até (Máx.)
                    </option>
                    <option value="unit_up_to" className="bg-white dark:bg-slate-850 text-slate-800 dark:text-slate-200">
                      Unit. até
                    </option>
                    <option value="from" className="bg-white dark:bg-slate-850 text-slate-800 dark:text-slate-200">
                      A partir de
                    </option>
                  </select>
                </div>

                <div className="relative flex items-center">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400 text-xs font-bold">
                    R$
                  </div>
                  <input
                    id="input-filter-price-value"
                    type="text"
                    inputMode="decimal"
                    value={filters.priceFilterValue || ''}
                    onChange={(e) => onFilterChange({ priceFilterValue: e.target.value })}
                    placeholder={
                      filters.priceFilterMode === 'from'
                        ? 'Ex: 50,00 (mínimo)...'
                        : filters.priceFilterMode === 'unit_up_to'
                        ? 'Ex: 5,00 (unitário até)...'
                        : 'Ex: 20,00 (até este valor)...'
                    }
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm rounded-lg pl-8.5 pr-8 py-1.5 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-800 transition-all font-medium"
                    title="Filtrar produtos por valor (ex: 20 ou 15,50)"
                  />
                  {filters.priceFilterValue && (
                    <div className="absolute inset-y-0 right-0 pr-1.5 flex items-center">
                      <button
                        type="button"
                        onClick={() => onFilterChange({ priceFilterValue: '' })}
                        className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer rounded transition-colors"
                        title="Limpar filtro de valor"
                        aria-label="Limpar filtro de valor"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Carrinho Filter */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400 flex items-center gap-1">
                  <ShoppingCart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 stroke-[2.2]" />
                  <span>Carrinho</span>
                </label>
                <div className="relative">
                  <select
                    id="select-filter-cart"
                    value={filters.onlyCart ? 'cart' : 'all'}
                    onChange={(e) => onFilterChange({ onlyCart: e.target.value === 'cart' })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-800 transition-all font-medium truncate cursor-pointer"
                  >
                    <option value="all">Todos os Produtos</option>
                    <option value="cart">
                      Somente itens do carrinho{cartCount > 0 ? ` (${cartCount})` : ''}
                    </option>
                  </select>
                </div>
              </div>

              {/* Ordenação */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-400">Ordenar</label>
                <div className="relative">
                  <select
                    id="select-sort"
                    value={filters.sort}
                    onChange={(e) => onFilterChange({ sort: e.target.value as SortField })}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-800 transition-all font-medium truncate cursor-pointer"
                  >
                    <option value="description">Descrição (A → Z) (Padrão)</option>
                    <option value="code">Código</option>
                    <option value="unit-price-asc">Preço Unitário: Menor → Maior</option>
                    <option value="most-ordered">Mais Vendidos (Banco de Dados)</option>
                    <option value="price-asc">Preço: Menor → Maior</option>
                    <option value="price-desc">Preço: Maior → Menor</option>
                    <option value="category">Categoria (A → Z)</option>
                    <option value="supplier">Fornecedor (A → Z)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Include Filtered Pages into Cart Bar */}
            {hasSearchOrFilterCriteria && totalResults > 0 && !filters.onlyCart && onAddFilteredPagesToCart && (
              <div
                id="filtered-pages-cart-bar"
                className="flex flex-wrap items-center justify-between gap-2.5 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800"
              >
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <ShoppingCart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 stroke-[2.2]" />
                    <span>Incluir páginas na cesta:</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-slate-700">
                    {totalPages} {totalPages === 1 ? 'pág.' : 'págs.'} ({totalResults.toLocaleString('pt-BR')}{' '}
                    {totalResults === 1 ? 'item' : 'itens'})
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div
                    role="group"
                    aria-label="Seleção de páginas para incluir na cesta"
                    className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700"
                  >
                    <button
                      id="btn-pages-mode-all"
                      type="button"
                      onClick={() => setPagesIncludeMode('all')}
                      aria-pressed={pagesIncludeMode === 'all'}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        pagesIncludeMode === 'all'
                          ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      Todas
                    </button>
                    <button
                      id="btn-pages-mode-count"
                      type="button"
                      onClick={() => setPagesIncludeMode('count')}
                      aria-pressed={pagesIncludeMode === 'count'}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        pagesIncludeMode === 'count'
                          ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      Qtd. páginas
                    </button>
                  </div>

                  {pagesIncludeMode === 'count' && (
                    <div className="flex items-center gap-1.5">
                      <input
                        id="input-pages-quantity"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={pagesQuantityInput}
                        onChange={(e) => setPagesQuantityInput(e.target.value.replace(/\D/g, ''))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleIncludePagesSubmit();
                          }
                        }}
                        placeholder="Qtd"
                        aria-label="Quantidade de páginas para incluir na cesta"
                        className="w-14 h-8 px-2 text-center text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {effectivePagesCount > 0
                          ? effectivePagesCount === 1
                            ? `Pág. 1 (${targetPagesItemsCount} ${targetPagesItemsCount === 1 ? 'item' : 'itens'})`
                            : `Págs. 1–${effectivePagesCount} (${targetPagesItemsCount} itens)`
                          : `de ${totalPages}`}
                      </span>
                    </div>
                  )}

                  <button
                    id="btn-include-pages-cart"
                    type="button"
                    disabled={targetPagesItemsCount === 0}
                    onClick={handleIncludePagesSubmit}
                    className="h-8 px-3 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-45 disabled:hover:bg-emerald-600 disabled:active:scale-100 text-white flex items-center gap-1.5 transition-all cursor-pointer disabled:cursor-not-allowed shadow-xs whitespace-nowrap"
                    title={
                      pagesIncludeMode === 'all'
                        ? `Incluir todas as ${totalPages} páginas (${totalResults} itens) na cesta`
                        : effectivePagesCount > 0
                        ? `Incluir ${effectivePagesCount} ${effectivePagesCount === 1 ? 'página' : 'páginas'} (${targetPagesItemsCount} itens) na cesta`
                        : 'Digite uma quantidade válida de páginas'
                    }
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                    <span>
                      Incluir na cesta
                      {targetPagesItemsCount > 0 ? ` (${targetPagesItemsCount.toLocaleString('pt-BR')})` : ''}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Active Filters Badges */}
        {hasActiveFilters && (
          <div className="flex items-center gap-2 mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Filtros ativos:
            </span>

            {filters.search && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                Busca: "{filters.search}"
                <button
                  type="button"
                  onClick={() => onFilterChange({ search: '' })}
                  className="hover:text-blue-900 dark:hover:text-blue-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {filters.category && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                Categoria: {filters.category}
                <button
                  type="button"
                  onClick={() => onFilterChange({ category: '' })}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {/* Badges for selected suppliers */}
            {filters.selectedSuppliers && filters.selectedSuppliers.length > 0 ? (
              filters.selectedSuppliers.map((supp) => (
                <span
                  key={supp}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                >
                  Fornecedor: "{supp}"
                  <button
                    type="button"
                    onClick={() => {
                      const updated = filters.selectedSuppliers!.filter((s) => s !== supp);
                      onFilterChange({
                        selectedSuppliers: updated,
                        supplier: updated.length === 1 ? updated[0] : '',
                      });
                    }}
                    className="hover:text-emerald-950 dark:hover:text-emerald-100 cursor-pointer p-0.5"
                    title={`Remover filtro de ${supp}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))
            ) : filters.supplier ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                Fornecedor: "{filters.supplier}"
                <button
                  type="button"
                  onClick={() => onFilterChange({ supplier: '', selectedSuppliers: [] })}
                  className="hover:text-emerald-950 dark:hover:text-emerald-100 cursor-pointer p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ) : null}

            {/* Badges for selected statuses */}
            {filters.selectedStatuses && filters.selectedStatuses.length > 0 &&
              filters.selectedStatuses.map((st) => {
                const badges = getStatusBadges(st);
                return (
                  <span
                    key={st}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800"
                  >
                    {badges.map((b) => (
                      <span
                        key={b.id}
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${b.cardClass} ${b.cardIconClass}`}
                        title={b.title}
                      >
                        {b.icon === 'plus' && <Plus className="w-2 h-2 stroke-[3.5]" />}
                        {b.icon === 'megaphone' && <Megaphone className="w-2 h-2 stroke-[2.4]" />}
                        {b.icon === 'percent' && <Percent className="w-2 h-2 stroke-[3]" />}
                        {b.icon === 'dollar-sign' && <DollarSign className="w-2 h-2 stroke-[3]" />}
                        {b.icon === 'star' && <Star className="w-2 h-2 fill-amber-300 stroke-[2.2]" />}
                      </span>
                    ))}
                    <span>Status: "{st}"</span>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = filters.selectedStatuses!.filter((s) => s !== st);
                        onFilterChange({
                          selectedStatuses: updated,
                        });
                      }}
                      className="hover:text-amber-950 dark:hover:text-amber-100 cursor-pointer p-0.5 ml-0.5"
                      title={`Remover filtro de status "${st}"`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}

            {filters.priceFilterValue?.trim() && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <DollarSign className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                {filters.priceFilterMode === 'from'
                  ? 'A partir de R$'
                  : filters.priceFilterMode === 'unit_up_to'
                  ? 'Unit. até R$'
                  : 'Até R$'}{' '}
                {filters.priceFilterValue.trim()}
                <button
                  type="button"
                  onClick={() => onFilterChange({ priceFilterValue: '' })}
                  className="hover:text-emerald-900 dark:hover:text-emerald-100 cursor-pointer ml-0.5"
                  title="Remover filtro de valor"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {filters.onlyCart && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-bold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 shadow-2xs">
                <ShoppingCart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Somente itens do carrinho ({totalResults})</span>
                <button
                  type="button"
                  onClick={() => onFilterChange({ onlyCart: false })}
                  className="hover:text-emerald-950 dark:hover:text-emerald-100 cursor-pointer p-0.5 ml-0.5"
                  title="Remover filtro de carrinho"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {filters.onlyCustomerHistory && hasSelectedClient && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-bold bg-cyan-50 dark:bg-cyan-950/70 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-700 shadow-2xs">
                <History className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span>Histórico ({totalResults})</span>
                <button
                  type="button"
                  onClick={() => onFilterChange({ onlyCustomerHistory: false })}
                  className="hover:text-cyan-950 dark:hover:text-cyan-100 cursor-pointer p-0.5 ml-0.5"
                  title="Remover filtro de histórico do cliente"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {filters.sort !== 'description' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                Ordenação personalizada
                <button
                  type="button"
                  onClick={() => onFilterChange({ sort: 'description' })}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {excludedCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shadow-2xs">
                <span>{excludedCount} {excludedCount === 1 ? 'item excluído' : 'itens excluídos'} do filtro</span>
                {onRestoreExcluded && (
                  <button
                    type="button"
                    onClick={onRestoreExcluded}
                    className="font-bold underline hover:text-rose-900 dark:hover:text-rose-100 cursor-pointer ml-0.5"
                    title="Restaurar todos os itens excluídos deste filtro"
                  >
                    Restaurar
                  </button>
                )}
              </span>
            )}

            <button
              id="btn-clear-filters"
              type="button"
              onClick={onResetFilters}
              className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200 text-xs font-bold hover:underline cursor-pointer ml-auto shrink-0 whitespace-nowrap pl-2"
              title="Limpar todos os filtros ativos"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </div>
    </nav>
  );
};
