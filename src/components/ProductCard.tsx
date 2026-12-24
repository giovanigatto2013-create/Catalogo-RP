import React, { useState, useEffect } from 'react';
import { Check, Plus, Minus, Copy, ZoomIn, Package, ImageIcon, Loader2, Download, DollarSign, X, Megaphone, Percent, Star, History } from 'lucide-react';
import { Product, CatalogGridColumns } from '../types';
import { formatBRL } from '../utils/parser';
import { copyProductCardAsImage, downloadProductCardAsImage } from '../utils/cardImageGenerator';
import { getStatusBadges } from '../utils/statusBadgeHelper';

interface ProductCardProps {
  product: Product;
  inCartQty: number;
  isLowestUnitPrice?: boolean;
  isOutOfStock?: boolean;
  isPurchasedByCustomer?: boolean;
  gridColumns?: CatalogGridColumns;
  onAddToCart: (product: Product, quantity?: number) => void;
  onUpdateQty?: (code: string, newQty: number) => void;
  onRemoveFromCart?: (code: string) => void;
  onOpenImageModal: (product: Product) => void;
  onNotify?: (text: string, subtext?: string) => void;
  onExcludeFromFilter?: (code: string) => void;
}

export const ProductCard = React.memo<ProductCardProps>(
  ({
    product,
    inCartQty,
    isLowestUnitPrice = false,
    isOutOfStock = false,
    isPurchasedByCustomer = false,
    gridColumns = 2,
    onAddToCart,
    onUpdateQty,
    onRemoveFromCart,
    onOpenImageModal,
    onNotify,
    onExcludeFromFilter,
  }) => {
    // Editable string state so users can delete the number completely while typing
    const [quantityStr, setQuantityStr] = useState<string>('1');
    const [cartQtyStr, setCartQtyStr] = useState<string>(String(inCartQty || 1));
    const [copiedCode, setCopiedCode] = useState(false);
    const [isCopyingImage, setIsCopyingImage] = useState(false);
    const [copiedImage, setCopiedImage] = useState(false);
    const [imgError, setImgError] = useState(false);

    useEffect(() => {
      if (inCartQty > 0) {
        setCartQtyStr(String(inCartQty));
      }
    }, [inCartQty]);

  const handleCopyCode = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(product.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyContainerImage = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isCopyingImage) return;

    setIsCopyingImage(true);
    try {
      const result = await copyProductCardAsImage(product, isLowestUnitPrice);
      setCopiedImage(true);
      setTimeout(() => setCopiedImage(false), 3000);
      if (onNotify) {
        onNotify(result.message, `CÓD: ${product.code} • ${product.description}`);
      }
    } catch (err) {
      console.error('Falha ao copiar imagem do container:', err);
      if (onNotify) {
        onNotify('Não foi possível copiar a imagem.', 'Tente salvar ou abrir a imagem.');
      }
    } finally {
      setIsCopyingImage(false);
    }
  };

  const handleDownloadImage = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await downloadProductCardAsImage(product, isLowestUnitPrice);
      if (onNotify) {
        onNotify('Download da imagem iniciado!', `produto-${product.code}.png`);
      }
    } catch (err) {
      console.error('Falha ao baixar imagem do container:', err);
    }
  };

  // Stepper for initial quantity before adding
  const handleStepQty = (delta: number) => {
    const current = parseInt(quantityStr, 10) || 1;
    const next = Math.min(9999, Math.max(1, current + delta));
    setQuantityStr(String(next));
  };

  // Editable input for initial quantity - allows deleting pre-existing number
  const handleQtyInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      setQuantityStr('');
      return;
    }
    const clean = raw.replace(/\D/g, '');
    if (clean === '') {
      setQuantityStr('');
      return;
    }
    const num = parseInt(clean, 10);
    if (num <= 9999) {
      setQuantityStr(String(num));
    }
  };

  const handleQtyInputBlur = () => {
    const parsed = parseInt(quantityStr, 10);
    if (isNaN(parsed) || parsed < 1) {
      setQuantityStr('1');
    } else {
      setQuantityStr(String(Math.min(9999, Math.max(1, parsed))));
    }
  };

  // Editable input for in-cart quantity - allows deleting pre-existing number
  const handleCartQtyInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      setCartQtyStr('');
      return;
    }
    const clean = raw.replace(/\D/g, '');
    if (clean === '') {
      setCartQtyStr('');
      return;
    }
    const num = parseInt(clean, 10);
    if (num <= 9999) {
      setCartQtyStr(String(num));
      if (num > 0 && onUpdateQty) {
        onUpdateQty(product.code, num);
      }
    }
  };

  const handleCartQtyInputBlur = () => {
    const parsed = parseInt(cartQtyStr, 10);
    if (isNaN(parsed) || parsed < 1) {
      const fallback = inCartQty >= 1 ? inCartQty : 1;
      setCartQtyStr(String(fallback));
      if (onUpdateQty) {
        onUpdateQty(product.code, fallback);
      }
    } else {
      const valid = Math.min(9999, parsed);
      setCartQtyStr(String(valid));
      if (onUpdateQty) {
        onUpdateQty(product.code, valid);
      }
    }
  };

  const handleAdd = () => {
    const parsed = parseInt(quantityStr, 10);
    const qtyToAdd = !isNaN(parsed) && parsed > 0 ? parsed : 1;
    onAddToCart(product, qtyToAdd);
    setQuantityStr('1');
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onRemoveFromCart) {
      onRemoveFromCart(product.code);
    }
  };

  const isSelected = inCartQty > 0;
  const statusBadges = getStatusBadges(product.status);
  const isMaisVendido =
    statusBadges.some((b) => b.id === 'mais_vendido') ||
    Boolean(product.statuses && product.statuses.some((s) => /mais\s*vendid/i.test(s)));
  const currentInitialQty = parseInt(quantityStr, 10) || 1;

  const isPromoted = Boolean(
    (product.status && (/promo/i.test(product.status) || /oferta/i.test(product.status))) ||
    (product.statuses && product.statuses.some((s) => /promo/i.test(s) || /oferta/i.test(s))) ||
    (product.originalPrice && product.originalPrice > 0)
  );
  const hasDePrice = Boolean(product.originalPrice && product.originalPrice > 0);
  const isCompact3 = gridColumns === 3;
  const isCompact4 = gridColumns === 4;
  const isCompact = isCompact3 || isCompact4;

  return (
    <div
      id={`product-card-${product.code}`}
      className={`bg-white dark:bg-slate-900 rounded-2xl flex flex-col h-full group transition-all duration-300 overflow-hidden relative ${
        isPurchasedByCustomer
          ? isSelected
            ? 'border-2 border-cyan-400 dark:border-cyan-300 ring-4 ring-cyan-400/60 dark:ring-cyan-500/50 shadow-2xl shadow-cyan-500/40 dark:shadow-cyan-500/35'
            : 'border-2 border-cyan-400 dark:border-cyan-300 ring-4 ring-cyan-400/50 dark:ring-cyan-500/40 shadow-xl shadow-cyan-500/35 dark:shadow-cyan-500/30 hover:shadow-2xl hover:shadow-cyan-500/50'
          : isMaisVendido
          ? 'animate-fluorescent-yellow-border'
          : isSelected
          ? 'border-2 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/25 dark:ring-emerald-400/25 shadow-lg shadow-emerald-500/15 dark:shadow-emerald-950/50'
          : 'border-[1.5px] border-blue-300/90 dark:border-blue-600/70 shadow-md shadow-blue-500/10 dark:shadow-blue-950/40 hover:border-blue-500 dark:hover:border-blue-400 hover:shadow-xl hover:shadow-blue-500/20'
      }`}
    >
      {/* Product Image Area */}
      <div
        id={`product-image-container-${product.code}`}
        className={`w-full bg-slate-50 dark:bg-slate-850 rounded-t-2xl flex items-center justify-center border-b border-slate-100 dark:border-slate-800 overflow-hidden relative cursor-pointer group/img select-none ${
          isCompact4
            ? 'aspect-[4/3] max-h-36 sm:max-h-40 p-2 sm:p-3'
            : isCompact3
            ? 'aspect-[4/3] max-h-48 sm:max-h-52 p-3 sm:p-4'
            : 'h-60 sm:h-64 p-6'
        }`}
        onClick={() => onOpenImageModal(product)}
        title="Clique para ampliar a imagem do produto"
      >
        {/* Selo Neon: Histórico de Compras do Cliente */}
        {isPurchasedByCustomer && (
          <div
            id={`badge-purchased-by-customer-${product.code}`}
            className={`absolute z-10 flex items-center gap-1 rounded-xl bg-cyan-500 text-white font-black shadow-lg shadow-cyan-500/50 border border-cyan-300/90 tracking-wide select-none backdrop-blur-xs ${
              isCompact
                ? 'top-2 left-2 px-1.5 py-0.5 text-[9px] sm:text-[10px]'
                : 'top-3 left-3 px-2.5 py-1 text-[11px] gap-1.5'
            }`}
            title="Produto presente no histórico de compras do cliente selecionado"
          >
            <History className={isCompact ? 'w-3 h-3 stroke-[2.5]' : 'w-3.5 h-3.5 stroke-[2.5]'} />
            <span>Já Comprado</span>
          </div>
        )}

        {product.imageUrl && !imgError ? (
          <img
            src={product.imageUrl}
            alt={product.description}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-300 group-hover/img:scale-105"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className={`w-full h-full border-2 border-dashed border-slate-200 dark:border-slate-750 rounded-xl flex flex-col items-center justify-center text-slate-300 dark:text-slate-600 text-center ${isCompact ? 'p-2' : 'p-4'}`}>
            <Package className={isCompact4 ? 'w-8 h-8 stroke-[1.2] text-slate-300 dark:text-slate-600 mb-0.5' : isCompact3 ? 'w-10 h-10 stroke-[1.2] text-slate-300 dark:text-slate-600 mb-1' : 'w-12 h-12 stroke-[1.2] text-slate-300 dark:text-slate-600 mb-1'} />
            <span className={isCompact ? 'text-[10px] font-medium text-slate-400 dark:text-slate-500' : 'text-xs font-medium text-slate-400 dark:text-slate-500'}>Imagem não disponível</span>
          </div>
        )}

        {/* Quick Action: Copy Container for pasting (icon-only) */}
        <button
          id={`btn-copy-container-image-${product.code}`}
          type="button"
          onClick={handleCopyContainerImage}
          disabled={isCopyingImage}
          className={`absolute z-10 rounded-xl backdrop-blur-md transition-all flex items-center justify-center shadow-md cursor-pointer group/copybtn ${
            isCompact ? 'top-2 right-2 w-7 h-7 sm:w-8 sm:h-8' : 'top-3 right-3 w-9 h-9'
          } ${
            copiedImage
              ? 'bg-emerald-600 text-white shadow-emerald-500/30 ring-2 ring-emerald-400/40'
              : 'bg-white/95 dark:bg-slate-800/95 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 hover:border-blue-600 shadow-slate-900/5'
          }`}
          title="Copiar container para colar em outro local (WhatsApp, redes sociais, documentos)"
          aria-label="Copiar container para colar"
        >
          {isCopyingImage ? (
            <Loader2 className={`${isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} animate-spin text-blue-600 dark:text-blue-400`} />
          ) : copiedImage ? (
            <Check className={`${isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} stroke-[2.5]`} />
          ) : (
            <Copy className={`${isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} group-hover/copybtn:scale-110 transition-transform`} />
          )}
        </button>

        <button
          type="button"
          className={`absolute bg-white/90 dark:bg-slate-800/90 backdrop-blur-xs text-slate-600 dark:text-slate-300 rounded-lg shadow-xs opacity-0 group-hover/img:opacity-100 transition-opacity hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white cursor-pointer ${
            isCompact ? 'bottom-2 right-2 p-1.5' : 'bottom-3 right-3 p-2'
          }`}
          title="Ampliar imagem"
        >
          <ZoomIn className={isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        </button>
      </div>

      {/* Product Information Body */}
      <div className={`flex-1 flex flex-col ${isCompact4 ? 'p-2.5 sm:p-3' : isCompact3 ? 'p-3 sm:p-4' : 'p-6'}`}>
        {/* Code & Category badges */}
        <div className={`flex justify-between items-start gap-1.5 ${isCompact ? 'mb-1.5 flex-wrap' : 'mb-2 gap-2'}`}>
          <div className="flex items-center gap-1 flex-wrap">
            <span
              id={`badge-code-${product.code}`}
              className={`bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded font-mono font-bold ${
                isCompact4 ? 'px-1.5 py-0.5 text-[10px]' : isCompact3 ? 'px-1.5 py-0.5 text-[10px] sm:text-[11px]' : 'px-2 py-1 text-xs'
              }`}
            >
              CÓD: {product.code}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              title="Copiar código"
              className={`${isCompact ? 'p-0.5' : 'p-1'} text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors text-xs cursor-pointer`}
            >
              {copiedCode ? (
                <Check className={`${isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-emerald-600 dark:text-emerald-400`} />
              ) : (
                <Copy className={isCompact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
              )}
            </button>
          </div>

          <span
            className={`font-bold text-blue-600 dark:text-blue-400 uppercase bg-blue-50 dark:bg-blue-950/60 rounded tracking-wide truncate ${
              isCompact4
                ? 'text-[9px] px-1.5 py-0.5 max-w-[100px] sm:max-w-[120px]'
                : isCompact3
                ? 'text-[9px] sm:text-[10px] px-1.5 py-0.5 max-w-[125px] sm:max-w-[150px]'
                : 'text-[10px] px-2 py-1 max-w-[180px]'
            }`}
          >
            {product.category || 'GERAL'}
          </span>
        </div>

        {/* Title */}
        <h3
          id={`product-title-${product.code}`}
          className={`font-bold text-slate-900 dark:text-slate-100 leading-snug hover:text-blue-700 dark:hover:text-blue-400 transition-colors ${
            isCompact4
              ? 'text-[11px] sm:text-xs lg:text-[13px] mb-1.5'
              : isCompact3
              ? 'text-xs sm:text-sm lg:text-[15px] mb-2'
              : 'text-lg mb-2'
          }`}
        >
          {product.description}
        </h3>

        {/* Metadata Layout */}
        {isCompact ? (
          <div className={`space-y-0.5 mb-2.5 ${isCompact4 ? 'text-[10px] sm:text-[11px]' : 'text-[11px] sm:text-xs'}`}>
            <div className="truncate text-slate-500 dark:text-slate-400" title={`Embalagem: ${product.packaging}`}>
              Emb.: <span className="font-semibold text-slate-800 dark:text-slate-200">{product.packaging}</span>
            </div>
            <div className="truncate text-slate-500 dark:text-slate-400" title={`Fornecedor: ${product.supplier}`}>
              Forn.: <span className="font-semibold text-slate-800 dark:text-slate-200">{product.supplier}</span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 mb-4 text-sm">
            <div className="text-slate-500 dark:text-slate-400">Embalagem:</div>
            <div className="font-semibold text-slate-900 dark:text-slate-200 truncate">{product.packaging}</div>
            <div className="text-slate-500 dark:text-slate-400">Fornecedor:</div>
            <div className="font-semibold text-slate-900 dark:text-slate-200 truncate">{product.supplier}</div>
          </div>
        )}

        {/* Price and Add to Bag Section with Single Quantity Selector */}
        <div
          className={`mt-auto border-t border-slate-100 dark:border-slate-800 ${
            isCompact
              ? 'pt-2.5 flex flex-col gap-2'
              : 'pt-4 flex items-center justify-between gap-3'
          }`}
        >
          <div
            className={
              isCompact
                ? 'w-full flex flex-col items-center justify-center text-center'
                : 'min-w-0 flex-1 flex flex-col items-center justify-center text-center lg:pl-6 xl:pl-10'
            }
          >
            {isPromoted && hasDePrice ? (
              <div className="flex items-center justify-center gap-1.5 mb-0.5 flex-wrap">
                <span
                  className={`font-bold text-slate-400 dark:text-slate-500 line-through decoration-rose-500 leading-tight ${
                    isCompact4
                      ? 'text-[10px] decoration-1'
                      : isCompact3
                      ? 'text-[11px] sm:text-xs decoration-1.5'
                      : 'text-sm sm:text-base md:text-sm lg:text-[22px] xl:text-[26px] decoration-2'
                  }`}
                >
                  De: {product.originalPriceFormatted || formatBRL(product.originalPrice!)}
                </span>
                {product.originalPrice! > product.price && (
                  <span
                    className={`rounded font-black bg-rose-500 text-white leading-tight ${
                      isCompact
                        ? 'px-1 py-0.5 text-[9px]'
                        : 'px-2 py-0.5 text-xs lg:text-base xl:text-[20px]'
                    }`}
                  >
                    -{Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)}%
                  </span>
                )}
              </div>
            ) : (
              <p
                className={`uppercase font-bold text-slate-400 dark:text-slate-400 leading-tight ${
                  isCompact4
                    ? 'text-[9px]'
                    : isCompact3
                    ? 'text-[9.5px] sm:text-[10px]'
                    : 'text-[12px] sm:text-[14px] md:text-[12px] lg:text-[17px] xl:text-[20px]'
                }`}
              >
                {product.isMultiple ? 'Preço da embalagem' : 'Preço'}
              </p>
            )}
            <div className={`flex items-center justify-center gap-1.5 flex-wrap ${isCompact ? 'my-1' : 'gap-2 my-1.5'}`}>
              {isOutOfStock && (
                <span
                  id={`badge-out-of-stock-${product.code}`}
                  className={`font-semibold rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800/60 lowercase tracking-wide shrink-0 ${
                    isCompact ? 'text-[9px] px-1.5 py-0.5' : 'text-xs lg:text-sm xl:text-base px-2 py-0.5'
                  }`}
                  title="Produto classificado como sem estoque"
                >
                  indisponível
                </span>
              )}
              <p
                id={`price-display-${product.code}`}
                className={`font-black tracking-tight leading-none whitespace-nowrap ${
                  isCompact4
                    ? 'text-base sm:text-lg'
                    : isCompact3
                    ? 'text-lg sm:text-xl lg:text-2xl'
                    : 'text-[30px] sm:text-[36px] md:text-[28px] lg:text-[40px] xl:text-[48px]'
                } ${
                  isPromoted && hasDePrice
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {isPromoted && hasDePrice && (
                  <span
                    className={`font-black uppercase tracking-tight mr-1 text-rose-500 dark:text-rose-400 ${
                      isCompact
                        ? 'text-[10px]'
                        : 'text-sm sm:text-base md:text-sm lg:text-[24px] xl:text-[28px]'
                    }`}
                  >
                    Por:
                  </span>
                )}
                {product.priceFormatted}
              </p>
            </div>
            {product.isMultiple && product.unitPriceFormatted && (
              <div className="mt-0.5 flex items-center justify-center gap-1 flex-wrap">
                <span
                  title="Preço unitário por item"
                  className={`inline-flex items-center justify-center text-center leading-tight font-black text-slate-950 bg-yellow-300 dark:bg-yellow-300 shadow-xs border border-yellow-400 dark:border-yellow-400/90 tracking-tight max-w-full whitespace-nowrap ${
                    isCompact4
                      ? 'text-[11px] sm:text-xs px-2 py-0.5 rounded-md'
                      : isCompact3
                      ? 'text-xs sm:text-sm px-2.5 py-0.5 rounded-lg'
                      : 'text-[18px] sm:text-[22px] md:text-[16px] lg:text-[24px] xl:text-[30px] px-3 sm:px-4 md:px-2.5 lg:px-4 xl:px-5 py-1 sm:py-1.5 md:py-1 lg:py-1.5 xl:py-2 rounded-xl'
                  }`}
                >
                  Unit: {product.unitPriceFormatted}
                </span>
              </div>
            )}
          </div>

          {/* Single Unified Quantity Controls & Discrete X Button directly below sacola */}
          <div className={`flex flex-col shrink-0 ${isCompact ? 'w-full items-stretch' : 'items-end'}`}>
            {isSelected ? (
              <div className={`flex flex-col gap-1.5 ${isCompact ? 'w-full' : 'w-[108px] sm:w-[116px]'}`}>
                {/* Stepper directly modifying in-cart quantity */}
                <div className="flex items-center w-full border border-emerald-500 dark:border-emerald-500 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/50 overflow-hidden shadow-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const current = parseInt(cartQtyStr, 10) || inCartQty;
                      if (current <= 1) {
                        if (onRemoveFromCart) onRemoveFromCart(product.code);
                      } else if (onUpdateQty) {
                        onUpdateQty(product.code, current - 1);
                      }
                    }}
                    className={`${isCompact4 ? 'w-7 h-8' : 'w-8 h-9'} shrink-0 flex items-center justify-center text-emerald-800 dark:text-emerald-200 hover:bg-emerald-200/70 dark:hover:bg-emerald-900/60 active:bg-emerald-300 transition-colors cursor-pointer`}
                    title={inCartQty <= 1 ? 'Remover da sacola' : 'Diminuir quantidade na sacola'}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    id={`input-cart-qty-${product.code}`}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="1"
                    value={cartQtyStr}
                    onChange={handleCartQtyInputChange}
                    onFocus={(e) => e.target.select()}
                    onClick={(e) => (e.currentTarget as HTMLInputElement).select()}
                    onBlur={handleCartQtyInputBlur}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className={`flex-1 min-w-0 ${isCompact4 ? 'h-8 text-xs' : 'h-9 text-sm'} text-center font-black text-emerald-800 dark:text-emerald-200 bg-transparent focus:outline-none select-all`}
                    title="Clique para editar ou apagar o número e digitar a quantidade desejada"
                    aria-label={`Quantidade na sacola do produto ${product.code}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const current = parseInt(cartQtyStr, 10) || inCartQty;
                      if (onUpdateQty) {
                        onUpdateQty(product.code, current + 1);
                      } else {
                        onAddToCart(product, 1);
                      }
                    }}
                    className={`${isCompact4 ? 'w-7 h-8' : 'w-8 h-9'} shrink-0 flex items-center justify-center text-emerald-800 dark:text-emerald-200 hover:bg-emerald-200/70 dark:hover:bg-emerald-900/60 active:bg-emerald-300 transition-colors cursor-pointer`}
                    title="Aumentar quantidade na sacola"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Remove button (text-only "Excluir") */}
                <button
                  id={`btn-remove-from-cart-${product.code}`}
                  type="button"
                  onClick={handleRemove}
                  className={`w-full ${isCompact4 ? 'h-8 text-xs' : 'h-9 text-xs sm:text-[13px]'} bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 active:scale-[0.98] text-white font-bold rounded-xl transition-all shadow-sm shadow-red-200 dark:shadow-none flex items-center justify-center cursor-pointer`}
                  title="Retirar este produto da sacola"
                  aria-label="Excluir da sacola"
                >
                  Excluir
                </button>
              </div>
            ) : (
              <div className={`flex flex-col gap-1.5 ${isCompact ? 'w-full' : 'w-[108px] sm:w-[116px]'}`}>
                {/* Stepper for initial quantity before adding */}
                <div className="flex items-center w-full border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 focus-within:border-blue-500 rounded-xl bg-slate-50 dark:bg-slate-800 overflow-hidden transition-all shadow-2xs">
                  <button
                    type="button"
                    onClick={() => handleStepQty(-1)}
                    disabled={currentInitialQty <= 1}
                    className={`${isCompact4 ? 'w-7 h-8' : 'w-8 h-9'} shrink-0 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:bg-slate-300 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer`}
                    title="Diminuir quantidade"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    id={`input-qty-${product.code}`}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="1"
                    value={quantityStr}
                    onChange={handleQtyInputChange}
                    onFocus={(e) => e.target.select()}
                    onClick={(e) => (e.currentTarget as HTMLInputElement).select()}
                    onBlur={handleQtyInputBlur}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleAdd();
                      }
                    }}
                    className={`flex-1 min-w-0 ${isCompact4 ? 'h-8 text-xs' : 'h-9 text-sm'} text-center font-bold text-slate-900 dark:text-white bg-transparent focus:outline-none select-all`}
                    title="Clique para editar ou apagar o número e digitar a quantidade desejada"
                    aria-label={`Quantidade a adicionar do produto ${product.code}`}
                  />
                  <button
                    type="button"
                    onClick={() => handleStepQty(1)}
                    className={`${isCompact4 ? 'w-7 h-8' : 'w-8 h-9'} shrink-0 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:bg-slate-300 transition-colors cursor-pointer`}
                    title="Aumentar quantidade"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Add button (text-only "Adicionar") */}
                <button
                  id={`btn-add-to-cart-${product.code}`}
                  type="button"
                  onClick={handleAdd}
                  className={`w-full ${isCompact4 ? 'h-8 text-xs' : 'h-9 text-xs sm:text-[13px]'} bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 active:scale-[0.98] text-white font-bold rounded-xl transition-all shadow-sm shadow-blue-200 dark:shadow-none flex items-center justify-center cursor-pointer`}
                  title={`Adicionar ${currentInitialQty} à sacola`}
                  aria-label={`Adicionar ${currentInitialQty} à sacola`}
                >
                  Adicionar
                </button>
              </div>
            )}

            {/* Canto inferior direito: Símbolo $ (menor preço unitário), estrela amarela de favoritos e selos de status posicionados lado a lado ao lado do botão ✕ de excluir container */}
            {(isLowestUnitPrice || statusBadges.length > 0 || product.isFavorite || onExcludeFromFilter) && (
              <div className="mt-1.5 self-end flex items-center gap-1.5">
                {/* Estrela amarela discreta para produto favorito */}
                {product.isFavorite && (
                  <span
                    id={`badge-favorite-${product.code}`}
                    data-badge-id="favorite"
                    className="w-6 h-6 flex items-center justify-center rounded-md select-none bg-amber-50 dark:bg-amber-950/50 text-amber-500 border border-amber-300/80 dark:border-amber-700/60 shadow-2xs hover:scale-105 transition-all cursor-default"
                    title="Favorito"
                    aria-label="Produto Favorito"
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-400 stroke-amber-500" />
                  </span>
                )}

                {/* Ícone Check na cor vermelho para menor preço unitário */}
                {isLowestUnitPrice && (
                  <span
                    id={`badge-lowest-unit-${product.code}`}
                    data-badge-id="lowest_unit_price"
                    className="w-6 h-6 flex items-center justify-center rounded-md select-none bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800 shadow-xs hover:scale-105 transition-all cursor-default"
                    title="Menor preço unitário"
                    aria-label="Menor preço unitário"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3.5] text-red-600 dark:text-red-400" />
                  </span>
                )}

                {statusBadges.map((badge) => (
                  <button
                    key={badge.id}
                    id={`badge-status-${badge.id}-${product.code}`}
                    data-badge-id={badge.id}
                    data-testid={`badge-status-${badge.id}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenImageModal(product);
                    }}
                    className={`w-6 h-6 flex items-center justify-center rounded-md select-none cursor-pointer hover:scale-105 active:scale-95 transition-all ${badge.cardClass}`}
                    title={badge.title}
                    aria-label={badge.title}
                  >
                    {badge.icon === 'plus' && <Plus className={badge.cardIconClass} />}
                    {badge.icon === 'megaphone' && <Megaphone className={badge.cardIconClass} />}
                    {badge.icon === 'percent' && <Percent className={badge.cardIconClass} />}
                    {badge.icon === 'dollar-sign' && <DollarSign className={badge.cardIconClass} />}
                    {badge.icon === 'star' && <Star className={badge.cardIconClass} />}
                  </button>
                ))}

                {onExcludeFromFilter && (
                  <button
                    id={`btn-exclude-filter-${product.code}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExcludeFromFilter(product.code);
                    }}
                    className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all cursor-pointer group/excludebtn active:scale-90"
                    title="Excluir este item do filtro atual"
                    aria-label={`Excluir produto ${product.code} do filtro atual`}
                  >
                    <X className="w-3.5 h-3.5 stroke-[2.2] group-hover/excludebtn:scale-115 transition-transform" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

ProductCard.displayName = 'ProductCard';
