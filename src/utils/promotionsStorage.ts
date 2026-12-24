import { PromotionItem, PromotionCatalogConfig } from '../types';

const PROMOTIONS_ITEMS_KEY = 'catalogo_reval_promotions_items_v1';
const PROMOTIONS_CONFIG_KEY = 'catalogo_reval_promotions_config_v1';

export const DEFAULT_PROMOTION_CONFIG: PromotionCatalogConfig = {
  title: 'SUPER PROMOÇÕES REVAL',
  subtitle: 'Ofertas Imperdíveis de Papelaria & Escritório',
  validityDate: 'Ofertas válidas por tempo limitado ou enquanto durarem os estoques',
  companyName: '',
  contactInfo: 'Agende visita com seu representante ou faça seu pedido pelo WhatsApp',
  themeColorHex: '#ef4444', // Vermelho Promoção
  accentColorHex: '#b91c1c',
  columns: 3,
  showOriginalPrice: true,
  showPackaging: true,
  showCategory: true,
  showCode: true,
  showDoodles: true,
};

export function loadPromotions(): PromotionItem[] {
  try {
    const raw = localStorage.getItem(PROMOTIONS_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    return [];
  } catch (err) {
    console.warn('Erro ao carregar itens de promoção:', err);
    return [];
  }
}

export function savePromotions(items: PromotionItem[]): void {
  try {
    localStorage.setItem(PROMOTIONS_ITEMS_KEY, JSON.stringify(items));
  } catch (err) {
    console.error('Erro ao salvar itens de promoção:', err);
  }
}

export function loadPromotionConfig(): PromotionCatalogConfig {
  try {
    const raw = localStorage.getItem(PROMOTIONS_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_PROMOTION_CONFIG };
    const parsed = JSON.parse(raw);
    // Migration: update old text to requested new text
    if (
      parsed.contactInfo === 'Consulte seu representante comercial ou faça seu pedido pelo WhatsApp' ||
      parsed.companyName === 'Reval Atacado de Papelaria'
    ) {
      parsed.companyName = '';
      parsed.contactInfo = 'Agende visita com seu representante ou faça seu pedido pelo WhatsApp';
      savePromotionConfig(parsed);
    }
    return { ...DEFAULT_PROMOTION_CONFIG, ...parsed };
  } catch (err) {
    console.warn('Erro ao carregar configurações de promoção:', err);
    return { ...DEFAULT_PROMOTION_CONFIG };
  }
}

export function savePromotionConfig(config: PromotionCatalogConfig): void {
  try {
    localStorage.setItem(PROMOTIONS_CONFIG_KEY, JSON.stringify(config));
  } catch (err) {
    console.error('Erro ao salvar configurações de promoção:', err);
  }
}
