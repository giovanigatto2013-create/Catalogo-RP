import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  FileDown,
  ExternalLink,
  Palette,
  Package,
  Check,
  Sun,
  Sparkles,
  Layers,
  ZoomIn,
  Bookmark,
  BookmarkCheck,
} from 'lucide-react';
import { CartItem, SavedCatalogPdf } from '../types';
import { formatBRL } from '../utils/parser';
import { REVAL_LOGO_DATA_URI } from '../assets/logoBase64';
import { CatalogDoodles, generateCatalogDoodlesHtml } from './CatalogDoodles';

interface CatalogPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  initialPdf?: SavedCatalogPdf | null;
  onSaveToArchive?: (pdfData: SavedCatalogPdf) => void;
}

export interface PdfColorTheme {
  id: string;
  name: string;
  hex: string;
  accentHex: string;
  isDarkText: boolean;
  bgLight: string;
}

export const PDF_COLOR_PRESETS: PdfColorTheme[] = [
  {
    id: 'cyan-encarte',
    name: 'Turquesa Encarte (Ref)',
    hex: '#5ec6db',
    accentHex: '#0284c7',
    isDarkText: true,
    bgLight: '#e0f7fa',
  },
  {
    id: 'blue-reval',
    name: 'Azul Reval',
    hex: '#1e3a8a',
    accentHex: '#1d4ed8',
    isDarkText: false,
    bgLight: '#eff6ff',
  },
  {
    id: 'amber-sun',
    name: 'Amarelo Dourado',
    hex: '#f59e0b',
    accentHex: '#b45309',
    isDarkText: true,
    bgLight: '#fef3c7',
  },
  {
    id: 'pink-pastel',
    name: 'Rosa Bebê / Doce',
    hex: '#f472b6',
    accentHex: '#db2777',
    isDarkText: true,
    bgLight: '#fce7f3',
  },
  {
    id: 'emerald-mint',
    name: 'Verde Menta',
    hex: '#10b981',
    accentHex: '#047857',
    isDarkText: false,
    bgLight: '#d1fae5',
  },
  {
    id: 'orange-vibrant',
    name: 'Laranja Oferta',
    hex: '#f97316',
    accentHex: '#c2410c',
    isDarkText: false,
    bgLight: '#ffedd5',
  },
  {
    id: 'purple-lilac',
    name: 'Roxo / Lavanda',
    hex: '#8b5cf6',
    accentHex: '#6d28d9',
    isDarkText: false,
    bgLight: '#ede9fe',
  },
  {
    id: 'red-promo',
    name: 'Vermelho Promoção',
    hex: '#ef4444',
    accentHex: '#b91c1c',
    isDarkText: false,
    bgLight: '#fee2e2',
  },
  {
    id: 'slate-neutral',
    name: 'Grafite Elegante',
    hex: '#475569',
    accentHex: '#1e293b',
    isDarkText: false,
    bgLight: '#f1f5f9',
  },
  {
    id: 'white-eco',
    name: 'Branco Econômico',
    hex: '#ffffff',
    accentHex: '#1e3a8a',
    isDarkText: true,
    bgLight: '#ffffff',
  },
];

function isColorDark(hexColor: string): boolean {
  const hex = hexColor.replace('#', '');
  if (hex.length !== 6) return false;
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  return brightness < 155;
}

