import React, { useState } from 'react';
import { X, ExternalLink, Package, Tag, Building2, Barcode, Download, Check, Loader2, Copy, DollarSign, AlertCircle, CheckCircle2, Megaphone, Plus, Percent, Star } from 'lucide-react';
import { Product } from '../types';
import { formatBRL } from '../utils/parser';
import { copyProductCardAsImage, downloadProductCardAsImage } from '../utils/cardImageGenerator';
import { getStatusBadges } from '../utils/statusBadgeHelper';

interface ProductImageModalProps {
  product: Product | null;
  isLowestUnitPrice?: boolean;
  isOutOfStock?: boolean;
  isTop15SearchResult?: boolean;
  onToggleOutOfStock?: (code: string) => void;
  onClose: () => void;
  onNotify?: (text: string, subtext?: string) => void;
}

export const ProductImageModal: React.FC<ProductImageModalProps> = ({
  product,
  isLowestUnitPrice = false,
  isOutOfStock = false,
  isTop15SearchResult = false,
  onToggleOutOfStock,
  onClose,
  onNotify,
}) => {
  const [isCopying, setIsCopying] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!product) return null;

  const isPromoted = Boolean(
    (product.status && (/promo/i.test(product.status) || /oferta/i.test(product.status))) ||
    (product.statuses && product.statuses.some((s) => /promo/i.test(s) || /oferta/i.test(s))) ||
    (product.originalPrice && product.originalPrice > 0)
  );
  const hasDePrice = Boolean(product.originalPrice && product.originalPrice > 0);

  const handleCopyContainerImage = async () => {
    if (isCopying) return;
    setIsCopying(true);
    try {
      const result = await copyProductCardAsImage(product, isLowestUnitPrice, isTop15SearchResult);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
      if (onNotify) {
        onNotify(result.message, `CÓD: ${product.code} • ${product.description}`);
      }
    } catch (err) {
      console.error('Falha ao copiar imagem do container:', err);
      if (onNotify) {
        onNotify('Não foi possível copiar a imagem.', 'Tente baixar a imagem.');
      }
    } finally {
      setIsCopying(false);
    }
  };

  const handleDownload = async () => {
    try {
      await downloadProductCardAsImage(product, isLowestUnitPrice, isTop15SearchResult);
      if (onNotify) {
        onNotify('Download da imagem iniciado!', `produto-${product.code}.png`);
      }
    } catch (err) {
      console.error('Falha ao baixar imagem do container:', err);
    }
  };

  const statusBadges = getStatusBadges(product.status);
  const hasStatus = statusBadges.length > 0;

  return (
    <div
      id="product-image-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        id="product-image-modal-content"
        className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-850">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider bg-slate-800 dark:bg-slate-700 text-white">
                CÓDIGO: {product.code}
              </span>
              {isOutOfStock ? (
                <span
                  id="badge-modal-header-out-of-stock"
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300 dark:border-rose-800"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                  Sem Estoque
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Em Estoque
                </span>
              )}
            </div>
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 mt-1 line-clamp-1">
              {product.description}
            </h3>
          </div>
          <button
            id="btn-close-image-modal"
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
            title="Fechar visualização"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6 flex flex-col items-center justify-center bg-white dark:bg-slate-900">
          <div className="w-full max-h-[50vh] flex items-center justify-center p-4 bg-slate-50/50 dark:bg-slate-850 rounded-xl border border-slate-100 dark:border-slate-800 relative">
            <img
              src={product.imageUrl}
              alt={product.description}
              className="max-h-[46vh] max-w-full object-contain drop-shadow-sm"
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={(e) => {
                const target = e.currentTarget;
                target.onerror = null;
                target.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 24 24" fill="none" stroke="%2394a3b8" stroke-width="1.5"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>';
              }}
            />
          </div>

          {/* Status exibido exclusivamente no centro ao abrir o container */}
          {(hasStatus || isLowestUnitPrice || product.isFavorite) && (
            <div
              id="box-modal-center-status"
              className="w-full mt-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/90 border-2 border-slate-200 dark:border-slate-750 flex items-center gap-3.5 shadow-xs"
            >
              <div className="flex items-center gap-1.5 shrink-0">
                {/* Estrela amarela discreta para produto favorito */}
                {product.isFavorite && (
                  <span
                    id="modal-badge-favorite"
                    title="Favorito"
                    aria-label="Produto Favorito"
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-amber-50 dark:bg-amber-950/50 text-amber-500 border border-amber-300/80 dark:border-amber-700/60 shadow-xs font-bold"
                  >
                    <Star className="w-4 h-4 fill-amber-400 stroke-amber-500" />
                  </span>
                )}

                {isLowestUnitPrice && (
                  <span
                    id="modal-badge-lowest-unit"
                    title="Menor Preço Unitário"
                    aria-label="Menor Preço Unitário"
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800 shadow-xs font-bold"
                  >
                    <Check className="w-4 h-4 stroke-[3.5] text-red-600 dark:text-red-400" />
                  </span>
                )}
                {statusBadges.map((badge) => (
                  <span
                    key={badge.id}
                    id={`modal-badge-status-${badge.id}`}
                    data-badge-id={badge.id}
                    data-testid={`modal-badge-status-${badge.id}`}
                    title={badge.title}
                    aria-label={badge.title}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${badge.modalClass}`}
                  >
                    {badge.icon === 'plus' && <Plus className={badge.modalIconClass} />}
                    {badge.icon === 'megaphone' && <Megaphone className={badge.modalIconClass} />}
                    {badge.icon === 'percent' && <Percent className={badge.modalIconClass} />}
                    {badge.icon === 'dollar-sign' && <DollarSign className={badge.modalIconClass} />}
                    {badge.icon === 'star' && <Star className={badge.modalIconClass} />}
                  </span>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 block mb-0.5">
                  {hasStatus || product.isFavorite ? 'Status' : 'Classificação'}
                </span>
                <p className="text-sm font-extrabold text-slate-950 dark:text-white break-words leading-snug">
                  {[
                    product.isFavorite ? 'Favorito' : null,
                    hasStatus ? product.status : null,
                    isLowestUnitPrice ? 'Menor Preço Unitário' : null,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full mt-5 text-xs text-slate-600 dark:text-slate-300">
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-750">
              <span className="flex items-center gap-1 text-slate-400 dark:text-slate-400 font-medium mb-0.5">
                <Package className="w-3.5 h-3.5" /> Embalagem
              </span>
              <strong className="text-slate-800 dark:text-slate-100 text-sm">{product.packaging}</strong>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-750">
              <span className="flex items-center gap-1 text-slate-400 dark:text-slate-400 font-medium mb-0.5">
                <Building2 className="w-3.5 h-3.5" /> Fornecedor
              </span>
              <strong className="text-slate-800 dark:text-slate-100 text-sm truncate block">{product.supplier}</strong>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-750">
              <span className="flex items-center gap-1 text-slate-400 dark:text-slate-400 font-medium mb-0.5">
                <Tag className="w-3.5 h-3.5" /> Categoria
              </span>
              <strong className="text-slate-800 dark:text-slate-100 text-sm truncate block">{product.category}</strong>
            </div>

            <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-750">
              <span className="flex items-center gap-1 text-slate-400 dark:text-slate-400 font-medium mb-0.5">
                <Barcode className="w-3.5 h-3.5" /> Cód. de Barras
              </span>
              <strong className="text-slate-800 dark:text-slate-100 text-sm font-mono truncate block">
                {product.barcode || 'Não cadastrado'}
              </strong>
            </div>
          </div>

          {/* Opção de Classificar Produto como Sem Estoque */}
          <div className="w-full mt-5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-750 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                  isOutOfStock
                    ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
                    : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                }`}
              >
                {isOutOfStock ? (
                  <AlertCircle className="w-5 h-5 stroke-[2.2]" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 stroke-[2.2]" />
                )}
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Disponibilidade de Estoque
                </span>
                <p className={`text-xs sm:text-sm font-bold ${isOutOfStock ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300'}`}>
                  {isOutOfStock ? 'Classificado como Sem Estoque (Indisponível)' : 'Classificado como Em Estoque (Disponível)'}
                </p>
              </div>
            </div>

            <button
              id="btn-classify-stock-status"
              type="button"
              onClick={() => {
                if (onToggleOutOfStock) {
                  onToggleOutOfStock(product.code);
                }
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95 shrink-0 ${
                isOutOfStock
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
              }`}
              title={
                isOutOfStock
                  ? 'Clique para reclassificar o produto como Em Estoque'
                  : 'Clique para classificar este produto como Sem Estoque'
              }
            >
              {isOutOfStock ? (
                <>
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>Marcar como Em Estoque</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4" />
                  <span>Classificar como Sem Estoque</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800">
          <div>
            {product.isMultiple ? (
              <div>
                {isPromoted && hasDePrice ? (
                  <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                    <span className="text-xs sm:text-sm font-bold text-slate-400 dark:text-slate-500 line-through decoration-rose-500 decoration-1.5">
                      De: {product.originalPriceFormatted || formatBRL(product.originalPrice!)}
                    </span>
                    {product.originalPrice! > product.price && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-500 text-white leading-tight">
                        -{Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)}%
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Preço da embalagem:</p>
                )}
                <div className="flex flex-col items-start mt-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    {isOutOfStock && (
                      <span
                        id="badge-modal-out-of-stock"
                        className="text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800/60 lowercase tracking-wide shrink-0"
                        title="Produto indisponível / sem estoque"
                      >
                        indisponível
                      </span>
                    )}
                    <span className={
                      isPromoted && hasDePrice
                        ? "text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-400 leading-tight"
                        : isTop15SearchResult
                        ? "text-xl sm:text-2xl font-extrabold text-blue-700 dark:text-blue-400 leading-tight"
                        : "text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight"
                    }>
                      {isPromoted && hasDePrice && (
                        <span className="text-xs sm:text-sm font-black uppercase tracking-tight mr-1 text-rose-500 dark:text-rose-400">
                          Por:
                        </span>
                      )}
                      {product.priceFormatted}
                    </span>
                  </div>
                  {product.unitPriceFormatted && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className={
                        isTop15SearchResult
                          ? "text-sm sm:text-base font-black text-white bg-blue-600 dark:bg-blue-500 px-2.5 py-1 rounded-md shadow-xs border border-blue-700 dark:border-blue-400 tracking-tight inline-flex items-center gap-1"
                          : "text-sm sm:text-base font-black text-slate-950 bg-yellow-300 dark:bg-yellow-300 px-2.5 py-1 rounded-md shadow-xs border border-yellow-400 dark:border-yellow-400/90 tracking-tight inline-flex items-center gap-1"
                      }>
                        Unit: {product.unitPriceFormatted}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div>
                {isPromoted && hasDePrice ? (
                  <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                    <span className="text-xs sm:text-sm font-bold text-slate-400 dark:text-slate-500 line-through decoration-rose-500 decoration-1.5">
                      De: {product.originalPriceFormatted || formatBRL(product.originalPrice!)}
                    </span>
                    {product.originalPrice! > product.price && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-500 text-white leading-tight">
                        -{Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)}%
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Preço:</p>
                )}
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  {isOutOfStock && (
                    <span
                      id="badge-modal-out-of-stock"
                      className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800/60 lowercase tracking-wide shrink-0"
                      title="Produto indisponível / sem estoque"
                    >
                      indisponível
                    </span>
                  )}
                  <span className={
                    isPromoted && hasDePrice
                      ? "text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-400 leading-tight"
                      : isTop15SearchResult
                      ? "text-xl sm:text-2xl font-black text-white bg-blue-600 dark:bg-blue-500 px-2.5 py-1 rounded-md border border-blue-700 dark:border-blue-400 shadow-xs leading-tight inline-block"
                      : "text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight"
                  }>
                    {isPromoted && hasDePrice && (
                      <span className="text-xs sm:text-sm font-black uppercase tracking-tight mr-1 text-rose-500 dark:text-rose-400">
                        Por:
                      </span>
                    )}
                    {product.priceFormatted}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="btn-modal-copy-container-image"
              type="button"
              onClick={handleCopyContainerImage}
              disabled={isCopying}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all shadow-xs cursor-pointer ${
                copied
                  ? 'bg-emerald-600 text-white shadow-emerald-500/20'
                  : 'text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 hover:border-blue-600'
              }`}
              title="Copiar container para colar em outro local (WhatsApp, etc.)"
            >
              {isCopying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Copiando...</span>
                </>
              ) : copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />
                  <span>Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar container</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              title="Baixar imagem do container completo"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-750 transition-colors shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Baixar Imagem</span>
            </button>

            <a
              href={product.imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-750 hover:text-slate-900 dark:hover:text-white transition-colors shadow-xs"
              title="Abrir arquivo de imagem direto do fornecedor"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Original</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
