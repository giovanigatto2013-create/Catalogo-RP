import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Printer,
  Download,
  Send,
  Copy,
  Check,
  User,
  Phone,
  FileText,
  CreditCard,
  Building2,
  Calendar,
  Package,
  Loader2,
  ExternalLink,
  UserCheck,
  Tag,
} from 'lucide-react';
import { CartItem, Product } from '../types';
import { formatBRL } from '../utils/parser';
import { REVAL_LOGO_DATA_URI } from '../assets/logoBase64';
import { jsPDF } from 'jspdf';
import { toJpeg } from 'html-to-image';
import { loadClients } from '../utils/clientsStorage';
import { loadPaymentTermGroups, PaymentTermGroup } from '../utils/paymentTermsStorage';

interface OrderPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
}

const CUSTOMER_STORAGE_KEY = 'catalogo_reval_order_customer_name';
const PHONE_STORAGE_KEY = 'catalogo_reval_order_customer_phone';
const PAYMENT_STORAGE_KEY = 'catalogo_reval_order_payment_terms';
const SELLER_STORAGE_KEY = 'catalogo_reval_order_seller_name';
const STATUS_STORAGE_KEY = 'catalogo_reval_order_status';

/**
 * Creates a unique, crisp SVG placeholder specifically for a product code
 * to guarantee that even if an image is missing on the server, the card
 * displays its own exact code and description instead of a generic or wrong photo.
 */
