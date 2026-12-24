import { normalizeText } from './parser';

export type StatusBadgeType = 'mais_vendido' | 'campanha_vendas' | 'melhor_preco' | 'promocao' | 'favorito' | 'status_geral';

export interface StatusBadgeItem {
  id: StatusBadgeType;
  icon: 'plus' | 'megaphone' | 'percent' | 'dollar-sign' | 'star';
  title: string;
  // Card styles (small size for ProductCard)
  cardClass: string;
  cardIconClass: string;
  // Modal styles (larger size for ProductImageModal)
  modalClass: string;
  modalIconClass: string;
}

/**
 * Returns the status badges based on keywords present in the product's status cell:
 * - "mais vendido": '+' icon in yellow
 * - "campanha de vendas": megaphone icon in green
 * - "melhor preço": '%' icon in orange
 * - "promoção" / "oferta": '$' cifrão icon in yellow
 * - "favorito" / "favoritos": '★' star icon in yellow/amber
 * - If multiple keywords are present, returns all matching badges to be placed side-by-side.
 * - If status is filled with other text, provides a fallback megaphone badge.
 */
export function getStatusBadges(status?: string): StatusBadgeItem[] {
  if (!status || !status.trim()) {
    return [];
  }

  const trimmed = status.trim();
  // Ignore spreadsheet formula errors like #N/A or #REF!
  if (trimmed.startsWith('#') || /^#n\/?a/i.test(trimmed)) {
    return [];
  }

  const norm = normalizeText(trimmed);
  const badges: StatusBadgeItem[] = [];

  const hasMaisVendido =
    norm.includes('mais vendido') ||
    norm.includes('mais vendid') ||
    norm.includes('maisvendido');

  const hasCampanhaVendas =
    norm.includes('campanha de vendas') ||
    norm.includes('campanha de venda') ||
    norm.includes('campanha');

  const hasMelhorPreco =
    norm.includes('melhor preco') ||
    norm.includes('melhor pre\u00E7o') ||
    norm.includes('melhores precos') ||
    norm.includes('melhores pre\u00E7os') ||
    norm.includes('menor preco') ||
    norm.includes('menor pre\u00E7o') ||
    norm.includes('melhorpreco') ||
    (norm.includes('melhor') && norm.includes('preco')) ||
    (norm.includes('melhor') && norm.includes('pre\u00E7o'));

  const hasPromocao =
    norm.includes('promocao') ||
    norm.includes('promoc') ||
    norm.includes('oferta');

  const hasFavorito =
    norm.includes('favorito') ||
    norm.includes('favoritos');

  if (hasMaisVendido) {
    badges.push({
      id: 'mais_vendido',
      icon: 'plus',
      title: 'Mais Vendido',
      cardClass: 'bg-yellow-400 text-slate-950 ring-1 ring-yellow-500/70 shadow-xs hover:bg-yellow-300 font-bold',
      cardIconClass: 'w-3.5 h-3.5 stroke-[3.5]',
      modalClass: 'bg-yellow-400 text-slate-950 border border-yellow-500/80 shadow-xs font-bold',
      modalIconClass: 'w-4 h-4 stroke-[3.5]',
    });
  }

  if (hasCampanhaVendas) {
    badges.push({
      id: 'campanha_vendas',
      icon: 'megaphone',
      title: 'Campanha de Vendas',
      cardClass: 'bg-emerald-500 text-white ring-1 ring-emerald-600/70 shadow-xs hover:bg-emerald-400',
      cardIconClass: 'w-3.5 h-3.5 stroke-[2.4] fill-white/20',
      modalClass: 'bg-emerald-500 text-white border border-emerald-600 shadow-xs',
      modalIconClass: 'w-4 h-4 stroke-[2.4] fill-white/20',
    });
  }

  if (hasMelhorPreco) {
    badges.push({
      id: 'melhor_preco',
      icon: 'percent',
      title: 'Melhor Preço',
      cardClass: 'bg-orange-500 text-white ring-1 ring-orange-600/70 shadow-xs hover:bg-orange-400',
      cardIconClass: 'w-3.5 h-3.5 stroke-[2.8]',
      modalClass: 'bg-orange-500 text-white border border-orange-600 shadow-xs',
      modalIconClass: 'w-4 h-4 stroke-[2.8]',
    });
  }

  if (hasPromocao) {
    badges.push({
      id: 'promocao',
      icon: 'dollar-sign',
      title: 'Promoção',
      cardClass: 'bg-yellow-400 text-slate-950 ring-1 ring-yellow-500/70 shadow-xs font-bold',
      cardIconClass: 'w-3.5 h-3.5 stroke-[3]',
      modalClass: 'bg-yellow-400 text-slate-950 border border-yellow-500/80 shadow-xs font-bold',
      modalIconClass: 'w-4 h-4 stroke-[3]',
    });
  }

  if (hasFavorito) {
    badges.push({
      id: 'favorito',
      icon: 'star',
      title: 'Favoritos',
      cardClass: 'bg-amber-400 text-slate-950 ring-1 ring-amber-500/70 shadow-xs font-bold',
      cardIconClass: 'w-3.5 h-3.5 stroke-[2.2] fill-amber-300',
      modalClass: 'bg-amber-400 text-slate-950 border border-amber-500/80 shadow-xs font-bold',
      modalIconClass: 'w-4 h-4 stroke-[2.2] fill-amber-300',
    });
  }

  // If status is present but didn't match any of the specific keywords, provide fallback fluorescent yellow megaphone
  if (badges.length === 0) {
    badges.push({
      id: 'status_geral',
      icon: 'megaphone',
      title: 'Status do Produto',
      cardClass: 'bg-[#CCFF00] text-slate-950 ring-1 ring-black/15 shadow-xs hover:brightness-105',
      cardIconClass: 'w-3.5 h-3.5 stroke-[2.2] fill-slate-950/20',
      modalClass: 'bg-[#CCFF00] text-slate-950 border border-yellow-400/80 shadow-xs',
      modalIconClass: 'w-4 h-4 stroke-[2.2] fill-slate-950/20',
    });
  }

  return badges;
}

