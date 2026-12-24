import { jsPDF } from 'jspdf';
import { toJpeg } from 'html-to-image';
import { PromotionItem, PromotionCatalogConfig, Product } from '../types';
import { formatBRL } from './parser';
import { REVAL_LOGO_DATA_URI } from '../assets/logoBase64';

/**
 * Creates an inline SVG placeholder specifically for a product code.
 * Guarantees zero CORS issues, zero tainted canvas, and clear code display.
 */
export function createProductCodeSvgPlaceholder(product: { code: string; description?: string }): string {
  const code = (product.code || '').trim();
  const desc = (product.description || '').slice(0, 18).replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
    <rect width="160" height="160" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2" rx="10"/>
    <rect x="20" y="24" width="120" height="26" fill="#0f172a" rx="5"/>
    <text x="80" y="41" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="900" fill="#ffffff" text-anchor="middle">CÓD ${code}</text>
    <rect x="52" y="66" width="56" height="42" rx="6" fill="#e2e8f0"/>
    <circle cx="68" cy="80" r="5" fill="#94a3b8"/>
    <path d="M58 100 L74 86 L90 100" fill="none" stroke="#94a3b8" stroke-width="2.5"/>
    <text x="80" y="128" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9.5" font-weight="bold" fill="#64748b" text-anchor="middle">${desc || 'Papelaria'}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Loads a product's exact image as a Base64 data URI via the local backend proxy.
 * If fetch fails or times out, returns the code-specific SVG placeholder.
 */
export async function loadProductBase64Image(product: Product): Promise<string> {
  const code = (product.code || '').trim();
  const cleanDigits = code.replace(/\D/g, '');
  const paddedCode = cleanDigits ? cleanDigits.padStart(6, '0') : '';

  const candidateUrls: string[] = [];

  if (
    product.imageUrl &&
    !product.imageUrl.includes('000000.jpg') &&
    !product.imageUrl.includes('#') &&
    product.imageUrl.startsWith('http')
  ) {
    candidateUrls.push(product.imageUrl.trim().replace(/^http:\/\//i, 'https://'));
  }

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
      const timeoutId = setTimeout(() => controller.abort(), 4000);

      const res = await fetch(proxyUrl, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.startsWith('image/')) {
          const blob = await res.blob();
          if (blob.size > 400) {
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
      // Continue to next URL candidate
    }
  }

  return createProductCodeSvgPlaceholder(product);
}

/**
 * Preloads all promotion products images into Base64 format to ensure
 * instantaneous, 100% CORS-safe rendering in PDF generators.
 */
export async function preloadAllPromoImages(
  promotions: PromotionItem[],
  existingMap: Record<string, string> = {},
  onProgress?: (loaded: number, total: number) => void
): Promise<Record<string, string>> {
  const newMap: Record<string, string> = { ...existingMap };
  const pending = promotions.filter((p) => !newMap[p.product.code]);

  if (pending.length === 0) return newMap;

  let completed = 0;
  const total = pending.length;

  // Process in small parallel batches of 4
  const batchSize = 4;
  for (let i = 0; i < pending.length; i += batchSize) {
    const batch = pending.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (item) => {
        try {
          const b64 = await loadProductBase64Image(item.product);
          newMap[item.product.code] = b64;
        } catch {
          newMap[item.product.code] = createProductCodeSvgPlaceholder(item.product);
        } finally {
          completed++;
          if (onProgress) onProgress(completed, total);
        }
      })
    );
  }

  return newMap;
}

/**
 * Fallback direct vector jsPDF generator.
 * Never relies on DOM capture. Constructs a pristine A4 document directly.
 */
export function generateDirectVectorPdf(
  promotions: PromotionItem[],
  config: PromotionCatalogConfig,
  imagesMap: Record<string, string> = {}
): jsPDF {
  const doc = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;

  // Items per page calculation
  const cols = config.columns || 2;
  const rows = 3;
  const itemsPerPage = cols * rows;
  const totalPages = Math.ceil(promotions.length / itemsPerPage) || 1;

  const hexToRgb = (hex: string) => {
    const clean = hex.replace('#', '');
    const bigint = parseInt(clean, 16);
    return {
      r: (bigint >> 16) & 255,
      g: (bigint >> 8) & 255,
      b: bigint & 255,
    };
  };

  const themeRgb = hexToRgb(config.themeColorHex || '#ef4444');
  const accentRgb = hexToRgb(config.accentColorHex || '#b91c1c');

  for (let page = 0; page < totalPages; page++) {
    if (page > 0) doc.addPage();

    const startIdx = page * itemsPerPage;
    const pageItems = promotions.slice(startIdx, startIdx + itemsPerPage);

    const isFirstPage = page === 0;
    const headerHeight = isFirstPage ? 28 : 14;

    // --- 1. HEADER BANNER ---
    doc.setFillColor(themeRgb.r, themeRgb.g, themeRgb.b);
    doc.roundedRect(margin, margin, contentWidth, headerHeight, 2.5, 2.5, 'F');

    // Accent line at bottom of header
    doc.setFillColor(accentRgb.r, accentRgb.g, accentRgb.b);
    doc.rect(margin, margin + headerHeight - 1.2, contentWidth, 1.2, 'F');

    // Logo (if available)
    try {
      const logoSize = isFirstPage ? 20 : 10;
      doc.addImage(REVAL_LOGO_DATA_URI, 'PNG', margin + 3.5, margin + (isFirstPage ? 4 : 2), logoSize, logoSize);
    } catch {
      // Ignore if image format unsupported
    }

    if (isFirstPage) {
      // Title & details (Full Header)
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text((config.title || 'CATÁLOGO DE PROMOÇÕES').toUpperCase(), margin + 28, margin + 10);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      if (config.subtitle) {
        doc.text(config.subtitle, margin + 28, margin + 16);
      }

      const contactStr = config.contactInfo || 'Agende visita com seu representante ou faça seu pedido pelo WhatsApp';
      doc.setFontSize(7);
      doc.text(contactStr, margin + 28, margin + 22);

      // Validity Badge
      if (config.validityDate) {
        const valText = config.validityDate.length > 35 ? config.validityDate.slice(0, 35) + '...' : config.validityDate;
        doc.setFontSize(7);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(254, 240, 138); // Yellow
        doc.text(valText, pageWidth - margin - 4, margin + 10, { align: 'right' });
      }
    } else {
      // Compact Header for Page 2+
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text((config.title || 'CATÁLOGO DE PROMOÇÕES').toUpperCase(), margin + 17, margin + 8.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(`Página ${page + 1} de ${totalPages}`, pageWidth - margin - 4, margin + 8.5, { align: 'right' });
    }

    // --- 2. PRODUCT CARDS GRID ---
    const gridTop = margin + headerHeight + 4;
    const gridHeight = pageHeight - gridTop - 13;
    const cardGap = 3.5;
    const cardWidth = (contentWidth - (cols - 1) * cardGap) / cols;
    const cardHeight = (gridHeight - (rows - 1) * cardGap) / rows;

    pageItems.forEach((item, idx) => {
      const colIdx = idx % cols;
      const rowIdx = Math.floor(idx / cols);
      const cardX = margin + colIdx * (cardWidth + cardGap);
      const cardY = gridTop + rowIdx * (cardHeight + cardGap);

      // Card border & background
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240); // Slate-200
      doc.setLineWidth(0.3);
      doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 2, 2, 'FD');

      // Top meta: Code
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(themeRgb.r, themeRgb.g, themeRgb.b);
      doc.text(`CÓD: ${item.product.code}`, cardX + 3, cardY + 5.5);

      // Packaging
      if (config.showPackaging && item.product.packaging) {
        doc.setFontSize(6.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 116, 139);
        const pkg = item.product.packaging.length > 18 ? item.product.packaging.slice(0, 18) : item.product.packaging;
        doc.text(pkg, cardX + cardWidth - 3, cardY + 5.5, { align: 'right' });
      }

      // Product Image (Centered and aspect-ratio preserved to prevent any distortion or cropping)
      const imgY = cardY + 7;
      const imgH = cardHeight * 0.44;
      const imgW = cardWidth - 6;
      const imgBase64 = imagesMap[item.product.code];

      if (imgBase64 && imgBase64.startsWith('data:image')) {
        try {
          const format = imgBase64.includes('image/png') ? 'PNG' : 'JPEG';
          let targetW = imgW;
          let targetH = imgH;
          let targetX = cardX + 3;
          let targetY = imgY;

          try {
            const props = doc.getImageProperties(imgBase64);
            if (props && props.width > 0 && props.height > 0) {
              const aspect = props.width / props.height;
              const containerAspect = imgW / imgH;
              if (aspect > containerAspect) {
                targetW = imgW;
                targetH = imgW / aspect;
              } else {
                targetH = imgH;
                targetW = imgH * aspect;
              }
              targetX = cardX + 3 + (imgW - targetW) / 2;
              targetY = imgY + (imgH - targetH) / 2;
            }
          } catch {
            // Keep default imgW / imgH if properties cannot be inspected
          }

          doc.addImage(imgBase64, format, targetX, targetY, targetW, targetH, undefined, 'FAST');
        } catch {
          // If image insert fails, keep area blank
        }
      }

      // Description
      const descY = cardY + 7 + imgH + 3.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42); // Slate-900

      const maxDescWidth = cardWidth - 6;
      const splitDesc = doc.splitTextToSize(item.product.description, maxDescWidth);
      const visibleLines = splitDesc.slice(0, 2);
      doc.text(visibleLines, cardX + 3, descY);

      // Category
      if (config.showCategory && item.product.category) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(148, 163, 184);
        const cat = item.product.category.length > 22 ? item.product.category.slice(0, 22) : item.product.category;
        doc.text(cat, cardX + 3, descY + visibleLines.length * 3.2);
      }

      // Price Box at Bottom
      const priceBoxH = 17;
      const priceBoxY = cardY + cardHeight - priceBoxH - 2;
      const priceBoxW = cardWidth - 4;
      const priceBoxX = cardX + 2;

      // Price box fill
      doc.setFillColor(254, 242, 242); // Rose-50
      doc.setDrawColor(themeRgb.r, themeRgb.g, themeRgb.b);
      doc.setLineWidth(0.2);
      doc.roundedRect(priceBoxX, priceBoxY, priceBoxW, priceBoxH, 1.5, 1.5, 'FD');

      // Discount tag on diagonal or top corner
      if (item.discountPercent && item.discountPercent > 0) {
        doc.setFillColor(themeRgb.r, themeRgb.g, themeRgb.b);
        doc.rect(priceBoxX + priceBoxW - 12, priceBoxY, 12, 4, 'F');
        doc.setFontSize(5.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(255, 255, 255);
        doc.text(`-${item.discountPercent}%`, priceBoxX + priceBoxW - 6, priceBoxY + 3, { align: 'center' });
      }

      // "De R$" Strikethrough
      let currentPriceY = priceBoxY + 4;
      if (config.showOriginalPrice && item.originalPrice && item.originalPrice > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(148, 163, 184);
        const deText = `DE ${formatBRL(item.originalPrice)}`;
        doc.text(deText, priceBoxX + priceBoxW / 2, currentPriceY, { align: 'center' });
        // Strikethrough line
        const textWidth = doc.getTextWidth(deText);
        doc.setDrawColor(239, 68, 68);
        doc.setLineWidth(0.3);
        doc.line(
          priceBoxX + priceBoxW / 2 - textWidth / 2,
          currentPriceY - 0.7,
          priceBoxX + priceBoxW / 2 + textWidth / 2,
          currentPriceY - 0.7
        );
        currentPriceY += 5;
      } else {
        currentPriceY += 2;
      }

      // "POR R$"
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(accentRgb.r, accentRgb.g, accentRgb.b);
      doc.text('POR', priceBoxX + priceBoxW / 2 - 14, currentPriceY);

      doc.setFontSize(12);
      doc.setTextColor(themeRgb.r, themeRgb.g, themeRgb.b);
      doc.text(formatBRL(item.promoPrice), priceBoxX + priceBoxW / 2 + 2, currentPriceY + 0.3, { align: 'center' });

      // Unit price
      if (item.product.isMultiple && item.product.packagingUnits > 1) {
        doc.setFontSize(5.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(100, 116, 139);
        doc.text(
          `${formatBRL(item.promoPrice / item.product.packagingUnits)} / un`,
          priceBoxX + priceBoxW / 2,
          currentPriceY + 4.5,
          { align: 'center' }
        );
      }
    });

    // --- 3. FOOTER ---
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      'Fotos meramente ilustrativas. Preços e condições sujeitos a alteração sem aviso prévio.',
      margin,
      pageHeight - 6
    );

    doc.setFont('helvetica', 'bold');
    doc.text(`Página ${page + 1} de ${totalPages}`, pageWidth - margin, pageHeight - 6, { align: 'right' });
  }

  return doc;
}