export const CatalogPdfModal: React.FC<CatalogPdfModalProps> = ({
  isOpen,
  onClose,
  items,
  initialPdf,
  onSaveToArchive,
}) => {
  // Customization states
  const [catalogTitle, setCatalogTitle] = useState('Catálogo Reval');
  const [companyName, setCompanyName] = useState('Reval Atacado de Papelaria');
  const [contactInfo, setContactInfo] = useState('');
  
  // Color configuration
  const [selectedColor, setSelectedColor] = useState<string>('#5ec6db'); // Turquesa da imagem de referência
  const [accentColor, setAccentColor] = useState<string>('#0284c7');
  const [borderStyle, setBorderStyle] = useState<'encarte' | 'frame' | 'clean'>('encarte');
  const [showDoodles, setShowDoodles] = useState<boolean>(true);

  // Content toggles
  const [showPrices, setShowPrices] = useState(true);
  const [showQuantities, setShowQuantities] = useState(false);
  const [showPackaging, setShowPackaging] = useState(true);
  const [showCategory, setShowCategory] = useState(true);
  const [columns, setColumns] = useState<2 | 3 | 4>(2); // 2 colunas como no encarte de referência
  const [imageSizeRatio, setImageSizeRatio] = useState<'large' | 'standard'>('large'); // Imagens grandes e preenchimento uniforme

  const [savedSuccess, setSavedSuccess] = useState(false);
  const printAreaRef = useRef<HTMLDivElement>(null);

  // Synchronize when initialPdf changes or opens
  useEffect(() => {
    if (initialPdf) {
      setCatalogTitle(initialPdf.title || 'Catálogo Reval');
      setCompanyName(
        !initialPdf.companyName || initialPdf.companyName.toLowerCase().includes('reval distribuidora')
          ? 'Reval Atacado de Papelaria'
          : initialPdf.companyName
      );
      setContactInfo(initialPdf.contactInfo || '');
      setSelectedColor(initialPdf.colorThemeHex || '#5ec6db');
      setAccentColor(initialPdf.accentColorHex || '#0284c7');
      setBorderStyle(initialPdf.borderStyle || 'encarte');
      setShowDoodles(initialPdf.showDoodles !== undefined ? initialPdf.showDoodles : true);
      setShowPrices(initialPdf.showPrices !== undefined ? initialPdf.showPrices : true);
      setShowQuantities(initialPdf.showQuantities !== undefined ? initialPdf.showQuantities : false);
      setShowPackaging(initialPdf.showPackaging !== undefined ? initialPdf.showPackaging : true);
      setShowCategory(initialPdf.showCategory !== undefined ? initialPdf.showCategory : true);
      setColumns(initialPdf.columns || 2);
    }
  }, [initialPdf, isOpen]);

  const displayCompanyName =
    !companyName.trim() || companyName.toLowerCase().includes('reval distribuidora')
      ? 'Reval Atacado de Papelaria'
      : companyName.trim();

  const handleSaveToArchive = () => {
    if (onSaveToArchive) {
      const pdfData: SavedCatalogPdf = {
        id: initialPdf?.id || `pdf-${Date.now()}`,
        title: catalogTitle.trim() || 'Catálogo Reval',
        companyName: displayCompanyName,
        contactInfo: contactInfo.trim(),
        createdAt: initialPdf?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        items,
        colorThemeHex: selectedColor,
        accentColorHex: accentColor,
        borderStyle,
        columns,
        showPrices,
        showQuantities,
        showPackaging,
        showCategory,
        showDoodles,
        notes: initialPdf?.notes || '',
        tags: initialPdf?.tags || [],
      };
      onSaveToArchive(pdfData);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    }
  };

  if (!isOpen || items.length === 0) return null;

  const totalQuantity = items.reduce((acc, item) => acc + item.quantity, 0);
  const totalOrderValue = items.reduce((acc, item) => acc + item.product.price * item.quantity, 0);

  // 3 rows per page standard (2 cols = 6 items/page, 3 cols = 9 items/page, 4 cols = 12 items/page)
  const itemsPerPage = columns * 3;
  const totalPages = Math.ceil(items.length / itemsPerPage);
  const pages = Array.from({ length: totalPages }, (_, i) =>
    items.slice(i * itemsPerPage, (i + 1) * itemsPerPage)
  );

  const isWhiteBg = selectedColor.toLowerCase() === '#ffffff' || selectedColor.toLowerCase() === '#fff';

  const handleSelectPreset = (preset: PdfColorTheme) => {
    setSelectedColor(preset.hex);
    setAccentColor(preset.accentHex);
  };

  const handleCustomColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSelectedColor(val);
    if (isColorDark(val)) {
      setAccentColor('#2563eb');
    } else {
      setAccentColor('#0f172a');
    }
  };

  const handlePrint = () => {
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleOpenPrintWindow = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Por favor, autorize pop-ups para abrir a versão de impressão/PDF.');
      return;
    }

    const pagesHtml = pages
      .map((pageItems, pageIndex) => {
        const pageItemsHtml = pageItems
          .map(({ product: p, quantity }) => {
            const itemSubtotal = p.price * quantity;
            const isPromo = Boolean(
              (p.status && (/promo/i.test(p.status) || /oferta/i.test(p.status))) ||
              (p.statuses && p.statuses.some((s) => /promo/i.test(s) || /oferta/i.test(s))) ||
              (p.originalPrice && p.originalPrice > 0)
            );
            const hasOriginalPrice = Boolean(p.originalPrice && p.originalPrice > 0);
            const origPriceStr = p.originalPriceFormatted || (p.originalPrice ? formatBRL(p.originalPrice) : null);
            const discountPct =
              hasOriginalPrice && p.originalPrice! > p.price
                ? Math.round(((p.originalPrice! - p.price) / p.originalPrice!) * 100)
                : null;

            return `
        <div class="product-card">
          <div class="img-box">
            ${
              p.imageUrl
                ? `<img src="${p.imageUrl}" alt="${p.description.replace(/"/g, '&quot;')}" loading="eager" />`
                : `<div class="placeholder"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.5"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg><br>Sem Imagem</div>`
            }
          </div>
          
          <div class="product-details">
            <div class="code-badge" style="color: ${accentColor};">cód.${p.code}</div>
            <div class="desc" title="${p.description.replace(/"/g, '&quot;')}">${p.description}</div>
            
            <div class="meta-row">
              ${showPackaging && p.packaging ? `<span class="meta-item packaging">${p.packaging}</span>` : ''}
              ${showCategory && p.category ? `<span class="meta-item category">${p.category}</span>` : ''}
            </div>

            ${
              showPrices
                ? isPromo && hasOriginalPrice
                  ? `<div class="price-row promo-price-row">
                      <div class="original-price-wrap">
                        <span class="de-label">DE</span>
                        <span class="original-price-val">${origPriceStr}</span>
                        ${discountPct ? `<span class="discount-badge">-${discountPct}%</span>` : ''}
                      </div>
                      <div class="promo-price-wrap">
                        <span class="por-label">POR</span>
                        <span class="price-val promo-price-val">${p.priceFormatted}</span>
                      </div>
                      ${p.unitPriceFormatted ? `<span class="unit-price">Unit: ${p.unitPriceFormatted}</span>` : ''}
                    </div>`
                  : `<div class="price-row">
                      <span class="price-val" style="color: ${accentColor};">${p.priceFormatted}</span>
                      ${p.unitPriceFormatted ? `<span class="unit-price">Unit: ${p.unitPriceFormatted}</span>` : ''}
                    </div>`
                : ''
            }

            ${
              showQuantities
                ? `<div class="qty-total-box">
                    <div class="qty-info">Qtd: <strong>${quantity}</strong></div>
                    <div class="item-subtotal">Total: <strong>${formatBRL(itemSubtotal)}</strong></div>
                  </div>`
                : ''
            }
          </div>
        </div>
      `;
          })
          .join('');

        // Background stationery & toys doodles if enabled
        const doodlesColor =
          borderStyle === 'encarte' && !isWhiteBg
            ? 'rgba(255,255,255,0.42)'
            : isColorDark(selectedColor)
            ? 'rgba(30,58,138,0.18)'
            : 'rgba(71,85,105,0.18)';

        const doodlesSvg = showDoodles ? generateCatalogDoodlesHtml(doodlesColor) : '';

        return `
        <div class="catalog-page page-style-${borderStyle}">
          ${doodlesSvg}
          <div class="header">
            <div class="header-left">
              <h1>${catalogTitle || 'Catálogo Reval'}</h1>
              ${
                displayCompanyName || contactInfo
                  ? `<p>${displayCompanyName}${displayCompanyName && contactInfo ? ' • ' : ''}${contactInfo}</p>`
                  : ''
              }
            </div>
            <div class="header-right">
              <img src="${REVAL_LOGO_DATA_URI}" alt="Reval" class="header-logo" />
            </div>
          </div>

          <div class="grid">
            ${pageItemsHtml}
          </div>

          <div class="footer">
            <span>${displayCompanyName}</span>
            ${showQuantities ? `<strong>TOTAL: ${formatBRL(totalOrderValue)}</strong>` : ''}
            <span>Página ${pageIndex + 1} de ${totalPages}</span>
          </div>
        </div>
      `;
      })
      .join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${catalogTitle || 'Catálogo Reval'}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 0;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          }
          html, body {
            background-color: #f1f5f9;
            color: #1e293b;
            padding: 0;
            margin: 0;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }

          .catalog-page {
            box-sizing: border-box;
            width: 210mm;
            height: 297mm;
            min-height: 297mm;
            max-height: 297mm;
            margin: 15px auto;
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            page-break-after: always;
            break-after: page;
            box-shadow: 0 4px 16px rgba(0,0,0,0.12);
            overflow: hidden;
          }

          /* Style 1: Encarte (Fundo colorido contínuo com cartões brancos destacados) */
          .page-style-encarte {
            background-color: ${selectedColor} !important;
            padding: 9mm 9mm 7mm 9mm;
          }
          .page-style-encarte .header {
            background: rgba(255,255,255,0.96);
            padding: 7px 14px;
            border-radius: 10px;
            margin-bottom: 7px;
            box-shadow: 0 2px 5px rgba(0,0,0,0.06);
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .page-style-encarte .header h1 {
            font-size: 15px;
            color: ${accentColor};
            font-weight: 900;
            line-height: 1.15;
          }
          .page-style-encarte .header p {
            font-size: 9.5px;
            color: #475569;
            font-weight: 600;
          }
          .header-right {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            flex-shrink: 0;
          }
          .header-logo {
            height: 19px;
            max-height: 20px;
            width: auto;
            max-width: 87px;
            object-fit: contain;
            display: block;
          }
          .page-style-encarte .header-right {
            display: flex;
            align-items: center;
            justify-content: flex-end;
          }
          .page-style-encarte .footer {
            background: rgba(255,255,255,0.90);
            padding: 4px 12px;
            border-radius: 8px;
            margin-top: 6px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 8.5px;
            color: #475569;
            font-weight: 600;
          }

          /* Style 2: Frame Border */
          .page-style-frame {
            background-color: #ffffff !important;
            border: 8mm solid ${selectedColor};
            padding: 6mm 8mm 6mm 8mm;
          }
          .page-style-frame .header {
            border-bottom: 2px solid ${selectedColor};
            padding-bottom: 5px;
            margin-bottom: 7px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .page-style-frame .header h1 {
            font-size: 16px;
            color: ${accentColor};
            font-weight: 900;
          }
          .page-style-frame .footer {
            border-top: 1px solid #e2e8f0;
            padding-top: 4px;
            margin-top: 6px;
            display: flex;
            justify-content: space-between;
            font-size: 8.5px;
            color: #64748b;
          }

          /* Style 3: Clean */
          .page-style-clean {
            background-color: #ffffff !important;
            padding: 8mm 10mm;
          }
          .page-style-clean .header {
            border-left: 4px solid ${selectedColor};
            padding-left: 10px;
            margin-bottom: 7px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .page-style-clean .header h1 {
            font-size: 16px;
            color: ${accentColor};
            font-weight: 800;
          }
          .page-style-clean .footer {
            border-top: 1px solid #cbd5e1;
            padding-top: 4px;
            margin-top: 6px;
            display: flex;
            justify-content: space-between;
            font-size: 8.5px;
            color: #64748b;
          }

          /* Doodles Background Elements (Papelaria & Brinquedos) */
          .catalog-doodles-container {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            overflow: hidden;
            z-index: 0;
          }
          .doodle-item {
            position: absolute;
            pointer-events: none;
            z-index: 0;
          }
          .doodle-pencil { top: 12px; left: 16px; transform: rotate(-12deg); }
          .doodle-rocket { top: 10px; left: 44%; transform: rotate(12deg); }
          .doodle-balloon { top: 12px; right: 18px; transform: rotate(6deg); }
          .doodle-scissors { top: 72px; right: 10px; transform: rotate(-25deg); }
          .doodle-ruler { top: 80px; left: 10px; transform: rotate(15deg); }
          .doodle-lego { top: 35%; left: 8px; transform: rotate(-10deg); }
          .doodle-bear { top: 36%; right: 10px; transform: rotate(12deg); }
          .doodle-clip { top: 49%; left: 12px; transform: rotate(45deg); }
          .doodle-puzzle { top: 49%; right: 12px; transform: rotate(-12deg); }
          .doodle-car { top: 67%; left: 10px; transform: rotate(-6deg); }
          .doodle-kite { top: 66%; right: 10px; transform: rotate(18deg); }
          .doodle-palette { bottom: 42px; left: 16px; transform: rotate(12deg); }
          .doodle-book { bottom: 42px; left: 50%; transform: translateX(-50%); }
          .doodle-top { bottom: 42px; right: 16px; transform: rotate(-15deg); }
          .doodle-sharpener { bottom: 95px; left: 12px; transform: rotate(12deg); }
          .doodle-sparkle-1 { top: 16%; right: 30px; opacity: 0.7; }
          .doodle-sparkle-2 { top: 58%; left: 28px; opacity: 0.7; }
          .doodle-sparkle-3 { top: 82%; right: 28px; opacity: 0.7; }

          /* Grid Layout (2, 3 or 4 columns) */
          .grid {
            flex: 1;
            display: grid;
            grid-template-columns: repeat(${columns}, 1fr);
            grid-template-rows: repeat(3, 1fr);
            gap: ${columns === 2 ? '10px' : '8px'};
            height: 100%;
            min-height: 0;
            margin: 2px 0;
            z-index: 2;
            position: relative;
          }

          /* Product Card: Distribuição uniforme preenchendo o container sem vazios */
          .product-card {
            background: #ffffff !important;
            border-radius: 12px;
            padding: 8px 10px 10px 10px;
            display: flex;
            flex-direction: column;
            box-sizing: border-box;
            height: 100%;
            min-height: 0;
            overflow: hidden;
            box-shadow: 0 2px 6px rgba(0,0,0,0.06);
            border: 1px solid ${borderStyle === 'encarte' ? 'rgba(255,255,255,0.75)' : '#e2e8f0'};
          }

          /* Imagem grande que expande para ocupar a maior parte do cartão */
          .img-box {
            width: 100%;
            flex: 1 1 0%;
            min-height: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background-color: #ffffff;
            border-radius: 8px;
            margin-bottom: 6px;
            overflow: hidden;
            padding: 2px;
          }
          .img-box img {
            width: 100%;
            height: 100%;
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            object-position: center;
          }
          .placeholder {
            font-size: 9px;
            color: #94a3b8;
            text-align: center;
            line-height: 1.2;
          }

          /* Detalhes do Produto: Compactos e posicionados diretamente abaixo da imagem */
          .product-details {
            flex-shrink: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;
          }

          .code-badge {
            font-size: ${columns === 2 ? '11.5px' : '10px'};
            font-weight: 800;
            letter-spacing: 0.2px;
            line-height: 1.1;
          }
          .desc {
            font-size: ${columns === 2 ? '11px' : '9.5px'};
            font-weight: 700;
            line-height: 1.2;
            color: #0f172a;
            max-height: 28px;
            overflow: hidden;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
          }

          .meta-row {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 4px;
            font-size: 8.5px;
            line-height: 1.2;
          }
          .meta-item.packaging {
            color: #334155;
            font-weight: 600;
            text-transform: uppercase;
          }
          .meta-item.category {
            color: #64748b;
            font-weight: 500;
          }

          .price-row {
            margin-top: 3px;
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 2px;
          }
          .price-val {
            font-size: ${columns === 2 ? '16px' : '14px'};
            font-weight: 900;
            letter-spacing: -0.3px;
            line-height: 1;
          }
          .unit-price {
            font-size: ${columns === 2 ? '11px' : '10px'};
            color: #0f172a;
            background: #fef08a;
            border: 1px solid #facc15;
            padding: 1.5px 5px;
            border-radius: 4px;
            font-weight: 800;
            display: inline-block;
            margin-left: 0;
            margin-top: 1px;
          }

          .original-price-wrap {
            display: flex;
            align-items: center;
            gap: 4px;
            line-height: 1;
            margin-bottom: 1px;
          }
          .de-label {
            font-size: ${columns === 2 ? '9.5px' : '8.5px'};
            font-weight: 800;
            color: #94a3b8;
            text-transform: uppercase;
          }
          .original-price-val {
            font-size: ${columns === 2 ? '12px' : '11px'};
            font-weight: 700;
            color: #94a3b8;
            text-decoration: line-through;
            text-decoration-color: #f43f5e;
            text-decoration-thickness: 1.5px;
          }
          .discount-badge {
            font-size: ${columns === 2 ? '9px' : '8px'};
            font-weight: 900;
            color: #ffffff;
            background: #f43f5e;
            padding: 1px 3.5px;
            border-radius: 3px;
            line-height: 1.1;
          }
          .promo-price-wrap {
            display: flex;
            align-items: baseline;
            gap: 3px;
            line-height: 1;
          }
          .por-label {
            font-size: ${columns === 2 ? '10px' : '9px'};
            font-weight: 900;
            color: #e11d48;
            text-transform: uppercase;
          }
          .promo-price-val {
            color: #e11d48 !important;
            font-size: ${columns === 2 ? '16px' : '14px'};
          }

          .qty-total-box {
            margin-top: 3px;
            padding: 2.5px 6px;
            background: #eff6ff;
            border: 1px solid #bfdbfe;
            border-radius: 5px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 9.5px;
          }
          .qty-info {
            color: #1e40af;
            font-weight: 600;
          }
          .qty-info strong {
            background: #ffffff;
            border: 1px solid #93c5fd;
            padding: 1px 4px;
            border-radius: 3px;
            color: #1d4ed8;
          }
          .item-subtotal {
            color: #1e3a8a;
            font-weight: 600;
          }
          .item-subtotal strong {
            font-weight: 800;
            color: #1d4ed8;
          }

          .no-print-bar {
            position: sticky;
            top: 0;
            background: #0f172a;
            color: white;
            padding: 10px 20px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
            z-index: 1000;
          }
          .no-print-bar button {
            background: #2563eb;
            color: white;
            border: none;
            padding: 7px 16px;
            border-radius: 8px;
            font-weight: bold;
            font-size: 13px;
            cursor: pointer;
          }
          .no-print-bar button:hover {
            background: #1d4ed8;
          }

          @media print {
            .no-print-bar {
              display: none !important;
            }
            html, body {
              background: #ffffff !important;
              padding: 0 !important;
              margin: 0 !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .catalog-page {
              width: 100% !important;
              height: 297mm !important;
              min-height: 297mm !important;
              max-height: 297mm !important;
              margin: 0 !important;
              box-shadow: none !important;
              page-break-after: always !important;
              break-after: page !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          }
        </style>
      </head>
      <body>
        <div class="no-print-bar">
          <span style="font-size: 13px; font-weight: 600;">
            ✨ Visualização de Impressão • Cor: ${selectedColor} • ${totalPages} ${totalPages === 1 ? 'página' : 'páginas'}
          </span>
          <button onclick="window.print()">🖨️ Salvar como PDF / Imprimir</button>
        </div>

        ${pagesHtml}

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 350);
          };
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  return (
    <div
      id="catalog-pdf-modal-backdrop"
      className="fixed inset-0 z-60 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-900/85 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        id="catalog-pdf-modal-panel"
        className="relative w-full max-w-6xl max-h-[95vh] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl flex flex-col border border-slate-200 dark:border-slate-800 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-blue-900 via-[#1E3A8A] to-slate-900 text-white flex items-center justify-between border-b border-blue-950 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/10 border border-white/20 rounded-xl shadow-xs">
              <Palette className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white leading-tight flex items-center gap-2">
                <span>Personalizar & Gerar Catálogo em PDF</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/30">
                  Visual Encarte Reval
                </span>
              </h3>
              <p className="text-xs text-blue-100/90">
                Escolha a cor da moldura e gere o catálogo com imagens expandidas e preenchimento uniforme
              </p>
            </div>
          </div>

          <button
            id="btn-close-pdf-modal"
            type="button"
            onClick={onClose}
            className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Customization Toolbar */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-col gap-3 text-xs shrink-0">
          {/* Row 1: Colors & Style Selection */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
            {/* Color Palette Presets */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                <Palette className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Cor da Borda/Fundo:
              </span>

              <div className="flex items-center gap-1.5 flex-wrap">
                {PDF_COLOR_PRESETS.map((preset) => {
                  const isSelected = selectedColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`group relative w-7 h-7 rounded-full border transition-all cursor-pointer flex items-center justify-center ${
                        isSelected
                          ? 'ring-2 ring-blue-600 ring-offset-2 scale-110 shadow-sm border-white'
                          : 'border-slate-300 dark:border-slate-600 hover:scale-105'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                      title={preset.name}
                    >
                      {isSelected && (
                        <Check
                          className={`w-4 h-4 ${
                            preset.isDarkText ? 'text-slate-900' : 'text-white'
                          } stroke-[3]`}
                        />
                      )}
                    </button>
                  );
                })}

                {/* Custom Color Input */}
                <label
                  className="relative flex items-center gap-1 px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg cursor-pointer hover:border-blue-500 transition-colors"
                  title="Escolher qualquer outra cor personalizada"
                >
                  <input
                    type="color"
                    value={selectedColor}
                    onChange={handleCustomColorChange}
                    className="w-5 h-5 rounded cursor-pointer border-0 p-0 bg-transparent"
                  />
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase">
                    Personalizada
                  </span>
                </label>
              </div>
            </div>

            {/* Layout Style Choice */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Estilo:
              </span>
              <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-600 p-0.5 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setBorderStyle('encarte')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    borderStyle === 'encarte'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title="Fundo colorido com cards brancos arredondados como na foto de referência"
                >
                  Encarte (Ref)
                </button>
                <button
                  type="button"
                  onClick={() => setBorderStyle('frame')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    borderStyle === 'frame'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Moldura Borda
                </button>
                <button
                  type="button"
                  onClick={() => setBorderStyle('clean')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    borderStyle === 'clean'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Clean / Branco
                </button>
              </div>
            </div>
          </div>

          {/* Row 2: Grid Columns & Metadata Inputs */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-200 dark:border-slate-700/60">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-0.5">
                  Título da Página
                </label>
                <input
                  type="text"
                  value={catalogTitle}
                  onChange={(e) => setCatalogTitle(e.target.value)}
                  placeholder="Ex: Catálogo Reval"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-semibold focus:outline-blue-600 text-xs w-44 sm:w-52"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-0.5">
                  Empresa / Vendedor
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Ex: Reval Atacado de Papelaria"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-semibold focus:outline-blue-600 text-xs w-36 sm:w-44"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-0.5">
                  Layout por Página
                </label>
                <div className="flex items-center rounded-lg border border-slate-300 dark:border-slate-600 overflow-hidden bg-white dark:bg-slate-900">
                  {([2, 3, 4] as const).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setColumns(col)}
                      className={`px-2.5 py-1.5 font-bold text-xs transition-colors cursor-pointer ${
                        columns === col
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                      title={col === 2 ? '2 colunas x 3 linhas = 6 produtos (Idêntico ao encarte)' : `${col} colunas`}
                    >
                      {col === 2 ? '2 col (6 itens - Ref)' : `${col} colunas`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Checkboxes for Options */}
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showPrices}
                  onChange={(e) => setShowPrices(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
                <span>Preços</span>
              </label>

              <label className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showPackaging}
                  onChange={(e) => setShowPackaging(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
                <span>Embalagem</span>
              </label>

              <label className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showDoodles}
                  onChange={(e) => setShowDoodles(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="flex items-center gap-1" title="Desenhos temáticos de papelaria e brinquedos no fundo do PDF">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Desenhos Papelaria & Brinquedos
                </span>
              </label>

              <label className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showQuantities}
                  onChange={(e) => setShowQuantities(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="text-blue-700 dark:text-blue-400 font-bold">Qtd / Totais</span>
              </label>
            </div>
          </div>
        </div>

        {/* Live Preview Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-200/70 dark:bg-slate-950">
          <div ref={printAreaRef} id="pdf-catalog-printable" className="max-w-4xl mx-auto space-y-6 print:space-y-0">
            {pages.map((pageItems, pageIndex) => (
              <div
                key={pageIndex}
                className={`catalog-page-sheet relative rounded-xl shadow-xl transition-colors duration-200 flex flex-col justify-between overflow-hidden ${
                  borderStyle === 'encarte'
                    ? 'p-3.5 sm:p-4'
                    : borderStyle === 'frame'
                    ? 'p-3.5 sm:p-4 bg-white'
                    : 'p-3.5 sm:p-4 bg-white border border-slate-300'
                }`}
                style={{
                  backgroundColor: borderStyle === 'encarte' ? selectedColor : '#ffffff',
                  border: borderStyle === 'frame' ? `16px solid ${selectedColor}` : undefined,
                  minHeight: '680px',
                }}
              >
                {/* Background Stationery & Toys Doodle Motifs */}
                {showDoodles && (
                  <CatalogDoodles
                    isDarkBackground={borderStyle === 'encarte' && !isWhiteBg}
                    color={
                      borderStyle === 'encarte' && !isWhiteBg
                        ? '#ffffff'
                        : isColorDark(selectedColor)
                        ? selectedColor
                        : '#1e3a8a'
                    }
                  />
                )}

                {/* Page Header */}
                <div
                  className={`z-10 shrink-0 mb-2.5 flex items-center justify-between gap-3 ${
                    borderStyle === 'encarte'
                      ? 'bg-white/95 backdrop-blur-xs p-2.5 sm:p-3 rounded-xl shadow-xs border border-white/40'
                      : borderStyle === 'frame'
                      ? 'pb-2 border-b-2'
                      : 'pb-2 border-l-4 pl-3 border-slate-300'
                  }`}
                  style={{
                    borderColor: borderStyle === 'frame' ? selectedColor : undefined,
                  }}
                >
                  <div className="flex-1 min-w-0 pr-2">
                    <h1
                      className="text-base sm:text-lg font-black tracking-tight leading-tight"
                      style={{ color: accentColor }}
                    >
                      {catalogTitle || 'Catálogo Reval'}
                    </h1>
                    {(displayCompanyName || contactInfo) && (
                      <p className="text-[10.5px] font-semibold text-slate-600 mt-0.5 truncate">
                        {displayCompanyName} {displayCompanyName && contactInfo ? '• ' : ''}{contactInfo}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 flex items-center justify-end">
                    <img
                      src={REVAL_LOGO_DATA_URI}
                      alt="Reval Logo"
                      className="catalog-header-logo h-[17px] sm:h-[19px] w-auto max-w-[78px] sm:max-w-[93px] object-contain block"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </div>

                {/* Product Grid (3 Rows) - Cards Preenchem Uniformemente */}
                <div
                  className={`catalog-grid-3rows grid gap-2.5 sm:gap-3 z-10 flex-1 ${
                    columns === 2
                      ? 'grid-cols-2'
                      : columns === 4
                      ? 'grid-cols-2 sm:grid-cols-4'
                      : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                  style={{
                    gridTemplateRows: 'repeat(3, minmax(0, 1fr))',
                  }}
                >
                  {pageItems.map(({ product: p, quantity }) => {
                    const itemSubtotal = p.price * quantity;
                    const isPromo = Boolean(
                      (p.status && (/promo/i.test(p.status) || /oferta/i.test(p.status))) ||
                      (p.statuses && p.statuses.some((s) => /promo/i.test(s) || /oferta/i.test(s))) ||
                      (p.originalPrice && p.originalPrice > 0)
                    );
                    const hasOriginalPrice = Boolean(p.originalPrice && p.originalPrice > 0);
                    const discountPct =
                      hasOriginalPrice && p.originalPrice! > p.price
                        ? Math.round(((p.originalPrice! - p.price) / p.originalPrice!) * 100)
                        : null;

                    return (
                      <div
                        key={p.code}
                        className={`product-card-print bg-white rounded-xl p-2.5 sm:p-3 flex flex-col transition-all shadow-xs h-full min-h-0 overflow-hidden ${
                          borderStyle === 'encarte'
                            ? 'border border-white/70 hover:shadow-md'
                            : 'border border-slate-200'
                        }`}
                      >
                        {/* Imagem Expandida - Ocupa a maior área vertical disponível */}
                        <div className="img-box-print w-full flex-1 min-h-0 rounded-lg p-1.5 flex items-center justify-center mb-1.5 overflow-hidden bg-white">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.description}
                              className="w-full h-full max-h-full max-w-full object-contain"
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
                            <div className="flex flex-col items-center justify-center text-slate-300">
                              <Package className="w-8 h-8 mb-1" />
                              <span className="text-[9px]">Sem imagem</span>
                            </div>
                          )}
                        </div>

                        {/* Informações Agrupadas e Compactas sem espaço vazio */}
                        <div className="shrink-0 flex flex-col gap-0.5">
                          {/* Código */}
                          <div
                            className="text-[11.5px] font-black tracking-tight leading-none"
                            style={{ color: accentColor }}
                          >
                            cód.{p.code}
                          </div>

                          {/* Descrição */}
                          <h4 className="text-[11px] font-bold text-slate-900 line-clamp-2 leading-snug">
                            {p.description}
                          </h4>

                          {/* Embalagem & Categoria na mesma linha ou compactos */}
                          <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] text-slate-600 font-semibold leading-none pt-0.5">
                            {showPackaging && p.packaging && (
                              <span className="uppercase text-slate-700 font-bold">{p.packaging}</span>
                            )}
                            {showPackaging && p.packaging && showCategory && p.category && (
                              <span className="text-slate-300">•</span>
                            )}
                            {showCategory && p.category && (
                              <span className="text-slate-500 font-medium truncate max-w-[120px]">{p.category}</span>
                            )}
                          </div>

                          {/* Preço de Destaque */}
                          {showPrices && (
                            <div className="flex flex-col items-start gap-0.5 pt-1 mt-0.5">
                              {isPromo && hasOriginalPrice ? (
                                <>
                                  <div className="flex items-center gap-1.5 flex-wrap leading-tight">
                                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 line-through decoration-rose-500 decoration-1.5">
                                      DE {p.originalPriceFormatted || formatBRL(p.originalPrice!)}
                                    </span>
                                    {discountPct && (
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-rose-500 text-white leading-tight">
                                        -{discountPct}%
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-baseline gap-1 leading-none">
                                    <span className="text-[10px] sm:text-[11px] font-black uppercase text-rose-600">
                                      POR
                                    </span>
                                    <strong className="text-[15px] sm:text-[16px] font-black tracking-tight text-rose-600 dark:text-rose-400">
                                      {p.priceFormatted}
                                    </strong>
                                  </div>
                                </>
                              ) : (
                                <strong
                                  className="text-[15px] sm:text-[16px] font-black tracking-tight leading-tight"
                                  style={{ color: accentColor }}
                                >
                                  {p.priceFormatted}
                                </strong>
                              )}
                              {p.unitPriceFormatted && (
                                <span className="text-[10.5px] sm:text-[11.5px] text-slate-950 font-black bg-yellow-300 border border-yellow-400 px-1.5 py-0.5 rounded shadow-2xs inline-block">
                                  Unit: {p.unitPriceFormatted}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Quantidade e Subtotal se ativado */}
                          {showQuantities && (
                            <div className="mt-1 pt-1 border-t border-dashed border-blue-200 flex items-center justify-between bg-blue-50/90 px-2 py-1 rounded text-xs">
                              <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                                <span className="text-[10px]">Qtd:</span>
                                <strong className="text-blue-700 font-black bg-white px-1.5 py-0.5 rounded border border-blue-200 text-[10.5px]">
                                  {quantity}
                                </strong>
                              </div>
                              <div className="text-right">
                                <strong className="text-xs font-black text-slate-900">
                                  {formatBRL(itemSubtotal)}
                                </strong>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Page Footer */}
                <div
                  className={`mt-2.5 z-10 shrink-0 flex items-center justify-between text-[9px] font-semibold ${
                    borderStyle === 'encarte'
                      ? 'bg-white/90 backdrop-blur-xs px-3 py-1.5 rounded-lg text-slate-600 shadow-2xs'
                      : 'pt-2 border-t border-slate-200 text-slate-500'
                  }`}
                >
                  <span>{displayCompanyName}</span>
                  {showQuantities ? (
                    <span className="font-bold text-slate-800">
                      TOTAL GERAL: <strong className="text-[11px]" style={{ color: accentColor }}>{formatBRL(totalOrderValue)}</strong>
                    </span>
                  ) : (
                    <span />
                  )}
                  <span>Página {pageIndex + 1} de {totalPages}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions Bottom Bar */}
        <div className="px-5 py-3.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span
              className="w-3.5 h-3.5 rounded-full inline-block border border-slate-300"
              style={{ backgroundColor: selectedColor }}
            />
            <span>
              Cor: <strong>{selectedColor}</strong> • {totalPages} {totalPages === 1 ? 'página' : 'páginas'} (
              {columns * 3} produtos/pág)
            </span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto flex-wrap sm:flex-nowrap">
            {onSaveToArchive && (
              <button
                id="btn-save-to-archive"
                type="button"
                onClick={handleSaveToArchive}
                className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                  savedSuccess
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                }`}
                title="Salvar este catálogo e suas configurações na aba de Arquivo de PDFs"
              >
                {savedSuccess ? (
                  <>
                    <BookmarkCheck className="w-4 h-4 text-white" />
                    <span>Salvo no Arquivo!</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Salvar no Arquivo</span>
                  </>
                )}
              </button>
            )}

            <button
              id="btn-open-pdf-tab"
              type="button"
              onClick={() => {
                handleSaveToArchive();
                handleOpenPrintWindow();
              }}
              className="flex-1 sm:flex-none px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer border border-slate-300 dark:border-slate-700"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Abrir em Nova Aba</span>
            </button>

            <button
              id="btn-print-pdf-catalog"
              type="button"
              onClick={() => {
                handleSaveToArchive();
                handlePrint();
              }}
              className="flex-1 sm:flex-none px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-xl font-black text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-blue-500/25 cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>Imprimir / Salvar PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
