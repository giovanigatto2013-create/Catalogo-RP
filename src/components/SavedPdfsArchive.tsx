import React, { useState, useMemo } from 'react';
import {
  FileText,
  Search,
  Calendar,
  Filter,
  Trash2,
  ExternalLink,
  ShoppingBag,
  Edit3,
  Copy,
  Download,
  Upload,
  Plus,
  Clock,
  Tag,
  Check,
  X,
  Layers,
  ArrowUpDown,
  Sparkles,
  ChevronRight,
  Package,
  LayoutGrid,
  Table,
} from 'lucide-react';
import { SavedCatalogPdf, CartItem, TableViewMode } from '../types';
import { formatBRL } from '../utils/parser';

interface SavedPdfsArchiveProps {
  savedPdfs: SavedCatalogPdf[];
  onOpenPdf: (pdf: SavedCatalogPdf) => void;
  onLoadIntoCart: (items: CartItem[], mode: 'replace' | 'append') => void;
  onDeletePdf: (id: string) => void;
  onUpdatePdf: (id: string, updates: Partial<SavedCatalogPdf>) => void;
  onDuplicatePdf: (pdf: SavedCatalogPdf) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenNewPdfModal: () => void;
  cartCount: number;
  viewMode?: TableViewMode;
  onViewModeChange?: (mode: TableViewMode) => void;
}

type DateQuickFilter = 'all' | 'today' | '7days' | '30days' | 'this_month';
type SortOrder = 'newest' | 'oldest' | 'title_asc' | 'title_desc' | 'items_desc' | 'total_desc';