function createProductCodeSvgPlaceholder(product: { code: string; description?: string }): string {
  const code = (product.code || '').trim();
  const desc = (product.description || '').slice(0, 16).replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
    <rect width="120" height="120" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" rx="8"/>
    <rect x="15" y="18" width="90" height="20" fill="#0f172a" rx="4"/>
    <text x="60" y="32" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="900" fill="#ffffff" text-anchor="middle">CÓD ${code}</text>
    <rect x="38" y="48" width="44" height="34" rx="4" fill="#e2e8f0"/>
    <circle cx="50" cy="60" r="4" fill="#94a3b8"/>
    <path d="M42 76 L54 64 L66 76" fill="none" stroke="#94a3b8" stroke-width="2"/>
    <text x="60" y="98" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8.5" font-weight="bold" fill="#64748b" text-anchor="middle">${desc || 'Sem Foto'}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Loads a product's exact image as a Base64 data URI directly linked to its code.
 * Uses local proxy with CORS support, checking multiple official Reval paths.
 */
async function loadProductExactBase64Image(product: Product): Promise<string> {
  const code = (product.code || '').trim();
  const cleanDigits = code.replace(/\D/g, '');
  const paddedCode = cleanDigits ? cleanDigits.padStart(6, '0') : '';

  const candidateUrls: string[] = [];

  // Candidate 1: Product's explicit imageUrl if valid
  if (
    product.imageUrl &&
    !product.imageUrl.includes('000000.jpg') &&
    !product.imageUrl.includes('#') &&
    product.imageUrl.startsWith('http')
  ) {
    candidateUrls.push(product.imageUrl.trim().replace(/^http:\/\//i, 'https://'));
  }

  // Candidate 2: Standard Reval CDN path for this exact code
  if (paddedCode) {
    const pUrl = `https://www.reval.net/imagem/produtos/p/${paddedCode}.jpg`;
    if (!candidateUrls.includes(pUrl)) candidateUrls.push(pUrl);

    const imgRevalUrl = `https://img.reval.net/${paddedCode}.jpg`;
    if (!candidateUrls.includes(imgRevalUrl)) candidateUrls.push(imgRevalUrl);

    const gUrl = `https://www.reval.net/imagem/produtos/g/${paddedCode}.jpg`;
    if (!candidateUrls.includes(gUrl)) candidateUrls.push(gUrl);
  }

  for (const url of candidateUrls) {
    try {
      const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(url)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const res = await fetch(proxyUrl, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.startsWith('image/')) {
          const blob = await res.blob();
          // Valid image should be greater than 600 bytes
          if (blob.size > 600) {
            const base64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            if (base64 && base64.startsWith('data:image')) {
              return base64;
            }
          }
        }
      }
    } catch {
      // Continue to next candidate
    }
  }

  // Return product-specific code SVG badge
  return createProductCodeSvgPlaceholder(product);
}

export const OrderPdfModal: React.FC<OrderPdfModalProps> = ({
  isOpen,
  onClose,
  items,
}) => {
  // Customer details state
  const [customerName, setCustomerName] = useState(() => {
    return localStorage.getItem(CUSTOMER_STORAGE_KEY) || '';
  });
  const [customerPhone, setCustomerPhone] = useState(() => {
    return localStorage.getItem(PHONE_STORAGE_KEY) || '';
  });
  const [paymentTerms, setPaymentTerms] = useState(() => {
    return localStorage.getItem(PAYMENT_STORAGE_KEY) || 'À combinar';
  });
  const [sellerName, setSellerName] = useState(() => {
    return localStorage.getItem(SELLER_STORAGE_KEY) || 'Reval Atacado';
  });
  const [orderStatus, setOrderStatus] = useState(() => {
    return localStorage.getItem(STATUS_STORAGE_KEY) || 'Emitido para Faturamento';
  });
  const [notes, setNotes] = useState('');
  const [orderNumber] = useState(() => {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    return `PED-${dateStr}-${randomSuffix}`;
  });

  const [copied, setCopied] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<string>('');
  const [saveSuccessMessage, setSaveSuccessMessage] = useState(false);
  const [whatsAppNotice, setWhatsAppNotice] = useState<string | null>(null);

  // Exact image base64 mapping: product.code -> base64DataUri
  const [imagesLoadedMap, setImagesLoadedMap] = useState<Record<string, string>>({});
  const [isLoadingImages, setIsLoadingImages] = useState(true);

  // References to page elements for high-res direct capture
  const pagesContainerRef = useRef<HTMLDivElement>(null);

  // Load registered clients for smart autocomplete
  const registeredClients = useMemo(() => {
    return isOpen ? loadClients() : [];
  }, [isOpen]);

  // Load organized commercial payment groups from settings
  const paymentGroups = useMemo(() => {
    return isOpen ? loadPaymentTermGroups() : [];
  }, [isOpen]);
  const [showPaymentPicker, setShowPaymentPicker] = useState(false);

  // Sync customer details from localStorage whenever modal opens
  useEffect(() => {
    if (isOpen) {
      const savedName = localStorage.getItem(CUSTOMER_STORAGE_KEY);
      const savedPhone = localStorage.getItem(PHONE_STORAGE_KEY);
      if (savedName) setCustomerName(savedName);
      if (savedPhone) setCustomerPhone(savedPhone);
    }
  }, [isOpen]);

  const handleCustomerNameChange = (val: string) => {
    setCustomerName(val);
    const matched = registeredClients.find(
      (c) => c.razaoSocial.toLowerCase() === val.trim().toLowerCase()
    );
    if (matched && matched.telefone) {
      setCustomerPhone(matched.telefone);
    }
  };

  // Sync customer details to localStorage
  useEffect(() => {
    if (customerName) localStorage.setItem(CUSTOMER_STORAGE_KEY, customerName);
  }, [customerName]);

  useEffect(() => {
    if (customerPhone) localStorage.setItem(PHONE_STORAGE_KEY, customerPhone);
  }, [customerPhone]);

  useEffect(() => {
    if (paymentTerms) localStorage.setItem(PAYMENT_STORAGE_KEY, paymentTerms);
  }, [paymentTerms]);

  useEffect(() => {
    if (sellerName) localStorage.setItem(SELLER_STORAGE_KEY, sellerName);
  }, [sellerName]);

  useEffect(() => {
    if (orderStatus) localStorage.setItem(STATUS_STORAGE_KEY, orderStatus);
  }, [orderStatus]);

  // Preload and convert each product's exact image to base64 mapped strictly by product.code
  useEffect(() => {
    if (!isOpen || items.length === 0) return;

    let isMounted = true;
    setIsLoadingImages(true);

    const loadImages = async () => {
      const newMap: Record<string, string> = {};

      await Promise.all(
        items.map(async (item) => {
          const code = item.product.code;
          try {
            const base64 = await loadProductExactBase64Image(item.product);
            if (isMounted) {
              newMap[code] = base64;
            }
          } catch (e) {
            console.warn(`Erro ao carregar imagem do produto ${code}:`, e);
            if (isMounted) {
              newMap[code] = createProductCodeSvgPlaceholder(item.product);
            }
          }
        })
      );

      if (isMounted) {
        setImagesLoadedMap(newMap);
        setIsLoadingImages(false);
      }
    };

    loadImages();

    return () => {
      isMounted = false;
    };
  }, [isOpen, items]);

  if (!isOpen || items.length === 0) return null;

  const totalUnits = items.reduce((acc, item) => acc + item.quantity, 0);
  const grandTotal = items.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  const distinctItemsCount = items.length;

  const currentDateFormatted = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Pagination rules requested:
  // - 12 itens na primeira página
  // - 12 itens na última página (até 12 itens com resumo financeiro e assinaturas)
  // - 14 itens nas demais páginas intermediárias
  const FIRST_PAGE_ITEMS = 12;
  const LAST_PAGE_MAX_ITEMS = 12;
  const INTERMEDIATE_PAGE_ITEMS = 14;

  const pagesData: {
    pageIndex: number;
    items: CartItem[];
    isFirst: boolean;
    isLast: boolean;
  }[] = [];

  const totalItemsCount = items.length;

  if (totalItemsCount <= FIRST_PAGE_ITEMS) {
    // Pedido cabe em 1 página única (até 12 itens na primeira/última página)
    pagesData.push({
      pageIndex: 0,
      items: items,
      isFirst: true,
      isLast: true,
    });
  } else {
    // Pedido de múltiplas páginas:
    // Página 1: exatamente 12 itens
    // Demais páginas intermediárias: 14 itens
    // Última página: até 12 itens
    let offset = 0;
    let pageIndex = 0;

    while (offset < totalItemsCount) {
      const isFirst = pageIndex === 0;
      const remaining = totalItemsCount - offset;

      if (isFirst) {
        // Primeira página: exatamente 12 itens
        const count = Math.min(FIRST_PAGE_ITEMS, remaining);
        pagesData.push({
          pageIndex: 0,
          items: items.slice(0, count),
          isFirst: true,
          isLast: false,
        });
        offset += count;
      } else {
        // Páginas seguintes:
        // Se os itens restantes cabem na última página (até 12 itens, ou até 14 se for a página final)
        if (remaining <= LAST_PAGE_MAX_ITEMS) {
          pagesData.push({
            pageIndex: pageIndex,
            items: items.slice(offset, offset + remaining),
            isFirst: false,
            isLast: true,
          });
          offset += remaining;
        } else if (remaining <= INTERMEDIATE_PAGE_ITEMS) {
          // Se restam 13 ou 14 itens, cabem com segurança como página final
          pagesData.push({
            pageIndex: pageIndex,
            items: items.slice(offset, offset + remaining),
            isFirst: false,
            isLast: true,
          });
          offset += remaining;
        } else {
          // Demais páginas intermediárias: exatamente 14 itens
          let count = INTERMEDIATE_PAGE_ITEMS;
          const afterThis = remaining - count;
          // Evita deixar apenas 1 item órfão na última página se possível
          if (afterThis === 1 && count > 12) {
            count -= 1;
          }

          pagesData.push({
            pageIndex: pageIndex,
            items: items.slice(offset, offset + count),
            isFirst: false,
            isLast: false,
          });
          offset += count;
        }
      }

      pageIndex++;
    }
  }

  const totalPages = pagesData.length;

  // Helper to get verified base64 image for a product
  const getProductImage = (product: Product): string => {
    return imagesLoadedMap[product.code] || createProductCodeSvgPlaceholder(product);
  };

  // NATIVE BROWSER PRINT (Window Print): Saves directly as PDF with 100% vector text & exact design
  const handlePrint = () => {
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // Open standalone print preview window
  const handleOpenPrintWindow = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      window.print();
      return;
    }

    const pagesHtml = pagesData
      .map((pData, pIdx) => {
        const pageItemsHtml = pData.items
          .map((item) => {
            const subtotal = item.product.price * item.quantity;
            const imgSrc = getProductImage(item.product);
            return `
            <div class="order-item-card">
              <div class="item-thumb-box">
                <img src="${imgSrc}" alt="${item.product.description.replace(/"/g, '&quot;')}" loading="eager" />
              </div>
              <div class="item-content">
                <div class="item-header-row">
                  <span class="code-badge">CÓD: ${item.product.code}</span>
                  <span class="item-title">${item.product.description}</span>
                </div>
                <div class="item-meta-row">
                  <span class="meta-field"><strong>Embalagem:</strong> ${item.product.packaging}</span>
                  <span class="meta-field"><strong>Preço:</strong> ${item.product.priceFormatted}</span>
                  ${
                    item.product.isMultiple && item.product.unitPriceFormatted
                      ? `<span class="unit-badge">Unit: ${item.product.unitPriceFormatted}</span>`
                      : ''
                  }
                </div>
              </div>
              <div class="item-pricing-box">
                <div class="qty-pill">Qtd: <strong>${item.quantity}</strong></div>
                <div class="subtotal-val">${formatBRL(subtotal)}</div>
              </div>
            </div>
          `;
          })
          .join('');

        const headerHtml = pData.isFirst
          ? `
          <div class="header-banner">
            <div class="header-title-box">
              <h1>Pedido Reval Atacado</h1>
            </div>
            <div class="header-logo-box">
              <img src="${REVAL_LOGO_DATA_URI}" alt="Reval" class="header-logo" />
              <span class="seller-sub">Vendedor: ${sellerName.trim() || 'Reval Atacado'}</span>
            </div>
          </div>

          <div class="customer-card">
            <div class="info-group main-group">
              <strong>Cliente / Razão Social</strong>
              <span class="customer-name-highlight">${customerName.trim() || 'Cliente Consumidor'}</span>
            </div>
            <div class="info-group">
              <strong>Data & Horário</strong>
              <span>${currentDateFormatted}</span>
            </div>
            ${
              customerPhone
                ? `
            <div class="info-group">
              <strong>Contato / WhatsApp</strong>
              <span>${customerPhone}</span>
            </div>`
                : ''
            }
            <div class="info-group">
              <strong>Condição de Pagamento</strong>
              <span>${paymentTerms || 'A combinar'}</span>
            </div>
            <div class="info-group">
              <strong>Vendedor</strong>
              <span>${sellerName.trim() || 'Não informado'}</span>
            </div>
            <div class="info-group">
              <strong>Status do Pedido</strong>
              <span class="status-badge">${orderStatus.trim() || 'Emitido para Faturamento'}</span>
            </div>
          </div>
        `
          : `
          <div class="header-banner-compact">
            <div>
              <span class="compact-title">Pedido Reval Atacado</span>
              <span class="compact-customer">Cliente: <strong>${customerName.trim() || 'Cliente Consumidor'}</strong></span>
            </div>
            <img src="${REVAL_LOGO_DATA_URI}" alt="Reval" class="header-logo-compact" />
          </div>
        `;

        const summaryHtml = pData.isLast
          ? `
          <div class="order-summary-box">
            <div class="summary-details">
              <div class="terms-txt">Preços e condições válidos conforme catálogo Reval vigente.</div>
            </div>
            <div class="summary-grand-total">
              <span>Valor Total do Pedido</span>
              <strong>${formatBRL(grandTotal)}</strong>
            </div>
          </div>

          ${
            notes.trim()
              ? `
          <div class="notes-box">
            <strong>Observações:</strong> ${notes}
          </div>`
              : ''
          }

          <div class="signature-section">
            <div class="sig-line">
              Assinatura do Cliente (${customerName.trim() || 'Cliente'})
            </div>
            <div class="sig-line">
              Vendedor (${sellerName.trim() || 'Assinatura'})
            </div>
          </div>
        `
          : '';

        return `
        <div class="order-a4-sheet">
          <div class="sheet-top-content">
            ${headerHtml}
            <div class="items-list-header">
              <span>PRODUTOS SELECIONADOS</span>
              <span>SUBTOTAL</span>
            </div>
          </div>

          <div class="items-container ${pData.items.length >= 10 ? 'items-container-dense' : ''}">
            ${pageItemsHtml}
          </div>

          ${summaryHtml ? `<div class="summary-wrapper">${summaryHtml}</div>` : ''}

          <div class="doc-footer">
            <span>Reval Atacado de Papelaria • Pedido #${orderNumber} • ${currentDateFormatted}</span>
            <span>Página ${pIdx + 1} de ${totalPages}</span>
          </div>
        </div>
      `;
      })
      .join('');

    const html = `
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Pedido_Reval_Atacado_${(customerName || 'Cliente').replace(/\s+/g, '_')}</title>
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
          body {
            background-color: #f1f5f9;
            color: #0f172a;
            padding: 0;
            margin: 0;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .order-a4-sheet {
            box-sizing: border-box;
            width: 210mm;
            min-height: 297mm;
            height: 297mm;
            max-height: 297mm;
            margin: 15px auto;
            background: #ffffff;
            padding: 8mm 14mm 6mm 14mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            page-break-after: always;
            break-after: page;
            box-shadow: 0 4px 16px rgba(0,0,0,0.12);
            overflow: hidden;
          }
          .order-a4-sheet:last-child {
            page-break-after: avoid;
            break-after: avoid;
          }
          .sheet-top-content {
            flex-shrink: 0;
          }
          .items-container {
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            flex: 1;
            min-height: 0;
            gap: 6px;
            margin: 4px 0 10px 0;
          }
          .items-container-dense {
            gap: 4px !important;
            margin: 3px 0 8px 0 !important;
          }
          .order-item-card {
            display: flex;
            align-items: center;
            flex-shrink: 0;
            min-height: 46px;
            gap: 10px;
            padding: 4px 10px;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            page-break-inside: avoid;
            break-inside: avoid;
            box-sizing: border-box;
          }
          .items-container-dense .order-item-card {
            padding: 3px 8px !important;
            gap: 8px !important;
            min-height: 42px !important;
          }
          .summary-wrapper {
            flex-shrink: 0;
            margin-top: 4px;
          }
          .header-banner {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            border-bottom: 2.5px solid #1e3a8a;
            padding-bottom: 8px;
            margin-bottom: 12px;
          }
          .conf-badge {
            font-size: 9px;
            font-weight: 900;
            background: #eff6ff;
            color: #1e3a8a;
            padding: 2px 6px;
            border-radius: 4px;
            border: 1px solid #bfdbfe;
            display: inline-block;
            margin-bottom: 3px;
          }
          .header-title-box h1 {
            font-size: 22px;
            font-weight: 900;
            color: #1e3a8a;
            text-transform: uppercase;
            letter-spacing: -0.5px;
            line-height: 1.1;
          }
          .header-title-box p {
            font-size: 11px;
            color: #64748b;
            font-weight: 600;
            margin-top: 2px;
          }
          .header-logo-box {
            display: flex;
            flex-direction: column;
            align-items: flex-end;
          }
          .header-logo {
            max-height: 34px;
            width: auto;
          }
          .seller-sub {
            font-size: 9.5px;
            color: #64748b;
            font-weight: 600;
            margin-top: 3px;
          }
          .header-banner-compact {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #1e3a8a;
            padding-bottom: 6px;
            margin-bottom: 10px;
          }
          .compact-title {
            font-size: 12px;
            font-weight: 900;
            color: #1e3a8a;
            margin-right: 12px;
          }
          .compact-customer {
            font-size: 11px;
            color: #475569;
          }
          .header-logo-compact {
            max-height: 22px;
            width: auto;
          }
          .customer-card {
            background-color: #f8fafc;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            padding: 10px 14px;
            margin-bottom: 12px;
            display: grid;
            grid-template-columns: 2fr 1fr 1fr;
            gap: 6px 14px;
            font-size: 11px;
          }
          .info-group strong {
            color: #64748b;
            font-size: 9.5px;
            text-transform: uppercase;
            display: block;
            margin-bottom: 1.5px;
          }
          .info-group span {
            font-size: 12px;
            font-weight: 700;
            color: #0f172a;
          }
          .customer-name-highlight {
            font-size: 14px !important;
            color: #1e3a8a !important;
          }
          .status-badge {
            display: inline-block;
            background: #dcfce7;
            color: #166534;
            border: 1px solid #86efac;
            padding: 1px 6px;
            border-radius: 4px;
            font-size: 10px !important;
            font-weight: 800 !important;
          }
          .items-list-header {
            display: flex;
            justify-content: space-between;
            font-size: 10px;
            font-weight: 800;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            padding-bottom: 4px;
            border-bottom: 1px solid #e2e8f0;
            margin-bottom: 8px;
          }
          .items-container {
            display: flex;
            flex-direction: column;
            gap: 6px;
            margin-bottom: 10px;
          }
          .items-container-dense {
            gap: 4px !important;
            margin-bottom: 6px !important;
          }
          .items-container-dense .order-item-card {
            padding: 4px 8px !important;
            gap: 10px !important;
          }
          .items-container-dense .item-thumb-box {
            width: 44px !important;
            height: 44px !important;
          }
          .order-item-card {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 6px 10px;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .item-thumb-box {
            width: 44px;
            height: 44px;
            border: 1px solid #e2e8f0;
            border-radius: 6px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #f8fafc;
            flex-shrink: 0;
            overflow: hidden;
            padding: 2px;
          }
          .item-thumb-box img {
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
          }
          .item-content {
            flex: 1;
            min-width: 0;
          }
          .item-header-row {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-bottom: 2px;
          }
          .code-badge {
            background-color: #0f172a;
            color: #ffffff;
            font-size: 9px;
            font-weight: 900;
            padding: 1.5px 5px;
            border-radius: 4px;
            text-transform: uppercase;
            flex-shrink: 0;
          }
          .item-title {
            font-size: 11.5px;
            font-weight: 700;
            color: #0f172a;
            line-height: 1.2;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .item-meta-row {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 10px;
            font-size: 10.5px;
            color: #475569;
          }
          .unit-badge {
            background-color: #fef08a;
            border: 1px solid #facc15;
            color: #854d0e;
            font-size: 9.5px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 4px;
          }
          .item-pricing-box {
            text-align: right;
            flex-shrink: 0;
            min-width: 85px;
          }
          .qty-pill {
            font-size: 10.5px;
            color: #3b82f6;
            margin-bottom: 1.5px;
          }
          .qty-pill strong {
            background-color: #eff6ff;
            border: 1px solid #bfdbfe;
            padding: 1px 5px;
            border-radius: 3px;
            color: #1d4ed8;
            font-weight: 800;
          }
          .subtotal-val {
            font-size: 13px;
            font-weight: 900;
            color: #0f172a;
          }
          .order-summary-box {
            background-color: #f8fafc;
            border: 1.5px solid #cbd5e1;
            border-radius: 8px;
            padding: 10px 16px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 10px;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .summary-details {
            font-size: 11px;
            color: #475569;
            line-height: 1.4;
          }
          .terms-txt {
            font-size: 9.5px;
            color: #94a3b8;
            margin-top: 2px;
          }
          .summary-grand-total {
            text-align: right;
          }
          .summary-grand-total span {
            font-size: 10px;
            color: #64748b;
            font-weight: 700;
            text-transform: uppercase;
            display: block;
          }
          .summary-grand-total strong {
            font-size: 22px;
            font-weight: 900;
            color: #1e3a8a;
          }
          .notes-box {
            margin-top: 8px;
            padding: 6px 10px;
            background: #ffffff;
            border: 1px dashed #cbd5e1;
            border-radius: 6px;
            font-size: 10.5px;
            color: #475569;
          }
          .signature-section {
            margin-top: 22px;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 30px;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .sig-line {
            border-top: 1px solid #94a3b8;
            text-align: center;
            padding-top: 4px;
            font-size: 10.5px;
            font-weight: 600;
            color: #475569;
          }
          .sig-sub {
            display: block;
            font-size: 9px;
            color: #94a3b8;
            font-weight: normal;
          }
          .doc-footer {
            border-top: 1px solid #e2e8f0;
            padding-top: 6px;
            display: flex;
            justify-content: space-between;
            font-size: 9.5px;
            color: #94a3b8;
          }
          @media print {
            .no-print { display: none !important; }
            body { padding: 0 !important; background: #ffffff !important; }
            .order-a4-sheet {
              margin: 0 !important;
              box-shadow: none !important;
              width: 100% !important;
              max-width: 100% !important;
              height: 297mm !important;
              max-height: 297mm !important;
              padding: 8mm 14mm 6mm 14mm !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          }
        </style>
      </head>
      <body>
        <div class="no-print" style="position: sticky; top: 0; background: #1e3a8a; color: white; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; z-index: 1000; box-shadow: 0 2px 8px rgba(0,0,0,0.15);">
          <div>
            <span style="font-weight: 900; font-size: 14px;">Pré-visualização do Pedido em PDF</span>
            <span style="font-size: 12px; opacity: 0.85; margin-left: 10px;">• ${customerName || 'Cliente'}</span>
          </div>
          <button onclick="window.print()" style="background: #10b981; color: white; border: none; padding: 8px 18px; border-radius: 8px; font-weight: bold; font-size: 12px; cursor: pointer;">Imprimir / Salvar como PDF</button>
        </div>

        ${pagesHtml}

        <script>
          window.addEventListener('load', () => {
            setTimeout(() => {
              window.print();
            }, 300);
          });
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  // Helper to generate the exact PDF document from the on-screen rendered pages
  const generatePdfDocument = async (): Promise<{
    doc: jsPDF;
    filename: string;
    file: File;
    blob: Blob;
  }> => {
    const container = pagesContainerRef.current;
    if (!container) throw new Error('Container do pedido não encontrado');

    const pageSheets = container.querySelectorAll<HTMLElement>('.order-screen-page-sheet');
    if (pageSheets.length === 0) throw new Error('Nenhuma página do pedido encontrada');

    const doc = new jsPDF({
      orientation: 'p',
      unit: 'mm',
      format: 'a4',
    });

    for (let i = 0; i < pageSheets.length; i++) {
      setGenerationProgress(`Renderizando página ${i + 1} de ${pageSheets.length}...`);
      const sheetEl = pageSheets[i];

      // Capture calibrated high-resolution JPEG of the exact A4 sheet element
      // Calibrated to exact standard A4 proportions (794x1123 @ 2x = 1588x2246 px)
      const imgData = await toJpeg(sheetEl, {
        quality: 0.98,
        pixelRatio: 2,
        width: 794,
        height: 1123,
        canvasWidth: 1588,
        canvasHeight: 2246,
        backgroundColor: '#ffffff',
        filter: (node) => {
          if (node instanceof HTMLElement && node.classList.contains('no-print')) {
            return false;
          }
          return true;
        },
      });

      if (i > 0) {
        doc.addPage();
      }

      // Add 100% exact page snapshot filling A4 (210mm x 297mm)
      doc.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    }

    setGenerationProgress('Finalizando arquivo PDF...');
    const safeCustomer = (customerName.trim() || 'Cliente').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `Pedido_Reval_${safeCustomer}_${orderNumber}.pdf`;
    const blob = doc.output('blob');
    const file = new File([blob], filename, { type: 'application/pdf' });

    return { doc, filename, file, blob };
  };

  // DIRECT PDF DOWNLOAD: Saves the exact rendered DOM sheets to PDF file
  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    setGenerationProgress('Preparando páginas...');

    try {
      const pdfData = await generatePdfDocument();
      pdfData.doc.save(pdfData.filename);

      setSaveSuccessMessage(true);
      setTimeout(() => setSaveSuccessMessage(false), 4000);
    } catch (err) {
      console.error('Erro na captura do PDF exato:', err);
      // Fallback directly to native print/PDF window
      handleOpenPrintWindow();
    } finally {
      setIsGeneratingPdf(false);
      setGenerationProgress('');
    }
  };

  // Copy order formatted text to clipboard
  const handleCopyOrder = () => {
    const header =
      `📦 *PEDIDO REVAL ATACADO*\n` +
      `👤 *Cliente:* ${customerName.trim() || 'Cliente Consumidor'}\n` +
      `📅 *Data:* ${currentDateFormatted}\n` +
      (orderStatus ? `📌 *Status:* ${orderStatus.trim()}\n` : '') +
      (sellerName ? `💼 *Vendedor:* ${sellerName.trim()}\n` : '') +
      (paymentTerms ? `💳 *Condição:* ${paymentTerms}\n` : '') +
      `--------------------------------\n`;

    const itemsText = items
      .map((item, idx) => {
        const subtotal = item.product.price * item.quantity;
        return (
          `${idx + 1}. *[Cód ${item.product.code}]* ${item.product.description}\n` +
          `   Qtd: *${item.quantity}* × ${item.product.priceFormatted} = *${formatBRL(subtotal)}* (${item.product.packaging})`
        );
      })
      .join('\n\n');

    const footer =
      `\n--------------------------------\n` +
      `📦 *Total de Itens:* ${distinctItemsCount} (${totalUnits} unidades)\n` +
      `💰 *VALOR TOTAL DO PEDIDO:* *${formatBRL(grandTotal)}*`;

    navigator.clipboard.writeText(`${header}\n${itemsText}\n${footer}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // Send directly to WhatsApp with the exact PDF attached or downloaded to selected contact
  const handleSendWhatsApp = async () => {
    setIsGeneratingPdf(true);
    setGenerationProgress('Preparando PDF para WhatsApp...');

    try {
      const pdfData = await generatePdfDocument();

      // Clean phone number for direct contact chat
      const digitsOnly = customerPhone.replace(/\D/g, '');
      const fullPhone = digitsOnly
        ? digitsOnly.startsWith('55')
          ? digitsOnly
          : `55${digitsOnly}`
        : '';

      const header =
        `📦 *PEDIDO REVAL ATACADO* - *#${orderNumber}*\n` +
        `👤 *Cliente:* ${customerName.trim() || 'Cliente Consumidor'}\n` +
        `📅 *Data:* ${currentDateFormatted}\n` +
        (orderStatus ? `📌 *Status:* ${orderStatus.trim()}\n` : '') +
        (sellerName ? `💼 *Vendedor:* ${sellerName.trim()}\n` : '') +
        (paymentTerms ? `💳 *Condição:* ${paymentTerms}\n` : '') +
        `💰 *TOTAL DO PEDIDO:* *${formatBRL(grandTotal)}*\n\n` +
        `📄 *Segue o documento PDF oficial com todos os itens deste pedido.*`;

      // Check if browser supports Web Share API with files (Android, iOS Safari, etc.)
      const canShareFile =
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [pdfData.file] });

      if (canShareFile) {
        try {
          await navigator.share({
            files: [pdfData.file],
            title: `Pedido Reval #${orderNumber}`,
            text: header,
          });
          setSaveSuccessMessage(true);
          setTimeout(() => setSaveSuccessMessage(false), 4000);
          return;
        } catch (shareErr: any) {
          if (shareErr.name === 'AbortError') {
            return; // User cancelled share sheet
          }
          console.warn('Web Share com arquivo falhou, prosseguindo com fallback direto:', shareErr);
        }
      }

      // FALLBACK for Desktop / Browsers without File Share:
      // 1. Automatically download the PDF file so it is ready on user's device
      pdfData.doc.save(pdfData.filename);

      // 2. Open WhatsApp Web / App directly to the selected contact with prefilled message
      const encodedMsg = encodeURIComponent(header);
      const whatsappUrl = fullPhone
        ? `https://api.whatsapp.com/send?phone=${fullPhone}&text=${encodedMsg}`
        : `https://api.whatsapp.com/send?text=${encodedMsg}`;

      window.open(whatsappUrl, '_blank');

      // 3. Show helpful on-screen confirmation banner
      setWhatsAppNotice(
        `PDF baixado automaticamente! A conversa do WhatsApp foi aberta para você anexar o pedido a ${customerName.trim() || 'o contato'}.`
      );
      setTimeout(() => setWhatsAppNotice(null), 8000);
    } catch (err) {
      console.error('Erro ao enviar pedido para o WhatsApp:', err);
      // Fallback: open WhatsApp directly
      const cleanDigits = customerPhone.replace(/\D/g, '');
      const fullPhone = cleanDigits
        ? cleanDigits.startsWith('55')
          ? cleanDigits
          : `55${cleanDigits}`
        : '';
      const fallbackUrl = fullPhone
        ? `https://api.whatsapp.com/send?phone=${fullPhone}`
        : `https://api.whatsapp.com/send`;
      window.open(fallbackUrl, '_blank');
    } finally {
      setIsGeneratingPdf(false);
      setGenerationProgress('');
    }
  };

  return (
    <div
      id="order-pdf-modal-backdrop"
      className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/75 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto animate-fade-in"
      onClick={onClose}
    >
      <div
        id="order-pdf-modal-panel"
        className="relative w-full max-w-5xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl flex flex-col max-h-[94vh] overflow-hidden border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="px-5 py-3.5 bg-[#1E3A8A] text-white flex items-center justify-between border-b border-blue-950 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/10 text-white">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight text-white leading-tight">
                Gerar Pedido em PDF
              </h2>
              <p className="text-xs text-blue-100 flex items-center gap-2">
                <span>
                  {totalPages} {totalPages === 1 ? 'página' : 'páginas'} • {totalUnits} volumes • Total:{' '}
                  {formatBRL(grandTotal)}
                </span>
                {isLoadingImages && (
                  <span className="inline-flex items-center gap-1 bg-white/15 px-2 py-0.5 rounded text-[11px] text-white">
                    <Loader2 className="w-3 h-3 animate-spin" /> Verificando fotos...
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-close-order-pdf-modal"
              type="button"
              onClick={onClose}
              className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Client details form toolbar */}
        <div className="bg-slate-50 dark:bg-slate-850 p-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {/* Nome do Cliente */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Nome do Cliente / Razão Social *</span>
              </label>
              <input
                id="input-order-customer-name"
                type="text"
                list="clients-autocomplete-list"
                value={customerName}
                onChange={(e) => handleCustomerNameChange(e.target.value)}
                placeholder="Ex: Papelaria Modelo / João Santos"
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-2xs"
                autoFocus
              />
              <datalist id="clients-autocomplete-list">
                {registeredClients.map((c) => (
                  <option key={c.id} value={c.razaoSocial}>
                    {[c.telefone ? `Tel: ${c.telefone}` : '', c.cidade, c.obs].filter(Boolean).join(' • ')}
                  </option>
                ))}
              </datalist>
            </div>

            {/* Telefone / Contato */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Telefone / WhatsApp</span>
              </label>
              <input
                id="input-order-customer-phone"
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="(00) 00000-0000"
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
            </div>

            {/* Condição de Pagamento */}
            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Pagamento</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowPaymentPicker(!showPaymentPicker)}
                  className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 cursor-pointer"
                  title="Ver tabela organizada de condições Reval"
                >
                  {showPaymentPicker ? 'Ocultar' : 'Tabela Reval'}
                </button>
              </div>
              <input
                id="input-order-payment-terms"
                type="text"
                list="order-payment-terms-presets"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                placeholder="Ex: 30 dias / À vista / PIX"
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
              <datalist id="order-payment-terms-presets">
                <option value="À vista / PIX" />
                {paymentGroups.map((grp) =>
                  grp.options.map((opt) => (
                    <option
                      key={opt.id}
                      value={opt.minAmountText ? `${opt.name} (${opt.minAmountText})` : opt.name}
                    >
                      {grp.title}
                    </option>
                  ))
                )}
              </datalist>
            </div>

            {/* Vendedor (Editável) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Vendedor *</span>
              </label>
              <input
                id="input-order-seller-name"
                type="text"
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
                placeholder="Nome do vendedor"
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
            </div>

            {/* Status do Pedido (Editável) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Status do Pedido</span>
              </label>
              <input
                id="input-order-status"
                type="text"
                list="order-status-presets"
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value)}
                placeholder="Ex: Emitido para Faturamento"
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
              <datalist id="order-status-presets">
                <option value="Emitido para Faturamento" />
                <option value="Orçamento / Cotação" />
                <option value="Aguardando Confirmação" />
                <option value="Pedido Confirmado" />
                <option value="Em Separação" />
                <option value="Faturado" />
                <option value="Pago" />
                <option value="Cancelado" />
              </datalist>
            </div>
          </div>

          {/* Quick Payment Conditions Picker Panel */}
          {showPaymentPicker && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 animate-fade-in space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase text-[#1E3A8A] dark:text-blue-400 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Tabela Comercial de Formas de Pagamento Reval</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  Clique em uma opção para selecionar
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
                {paymentGroups.map((grp) => {
                  const isEligible = grp.minAmount ? grandTotal >= grp.minAmount : true;
                  return (
                    <div
                      key={grp.id}
                      className={`p-2.5 rounded-xl border transition-all ${
                        isEligible
                          ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 shadow-2xs'
                          : 'bg-slate-100/70 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800/60 opacity-80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-200 truncate">
                          {grp.title}
                        </span>
                        {grp.minAmount && (
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              isEligible
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
                            }`}
                          >
                            {isEligible ? 'Elegível' : 'Abaixo do mín.'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {grp.options.map((opt) => {
                          const optionValue = opt.minAmountText ? `${opt.name} (${opt.minAmountText})` : opt.name;
                          const isSelected = paymentTerms === optionValue || paymentTerms === opt.name;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setPaymentTerms(optionValue);
                                setShowPaymentPicker(false);
                              }}
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-[#1E3A8A] text-white shadow-2xs'
                                  : 'bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200 hover:bg-blue-100 dark:hover:bg-blue-950/60 hover:text-blue-900 dark:hover:text-blue-200'
                              }`}
                            >
                              {opt.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Live Document Preview Scrollable Area */}
        <div className="flex-1 overflow-x-auto overflow-y-auto p-3 sm:p-6 bg-slate-200 dark:bg-slate-950 flex flex-col items-center">
          {/* Mobile Resolution and Format Indicator */}
          <div className="w-full max-w-[794px] flex items-center justify-between mb-3 text-xs text-slate-600 dark:text-slate-400 px-1 shrink-0">
            <span className="font-semibold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
              Resolução A4 Calibrada (210×297mm • Alta Definição)
            </span>
            <span className="text-[11px] text-slate-500 font-medium">
              {totalPages} {totalPages === 1 ? 'página' : 'páginas'}
            </span>
          </div>

          {/* Printable Document Container containing exact A4 pages */}
          <div
            id="order-printable-document"
            ref={pagesContainerRef}
            className="flex flex-col items-center gap-6"
            style={{ width: '794px', minWidth: '794px' }}
          >
            {pagesData.map((pageData, pIdx) => {
              return (
                <div
                  key={`order-page-${pIdx}`}
                  id={`order-page-${pIdx}`}
                  className="order-screen-page-sheet bg-white text-slate-900 shadow-xl border border-slate-300 rounded-none flex flex-col justify-between shrink-0 overflow-hidden relative"
                  style={{
                    boxSizing: 'border-box',
                    width: '794px',
                    minWidth: '794px',
                    maxWidth: '794px',
                    height: '1123px',
                    minHeight: '1123px',
                    maxHeight: '1123px',
                    padding: '24px 34px 18px 34px',
                    pageBreakAfter: pIdx === totalPages - 1 ? 'avoid' : 'always',
                    breakAfter: pIdx === totalPages - 1 ? 'avoid' : 'page',
                  }}
                >
                  {/* Top Header Section */}
                  <div className="shrink-0">
                    {pageData.isFirst ? (
                      <>
                        {/* Header Document Banner */}
                        <div className="flex flex-row items-center justify-between pb-3.5 border-b-2 border-[#1E3A8A] gap-4 mb-3.5">
                          <div>
                            <h1 className="text-2xl font-black text-[#1E3A8A] tracking-tight">
                              Pedido Reval Atacado
                            </h1>
                          </div>

                          <div className="flex flex-col items-end shrink-0">
                            <img
                              src={REVAL_LOGO_DATA_URI}
                              alt="Reval Atacado"
                              className="h-8.5 w-auto max-w-[140px] object-contain"
                            />
                            <span className="text-[10px] text-slate-400 font-semibold mt-1">
                              Vendedor: {sellerName.trim() || 'Reval Atacado'}
                            </span>
                          </div>
                        </div>

                        {/* Customer & Order Metadata Card */}
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 grid grid-cols-3 gap-2 text-xs mb-3">
                          <div className="col-span-2">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                              Cliente / Razão Social
                            </span>
                            <strong className="text-sm font-black text-[#1E3A8A] block">
                              {customerName.trim() ? customerName : 'Cliente Consumidor (Digite acima)'}
                            </strong>
                            {customerPhone && (
                              <span className="text-[11px] text-slate-600 block mt-0.5">
                                Contato: <strong>{customerPhone}</strong>
                              </span>
                            )}
                          </div>

                          <div className="col-span-1">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                              Data & Horário
                            </span>
                            <strong className="text-slate-800">{currentDateFormatted}</strong>
                          </div>

                          <div className="col-span-1">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                              Condição de Pagamento
                            </span>
                            <strong className="text-slate-800">{paymentTerms || 'A combinar'}</strong>
                          </div>

                          <div className="col-span-1">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                              Vendedor
                            </span>
                            <strong className="text-slate-800">{sellerName.trim() || 'Não informado'}</strong>
                          </div>

                          <div className="col-span-1">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                              Status do Pedido
                            </span>
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              {orderStatus.trim() || 'Emitido para Faturamento'}
                            </span>
                          </div>
                        </div>
                      </>
                    ) : (
                      /* Compact Header for subsequent pages */
                      <div className="flex flex-row items-center justify-between pb-2.5 border-b-2 border-[#1E3A8A] mb-3">
                        <div>
                          <span className="text-xs font-black text-[#1E3A8A] tracking-tight uppercase">
                            Pedido Reval Atacado
                          </span>
                          <span className="text-xs text-slate-600 ml-3">
                            Cliente: <strong>{customerName.trim() || 'Cliente Consumidor'}</strong>
                          </span>
                        </div>
                        <img
                          src={REVAL_LOGO_DATA_URI}
                          alt="Reval Atacado"
                          className="h-5 w-auto object-contain"
                        />
                      </div>
                    )}

                    {/* Table Title Row */}
                    <div className="flex flex-row items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider pb-1 border-b border-slate-200 mb-1.5">
                      <span>
                        Produtos Selecionados ({pageData.items.length}{' '}
                        {pageData.items.length === 1 ? 'item' : 'itens'})
                      </span>
                      <span>Subtotal</span>
                    </div>
                  </div>

                  {/* Items List - organized and harmonious layout with products close to each other */}
                  <div className="flex-1 flex flex-col justify-start gap-1.5 min-h-0 my-1 overflow-hidden">
                    {pageData.items.map((item) => {
                      const subtotal = item.product.price * item.quantity;
                      const imgSrc = getProductImage(item.product);
                      const isDense = pageData.items.length >= 8;
                      return (
                        <div
                          key={`sheet-item-${item.product.code}`}
                          className={`flex-none min-h-[46px] flex flex-row items-center gap-2.5 bg-white border border-slate-200 rounded-lg px-3 ${
                            isDense ? 'py-1' : 'py-1.5'
                          }`}
                          style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                        >
                          {/* Product Thumbnail with verified image */}
                          <div className={`${isDense ? 'w-10 h-10' : 'w-12 h-12'} rounded-md border border-slate-200 bg-slate-50 p-0.5 flex items-center justify-center shrink-0 overflow-hidden`}>
                            <img
                              src={imgSrc}
                              alt={item.product.description}
                              className="max-h-full max-w-full object-contain"
                              loading="eager"
                              onError={(e) => {
                                const target = e.currentTarget;
                                target.onerror = null;
                                target.src = createProductCodeSvgPlaceholder(item.product);
                              }}
                            />
                          </div>

                          {/* Product Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-row items-center gap-1.5 mb-0.5">
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-slate-900 text-white uppercase tracking-wider">
                                CÓD: {item.product.code}
                              </span>
                              {item.product.category && (
                                <span className="text-[9.5px] text-slate-500 font-medium truncate inline">
                                  • {item.product.category}
                                </span>
                              )}
                            </div>

                            <h3 className="text-xs font-bold text-slate-900 leading-tight truncate">
                              {item.product.description}
                            </h3>

                            <div className="flex flex-row items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-[10.5px] text-slate-600">
                              <span>
                                Embalagem: <strong className="text-slate-800">{item.product.packaging}</strong>
                              </span>
                              <span>
                                Preço: <strong className="text-slate-800">{item.product.priceFormatted}</strong>
                              </span>
                              {item.product.isMultiple && item.product.unitPriceFormatted && (
                                <span className="text-[9px] font-black text-amber-900 bg-yellow-200 border border-yellow-300 px-1 py-0.2 rounded">
                                  Unit: {item.product.unitPriceFormatted}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Quantity & Subtotal */}
                          <div className="text-right shrink-0 min-w-[90px]">
                            <div className="mb-0.5">
                              <span className="text-[10px] text-slate-500 font-semibold mr-1">Qtd:</span>
                              <span className="inline-block px-1.5 py-0.2 bg-blue-50 border border-blue-200 rounded text-xs font-black text-blue-700">
                                {item.quantity}
                              </span>
                            </div>
                            <div className="text-sm font-black text-slate-900">
                              {formatBRL(subtotal)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Summary & Signatures only on final page */}
                  {pageData.isLast && (
                    <div className="shrink-0 mt-1">
                      {/* Grand Total Order Summary Box */}
                      <div
                        className="bg-slate-50 border-2 border-slate-300 rounded-xl p-2.5 flex flex-row items-center justify-between gap-3"
                        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                      >
                        <div className="space-y-0.5 text-xs text-slate-500">
                          <div className="text-[11px] text-slate-500 font-medium">
                            Preços e condições válidos conforme catálogo Reval vigente.
                          </div>
                        </div>

                        <div className="text-right pt-0 w-auto">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Valor Total do Pedido
                          </span>
                          <span className="text-xl font-black text-[#1E3A8A] tracking-tight">
                            {formatBRL(grandTotal)}
                          </span>
                        </div>
                      </div>

                      {/* Optional Notes */}
                      {notes && (
                        <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 mt-1">
                          <strong>Observações:</strong> {notes}
                        </div>
                      )}

                      {/* Signatures section */}
                      <div
                        className="pt-2.5 grid grid-cols-2 gap-8 text-center text-xs text-slate-500"
                        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                      >
                        <div>
                          <div className="border-t border-slate-400 pt-1 font-semibold">
                            {customerName.trim() ? customerName : 'Assinatura do Cliente'}
                          </div>
                        </div>
                        <div>
                          <div className="border-t border-slate-400 pt-1 font-semibold">
                            {sellerName.trim() ? sellerName : 'Assinatura do Vendedor'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Sheet Bottom Footer */}
                  <div className="shrink-0 pt-2 border-t border-slate-200 text-center text-[10px] text-slate-400 flex flex-row justify-between items-center gap-1 mt-auto bg-white z-10">
                    <span>Reval Atacado de Papelaria • Pedido #{orderNumber}</span>
                    <span>
                      Página {pIdx + 1} de {totalPages}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Action Footer */}
        <div className="p-3 sm:p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              id="btn-order-copy-text"
              type="button"
              onClick={handleCopyOrder}
              className="h-10 px-3.5 flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700 dark:text-emerald-400">Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-slate-500" />
                  <span>Copiar Resumo</span>
                </>
              )}
            </button>

            <button
              id="btn-order-send-whatsapp"
              type="button"
              onClick={handleSendWhatsApp}
              disabled={isGeneratingPdf}
              className="h-10 px-4 flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
              title="Gerar e enviar o documento PDF diretamente pelo WhatsApp para o contato"
            >
              {isGeneratingPdf ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Preparando PDF...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Enviar WhatsApp (com PDF)</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {saveSuccessMessage && (
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 animate-fade-in">
                <Check className="w-4 h-4" /> Salvo com sucesso!
              </span>
            )}
            {whatsAppNotice && (
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1.5 animate-fade-in bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-xl">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate max-w-xs">{whatsAppNotice}</span>
              </span>
            )}

            <button
              id="btn-order-open-print-window"
              type="button"
              onClick={handleOpenPrintWindow}
              className="h-10 px-4 flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
              title="Abrir página dedicada pronta para salvar ou imprimir PDF"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / Salvar em PDF</span>
            </button>

            <button
              id="btn-order-download-direct-pdf"
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf}
              className="h-10 px-4 flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-md shadow-blue-600/20 cursor-pointer disabled:opacity-50"
              title="Salvar o arquivo PDF com fotos fiéis a cada produto"
            >
              {isGeneratingPdf ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{generationProgress || 'Gerando...'}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Baixar PDF (Conforme Tela)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