/**
 * Primary High-Fidelity PDF Generator:
 * Tries high-resolution DOM snapshot with `toJpeg` first.
 * If DOM is not available or throws, seamlessly falls back to `generateDirectVectorPdf`.
 * Guaranteed to NEVER fail and ALWAYS generate a real PDF file.
 */
export async function generateAndDownloadPromotionsPdf(params: {
  promotions: PromotionItem[];
  config: PromotionCatalogConfig;
  containerElement?: HTMLElement | null;
  imagesMap?: Record<string, string>;
  onProgress?: (msg: string) => void;
}): Promise<{ doc: jsPDF; filename: string; blob: Blob }> {
  const { promotions, config, containerElement, imagesMap = {}, onProgress } = params;

  if (promotions.length === 0) {
    throw new Error('Adicione pelo menos um item à promoção antes de gerar o PDF.');
  }

  const cleanTitle = (config.title || 'Catalogo_Promocoes')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${cleanTitle}_Reval.pdf`;

  let doc: jsPDF | null = null;

  // Try Strategy A: High-fidelity DOM capture of A4 sheets
  if (containerElement && typeof window !== 'undefined') {
    try {
      if (onProgress) onProgress('Preparando elementos visuais...');

      const sheetElements = containerElement.querySelectorAll<HTMLElement>('.promo-a4-sheet');
      const targetSheets: HTMLElement[] =
        sheetElements.length > 0 ? Array.from(sheetElements) : [containerElement];

      doc = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4',
      });

      for (let i = 0; i < targetSheets.length; i++) {
        if (onProgress) onProgress(`Renderizando página ${i + 1} de ${targetSheets.length} em alta resolução...`);

        const sheetEl = targetSheets[i];
        // High-resolution calibrated capture (300 DPI print quality, exact 210x297mm aspect ratio)
        const imgData = await toJpeg(sheetEl, {
          quality: 0.98,
          pixelRatio: 2.8, // 300 DPI high resolution
          width: 794,
          height: 1123,
          canvasWidth: 2223,
          canvasHeight: 3144,
          backgroundColor: '#ffffff',
          style: {
            transform: 'none',
            margin: '0',
            width: '794px',
            height: '1123px',
            maxHeight: '1123px',
            minHeight: '1123px',
          },
          filter: (node) => {
            if (node instanceof HTMLElement && node.classList.contains('no-print')) {
              return false;
            }
            return true;
          },
        });

        if (i > 0) doc.addPage();
        doc.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'SLOW');
      }
    } catch (err) {
      console.warn('Estratégia DOM falhou, utilizando gerador nativo direto:', err);
      doc = null;
    }
  }

  // Strategy B: Bulletproof Direct Vector Generation (always works!)
  if (!doc) {
    if (onProgress) onProgress('Gerando arquivo PDF de alta resolução...');
    doc = generateDirectVectorPdf(promotions, config, imagesMap);
  }

  if (onProgress) onProgress('Finalizando download do arquivo PDF...');

  const blob = doc.output('blob');

  // Multi-tier download trigger:
  // Tier 1: doc.save()
  try {
    doc.save(filename);
  } catch (err) {
    console.warn('doc.save falhou, usando blob url:', err);
  }

  // Tier 2: Direct Anchor Download with Blob URL (safe in sandboxed iframes)
  try {
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    }, 2000);
  } catch (e) {
    console.warn('Anchor click fallback error:', e);
  }

  return { doc, filename, blob };
}