export const SavedPdfsArchive: React.FC<SavedPdfsArchiveProps> = ({
  savedPdfs,
  onOpenPdf,
  onLoadIntoCart,
  onDeletePdf,
  onUpdatePdf,
  onDuplicatePdf,
  onExportJson,
  onImportJson,
  onOpenNewPdfModal,
  cartCount,
  viewMode = 'full_list',
  onViewModeChange,
}) => {
  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState<DateQuickFilter>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [selectedTag, setSelectedTag] = useState<string>('all');

  // Editing state for inline title/notes edit
  const [editingPdf, setEditingPdf] = useState<SavedCatalogPdf | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editCompanyName, setEditCompanyName] = useState('');
  const [editContactInfo, setEditContactInfo] = useState('');

  // Confirmation for delete
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Available unique tags across all saved PDFs
  const allTags = useMemo(() => {
    const tagsSet = new Set<string>();
    savedPdfs.forEach((pdf) => {
      if (pdf.tags && Array.isArray(pdf.tags)) {
        pdf.tags.forEach((t) => tagsSet.add(t));
      }
    });
    return Array.from(tagsSet);
  }, [savedPdfs]);

  // Filtering logic (Name, Date, Tag)
  const filteredPdfs = useMemo(() => {
    return savedPdfs.filter((pdf) => {
      // 1. Name and Keyword Search
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchesTitle = pdf.title.toLowerCase().includes(query);
        const matchesCompany = pdf.companyName?.toLowerCase().includes(query);
        const matchesNotes = pdf.notes?.toLowerCase().includes(query);
        const matchesTags = pdf.tags?.some((t) => t.toLowerCase().includes(query));
        const matchesProducts = pdf.items.some(
          (it) =>
            it.product.description.toLowerCase().includes(query) ||
            it.product.code.toLowerCase().includes(query) ||
            it.product.category?.toLowerCase().includes(query) ||
            it.product.supplier?.toLowerCase().includes(query)
        );

        if (!matchesTitle && !matchesCompany && !matchesNotes && !matchesTags && !matchesProducts) {
          return false;
        }
      }

      // 2. Tag filter
      if (selectedTag !== 'all') {
        if (!pdf.tags?.includes(selectedTag)) {
          return false;
        }
      }

      // 3. Date Filters
      const pdfDate = new Date(pdf.createdAt);
      const now = new Date();

      if (dateFilter === 'today') {
        const isSameDay =
          pdfDate.getDate() === now.getDate() &&
          pdfDate.getMonth() === now.getMonth() &&
          pdfDate.getFullYear() === now.getFullYear();
        if (!isSameDay) return false;
      } else if (dateFilter === '7days') {
        const diffDays = (now.getTime() - pdfDate.getTime()) / (1000 * 3600 * 24);
        if (diffDays > 7) return false;
      } else if (dateFilter === '30days') {
        const diffDays = (now.getTime() - pdfDate.getTime()) / (1000 * 3600 * 24);
        if (diffDays > 30) return false;
      } else if (dateFilter === 'this_month') {
        const isSameMonth =
          pdfDate.getMonth() === now.getMonth() &&
          pdfDate.getFullYear() === now.getFullYear();
        if (!isSameMonth) return false;
      }

      // Custom date range if specified
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        if (pdfDate < start) return false;
      }

      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        if (pdfDate > end) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortOrder === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortOrder === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortOrder === 'title_asc') {
        return a.title.localeCompare(b.title, 'pt-BR');
      }
      if (sortOrder === 'title_desc') {
        return b.title.localeCompare(a.title, 'pt-BR');
      }
      if (sortOrder === 'items_desc') {
        return b.items.length - a.items.length;
      }
      if (sortOrder === 'total_desc') {
        const totalA = a.items.reduce((acc, it) => acc + it.product.price * it.quantity, 0);
        const totalB = b.items.reduce((acc, it) => acc + it.product.price * it.quantity, 0);
        return totalB - totalA;
      }
      return 0;
    });
  }, [savedPdfs, searchTerm, selectedTag, dateFilter, startDate, endDate, sortOrder]);

  const handleOpenEdit = (pdf: SavedCatalogPdf) => {
    setEditingPdf(pdf);
    setEditTitle(pdf.title);
    setEditNotes(pdf.notes || '');
    setEditCompanyName(pdf.companyName || '');
    setEditContactInfo(pdf.contactInfo || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPdf) return;
    onUpdatePdf(editingPdf.id, {
      title: editTitle.trim() || 'Catálogo Sem Título',
      notes: editNotes.trim(),
      companyName: editCompanyName.trim(),
      contactInfo: editContactInfo.trim(),
    });
    setEditingPdf(null);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
      e.target.value = '';
    }
  };

  const clearAllFilters = () => {
    setSearchTerm('');
    setDateFilter('all');
    setStartDate('');
    setEndDate('');
    setSelectedTag('all');
    setSortOrder('newest');
  };

  const hasActiveFilters =
    Boolean(searchTerm) ||
    dateFilter !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    selectedTag !== 'all';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full flex flex-col">
      {/* Top Header & Overview */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 shadow-xs">
              <FileText className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                  Pedidos & Catálogos Salvos
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  {savedPdfs.length} {savedPdfs.length === 1 ? 'pedido' : 'pedidos'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Histórico e organização de todos os seus pedidos e catálogos salvos com busca por nome, data e filtros avançados.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <label
              className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors border border-slate-300 dark:border-slate-700 cursor-pointer shadow-2xs"
              title="Importar arquivo JSON de catálogos salvos"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span>Importar Backup</span>
              <input
                type="file"
                accept=".json"
                onChange={handleFileInputChange}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={onExportJson}
              className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors border border-slate-300 dark:border-slate-700 cursor-pointer shadow-2xs"
              title="Exportar todos os PDFs salvos para backup em arquivo JSON"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Exportar Backup</span>
            </button>

            <button
              type="button"
              onClick={onOpenNewPdfModal}
              disabled={cartCount === 0}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all shadow-xs cursor-pointer ${
                cartCount > 0
                  ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20 active:scale-95'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed border border-slate-200 dark:border-slate-800'
              }`}
              title={
                cartCount > 0
                  ? 'Gerar novo catálogo em PDF a partir dos produtos na sacola'
                  : 'Adicione produtos na sacola no catálogo para gerar um novo PDF'
              }
            >
              <Plus className="w-4 h-4" />
              <span>Novo PDF ({cartCount} na sacola)</span>
            </button>

            {/* Toggle de Visualização (Cards / Tabela) */}
            <div
              role="group"
              aria-label="Opções de visualização dos pedidos"
              className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-300 dark:border-slate-700 shadow-2xs gap-1"
            >
              <button
                type="button"
                id="btn-orders-view-full-list"
                onClick={() => onViewModeChange?.('full_list')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  viewMode === 'full_list'
                    ? 'bg-white dark:bg-slate-700 text-[#1E3A8A] dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
                title="Modo Lista Completa (Cards)"
              >
                <LayoutGrid className="w-4 h-4" />
                <span className="hidden sm:inline">Cards</span>
              </button>
              <button
                type="button"
                id="btn-orders-view-table"
                onClick={() => onViewModeChange?.('table')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-700 text-[#1E3A8A] dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
                title="Modo Tabela"
              >
                <Table className="w-4 h-4" />
                <span className="hidden sm:inline">Tabela</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Controls Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs mb-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
          {/* Search by Name / Title / Content */}
          <div className="md:col-span-5 relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              id="input-filter-pdf-name"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar por nome do PDF, empresa, código ou produto..."
              className="w-full pl-10 pr-9 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                title="Limpar busca"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Quick Date Selector */}
          <div className="md:col-span-4 flex items-center gap-1 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            {(
              [
                { id: 'all', label: 'Todas as Datas' },
                { id: 'today', label: 'Hoje' },
                { id: '7days', label: '7 Dias' },
                { id: '30days', label: '30 Dias' },
                { id: 'this_month', label: 'Este Mês' },
              ] as { id: DateQuickFilter; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setDateFilter(item.id);
                  if (item.id !== 'all') {
                    setStartDate('');
                    setEndDate('');
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  dateFilter === item.id && !startDate && !endDate
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Sort Order Selector */}
          <div className="md:col-span-3 flex items-center gap-2 justify-end">
            <div className="relative w-full">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <ArrowUpDown className="w-3.5 h-3.5" />
              </div>
              <select
                id="select-sort-order-pdfs"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                className="w-full pl-8 pr-8 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer appearance-none"
              >
                <option value="newest">Mais recentes primeiro</option>
                <option value="oldest">Mais antigos primeiro</option>
                <option value="title_asc">Nome (A - Z)</option>
                <option value="title_desc">Nome (Z - A)</option>
                <option value="items_desc">Mais produtos catalogados</option>
                <option value="total_desc">Maior valor total</option>
              </select>
            </div>
          </div>
        </div>

        {/* Date Range & Tags Secondary Filter Row */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Custom Date Range */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Intervalo de Datas:</span>
            </span>
            <div className="flex items-center gap-1.5">
              <input
                id="input-filter-date-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setDateFilter('all');
                }}
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                title="Data Inicial"
              />
              <span className="text-slate-400">até</span>
              <input
                id="input-filter-date-end"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setDateFilter('all');
                }}
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                title="Data Final"
              />
            </div>
          </div>

          {/* Tags Filter and Clear */}
          <div className="flex items-center gap-2 ml-auto flex-wrap">
            {allTags.length > 0 && (
              <div className="flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value)}
                  className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <option value="all">Todas as Tags</option>
                  {allTags.map((t) => (
                    <option key={t} value={t}>
                      Tag: {t}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-3 py-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Limpar Filtros</span>
              </button>
            )}

            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 pl-2">
              Mostrando <strong className="text-slate-900 dark:text-white font-bold">{filteredPdfs.length}</strong> de {savedPdfs.length} catálogos
            </span>
          </div>
        </div>
      </div>

      {/* Main Content: List of Saved PDFs OR Table View */}
      {filteredPdfs.length > 0 ? (
        viewMode === 'full_list' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredPdfs.map((pdf) => {
              const dateObj = new Date(pdf.createdAt);
              const formattedDate = dateObj.toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              });
              const formattedTime = dateObj.toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              });

              const totalValue = pdf.items.reduce(
                (acc, it) => acc + it.product.price * it.quantity,
                0
              );
              const totalUnits = pdf.items.reduce((acc, it) => acc + it.quantity, 0);
              const columns = pdf.columns || 2;
              const itemsPerPage = columns * 3;
              const totalPages = Math.ceil(pdf.items.length / itemsPerPage);

              return (
                <div
                  key={pdf.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group relative overflow-hidden"
                >
                  {/* Theme Accent Color Top Stripe */}
                  <div
                    className="absolute top-0 left-0 right-0 h-1.5"
                    style={{ backgroundColor: pdf.colorThemeHex || '#1e3a8a' }}
                  />

                  {/* Top Card Info */}
                  <div>
                    <div className="flex items-start justify-between gap-2.5 mb-2.5">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-black/10 shadow-2xs"
                            style={{ backgroundColor: pdf.colorThemeHex || '#1e3a8a' }}
                            title={`Cor Tema: ${pdf.colorThemeHex}`}
                          />
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span>{formattedDate} às {formattedTime}</span>
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-black bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {totalPages} {totalPages === 1 ? 'pág' : 'págs'}
                          </span>
                        </div>

                        <h3
                          className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2"
                          title={pdf.title}
                        >
                          {pdf.title}
                        </h3>

                        {pdf.companyName && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                            {pdf.companyName}
                          </p>
                        )}
                      </div>

                      {/* Action menu buttons (Edit / Duplicate / Delete) */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(pdf)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          title="Editar título e anotações"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onDuplicatePdf(pdf)}
                          className="p-1.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          title="Duplicar catálogo"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(pdf.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                          title="Excluir catálogo salvo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Notes / Tags if available */}
                    {pdf.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-xl mb-3 line-clamp-2 border border-slate-100 dark:border-slate-800">
                        {pdf.notes}
                      </p>
                    )}

                    {pdf.tags && pdf.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-3">
                        {pdf.tags.map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-900"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Product Thumbnails Preview */}
                    <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-2.5 mb-4 border border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-2">
                        <span>{pdf.items.length} {pdf.items.length === 1 ? 'produto' : 'produtos'} ({totalUnits} un)</span>
                        <strong className="text-slate-900 dark:text-white font-extrabold">
                          {formatBRL(totalValue)}
                        </strong>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {pdf.items.slice(0, 4).map(({ product: p }) => (
                          <div
                            key={p.code}
                            className="bg-white dark:bg-slate-800 rounded-lg p-1 aspect-square border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center relative overflow-hidden group/thumb"
                            title={`${p.description} (${p.priceFormatted})`}
                          >
                            {p.imageUrl ? (
                              <img
                                src={p.imageUrl}
                                alt={p.description}
                                className="w-full h-full object-contain"
                                referrerPolicy="no-referrer"
                                loading="lazy"
                              />
                            ) : (
                              <Package className="w-4 h-4 text-slate-300" />
                            )}
                            <span className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[8px] font-black text-center truncate px-0.5">
                              {p.code}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Action Controls */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenPdf(pdf)}
                      className="flex-1 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs shadow-blue-500/20 cursor-pointer"
                      title="Abrir pré-visualização e gerar PDF deste catálogo"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Visualizar PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onLoadIntoCart(pdf.items, 'replace')}
                      className="px-3 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
                      title="Carregar produtos deste pedido para a sacola com preços atualizados automaticamente pelo banco de dados"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Na Sacola</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Modo Tabela de Pedidos */
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100/80 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700 font-extrabold text-[11px] uppercase tracking-wider">
                    <th className="py-3.5 px-4 whitespace-nowrap">Pedido / Título</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Data / Hora</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Itens / Volume</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Valor Total</th>
                    <th className="py-3.5 px-4">Anotações / Tags</th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                  {filteredPdfs.map((pdf) => {
                    const dateObj = new Date(pdf.createdAt);
                    const formattedDate = dateObj.toLocaleDateString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    });
                    const formattedTime = dateObj.toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    const totalValue = pdf.items.reduce(
                      (acc, it) => acc + it.product.price * it.quantity,
                      0
                    );
                    const totalUnits = pdf.items.reduce((acc, it) => acc + it.quantity, 0);

                    return (
                      <tr
                        key={pdf.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                      >
                        {/* Pedido / Título */}
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white align-middle">
                          <div className="flex items-start gap-2.5">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/10 shadow-2xs mt-1"
                              style={{ backgroundColor: pdf.colorThemeHex || '#1e3a8a' }}
                              title={`Cor tema: ${pdf.colorThemeHex}`}
                            />
                            <div className="min-w-0">
                              <span className="font-black text-slate-900 dark:text-white leading-tight block truncate max-w-xs md:max-w-sm">
                                {pdf.title}
                              </span>
                              {pdf.companyName && (
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block truncate mt-0.5">
                                  {pdf.companyName}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Data e Hora */}
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap align-middle">
                          <div className="flex items-center gap-1.5 font-medium">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{formattedDate} às {formattedTime}</span>
                          </div>
                        </td>

                        {/* Itens / Volume */}
                        <td className="py-3 px-4 whitespace-nowrap align-middle">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            <span>{pdf.items.length} {pdf.items.length === 1 ? 'prod.' : 'prod.'}</span>
                            <span className="text-slate-400 font-semibold">({totalUnits} un)</span>
                          </span>
                        </td>

                        {/* Valor Total */}
                        <td className="py-3 px-4 font-black text-slate-900 dark:text-white whitespace-nowrap align-middle">
                          <span className="text-emerald-700 dark:text-emerald-400 font-black text-sm">
                            {formatBRL(totalValue)}
                          </span>
                        </td>

                        {/* Anotações / Tags */}
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 align-middle max-w-xs md:max-w-sm">
                          <div className="space-y-1">
                            {pdf.notes && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 truncate font-medium" title={pdf.notes}>
                                {pdf.notes}
                              </p>
                            )}
                            {pdf.tags && pdf.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {pdf.tags.map((t) => (
                                  <span
                                    key={t}
                                    className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-900"
                                  >
                                    #{t}
                                  </span>
                                ))}
                              </div>
                            )}
                            {!pdf.notes && (!pdf.tags || pdf.tags.length === 0) && (
                              <span className="text-slate-400 text-xs">-</span>
                            )}
                          </div>
                        </td>

                        {/* Ações */}
                        <td className="py-3 px-4 text-right whitespace-nowrap align-middle">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenPdf(pdf)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs shadow-2xs active:scale-95 transition-all cursor-pointer"
                              title="Visualizar e gerar PDF deste pedido"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onLoadIntoCart(pdf.items, 'replace')}
                              className="p-1.5 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              title="Carregar itens para a sacola com preços atualizados automaticamente pelo banco de dados"
                            >
                              <ShoppingBag className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenEdit(pdf)}
                              className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              title="Editar título e anotações"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onDuplicatePdf(pdf)}
                              className="p-1.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              title="Duplicar pedido"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(pdf.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                              title="Excluir pedido"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        /* Empty State */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center flex flex-col items-center justify-center my-6 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
            <FileText className="w-8 h-8 stroke-[1.5]" />
          </div>

          <h3 className="text-lg font-black text-slate-900 dark:text-white mb-1.5">
            {hasActiveFilters
              ? 'Nenhum catálogo encontrado com os filtros selecionados'
              : 'Seu arquivo de PDFs está vazio'}
          </h3>

          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6">
            {hasActiveFilters
              ? 'Tente ajustar a busca por nome ou alterar o intervalo de datas.'
              : 'Gere um catálogo em PDF a partir dos produtos adicionados na sua sacola para salvar e consultar quando quiser.'}
          </p>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
            >
              Limpar todos os filtros
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenNewPdfModal}
              disabled={cartCount === 0}
              className={`px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer ${
                cartCount > 0
                  ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Gerar Novo Catálogo em PDF ({cartCount} na sacola)</span>
            </button>
          )}
        </div>
      )}

      {/* Edit Modal */}
      {editingPdf && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-blue-600" />
                <span>Editar Informações do Catálogo</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingPdf(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Título do Catálogo *
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  placeholder="Ex: Encarte Especial Volta às Aulas"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nome da Empresa / Cabeçalho
                </label>
                <input
                  type="text"
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                  placeholder="Ex: Reval Atacado de Papelaria"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Contato / Rodapé
                </label>
                <input
                  type="text"
                  value={editContactInfo}
                  onChange={(e) => setEditContactInfo(e.target.value)}
                  placeholder="Ex: (14) 3604-9000 • vendas@reval.net"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Anotações / Observações
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Adicione notas internas sobre este catálogo..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPdf(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  Salvar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl animate-fade-in text-center">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-3">
              <Trash2 className="w-6 h-6" />
            </div>

            <h3 className="text-base font-black text-slate-900 dark:text-white mb-1">
              Excluir este catálogo salvo?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Esta ação removerá este PDF do arquivo. Os produtos no catálogo principal não serão afetados.
            </p>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePdf(deleteConfirmId);
                  setDeleteConfirmId(null);
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
