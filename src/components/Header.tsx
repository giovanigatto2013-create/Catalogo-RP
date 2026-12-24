import React from 'react';
import { ShoppingCart, LayoutGrid, FileText, Users, Table, PackageCheck, FileEdit } from 'lucide-react';
import { formatBRL } from '../utils/parser';
import { ThemeMode } from '../utils/theme';
import { ActiveTab, CatalogViewMode } from '../types';

interface HeaderProps {
  searchTerm?: string;
  onSearchChange?: (value: string) => void;
  cartCount: number;
  cartTotal: number;
  onOpenCart: () => void;
  onRefreshData?: () => void;
  isRefreshing?: boolean;
  totalProductsCount?: number;
  onOpenSettings?: () => void;
  theme?: ThemeMode;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  savedPdfsCount: number;
  clientsCount: number;
  purchasesCount?: number;
  catalogViewMode?: CatalogViewMode;
  onViewModeChange?: (mode: CatalogViewMode) => void;
}

export const Header: React.FC<HeaderProps> = ({
  cartCount,
  cartTotal,
  onOpenCart,
  onOpenSettings,
  activeTab,
  onTabChange,
  savedPdfsCount,
  clientsCount,
  purchasesCount = 0,
  catalogViewMode = 'full_list',
  onViewModeChange,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-[#1E3A8A] dark:bg-slate-900 text-white shadow-md border-b border-blue-950 dark:border-slate-800 transition-colors">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-2 sm:py-2.5">
          {/* Top row on mobile: Logo on left, Settings and Cart on right. On tablet/PC: Logo only on left */}
          <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0">
            {/* Brand Logo */}
            <button
              type="button"
              onClick={() => onTabChange('catalog')}
              title="Catálogo Reval - Produtos"
              aria-label="Ir para Catálogo de Produtos"
              className="w-9 h-9 rounded-xl bg-white p-0.5 shadow-md shadow-black/20 flex items-center justify-center shrink-0 overflow-hidden hover:opacity-90 active:scale-95 transition-all cursor-pointer border border-white/20"
            >
              <img
                src="/favicon.svg?v=4"
                alt="Logo Reval"
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </button>

            {/* Opções de visualização entre a logo e produtos (somente ícones) */}
            <div
              id="view-mode-selector-header"
              role="group"
              aria-label="Opções de visualização"
              className="flex items-center bg-blue-950/40 dark:bg-slate-800/80 p-1 rounded-xl border border-white/15 dark:border-slate-700/60 shadow-xs gap-1"
            >
              <button
                type="button"
                id="btn-view-full-list"
                onClick={() => {
                  onViewModeChange?.('full_list');
                }}
                aria-label="Modo Lista Completa"
                title="Modo Lista Completa"
                className={`p-1.5 sm:p-2 rounded-lg transition-all cursor-pointer select-none flex items-center justify-center ${
                  catalogViewMode === 'full_list'
                    ? 'bg-white text-[#1E3A8A] dark:text-slate-900 shadow-sm'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <LayoutGrid className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                id="btn-view-quick-table"
                onClick={() => {
                  onViewModeChange?.('quick_table');
                }}
                aria-label="Modo Tabela"
                title="Modo Tabela"
                className={`p-1.5 sm:p-2 rounded-lg transition-all cursor-pointer select-none flex items-center justify-center ${
                  catalogViewMode === 'quick_table'
                    ? 'bg-white text-[#1E3A8A] dark:text-slate-900 shadow-sm'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <Table className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* Mobile Actions: Sacola next to logo on mobile */}
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              <button
                id="btn-cart-mobile"
                type="button"
                onClick={onOpenCart}
                title={cartCount > 0 ? `Sacola: ${cartCount} item(s)` : 'Sacola de Compras'}
                aria-label="Sacola de Compras"
                className={`relative bg-white/10 hover:bg-white/20 border ${
                  cartCount > 0 ? 'border-emerald-400/50 bg-white/15' : 'border-white/30'
                } p-2 rounded-xl transition-all flex items-center gap-1.5 text-white font-bold text-xs shadow-xs group cursor-pointer active:scale-95 shrink-0`}
              >
                <ShoppingCart
                  className={`w-4 h-4 ${
                    cartCount > 0 ? 'text-emerald-400 stroke-[2.5]' : 'text-white'
                  } group-hover:scale-110 transition-transform`}
                />
                {cartCount > 0 && (
                  <span
                    id="cart-count-badge-mobile"
                    className="absolute -top-1.5 -right-1.5 bg-emerald-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full ring-2 ring-[#1E3A8A] dark:ring-slate-900 shadow-xs"
                  >
                    {cartCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Navigation Tabs: 5-column full-width grid on mobile so all tabs are visible; flex row on tablet & PC */}
          <nav aria-label="Navegação principal" className="grid grid-cols-5 sm:flex sm:items-center gap-0.5 sm:gap-1 md:gap-1.5 lg:gap-2 py-0.5 w-full sm:w-auto">
            <button
              id="tab-catalog-products"
              type="button"
              onClick={() => onTabChange('catalog')}
              className={`px-1 sm:px-2 md:px-2.5 lg:px-3.5 py-1.5 sm:py-1.5 md:py-2 rounded-xl text-[10px] sm:text-[11px] md:text-xs lg:text-sm font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'catalog'
                  ? 'bg-white text-[#1E3A8A] dark:text-slate-900 shadow-md font-extrabold'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
              <span>Produtos</span>
            </button>

            <button
              id="tab-saved-pdfs"
              type="button"
              onClick={() => onTabChange('saved_pdfs')}
              className={`px-1 sm:px-2 md:px-2.5 lg:px-3.5 py-1.5 sm:py-1.5 md:py-2 rounded-xl text-[10px] sm:text-[11px] md:text-xs lg:text-sm font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'saved_pdfs'
                  ? 'bg-white text-[#1E3A8A] dark:text-slate-900 shadow-md font-extrabold'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <FileText className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
              <span>Pedidos</span>
              <span
                className={`px-1 sm:px-1.5 py-0.2 rounded-full text-[9px] md:text-[10px] font-black ${
                  activeTab === 'saved_pdfs'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-white/20 text-white'
                }`}
              >
                {savedPdfsCount}
              </span>
            </button>

            <button
              id="tab-clients"
              type="button"
              onClick={() => onTabChange('clients')}
              className={`px-1 sm:px-2 md:px-2.5 lg:px-3.5 py-1.5 sm:py-1.5 md:py-2 rounded-xl text-[10px] sm:text-[11px] md:text-xs lg:text-sm font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'clients'
                  ? 'bg-white text-[#1E3A8A] dark:text-slate-900 shadow-md font-extrabold'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <Users className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
              <span>Clientes</span>
              <span
                className={`px-1 sm:px-1.5 py-0.2 rounded-full text-[9px] md:text-[10px] font-black ${
                  activeTab === 'clients'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-white/20 text-white'
                }`}
              >
                {clientsCount}
              </span>
            </button>

            <button
              id="tab-purchases"
              type="button"
              onClick={() => onTabChange('purchases')}
              className={`px-1 sm:px-2 md:px-2.5 lg:px-3.5 py-1.5 sm:py-1.5 md:py-2 rounded-xl text-[10px] sm:text-[11px] md:text-xs lg:text-sm font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'purchases'
                  ? 'bg-white text-[#1E3A8A] dark:text-slate-900 shadow-md font-extrabold'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <PackageCheck className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
              <span>Comprados</span>
              {purchasesCount > 0 && (
                <span
                  className={`px-1 sm:px-1.5 py-0.2 rounded-full text-[9px] md:text-[10px] font-black ${
                    activeTab === 'purchases'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  {purchasesCount}
                </span>
              )}
            </button>

            <button
              id="tab-drafts"
              type="button"
              onClick={() => onTabChange('drafts')}
              className={`px-1 sm:px-2 md:px-2.5 lg:px-3.5 py-1.5 sm:py-1.5 md:py-2 rounded-xl text-[10px] sm:text-[11px] md:text-xs lg:text-sm font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'drafts'
                  ? 'bg-white text-[#1E3A8A] dark:text-slate-900 shadow-md font-extrabold'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <FileEdit className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
              <span>Rascunho</span>
            </button>
          </nav>

          {/* Right Actions for Tablet & PC: Sacola (Somente Ícone) */}
          <div className="hidden sm:flex sm:items-center shrink-0">
            {/* Cart Button: Somente Ícone */}
            <button
              id="btn-desktop-cart"
              type="button"
              onClick={onOpenCart}
              title={cartCount > 0 ? `Sacola: ${cartCount} item(s) (${formatBRL(cartTotal)})` : 'Sacola de Compras'}
              aria-label="Sacola de Compras"
              className={`relative bg-white/10 hover:bg-white/20 border ${
                cartCount > 0 ? 'border-emerald-400/50 bg-white/15' : 'border-white/30'
              } p-2 rounded-xl transition-all flex items-center justify-center text-white shadow-xs group cursor-pointer active:scale-95 shrink-0`}
            >
              <ShoppingCart
                className={`w-4.5 h-4.5 md:w-5 md:h-5 ${
                  cartCount > 0 ? 'text-emerald-400 stroke-[2.5]' : 'text-white'
                } group-hover:scale-110 transition-transform`}
              />
              {cartCount > 0 && (
                <span
                  id="cart-count-badge"
                  className="absolute -top-1.5 -right-1.5 bg-emerald-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full ring-2 ring-[#1E3A8A] dark:ring-slate-900 shadow-xs"
                >
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

