export interface Product {
  code: string;
  description: string;
  packaging: string;
  supplier: string;
  price: number;
  priceFormatted: string;
  originalPrice?: number | null;
  originalPriceFormatted?: string | null;
  barcode?: string;
  category: string;
  reference?: string;
  imageUrl: string;
  packagingUnits: number;
  isMultiple: boolean;
  unitPrice: number | null;
  unitPriceFormatted: string | null;
  searchStr?: string;
  normDesc?: string;
  status?: string;
  statuses?: string[];
  isFavorite?: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface SavedCatalogPdf {
  id: string;
  title: string;
  companyName?: string;
  contactInfo?: string;
  createdAt: string; // ISO String
  updatedAt?: string;
  items: CartItem[];
  colorThemeHex: string;
  accentColorHex: string;
  borderStyle: 'encarte' | 'frame' | 'clean';
  columns: 2 | 3 | 4;
  showPrices: boolean;
  showQuantities: boolean;
  showPackaging: boolean;
  showCategory: boolean;
  showDoodles?: boolean;
  notes?: string;
  tags?: string[];
}

export interface Client {
  id: string;
  razaoSocial: string;
  telefone: string;
  cidade?: string;
  comprador?: string;
  visitar?: string;
  proxVisita?: string;
  enderecoObs?: string;
  obs?: string;
  ultCompra?: string;
  createdAt: string; // ISO String
  updatedAt?: string;
  databaseConfig?: {
    status: 'sincronizado' | 'pendente' | 'atualizado_planilha';
    syncedAt?: string;
    source?: string;
    version?: number;
  };
}

export type ActiveTab = 'catalog' | 'saved_pdfs' | 'clients' | 'purchases' | 'drafts';

export interface PurchasedItem {
  code: string;
  product: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface ClientPurchaseBatch {
  id: string;
  clientId: string;
  clientName: string;
  date: string; // YYYY-MM-DD
  createdAt: string; // ISO String
  items: PurchasedItem[];
  totalItems: number;
  totalQuantity: number;
  totalValue: number;
  notes?: string;
}

export type CatalogViewMode = 'full_list' | 'quick_table';

export type CatalogGridColumns = 2 | 3 | 4;

export type TableViewMode = 'full_list' | 'table';

export type SortField = 'code' | 'description' | 'price-asc' | 'price-desc' | 'unit-price-asc' | 'most-ordered' | 'category' | 'supplier';

export type PriceFilterMode = 'up_to' | 'unit_up_to' | 'from';

export interface FilterState {
  search: string;
  priceFilterValue: string;
  priceFilterMode: PriceFilterMode;
  category: string;
  supplier: string;
  selectedSuppliers?: string[];
  selectedStatuses?: string[];
  onlyCart: boolean;
  onlyCustomerHistory?: boolean;
  sort: SortField;
}

export interface PromotionItem {
  id: string; // Product code
  product: Product;
  originalPrice: number | null; // Preço "De R$" com risco no meio (opcional)
  promoPrice: number; // Preço "Por R$"
  discountPercent?: number | null;
  customBadge?: string; // ex: 'OFERTA', 'PROMOÇÃO', 'SUPER PREÇO'
  notes?: string;
  addedAt?: string;
}

export interface PromotionCatalogConfig {
  title: string;
  subtitle?: string;
  validityDate?: string;
  companyName?: string;
  contactInfo?: string;
  themeColorHex: string;
  accentColorHex: string;
  columns: 2 | 3 | 4;
  showOriginalPrice: boolean;
  showPackaging: boolean;
  showCategory: boolean;
  showCode: boolean;
  showDoodles?: boolean;
}
