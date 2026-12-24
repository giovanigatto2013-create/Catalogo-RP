import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  Copy,
  Check,
  ArrowRight,
  Package,
  AlertTriangle,
  FileDown,
  FileText,
  FileSpreadsheet,
} from 'lucide-react';
import { CartItem } from '../types';
import { formatBRL } from '../utils/parser';
import { generateOrderText } from '../utils/orderFormatter';

interface CartItemQtyInputProps {
  code: string;
  quantity: number;
  onSetQuantity: (code: string, qty: number) => void;
}

const CartItemQtyInput: React.FC<CartItemQtyInputProps> = ({ code, quantity, onSetQuantity }) => {
  const [localVal, setLocalVal] = useState<string>(String(quantity));

  useEffect(() => {
    setLocalVal(String(quantity));
  }, [quantity]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      setLocalVal('');
      return;
    }
    const clean = raw.replace(/\D/g, '');
    if (clean === '') {
      setLocalVal('');
      return;
    }
    const num = parseInt(clean, 10);
    if (num <= 9999) {
      setLocalVal(String(num));
      if (num > 0) {
        onSetQuantity(code, num);
      }
    }
  };

  const handleBlur = () => {
    const parsed = parseInt(localVal, 10);
    if (isNaN(parsed) || parsed < 1) {
      setLocalVal(String(quantity));
      onSetQuantity(code, quantity);
    } else {
      const valid = Math.min(9999, parsed);
      setLocalVal(String(valid));
      onSetQuantity(code, valid);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={localVal}
      onChange={handleChange}
      onFocus={(e) => e.target.select()}
      onBlur={handleBlur}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      className="w-12 text-center text-xs font-bold text-slate-900 dark:text-white bg-transparent border-none focus:outline-none focus:ring-0 p-0 select-all"
      title="Clique para editar ou apagar o número e digitar a quantidade"
    />
  );
};

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (code: string, delta: number) => void;
  onSetQuantity: (code: string, quantity: number) => void;
  onRemoveItem: (code: string) => void;
  onClearCart: () => void;
  onOpenImageModal: (product: any) => void;
  onOpenPdfCatalog: () => void;
  onOpenOrderPdf: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onSetQuantity,
  onRemoveItem,
  onClearCart,
  onOpenImageModal,
  onOpenPdfCatalog,
  onOpenOrderPdf,
}) => {
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelSaved, setExcelSaved] = useState(false);

  if (!isOpen) return null;

  const total = items.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  const totalUnits = items.reduce((acc, item) => acc + item.quantity, 0);

  const handleCopyOrder = () => {
    const text = generateOrderText(items);
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleOpenExcelModal = () => {
    const today = new Date().toISOString().split('T')[0];
    setExcelFileName(`pedido-${today}`);
    setShowExcelModal(true);
  };

  const handleExportExcel = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (items.length === 0) return;

    const rows = items.map((item) => ({
      'Código': String(item.product.code || '').trim(),
      'Quantidade': Number(item.quantity) || 0,
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows, { header: ['Código', 'Quantidade'] });
    worksheet['!cols'] = [{ wch: 18 }, { wch: 14 }];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pedido');

    const rawName = excelFileName.trim().replace(/\.xlsx$/i, '');
    const safeName = rawName.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'pedido';
    XLSX.writeFile(workbook, `${safeName}.xlsx`);

    setShowExcelModal(false);
    setExcelSaved(true);
    setTimeout(() => setExcelSaved(false), 2500);
  };

  return (
    <div
      id="cart-drawer-backdrop"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs transition-opacity animate-fade-in"
      onClick={onClose}
    >
      <div
        id="cart-drawer-panel"
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 h-full max-h-[100dvh] h-[100dvh] shadow-2xl flex flex-col z-50 border-l border-slate-200 dark:border-slate-800 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cart Drawer Header */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 bg-[#1E3A8A] dark:bg-slate-950 text-white flex items-center justify-between border-b border-blue-950 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl border ${items.length > 0 ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-400' : 'bg-white/10 border-white/20 text-white'}`}>
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight text-white leading-tight">Sacola de Pedidos</h2>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <p className="text-xs text-white/80">
                  {items.length} {items.length === 1 ? 'item distinto' : 'itens distintos'} • {totalUnits}{' '}
                  {totalUnits === 1 ? 'unidade' : 'unidades'}
                </p>
                {items.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300 font-semibold bg-emerald-500/20 px-1.5 py-0.5 rounded border border-emerald-400/30">
                    <Check className="w-2.5 h-2.5" /> Preços sincronizados com banco de dados
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            id="btn-close-cart"
            type="button"
            onClick={onClose}
            className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            title="Fechar sacola"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clear Cart Confirmation Banner */}
        {showClearConfirm && (
          <div className="shrink-0 p-3 sm:p-4 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900/50 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Deseja realmente esvaziar todos os itens da sacola?</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearCart();
                  setShowClearConfirm(false);
                }}
                className="px-2.5 py-1 bg-rose-600 text-white font-bold rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
              >
                Sim, limpar
              </button>
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-2 py-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Cart Items List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3.5 divide-y divide-slate-100 dark:divide-slate-800 overscroll-contain">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500 dark:text-slate-400">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4 text-slate-400 dark:text-slate-500">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">Sua sacola está vazia</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mb-6">
                Navegue pelo catálogo e adicione os produtos que deseja selecionar para o seu pedido.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                Ver Catálogo <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            items.map((item) => {
              const subtotal = item.product.price * item.quantity;
              return (
                <div
                  key={item.product.code}
                  id={`cart-item-${item.product.code}`}
                  className="pt-4 first:pt-0 flex gap-3.5 items-start group"
                >
                  {/* Thumbnail */}
                  <div
                    className="w-16 h-16 sm:w-20 sm:h-20 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1.5 flex items-center justify-center shrink-0 cursor-pointer overflow-hidden"
                    onClick={() => onOpenImageModal(item.product)}
                    title="Ampliar imagem"
                  >
                    {item.product.imageUrl ? (
                      <img
                        src={item.product.imageUrl}
                        alt={item.product.description}
                        className="max-h-full max-w-full object-contain"
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={(e) => {
                          const target = e.currentTarget;
                          target.onerror = null;
                          target.src =
                            'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="%2394a3b8" stroke-width="1.5"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>';
                        }}
                      />
                    ) : (
                      <Package className="w-6 h-6 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>

                  {/* Info & Subtotal */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <div>
                        <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-black bg-slate-900 dark:bg-slate-800 text-white uppercase tracking-wider">
                          CÓD: {item.product.code}
                        </span>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2 mt-0.5">
                          {item.product.description}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.product.code)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                        title="Remover produto da sacola"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1 mb-2.5">
                      <p>
                        Embalagem: <strong className="text-slate-700 dark:text-slate-300">{item.product.packaging}</strong>
                      </p>
                      <p>
                        Preço {item.product.isMultiple ? 'embalagem' : 'unitário'}:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">{item.product.priceFormatted}</strong>
                      </p>
                      {item.product.isMultiple && item.product.unitPriceFormatted && (
                        <p className="pt-0.5">
                          <span className="text-xs font-black text-slate-950 bg-yellow-300 dark:bg-yellow-300 border border-yellow-400 px-1.5 py-0.5 rounded shadow-2xs inline-block">
                            Unit: {item.product.unitPriceFormatted}
                          </span>
                        </p>
                      )}
                    </div>

                    {/* Quantity Controls and Subtotal */}
                    <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center border border-slate-300 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-800 shadow-2xs">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.product.code, -1)}
                          className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 active:bg-slate-200 transition-colors cursor-pointer"
                          title="Diminuir"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <CartItemQtyInput
                          code={item.product.code}
                          quantity={item.quantity}
                          onSetQuantity={onSetQuantity}
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.product.code, 1)}
                          className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 active:bg-slate-200 transition-colors cursor-pointer"
                          title="Aumentar"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block">Subtotal</span>
                        <strong
                          id={`subtotal-${item.product.code}`}
                          className="text-sm font-black text-slate-900 dark:text-white"
                        >
                          {formatBRL(subtotal)}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Summary & Order Actions */}
        {items.length > 0 && (
          <div
            id="cart-drawer-footer"
            className="shrink-0 p-4 sm:p-5 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 space-y-3 sm:space-y-3.5 max-h-[55vh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg"
          >
            {/* Subtotal & Total Row */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>Total de Itens:</span>
                <span className="font-semibold text-slate-900 dark:text-slate-200">
                  {totalUnits} {totalUnits === 1 ? 'item' : 'itens'} ({items.length} produtos)
                </span>
              </div>
              <div className="flex items-baseline justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
                <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">Total Geral do Pedido:</span>
                <span
                  id="cart-grand-total"
                  className="text-xl sm:text-2xl font-black tracking-tight text-blue-700 dark:text-blue-400"
                >
                  {formatBRL(total)}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              {/* Primary Order PDF Generator Button */}
              <button
                id="btn-generate-order"
                type="button"
                onClick={onOpenOrderPdf}
                className="w-full h-11 sm:h-12 px-4 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-black text-xs sm:text-sm tracking-wide transition-all shadow-md shadow-emerald-600/25 cursor-pointer"
                title="Gerar Pedido formal em PDF com nome do cliente, quantidades e valores"
              >
                <FileText className="w-4.5 h-4.5" />
                <span>Gerar Pedido</span>
              </button>

              {/* Secondary PDF Catalog Generator Button */}
              <button
                id="btn-generate-pdf-catalog"
                type="button"
                onClick={onOpenPdfCatalog}
                className="w-full h-9 sm:h-10 px-4 flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold text-xs transition-all shadow-xs cursor-pointer"
                title="Gerar catálogo dos produtos em PDF com fotos e sem as quantidades"
              >
                <FileDown className="w-4 h-4" />
                <span>Gerar Catálogo em PDF</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  id="btn-copy-order"
                  type="button"
                  onClick={handleCopyOrder}
                  className="h-9 sm:h-10 px-2.5 sm:px-3 flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 font-bold text-xs transition-all shadow-xs cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-700 dark:text-emerald-300 font-bold">Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      <span>Copiar Pedido</span>
                    </>
                  )}
                </button>

                <button
                  id="btn-export-excel-xlsx"
                  type="button"
                  onClick={handleOpenExcelModal}
                  className="h-9 sm:h-10 px-2.5 sm:px-3 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all shadow-xs cursor-pointer"
                  title="Salvar em Excel (.xlsx) com Código e Quantidade"
                >
                  {excelSaved ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Excel Salvo!</span>
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Salvar em Excel</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Clear Bag Option */}
            <div className="flex items-center justify-between pt-0.5">
              <button
                id="btn-clear-cart-trigger"
                type="button"
                onClick={() => setShowClearConfirm(true)}
                className="text-[11px] sm:text-xs text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Limpar toda a sacola
              </button>

              <button
                type="button"
                onClick={onClose}
                className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium cursor-pointer"
              >
                Continuar comprando
              </button>
            </div>
          </div>
        )}

        {/* Rename & Save Excel (.xlsx) Modal */}
        {showExcelModal && (
          <div
            id="modal-excel-rename-backdrop"
            className="absolute inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
            onClick={() => setShowExcelModal(false)}
          >
            <form
              onSubmit={handleExportExcel}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Salvar em Excel (.xlsx)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Colunas: Código e Quantidade ({items.length} {items.length === 1 ? 'item' : 'itens'})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExcelModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label
                  htmlFor="input-excel-filename"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Nome do arquivo Excel:
                </label>
                <div className="flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus-within:ring-2 focus-within:ring-emerald-500 focus-within:border-emerald-500 overflow-hidden">
                  <input
                    id="input-excel-filename"
                    type="text"
                    value={excelFileName}
                    onChange={(e) => setExcelFileName(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setShowExcelModal(false);
                      }
                    }}
                    placeholder="Ex: pedido-cliente"
                    autoFocus
                    data-no-vocabulary="true"
                    className="flex-1 min-w-0 px-3 py-2.5 bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  <span className="px-3 py-2.5 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-850 border-l border-slate-200 dark:border-slate-700 select-none">
                    .xlsx
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowExcelModal(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  id="btn-confirm-export-excel"
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Salvar .xlsx</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