/**
 * Formats a single status token into a clean canonical Title.
 */
export function formatStatusTitle(part: string): string {
  const trimmed = part.trim();
  const norm = normalizeText(trimmed);
  if (norm.includes('favorito')) return 'Favoritos';
  if (norm.includes('mais vendido') || norm.includes('mais vendid')) return 'Mais Vendido';
  if (norm.includes('campanha de venda') || norm.includes('campanha')) return 'Campanha de Vendas';
  if (norm.includes('melhor preco') || norm.includes('melhor pre\u00E7o')) return 'Melhor Preço';
  if (norm.includes('promocao') || norm.includes('promoc') || norm.includes('oferta')) return 'Promoção';
  return trimmed.length > 1
    ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
    : trimmed.toUpperCase();
}

/**
 * Splits a status string into individual status items/tokens.
 * Splits by commas (,), semicolons (;), pipes (|), slashes (/), plus signs (+), and newlines,
 * while protecting date patterns like 31/10 or 31/10/26 from being split.
 */
export function splitProductStatus(status?: string | null): string[] {
  if (!status || !status.trim()) return [];
  const trimmed = status.trim();
  // Ignore spreadsheet formula errors like #N/A or #REF!
  if (trimmed.startsWith('#') || /^#n\/?a/i.test(trimmed)) return [];

  const parts = trimmed
    .split(/\s*[,;|]\s*|\s+\/\s+|(?<!\d)\/(?!\d)|\n+|\s*\+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  return parts.length > 0 ? parts : [trimmed];
}

/**
 * Extracts all unique status options and their item counts across a list of products.
 * Guarantees each individual status gets its own dedicated line in the filter dropdown.
 * Also includes "Favoritos" from the dedicated favorites column / property.
 */
export function extractStatusOptions(products: { status?: string; isFavorite?: boolean }[]): {
  statuses: string[];
  statusProductCounts: Record<string, number>;
} {
  const counts: Record<string, number> = {};
  let favoriteCount = 0;

  for (const p of products) {
    if (p.isFavorite) {
      favoriteCount++;
    }

    if (!p.status) continue;
    const parts = splitProductStatus(p.status);
    const seenForThisProduct = new Set<string>();

    for (const part of parts) {
      const formatted = formatStatusTitle(part);
      const norm = normalizeText(formatted);
      if (seenForThisProduct.has(norm)) continue;
      seenForThisProduct.add(norm);

      if (formatted === 'Favoritos') {
        continue;
      }

      counts[formatted] = (counts[formatted] || 0) + 1;
    }
  }

  if (favoriteCount > 0) {
    counts['Favoritos'] = favoriteCount;
  }

  const statuses = Object.keys(counts).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return { statuses, statusProductCounts: counts };
}

/**
 * Checks if a product matches any of the user's selected statuses.
 * Accepts either a Product object or a raw status string, and matches product.isFavorite when 'Favoritos' is selected.
 */
export function isProductMatchingStatus(
  productOrStatus: string | undefined | null | { status?: string | null; isFavorite?: boolean },
  selectedStatuses: string[],
  isFavoriteParam?: boolean
): boolean {
  if (!selectedStatuses || selectedStatuses.length === 0) return true;

  let productStatus: string | undefined | null;
  let isFavorite = isFavoriteParam;

  if (typeof productOrStatus === 'string') {
    productStatus = productOrStatus;
  } else if (productOrStatus && typeof productOrStatus === 'object') {
    productStatus = productOrStatus.status;
    if (isFavorite === undefined) {
      isFavorite = productOrStatus.isFavorite;
    }
  } else {
    productStatus = undefined;
  }

  const parts = productStatus && productStatus.trim() ? splitProductStatus(productStatus) : [];
  const normParts = parts.map((p) => normalizeText(formatStatusTitle(p)));
  const rawNormParts = parts.map((p) => normalizeText(p));
  const fullNorm = productStatus ? normalizeText(productStatus) : '';

  return selectedStatuses.some((selected) => {
    const selNorm = normalizeText(selected);
    if (selNorm.includes('favorito')) {
      return Boolean(isFavorite) || fullNorm.includes(selNorm);
    }
    if (!productStatus || !productStatus.trim()) {
      return false;
    }
    return (
      normParts.includes(selNorm) ||
      rawNormParts.includes(selNorm) ||
      normParts.some((p) => p.includes(selNorm) || selNorm.includes(p)) ||
      rawNormParts.some((p) => p.includes(selNorm) || selNorm.includes(p)) ||
      fullNorm.includes(selNorm)
    );
  });
}

