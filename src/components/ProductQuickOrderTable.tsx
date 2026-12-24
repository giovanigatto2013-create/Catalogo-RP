import React, { useState } from 'react';
import {
  Plus,
  Minus,
  Eye,
  AlertCircle,
  Megaphone,
  Percent,
  DollarSign,
  Check,
  Star,
} from 'lucide-react';
import { Product } from '../types';
import { formatBRL } from '../utils/parser';
import { getStatusBadges } from '../utils/statusBadgeHelper';

interface ProductQuickOrderTableProps {
  products: Product[];
  cartMap: Map<string, number>;
  lowestUnitPriceCodes: Set<string>;
  outOfStockCodes: Set<string>;
  customerPurchasedCodes?: Set<string>;
  onAddToCart: (product: Product, quantity?: number) => void;
  onUpdateQty: (code: string, quantity: number) => void;
  onRemoveFromCart: (code: string) => void;
  onOpenImageModal: (product: Product) => void;
  onNotify?: (message: string, type?: 'success' | 'info' | 'warning') => void;
  onOpenCart?: () => void;
}

export const ProductQuickOrderTable: React.FC<ProductQuickOrderTableProps> = ({
  products,
  cartMap,
  lowestUnitPriceCodes,
  outOfStockCodes,
  customerPurchasedCodes,
  onAddToCart,
  onUpdateQty,
  onRemoveFromCart,
  onOpenImageModal,
  onNotify,
}) => {
  // Temporary input values while typing so user can backspace, type multiple digits, etc.
  const [editingQuantities, setEditingQuantities] = useState<Record<string, string>>({});
  const [justAddedCodes, setJustAddedCodes] = useState<Set<string>>(new Set());

  const handleInputChange = (code: string, val: string) => {
    // Only allow non-negative integer digits
    const clean = val.replace(/\D/g, '');
    setEditingQuantities((prev) => ({ ...prev, [code]: clean }));
  };

  const handleCommitQty = (product: Product, overrideVal?: string) => {
    const rawVal = overrideVal !== undefined ? overrideVal : editingQuantities[product.code];
    if (rawVal === undefined) return;

    const parsed = parseInt(rawVal.trim(), 10);
    const newQty = isNaN(parsed) || parsed < 0 ? 0 : parsed;
    const currentQty = cartMap.get(product.code) || 0;

    if (newQty === 0) {
      if (currentQty > 0) {
        onRemoveFromCart(product.code);
        onNotify?.(`Removido da sacola: ${product.description}`, 'info');
      }
    } else {
      if (currentQty > 0) {
        onUpdateQty(product.code, newQty);
      } else {
        onAddToCart(product, newQty);
      }
      triggerAddedFeedback(product.code);
      onNotify?.(`${newQty}x adicionado(s): ${product.description}`, 'success');
    }

    // Clean up temporary edit state
    setEditingQuantities((prev) => {
      const next = { ...prev };
      delete next[product.code];
      return next;
    });
  };

  const triggerAddedFeedback = (code: string) => {
    setJustAddedCodes((prev) => new Set(prev).add(code));
    setTimeout(() => {
      setJustAddedCodes((prev) => {
        const next = new Set(prev);
        next.delete(code);
        return next;
      });
    }, 1200);
  };

  const handleIncrement = (product: Product) => {
    const currentQty = cartMap.get(product.code) || 0;
    const nextQty = currentQty + 1;
    if (currentQty === 0) {
      onAddToCart(product, 1);
    } else {
      onUpdateQty(product.code, nextQty);
    }
    triggerAddedFeedback(product.code);
    setEditingQuantities((prev) => {
      const next = { ...prev };
      delete next[product.code];
      return next;
    });
  };

  const handleDecrement = (product: Product) => {
    const currentQty = cartMap.get(product.code) || 0;
    if (currentQty <= 1) {
      onRemoveFromCart(product.code);
    } else {
      onUpdateQty(product.code, currentQty - 1);
    }
    setEditingQuantities((prev) => {
      const next = { ...prev };
      delete next[product.code];
      return next;
    });
  };

  return (
    <div className="w-full">
      {/* Main Table Container */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Visualização somente para celular */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
          {products.map((product) => {
            const inCartQty = cartMap.get(product.code) || 0;
            const isInCart = inCartQty > 0;
            const isEditing = editingQuantities[product.code] !== undefined;
            const displayQty = isEditing
              ? editingQuantities[product.code]
              : inCartQty > 0
              ? inCartQty.toString()
              : '0';
            const subtotal = inCartQty * product.price;
            const isLowest = lowestUnitPriceCodes.has(product.code);
            const isOutOfStock = outOfStockCodes.has(product.code);
            const justAdded = justAddedCodes.has(product.code);
            const isPurchased = Boolean(customerPurchasedCodes?.has(product.code));

            const isPromo = Boolean(
              (product.status && (/promo/i.test(product.status) || /oferta/i.test(product.status))) ||
              (product.statuses && product.statuses.some((s) => /promo/i.test(s) || /oferta/i.test(s))) ||
              (product.originalPrice && product.originalPrice > 0)
            );
            const hasDePrice = Boolean(product.originalPrice && product.originalPrice > 0);
            const statusBadges = product.status ? getStatusBadges(product.status) : [];
            const regularBadges = statusBadges.filter((b) => b.id !== 'promocao');
            const isMaisVendido =
              statusBadges.some((b) => b.id === 'mais_vendido') ||
              Boolean(product.statuses && product.statuses.some((s) => /mais\s*vendid/i.test(s)));

            return (
              <div
                key={`mob-${product.code}`}
                className={`p-3 transition-colors ${
                  isPurchased
                    ? 'border-l-4 border-l-cyan-400 bg-cyan-50/20 dark:bg-cyan-950/25 ring-1 ring-cyan-400/30'
                    : isMaisVendido
                    ? 'animate-fluorescent-yellow-row relative z-10'
                    : ''
                } ${
                  isInCart
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                }`}
              >
                {/* Linha 1: Foto + Código/Ref + Descrição + Fornecedor/Categoria + Ícones */}
                <div className="flex items-start gap-2.5">
                  {/* Foto */}
                  <div className="relative shrink-0 w-12 h-12 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 overflow-hidden group/img">
                    <img
                      src={product.imageUrl}
                      alt={product.description}
                      className="w-full h-full object-contain"
                      loading="lazy"
                      onError={(e) => {
                        const target = e.currentTarget;
                        target.onerror = null;
                        target.src = '/favicon.svg';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => onOpenImageModal(product)}
                      title="Ver imagem ampliada"
                      className="absolute inset-0 bg-black/40 text-white opacity-0 active:opacity-100 hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer rounded-xl"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Informações principais */}
                  <div className="flex-1 min-w-0">
                    {/* Código & Referência & Já Comprado */}
                    <div className="flex items-center gap-1.5 font-mono flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-black border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                        {product.code}
                      </span>
                      {isPurchased && (
                        <span
                          className="px-1.5 py-0.5 rounded bg-cyan-500 text-white text-[10px] font-black shadow-xs shadow-cyan-500/30 flex items-center gap-0.5 select-none"
                          title="Produto presente no histórico de compras do cliente"
                        >
                          ✓ Já Comprado
                        </span>
                      )}
                      {product.reference && (
                        <span className="text-[10px] text-slate-400 truncate" title={`Ref: ${product.reference}`}>
                          Ref: {product.reference}
                        </span>
                      )}
                    </div>

                    {/* Descrição */}
                    <div className="font-bold text-slate-900 dark:text-white text-xs leading-snug mt-1">
                      {product.description}
                    </div>

                    {/* Fornecedor e Categoria */}
                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] truncate">
                      <span className="font-semibold text-blue-700 dark:text-blue-300">
                        {product.supplier}
                      </span>
                      {product.category && (
                        <span className="text-slate-400">• {product.category}</span>
                      )}
                    </div>

                    {/* Ícones com tamanho reduzido, sempre posicionados lado a lado na 3ª linha */}
                    {(regularBadges.length > 0 || isPromo || isLowest || isOutOfStock || product.isFavorite) && (
                      <div className="flex items-center gap-1 mt-1">
                        {/* Estrela amarela discreta para favoritos */}
                        {product.isFavorite && (
                          <span
                            className="w-4 h-4 flex items-center justify-center rounded bg-amber-50 dark:bg-amber-950/50 text-amber-500 border border-amber-300/80 dark:border-amber-700/60 shadow-2xs shrink-0 select-none"
                            title="Favorito"
                            aria-label="Produto Favorito"
                          >
                            <Star className="w-2.5 h-2.5 fill-amber-400 stroke-amber-500" />
                          </span>
                        )}

                        {regularBadges.map((b) => (
                          <span
                            key={b.id}
                            className={`w-4 h-4 flex items-center justify-center rounded select-none shrink-0 ${b.cardClass}`}
                            title={b.title}
                            aria-label={b.title}
                          >
                            {b.icon === 'plus' && <Plus className="w-2.5 h-2.5 stroke-[3]" />}
                            {b.icon === 'megaphone' && <Megaphone className="w-2.5 h-2.5 stroke-[2.4]" />}
                            {b.icon === 'percent' && <Percent className="w-2.5 h-2.5 stroke-[2.8]" />}
                            {b.icon === 'dollar-sign' && <DollarSign className="w-2.5 h-2.5 stroke-[3]" />}
                            {b.icon === 'star' && <Star className="w-2.5 h-2.5 fill-amber-400 stroke-amber-500" />}
                          </span>
                        ))}

                        {isPromo && (
                          <span
                            className="w-4 h-4 flex items-center justify-center rounded bg-yellow-400 text-slate-950 border border-yellow-500/80 shadow-2xs shrink-0 select-none font-bold"
                            title="Promoção"
                            aria-label="Promoção"
                          >
                            <DollarSign className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}

                        {isLowest && (
                          <span
                            className="w-4 h-4 flex items-center justify-center rounded bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800 shadow-2xs shrink-0 select-none font-bold"
                            title="Menor preço unitário"
                            aria-label="Menor preço unitário"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3.5] text-red-600 dark:text-red-400" />
                          </span>
                        )}

                        {isOutOfStock && (
                          <span
                            className="w-4 h-4 flex items-center justify-center rounded bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-950 dark:text-rose-300 shrink-0 select-none"
                            title="Esgotado"
                            aria-label="Esgotado"
                          >
                            <AlertCircle className="w-2.5 h-2.5 stroke-[2.5]" />
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Linha 2 & 3: Embalagem, Preço Tabela, Qtd Pedido e Subtotal */}
                <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  {/* Embalagem & Preço Tabela */}
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-700 dark:text-slate-300 text-xs">
                        {product.packaging}
                      </span>
                      {product.packagingUnits > 1 && (
                        <span className="text-[10px] text-slate-500 font-medium bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                          {product.packagingUnits} un/emb
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      {isPromo && hasDePrice && (
                        <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 line-through decoration-rose-500">
                          De: {product.originalPriceFormatted || formatBRL(product.originalPrice!)}
                        </span>
                      )}
                      <span className={`font-black text-xs sm:text-sm ${isPromo && hasDePrice ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                        {isPromo && hasDePrice ? 'Por: ' : ''}{product.priceFormatted}
                      </span>
                      {product.isMultiple && product.unitPriceFormatted && (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                          Un: {product.unitPriceFormatted}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Qtd Pedido & Subtotal */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 border border-slate-200 dark:border-slate-700 gap-1 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => handleDecrement(product)}
                        disabled={inCartQty === 0 && (!isEditing || displayQty === '0' || displayQty === '')}
                        title="Diminuir quantidade"
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <input
                        id={`quick-input-mob-${product.code}`}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={displayQty}
                        onFocus={(e) => {
                          e.currentTarget.select();
                          setEditingQuantities((prev) => ({
                            ...prev,
                            [product.code]: inCartQty > 0 ? inCartQty.toString() : '',
                          }));
                        }}
                        onChange={(e) => handleInputChange(product.code, e.target.value)}
                        onBlur={() => handleCommitQty(product)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCommitQty(product);
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setEditingQuantities((prev) => {
                              const next = { ...prev };
                              delete next[product.code];
                              return next;
                            });
                            e.currentTarget.blur();
                          }
                        }}
                        placeholder="0"
                        title="Digite a quantidade e pressione Enter ou clique fora"
                        className={`w-14 h-7 text-center font-black text-xs sm:text-sm rounded-md border transition-all ${
                          isInCart
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-emerald-800 dark:text-emerald-200 font-extrabold ring-1 ring-emerald-400/40'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white'
                        } focus:outline-none focus:ring-2 focus:ring-blue-500`}
                      />

                      <button
                        type="button"
                        onClick={() => handleIncrement(product)}
                        title="Aumentar quantidade"
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white cursor-pointer transition-colors shadow-2xs active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {subtotal > 0 ? (
                        <span className="font-black text-emerald-700 dark:text-emerald-400 text-xs">
                          {formatBRL(subtotal)}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">—</span>
                      )}

                      {isInCart && (
                        <button
                          type="button"
                          onClick={() => onRemoveFromCart(product.code)}
                          title="Zerar / remover da sacola"
                          className="text-[10px] text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 font-medium cursor-pointer"
                        >
                          Remover
                        </button>
                      )}
                    </div>

                    {justAdded && (
                      <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 animate-pulse">
                        ✓ Atualizado
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Visualização somente para tablet */}
        <div className="hidden md:block lg:hidden divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
          {products.map((product) => {
            const inCartQty = cartMap.get(product.code) || 0;
            const isInCart = inCartQty > 0;
            const isEditing = editingQuantities[product.code] !== undefined;
            const displayQty = isEditing
              ? editingQuantities[product.code]
              : inCartQty > 0
              ? inCartQty.toString()
              : '0';
            const subtotal = inCartQty * product.price;
            const isLowest = lowestUnitPriceCodes.has(product.code);
            const isOutOfStock = outOfStockCodes.has(product.code);
            const justAdded = justAddedCodes.has(product.code);
            const isPurchased = Boolean(customerPurchasedCodes?.has(product.code));

            const isPromo = Boolean(
              (product.status && (/promo/i.test(product.status) || /oferta/i.test(product.status))) ||
              (product.statuses && product.statuses.some((s) => /promo/i.test(s) || /oferta/i.test(s))) ||
              (product.originalPrice && product.originalPrice > 0)
            );
            const hasDePrice = Boolean(product.originalPrice && product.originalPrice > 0);
            const statusBadges = product.status ? getStatusBadges(product.status) : [];
            const regularBadges = statusBadges.filter((b) => b.id !== 'promocao');
            const isMaisVendido =
              statusBadges.some((b) => b.id === 'mais_vendido') ||
              Boolean(product.statuses && product.statuses.some((s) => /mais\s*vendid/i.test(s)));

            return (
              <div
                key={`tab-${product.code}`}
                className={`p-3.5 transition-colors ${
                  isPurchased
                    ? 'border-l-4 border-l-cyan-400 bg-cyan-50/20 dark:bg-cyan-950/25 ring-1 ring-cyan-400/30'
                    : isMaisVendido
                    ? 'animate-fluorescent-yellow-row relative z-10'
                    : ''
                } ${
                  isInCart
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                }`}
              >
                {/* Linha superior: Foto, Código & Ref, Descrição, Fornecedor e Ícones */}
                <div className="flex items-start gap-3">
                  {/* Foto */}
                  <div className="relative shrink-0 w-12 h-12 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 overflow-hidden group/img">
                    <img
                      src={product.imageUrl}
                      alt={product.description}
                      className="w-full h-full object-contain"
                      loading="lazy"
                      onError={(e) => {
                        const target = e.currentTarget;
                        target.onerror = null;
                        target.src = '/favicon.svg';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => onOpenImageModal(product)}
                      title="Ver imagem ampliada"
                      className="absolute inset-0 bg-black/40 text-white opacity-0 active:opacity-100 hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer rounded-xl"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Código & Ref */}
                  <div className="shrink-0 w-28 font-mono">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-black border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                        {product.code}
                      </span>
                      {isPurchased && (
                        <span
                          className="px-1.5 py-0.5 rounded bg-cyan-500 text-white text-[9px] font-black shadow-xs shadow-cyan-500/30 flex items-center gap-0.5 select-none"
                          title="Produto presente no histórico de compras do cliente"
                        >
                          ✓ Comprado
                        </span>
                      )}
                    </div>
                    {product.reference && (
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate" title={`Ref: ${product.reference}`}>
                        Ref: {product.reference}
                      </div>
                    )}
                  </div>

                  {/* Descrição, Fornecedor & Ícones */}
                  <div className="flex-1 min-w-0">
                    {/* Linha 1: Descrição */}
                    <div className="font-bold text-slate-900 dark:text-white text-xs sm:text-[13px] leading-snug">
                      {product.description}
                    </div>

                    {/* Linha 2: Fornecedor e Categoria */}
                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] truncate">
                      <span className="font-semibold text-blue-700 dark:text-blue-300">
                        {product.supplier}
                      </span>
                      {product.category && (
                        <span className="text-slate-400">• {product.category}</span>
                      )}
                    </div>

                    {/* Linha 3: Ícones lado a lado */}
                    {(regularBadges.length > 0 || isPromo || isLowest || isOutOfStock || product.isFavorite) && (
                      <div className="flex items-center gap-1 mt-1">
                        {/* Estrela amarela discreta para favoritos */}
                        {product.isFavorite && (
                          <span
                            className="w-4 h-4 flex items-center justify-center rounded bg-amber-50 dark:bg-amber-950/50 text-amber-500 border border-amber-300/80 dark:border-amber-700/60 shadow-2xs shrink-0 select-none"
                            title="Favorito"
                            aria-label="Produto Favorito"
                          >
                            <Star className="w-2.5 h-2.5 fill-amber-400 stroke-amber-500" />
                          </span>
                        )}

                        {regularBadges.map((b) => (
                          <span
                            key={b.id}
                            className={`w-4 h-4 flex items-center justify-center rounded select-none shrink-0 ${b.cardClass}`}
                            title={b.title}
                            aria-label={b.title}
                          >
                            {b.icon === 'plus' && <Plus className="w-2.5 h-2.5 stroke-[3]" />}
                            {b.icon === 'megaphone' && <Megaphone className="w-2.5 h-2.5 stroke-[2.4]" />}
                            {b.icon === 'percent' && <Percent className="w-2.5 h-2.5 stroke-[2.8]" />}
                            {b.icon === 'dollar-sign' && <DollarSign className="w-2.5 h-2.5 stroke-[3]" />}
                            {b.icon === 'star' && <Star className="w-2.5 h-2.5 fill-amber-400 stroke-amber-500" />}
                          </span>
                        ))}

                        {isPromo && (
                          <span
                            className="w-4 h-4 flex items-center justify-center rounded bg-yellow-400 text-slate-950 border border-yellow-500/80 shadow-2xs shrink-0 select-none font-bold"
                            title="Promoção"
                            aria-label="Promoção"
                          >
                            <DollarSign className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}

                        {isLowest && (
                          <span
                            className="w-4 h-4 flex items-center justify-center rounded bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800 shadow-2xs shrink-0 select-none font-bold"
                            title="Menor preço unitário"
                            aria-label="Menor preço unitário"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3.5] text-red-600 dark:text-red-400" />
                          </span>
                        )}

                        {isOutOfStock && (
                          <span
                            className="w-4 h-4 flex items-center justify-center rounded bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-950 dark:text-rose-300 shrink-0 select-none"
                            title="Esgotado"
                            aria-label="Esgotado"
                          >
                            <AlertCircle className="w-2.5 h-2.5 stroke-[2.5]" />
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Linha inferior: Embalagem, Preço Tabela, Qtd Pedido e Subtotal */}
                <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-4 items-center gap-2">
                  {/* Embalagem */}
                  <div>
                    <div className="font-bold text-slate-700 dark:text-slate-300 text-xs">
                      {product.packaging}
                    </div>
                    {product.packagingUnits > 1 && (
                      <span className="inline-block mt-0.5 text-[10px] text-slate-500 font-medium bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                        {product.packagingUnits} un/emb
                      </span>
                    )}
                  </div>

                  {/* Preço Tabela */}
                  <div>
                    {isPromo && hasDePrice && (
                      <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 line-through decoration-rose-500 leading-tight">
                        De: {product.originalPriceFormatted || formatBRL(product.originalPrice!)}
                      </div>
                    )}
                    <div className={`font-black text-xs sm:text-sm ${isPromo && hasDePrice ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                      {isPromo && hasDePrice ? 'Por: ' : ''}{product.priceFormatted}
                    </div>
                    {product.isMultiple && product.unitPriceFormatted && (
                      <div className="text-[10px] font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                        Un: {product.unitPriceFormatted}
                      </div>
                    )}
                  </div>

                  {/* Qtd Pedido */}
                  <div className="flex flex-col items-center">
                    <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 border border-slate-200 dark:border-slate-700 gap-1 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => handleDecrement(product)}
                        disabled={inCartQty === 0 && (!isEditing || displayQty === '0' || displayQty === '')}
                        title="Diminuir quantidade"
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <input
                        id={`quick-input-tab-${product.code}`}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={displayQty}
                        onFocus={(e) => {
                          e.currentTarget.select();
                          setEditingQuantities((prev) => ({
                            ...prev,
                            [product.code]: inCartQty > 0 ? inCartQty.toString() : '',
                          }));
                        }}
                        onChange={(e) => handleInputChange(product.code, e.target.value)}
                        onBlur={() => handleCommitQty(product)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCommitQty(product);
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setEditingQuantities((prev) => {
                              const next = { ...prev };
                              delete next[product.code];
                              return next;
                            });
                            e.currentTarget.blur();
                          }
                        }}
                        placeholder="0"
                        title="Digite a quantidade e pressione Enter ou clique fora"
                        className={`w-14 h-7 text-center font-black text-xs sm:text-sm rounded-md border transition-all ${
                          isInCart
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-emerald-800 dark:text-emerald-200 font-extrabold ring-1 ring-emerald-400/40'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white'
                        } focus:outline-none focus:ring-2 focus:ring-blue-500`}
                      />

                      <button
                        type="button"
                        onClick={() => handleIncrement(product)}
                        title="Aumentar quantidade"
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white cursor-pointer transition-colors shadow-2xs active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {justAdded && (
                      <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-1 animate-pulse">
                        ✓ Atualizado
                      </div>
                    )}
                  </div>

                  {/* Subtotal */}
                  <div className="text-right">
                    {subtotal > 0 ? (
                      <div className="font-black text-emerald-700 dark:text-emerald-400 text-xs sm:text-sm">
                        {formatBRL(subtotal)}
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">—</span>
                    )}

                    {isInCart && (
                      <button
                        type="button"
                        onClick={() => onRemoveFromCart(product.code)}
                        title="Zerar / remover da sacola"
                        className="text-[10px] text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 font-medium inline-block mt-0.5 cursor-pointer"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Visualização para computador */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th scope="col" className="py-3 px-3 w-16 text-center">
                  Foto
                </th>
                <th scope="col" className="py-3 px-3 w-28">
                  Código
                </th>
                <th scope="col" className="py-3 px-4 min-w-[260px]">
                  Descrição & Fornecedor
                </th>
                <th scope="col" className="py-3 px-3 min-w-[120px]">
                  Embalagem
                </th>
                <th scope="col" className="py-3 px-3 min-w-[120px] text-right">
                  Preço Tabela
                </th>
                <th scope="col" className="py-3 px-3 w-44 text-center">
                  Qtd Pedido
                </th>
                <th scope="col" className="py-3 px-4 w-32 text-right">
                  Subtotal
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
              {products.map((product) => {
                const inCartQty = cartMap.get(product.code) || 0;
                const isInCart = inCartQty > 0;
                const isEditing = editingQuantities[product.code] !== undefined;
                const displayQty = isEditing
                  ? editingQuantities[product.code]
                  : inCartQty > 0
                  ? inCartQty.toString()
                  : '0';
                const subtotal = inCartQty * product.price;
                const isLowest = lowestUnitPriceCodes.has(product.code);
                const isOutOfStock = outOfStockCodes.has(product.code);
                const justAdded = justAddedCodes.has(product.code);
                const isPurchased = Boolean(customerPurchasedCodes?.has(product.code));

                // Collect status badges and promotional flags
                const isPromo = Boolean(
                  (product.status && (/promo/i.test(product.status) || /oferta/i.test(product.status))) ||
                  (product.statuses && product.statuses.some((s) => /promo/i.test(s) || /oferta/i.test(s))) ||
                  (product.originalPrice && product.originalPrice > 0)
                );
                const hasDePrice = Boolean(product.originalPrice && product.originalPrice > 0);
                const statusBadges = product.status ? getStatusBadges(product.status) : [];
                const regularBadges = statusBadges.filter((b) => b.id !== 'promocao');
                const isMaisVendido =
                  statusBadges.some((b) => b.id === 'mais_vendido') ||
                  Boolean(product.statuses && product.statuses.some((s) => /mais\s*vendid/i.test(s)));

                return (
                  <tr
                    key={product.code}
                    className={`transition-colors group ${
                      isPurchased
                        ? 'border-l-4 border-l-cyan-400 bg-cyan-50/20 dark:bg-cyan-950/25 ring-1 ring-cyan-400/30'
                        : isMaisVendido
                        ? 'animate-fluorescent-yellow-row relative z-10'
                        : ''
                    } ${
                      isInCart
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {/* 1. Thumbnail */}
                    <td className="py-2.5 px-3 text-center align-middle">
                      <div className="relative inline-block w-12 h-12 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 overflow-hidden group/img">
                        <img
                          src={product.imageUrl}
                          alt={product.description}
                          className="w-full h-full object-contain"
                          loading="lazy"
                          onError={(e) => {
                            const target = e.currentTarget;
                            target.onerror = null;
                            target.src = '/favicon.svg';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => onOpenImageModal(product)}
                          title="Ver imagem ampliada"
                          className="absolute inset-0 bg-black/40 text-white opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity cursor-pointer rounded-xl"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>

                    {/* 2. Code & Reference */}
                    <td className="py-2.5 px-3 align-middle font-mono">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-black border border-slate-200 dark:border-slate-700">
                          {product.code}
                        </span>
                        {isPurchased && (
                          <span
                            className="px-1.5 py-0.5 rounded bg-cyan-500 text-white text-[9px] font-black shadow-xs shadow-cyan-500/30 flex items-center gap-0.5 select-none"
                            title="Produto presente no histórico de compras do cliente"
                          >
                            ✓ Comprado
                          </span>
                        )}
                      </div>
                      {product.reference && (
                        <div className="text-[10px] text-slate-400 mt-0.5 truncate" title={`Ref: ${product.reference}`}>
                          Ref: {product.reference}
                        </div>
                      )}
                    </td>

                    {/* 3. Description & Supplier */}
                    <td className="py-2.5 px-4 align-middle">
                      {/* Linha 1: Descrição */}
                      <div className="font-bold text-slate-900 dark:text-white text-xs sm:text-[13px] leading-snug">
                        {product.description}
                      </div>

                      {/* Linha 2: Fornecedor e Categoria */}
                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] truncate">
                        <span className="font-semibold text-blue-700 dark:text-blue-300">
                          {product.supplier}
                        </span>
                        {product.category && (
                          <span className="text-slate-400">• {product.category}</span>
                        )}
                      </div>

                      {/* Linha 3: Ícones com tamanho reduzido, sempre posicionados lado a lado */}
                      {(regularBadges.length > 0 || isPromo || isLowest || isOutOfStock || product.isFavorite) && (
                        <div className="flex items-center gap-1 mt-1">
                          {/* Estrela amarela discreta para favoritos */}
                          {product.isFavorite && (
                            <span
                              className="w-4 h-4 flex items-center justify-center rounded bg-amber-50 dark:bg-amber-950/50 text-amber-500 border border-amber-300/80 dark:border-amber-700/60 shadow-2xs shrink-0 select-none"
                              title="Favorito"
                              aria-label="Produto Favorito"
                            >
                              <Star className="w-2.5 h-2.5 fill-amber-400 stroke-amber-500" />
                            </span>
                          )}

                          {regularBadges.map((b) => (
                            <span
                              key={b.id}
                              className={`w-4 h-4 flex items-center justify-center rounded select-none shrink-0 ${b.cardClass}`}
                              title={b.title}
                              aria-label={b.title}
                            >
                              {b.icon === 'plus' && <Plus className="w-2.5 h-2.5 stroke-[3]" />}
                              {b.icon === 'megaphone' && <Megaphone className="w-2.5 h-2.5 stroke-[2.4]" />}
                              {b.icon === 'percent' && <Percent className="w-2.5 h-2.5 stroke-[2.8]" />}
                              {b.icon === 'dollar-sign' && <DollarSign className="w-2.5 h-2.5 stroke-[3]" />}
                              {b.icon === 'star' && <Star className="w-2.5 h-2.5 fill-amber-400 stroke-amber-500" />}
                            </span>
                          ))}

                          {/* Ícone de Cifrão ($) na cor amarelo quando o produto for de promoção */}
                          {isPromo && (
                            <span
                              className="w-4 h-4 flex items-center justify-center rounded bg-yellow-400 text-slate-950 border border-yellow-500/80 shadow-2xs shrink-0 select-none font-bold"
                              title="Promoção"
                              aria-label="Promoção"
                            >
                              <DollarSign className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}

                          {/* Ícone Check na cor vermelho para menor preço unitário */}
                          {isLowest && (
                            <span
                              className="w-4 h-4 flex items-center justify-center rounded bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800 shadow-2xs shrink-0 select-none font-bold"
                              title="Menor preço unitário"
                              aria-label="Menor preço unitário"
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3.5] text-red-600 dark:text-red-400" />
                            </span>
                          )}

                          {isOutOfStock && (
                            <span
                              className="w-4 h-4 flex items-center justify-center rounded bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-950 dark:text-rose-300 shrink-0 select-none"
                              title="Esgotado"
                              aria-label="Esgotado"
                            >
                              <AlertCircle className="w-2.5 h-2.5 stroke-[2.5]" />
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* 4. Packaging */}
                    <td className="py-2.5 px-3 align-middle text-slate-700 dark:text-slate-300">
                      <div className="font-bold text-xs">{product.packaging}</div>
                      {product.packagingUnits > 1 && (
                        <span className="inline-block mt-0.5 text-[10px] text-slate-500 font-medium bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                          {product.packagingUnits} un/emb
                        </span>
                      )}
                    </td>

                    {/* 5. Preço Tabela */}
                    <td className="py-2.5 px-3 align-middle text-right">
                      {isPromo && hasDePrice && (
                        <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 line-through decoration-rose-500 leading-tight">
                          De: {product.originalPriceFormatted || formatBRL(product.originalPrice!)}
                        </div>
                      )}
                      <div className={`font-black text-xs sm:text-sm ${isPromo && hasDePrice ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                        {isPromo && hasDePrice ? 'Por: ' : ''}{product.priceFormatted}
                      </div>
                      {product.isMultiple && product.unitPriceFormatted && (
                        <div className="text-[10px] font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                          Un: {product.unitPriceFormatted}
                        </div>
                      )}
                    </td>

                    {/* 6. Quantity Order Controls */}
                    <td className="py-2.5 px-3 align-middle text-center">
                      <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 border border-slate-200 dark:border-slate-700 gap-1 shadow-2xs">
                        <button
                          type="button"
                          onClick={() => handleDecrement(product)}
                          disabled={inCartQty === 0 && (!isEditing || displayQty === '0' || displayQty === '')}
                          title="Diminuir quantidade"
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>

                        <input
                          id={`quick-input-${product.code}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={displayQty}
                          onFocus={(e) => {
                            e.currentTarget.select();
                            setEditingQuantities((prev) => ({
                              ...prev,
                              [product.code]: inCartQty > 0 ? inCartQty.toString() : '',
                            }));
                          }}
                          onChange={(e) => handleInputChange(product.code, e.target.value)}
                          onBlur={() => handleCommitQty(product)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCommitQty(product);
                              e.currentTarget.blur();
                            } else if (e.key === 'Escape') {
                              setEditingQuantities((prev) => {
                                const next = { ...prev };
                                delete next[product.code];
                                return next;
                              });
                              e.currentTarget.blur();
                            }
                          }}
                          placeholder="0"
                          title="Digite a quantidade e pressione Enter ou clique fora"
                          className={`w-14 h-7 text-center font-black text-xs sm:text-sm rounded-md border transition-all ${
                            isInCart
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-emerald-800 dark:text-emerald-200 font-extrabold ring-1 ring-emerald-400/40'
                              : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white'
                          } focus:outline-none focus:ring-2 focus:ring-blue-500`}
                        />

                        <button
                          type="button"
                          onClick={() => handleIncrement(product)}
                          title="Aumentar quantidade"
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white cursor-pointer transition-colors shadow-2xs active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {justAdded && (
                        <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-1 animate-pulse">
                          ✓ Atualizado
                        </div>
                      )}
                    </td>

                    {/* 7. Subtotal */}
                    <td className="py-2.5 px-4 align-middle text-right">
                      {subtotal > 0 ? (
                        <div className="font-black text-emerald-700 dark:text-emerald-400 text-xs sm:text-sm">
                          {formatBRL(subtotal)}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">—</span>
                      )}

                      {isInCart && (
                        <button
                          type="button"
                          onClick={() => onRemoveFromCart(product.code)}
                          title="Zerar / remover da sacola"
                          className="text-[10px] text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 font-medium inline-block mt-0.5 cursor-pointer"
                        >
                          Remover
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
