import React, { useState, useMemo } from 'react';
import { X, Sparkles, ClipboardList } from 'lucide-react';
import { Product } from '../types';

interface PasteCodesCatalogModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onGenerateCatalog: (matchedProducts: Product[], replaceExisting: boolean) => void;
}

export const PasteCodesCatalogModal: React.FC<PasteCodesCatalogModalProps> = ({
  isOpen,
  onClose,
  products,
  onGenerateCatalog,
}) => {
  const [pastedText, setPastedText] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(true);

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
  const parsedCodes = useMemo(() => {
    if (!pastedText.trim()) return [];
    const tokens = pastedText
      .split(/[\r\n,;\t\s]+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    return Array.from(new Set(tokens));
  }, [pastedText]);

  // Matched products from catalog
  const matchedProducts = useMemo(() => {
    if (parsedCodes.length === 0) return [];
    const found: Product[] = [];
    const seen = new Set<string>();

    for (const token of parsedCodes) {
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
  }, [parsedCodes, productCodeMap]);

  if (!isOpen) return null;

  const handleGenerate = () => {
    if (matchedProducts.length === 0) return;
    onGenerateCatalog(matchedProducts, replaceExisting);
    setPastedText('');
    onClose();
  };

  const notFoundCount = parsedCodes.length - matchedProducts.length;

  return (
    <div
      id="modal-paste-codes-backdrop"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        id="modal-paste-codes-container"
        className="relative w-full max-w-lg bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-800 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shadow-md shadow-rose-600/30">
              <ClipboardList className="w-4 h-4" />
            </div>
            <h2 className="text-base font-black text-white">
              Colar Códigos
            </h2>
          </div>
          <button
            type="button"
            id="btn-close-paste-codes-modal"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
            title="Fechar"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-3">
          <textarea
            id="textarea-paste-product-codes"
            rows={7}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Cole os códigos dos produtos aqui (linhas, vírgulas ou espaços)..."
            className="w-full text-xs font-mono p-3 bg-slate-800/80 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500 text-white placeholder:text-slate-400 resize-none transition-all"
            autoFocus
          />

          <div className="flex items-center justify-between text-xs flex-wrap gap-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-slate-300 select-none">
              <input
                id="checkbox-replace-catalog"
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="w-4 h-4 text-rose-600 rounded border-slate-600 bg-slate-800 focus:ring-rose-500 cursor-pointer accent-rose-600"
              />
              <span className="font-medium">Substituir catálogo atual</span>
            </label>

            {parsedCodes.length > 0 && (
              <span className="font-bold text-rose-400 text-xs">
                {matchedProducts.length} de {parsedCodes.length} encontrados
                {notFoundCount > 0 && ` (${notFoundCount} não encontrados)`}
              </span>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-800/50 border-t border-slate-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            id="btn-cancel-paste-codes"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            id="btn-submit-generate-catalog"
            onClick={handleGenerate}
            disabled={matchedProducts.length === 0}
            className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-rose-600/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 active:scale-95"
          >
            <Sparkles className="w-4 h-4" />
            <span>Gerar Catálogo</span>
          </button>
        </div>
      </div>
    </div>
  );
};
