import { Product } from '../types';
import { isProductOutOfStock } from './stockStorage';
import { getStatusBadges } from './statusBadgeHelper';

/**
 * Safely loads an image as an ImageBitmap or HTMLImageElement with CORS enabled.
 * Uses a multi-tier strategy supporting local server proxy, Vercel/Netlify functions, and public proxies.
 */
async function loadSafeImage(imageUrl: string): Promise<ImageBitmap | HTMLImageElement | null> {
  if (!imageUrl) return null;

  // Normalize to HTTPS
  const cleanUrl = imageUrl.trim().replace(/^http:\/\//i, 'https://');

  // Candidate URLs in priority order:
  // 1. Primary backend proxy (/api/image-proxy)
  // 2. Netlify serverless function (/.netlify/functions/image-proxy)
  // 3. Fallback proxies for static deployments (GitHub Pages, Jamstack)
  const candidateUrls: string[] = [
    cleanUrl.startsWith('/api/image-proxy')
      ? cleanUrl
      : `/api/image-proxy?url=${encodeURIComponent(cleanUrl)}`,
    `/.netlify/functions/image-proxy?url=${encodeURIComponent(cleanUrl)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(cleanUrl)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(cleanUrl)}`,
  ];

  for (const proxyUrl of candidateUrls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(proxyUrl, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        // Ensure not an HTML fallback page from SPA router
        if (!contentType.includes('text/html')) {
          const blob = await res.blob();
          if (blob.type.startsWith('image/') || blob.size > 200) {
            try {
              return await createImageBitmap(blob);
            } catch {
              // Fallback to Image element with object URL
              const img = await new Promise<HTMLImageElement | null>((resolve) => {
                const i = new Image();
                const objUrl = URL.createObjectURL(blob);
                i.onload = () => {
                  URL.revokeObjectURL(objUrl);
                  resolve(i);
                };
                i.onerror = () => {
                  URL.revokeObjectURL(objUrl);
                  resolve(null);
                };
                i.src = objUrl;
              });
              if (img) return img;
            }
          }
        }
      }
    } catch {
      // Continue to next proxy candidate
    }
  }

  // Final direct attempt with crossOrigin='anonymous'
  return new Promise((resolve) => {
    const directImg = new Image();
    directImg.crossOrigin = 'anonymous';
    directImg.onload = () => resolve(directImg);
    directImg.onerror = () => resolve(null);
    directImg.src = cleanUrl;
  });
}

/**
 * Helper to wrap text into multiple lines for Canvas rendering
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && i > 0) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

/**
 * Draws a rounded rectangle path
 */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Generates a complete, high-resolution graphic image of the product container card.
 *
 * Requirements:
 * - NO header banner (no "CATÁLOGO REVAL" or blue bar).
 * - NO footer banner (no "Oferta sujeita a confirmação...").
 * - Focuses strictly on the product card container contents:
 *   Image, Code, Category, Title, Embalagem/Fornecedor, and Price.
 * - 100% OPAQUE canvas (alpha: false, solid background) to prevent WhatsApp
 *   from prompting or pasting as a "figurinha" (sticker).
 */
export async function generateProductCardBlob(
  product: Product,
  mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg',
  isLowestUnitPrice = false,
  isOutOfStockParam?: boolean,
  isPriceHighlightedBlue = false
): Promise<Blob> {
  const scale = 2; // 2x Retina sharpness
  const baseWidth = 520;
  const isOutOfStock =
    isOutOfStockParam !== undefined ? isOutOfStockParam : isProductOutOfStock(product.code);

  // Measure dynamic text height for product title
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d')!;
  measureCtx.font = 'bold 19px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const titleLines = wrapText(measureCtx, product.description, baseWidth - 48);

  const titleHeight = titleLines.length * 26;
  const hasUnit = Boolean(product.isMultiple && product.unitPriceFormatted);
  const extraUnitHeight = hasUnit ? 44 : 0;
  // Precise height calculation without header and footer:
  // imgBoxY (20) + imgBoxH (300) + gap (18) + badges (26) + gap (14) +
  // title (titleHeight) + gap (12) + metadata (44) + gap (16) +
  // divider (1) + gap (18) + priceLabel (14) + gap (8) + priceValue (34) + extraUnitHeight + bottomPadding (24)
  const baseHeight = 549 + titleHeight + extraUnitHeight;

  const canvas = document.createElement('canvas');
  canvas.width = baseWidth * scale;
  canvas.height = baseHeight * scale;

  // Disable alpha channel completely to prevent any transparency/sticker detection
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!;

  // 100% solid opaque white background across physical canvas
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.scale(scale, scale);

  // Re-fill logical area with solid white
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, baseWidth, baseHeight);

  // 1. Product Image Container (Starts directly at the top, without header)
  const imgBoxX = 20;
  const imgBoxY = 20;
  const imgBoxW = baseWidth - 40;
  const imgBoxH = 300;

  ctx.fillStyle = '#F8FAFC'; // Slate-50 solid
  roundRect(ctx, imgBoxX, imgBoxY, imgBoxW, imgBoxH, 12);
  ctx.fill();

  ctx.lineWidth = 1;
  ctx.strokeStyle = '#E2E8F0'; // Slate-200
  roundRect(ctx, imgBoxX, imgBoxY, imgBoxW, imgBoxH, 12);
  ctx.stroke();

  // Load and draw product image inside the box
  let imgLoaded = false;
  if (product.imageUrl) {
    try {
      const img = await loadSafeImage(product.imageUrl);
      if (img) {
        imgLoaded = true;
        const pad = 24;
        const maxW = imgBoxW - pad * 2;
        const maxH = imgBoxH - pad * 2;

        const naturalW = 'naturalWidth' in img ? img.naturalWidth : img.width;
        const naturalH = 'naturalHeight' in img ? img.naturalHeight : img.height;

        let drawW = naturalW || maxW;
        let drawH = naturalH || maxH;

        const ratio = Math.min(maxW / drawW, maxH / drawH);
        drawW = drawW * ratio;
        drawH = drawH * ratio;

        const drawX = imgBoxX + (imgBoxW - drawW) / 2;
        const drawY = imgBoxY + (imgBoxH - drawH) / 2;

        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      }
    } catch (e) {
      console.warn('Could not draw image to card canvas:', e);
      imgLoaded = false;
    }
  }

  // Placeholder if image could not be loaded
  if (!imgLoaded) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Imagem não disponível', imgBoxX + imgBoxW / 2, imgBoxY + imgBoxH / 2 + 6);
    ctx.textAlign = 'left';
  }

  // 2. Badges Row: Product Code (left) & Category (right)
  let currentY = imgBoxY + imgBoxH + 18;

  // Code Badge (CÓD: ...)
  ctx.font = 'bold 12px monospace';
  const codeText = `CÓD: ${product.code}`;
  const codeW = ctx.measureText(codeText).width + 16;
  ctx.fillStyle = '#F1F5F9';
  roundRect(ctx, 24, currentY, codeW, 26, 6);
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.fillText(codeText, 32, currentY + 17);

  // Category Badge (top right of body)
  if (product.category) {
    ctx.font = 'bold 10px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const catText = product.category.toUpperCase().slice(0, 32);
    const catTextWidth = ctx.measureText(catText).width;
    const catBadgeW = catTextWidth + 16;
    const catBadgeX = baseWidth - 24 - catBadgeW;

    ctx.fillStyle = '#EFF6FF'; // Blue-50
    roundRect(ctx, catBadgeX, currentY, catBadgeW, 26, 6);
    ctx.fill();

    ctx.fillStyle = '#2563EB'; // Blue-600
    ctx.fillText(catText, catBadgeX + 8, currentY + 17);
  }

  currentY += 26 + 14;

  // 3. Product Title (Wrapped)
  ctx.font = 'bold 19px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#0F172A';
  for (const line of titleLines) {
    ctx.fillText(line, 24, currentY);
    currentY += 26;
  }

  currentY += 12;

  // 4. Metadata Grid: Embalagem & Fornecedor
  const col1X = 24;
  const col2X = baseWidth / 2 + 10;

  // Col 1: Embalagem
  ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Embalagem:', col1X, currentY);

  ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#1E293B';
  ctx.fillText(product.packaging || '-', col1X, currentY + 18);

  // Col 2: Fornecedor
  ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Fornecedor:', col2X, currentY);

  ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#1E293B';
  const suppText = product.supplier || '-';
  ctx.fillText(suppText.length > 22 ? `${suppText.slice(0, 20)}...` : suppText, col2X, currentY + 18);

  currentY += 44;

  // 5. Clean Divider Line
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(24, currentY);
  ctx.lineTo(baseWidth - 24, currentY);
  ctx.stroke();

  currentY += 18;

  // 6. Price Section
  const isPromo = Boolean(
    (product.status && (/promo/i.test(product.status) || /oferta/i.test(product.status))) ||
    (product.statuses && product.statuses.some((s) => /promo/i.test(s) || /oferta/i.test(s))) ||
    (product.originalPrice && product.originalPrice > 0)
  );
  const hasDePrice = Boolean(product.originalPrice && product.originalPrice > 0);

  if (isPromo && hasDePrice) {
    const deText = `DE: ${product.originalPriceFormatted || `R$ ${product.originalPrice!.toFixed(2).replace('.', ',')}`}`;
    ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(deText, 24, currentY);

    const deW = ctx.measureText(deText).width;
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(24, currentY - 4);
    ctx.lineTo(24 + deW, currentY - 4);
    ctx.stroke();

    if (product.originalPrice! > product.price) {
      const discountPct = `-${Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)}%`;
      ctx.font = 'bold 10px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const discW = ctx.measureText(discountPct).width + 8;
      ctx.fillStyle = '#F43F5E';
      roundRect(ctx, 24 + deW + 8, currentY - 13, discW, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(discountPct, 24 + deW + 12, currentY - 1);
    }
  } else {
    ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(product.isMultiple ? 'PREÇO DA EMBALAGEM' : 'PREÇO', 24, currentY);
  }

  currentY += 28;

  let priceStartX = 24;
  if (isOutOfStock) {
    const tagText = 'indisponível';
    ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.measureText(tagText).width;
    const tagPadX = 8;
    const tagW = ctx.measureText(tagText).width + tagPadX * 2;
    const tagH = 22;
    const tagY = currentY - 21;

    // Soft discreet red rounded tag
    ctx.fillStyle = '#FFF1F2'; // Rose-50
    roundRect(ctx, 24, tagY, tagW, tagH, 6);
    ctx.fill();

    ctx.strokeStyle = '#FECDD3'; // Rose-200
    ctx.lineWidth = 1;
    roundRect(ctx, 24, tagY, tagW, tagH, 6);
    ctx.stroke();

    ctx.fillStyle = '#E11D48'; // Rose-600
    ctx.fillText(tagText, 24 + tagPadX, currentY - 5);

    priceStartX = 24 + tagW + 10;
  }

  // Price Value
  if (isPromo && hasDePrice) {
    ctx.font = '900 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#E11D48';
    ctx.fillText('POR: ', priceStartX, currentY);
    const porW = ctx.measureText('POR: ').width;

    ctx.font = '900 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#E11D48';
    ctx.fillText(product.priceFormatted, priceStartX + porW, currentY);
  } else {
    ctx.font = '900 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    if (isPriceHighlightedBlue && !product.isMultiple) {
      const priceWidth = ctx.measureText(product.priceFormatted).width;
      ctx.fillStyle = '#2563EB'; // Blue-600
      roundRect(ctx, priceStartX - 6, currentY - 26, priceWidth + 12, 34, 6);
      ctx.fill();

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#1D4ED8';
      roundRect(ctx, priceStartX - 6, currentY - 26, priceWidth + 12, 34, 6);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(product.priceFormatted, priceStartX, currentY);
    } else {
      ctx.fillStyle = isPriceHighlightedBlue ? '#1D4ED8' : '#0F172A';
      ctx.fillText(product.priceFormatted, priceStartX, currentY);
    }
  }

  // Unit price if multiple packaging - Aligned BELOW the packaging price
  if (product.isMultiple && product.unitPriceFormatted) {
    currentY += 34;
    const unitText = `Unit: ${product.unitPriceFormatted}`;

    ctx.font = '900 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const unitW = ctx.measureText(unitText).width + 20;
    const unitX = 24;

    if (isPriceHighlightedBlue) {
      // Highlighter blue ("marca texto azul") background
      ctx.fillStyle = '#2563EB';
      roundRect(ctx, unitX, currentY - 22, unitW, 30, 6);
      ctx.fill();

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#1D4ED8';
      roundRect(ctx, unitX, currentY - 22, unitW, 30, 6);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(unitText, unitX + 10, currentY - 2);
    } else {
      // Highlighter yellow ("amarelo marca texto") background
      ctx.fillStyle = '#FEF08A';
      roundRect(ctx, unitX, currentY - 22, unitW, 30, 6);
      ctx.fill();

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#FACC15';
      roundRect(ctx, unitX, currentY - 22, unitW, 30, 6);
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.fillText(unitText, unitX + 10, currentY - 2);
    }
  }

  // 6.5 Status Badges and $ icon on bottom-right corner of card image
  const statusBadges = getStatusBadges(product.status);
  const totalBadgesCount = statusBadges.length + (isLowestUnitPrice ? 1 : 0) + (product.isFavorite ? 1 : 0);
  if (totalBadgesCount > 0) {
    const badgeSize = 26;
    const badgeGap = 6;
    const totalBadgesWidth = totalBadgesCount * badgeSize + (totalBadgesCount - 1) * badgeGap;
    let badgeX = baseWidth - 24 - totalBadgesWidth;
    const badgeY = baseHeight - 24 - badgeSize;

    // Discreet Yellow Star badge for Favorite in the bottom-right corner
    if (product.isFavorite) {
      ctx.fillStyle = '#FEF3C7'; // Amber 100
      roundRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 6);
      ctx.fill();
      ctx.strokeStyle = '#FCD34D'; // Amber 300
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#D97706'; // Amber 600
      ctx.font = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', badgeX + badgeSize / 2, badgeY + badgeSize / 2 + 0.5);
      badgeX += badgeSize + badgeGap;
    }

    // Red Check badge for lowest unit price in the bottom-right corner
    if (isLowestUnitPrice) {
      ctx.fillStyle = '#FEE2E2'; // Red 100
      roundRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 6);
      ctx.fill();
      ctx.strokeStyle = '#FCA5A5'; // Red 300
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#DC2626'; // Red 600
      ctx.font = '900 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', badgeX + badgeSize / 2, badgeY + badgeSize / 2);
      badgeX += badgeSize + badgeGap;
    }

    for (const b of statusBadges) {
      if (b.id === 'mais_vendido') {
        ctx.fillStyle = '#FACC15'; // Yellow
        roundRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 6);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.font = '900 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', badgeX + badgeSize / 2, badgeY + badgeSize / 2);
      } else if (b.id === 'campanha_vendas') {
        ctx.fillStyle = '#10B981'; // Green
        roundRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 6);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('📣', badgeX + badgeSize / 2, badgeY + badgeSize / 2);
      } else if (b.id === 'melhor_preco') {
        ctx.fillStyle = '#F97316'; // Orange
        roundRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 6);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('%', badgeX + badgeSize / 2, badgeY + badgeSize / 2);
      } else if (b.id === 'promocao') {
        ctx.fillStyle = '#FACC15'; // Yellow
        roundRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 6);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.font = '900 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', badgeX + badgeSize / 2, badgeY + badgeSize / 2);
      } else {
        ctx.fillStyle = '#CCFF00'; // Lime
        roundRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 6);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.font = '900 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('📣', badgeX + badgeSize / 2, badgeY + badgeSize / 2);
      }
      badgeX += badgeSize + badgeGap;
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // 7. Outer border of container card (No footer bar or disclaimer text)
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(1, 1, baseWidth - 2, baseHeight - 2);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Canvas toBlob failed'));
        }
      },
      mimeType,
      mimeType === 'image/jpeg' ? 0.96 : undefined
    );
  });
}

/**
 * Builds text representation for fallback pasting
 */
function buildProductTextSummary(product: Product): string {
  const parts = [
    `*${product.description}*`,
    `Código: ${product.code}`,
    `Preço: ${product.priceFormatted}`,
  ];
  if (product.isMultiple && product.unitPriceFormatted) {
    parts.push(`Unit: ${product.unitPriceFormatted}`);
  }
  if (product.packaging) {
    parts.push(`Embalagem: ${product.packaging}`);
  }
  if (product.supplier) {
    parts.push(`Fornecedor: ${product.supplier}`);
  }
  return parts.join('\n');
}

/**
 * Builds clean HTML representation of the product card container for rich paste (Word, Docs, Email, Notes)
 */
function buildProductHtmlCard(product: Product, isLowestUnitPrice = false, isPriceHighlightedBlue = false): string {
  const cleanUrl = product.imageUrl ? product.imageUrl.trim().replace(/^http:\/\//i, 'https://') : '';
  const isOutOfStock = isProductOutOfStock(product.code);
  return `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 440px; border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 20px; background-color: #FFFFFF; color: #0F172A; box-sizing: border-box;">
  ${cleanUrl ? `<div style="text-align: center; margin-bottom: 16px; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 16px;"><img src="${cleanUrl}" alt="${product.description}" style="max-height: 280px; max-width: 100%; object-fit: contain; display: block; margin: 0 auto;" /></div>` : ''}
  <div style="margin-bottom: 10px;">
    <span style="font-family: monospace; font-size: 11px; font-weight: bold; background-color: #F1F5F9; color: #334155; padding: 4px 8px; border-radius: 4px; display: inline-block; margin-right: 8px;">CÓD: ${product.code}</span>
    ${product.category ? `<span style="font-size: 11px; font-weight: bold; background-color: #EFF6FF; color: #2563EB; padding: 4px 8px; border-radius: 4px; display: inline-block;">${product.category.toUpperCase()}</span>` : ''}
  </div>
  <div style="font-size: 17px; font-weight: bold; margin: 0 0 12px 0; color: #0F172A; line-height: 1.35;">${product.description}</div>
  <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; border-top: 1px solid #F1F5F9; border-bottom: 1px solid #F1F5F9; font-size: 12px; color: #64748B;">
    <tr>
      <td style="padding: 8px 4px 8px 0; vertical-align: top; width: 50%;">
        Embalagem:<br/><strong style="color: #1E293B; font-size: 13px;">${product.packaging || '-'}</strong>
      </td>
      <td style="padding: 8px 0 8px 4px; vertical-align: top; width: 50%;">
        Fornecedor:<br/><strong style="color: #1E293B; font-size: 13px;">${product.supplier || '-'}</strong>
      </td>
    </tr>
  </table>
  <div style="margin-top: 12px;">
    <div style="font-size: 26px; font-weight: 900; color: #0F172A; line-height: 1.1; display: flex; align-items: center; gap: 8px;">
      ${isOutOfStock ? `<span style="font-size: 11px; font-weight: 600; background-color: #FFF1F2; color: #E11D48; border: 1px solid #FECDD3; padding: 2px 6px; border-radius: 4px; display: inline-block;">indisponível</span>` : ''}
      ${isPriceHighlightedBlue && !product.isMultiple ? `<span style="background-color: #2563EB; color: #FFFFFF; border: 1.5px solid #1D4ED8; padding: 2px 10px; border-radius: 6px;">${product.priceFormatted}</span>` : `<span style="${isPriceHighlightedBlue ? 'color: #1D4ED8;' : ''}">${product.priceFormatted}</span>`}
    </div>
    ${product.isMultiple && product.unitPriceFormatted ? `<div style="margin-top: 8px;"><span style="font-size: 15px; font-weight: 900; ${isPriceHighlightedBlue ? 'color: #FFFFFF; background-color: #2563EB; border: 1.5px solid #1D4ED8;' : 'color: #0F172A; background-color: #FEF08A; border: 1.5px solid #FACC15;'} padding: 4px 10px; border-radius: 6px; display: inline-block;">Unit: ${product.unitPriceFormatted}</span></div>` : ''}
    ${(() => {
      const badges = getStatusBadges(product.status);
      if (badges.length === 0 && !isLowestUnitPrice && !product.isFavorite) return '';
      return `<div style="display: flex; gap: 6px; align-items: center; margin-top: 8px;">${product.isFavorite ? '<span style="display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 6px; font-size: 14px; background-color: #FEF3C7; color: #D97706; border: 1px solid #FCD34D;" title="Favorito">★</span>' : ''}${isLowestUnitPrice ? '<span style="display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 6px; font-size: 15px; font-weight: 900; background-color: #059669; color: #FFFFFF;" title="Menor preço unitário">$</span>' : ''}${badges.map(b => `<span style="display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; background-color: ${b.id === 'mais_vendido' ? '#FACC15; color: #0F172A;' : b.id === 'campanha_vendas' ? '#10B981; color: #FFFFFF;' : b.id === 'favorito' ? '#F59E0B; color: #FFFFFF;' : '#F97316; color: #FFFFFF;'}">${b.title}</span>`).join('')}</div>`;
    })()}
  </div>
</div>
`.trim();
}

/**
 * Copies the complete product container card directly to clipboard as a standard photo/image.
 *
 * To ensure WhatsApp Web and other messengers NEVER prompt or treat it as a "figurinha" (sticker),
 * this function:
 * 1. Generates 100% OPAQUE PNG/JPEG with solid background (0 transparent pixels).
 * 2. Writes multi-representation ClipboardItem (Image + HTML + Text) when supported,
 *    allowing WhatsApp to paste the graphical card and rich editors (Word, Docs) to paste the HTML card.
 */
export async function copyProductCardAsImage(
  product: Product,
  isLowestUnitPrice = false,
  isPriceHighlightedBlue = false
): Promise<{
  success: boolean;
  message: string;
}> {
  if (typeof window !== 'undefined') {
    window.focus();
  }

  const summaryText = buildProductTextSummary(product);
  const htmlText = buildProductHtmlCard(product, isLowestUnitPrice, isPriceHighlightedBlue);

  // Check for modern Clipboard API support
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof window.ClipboardItem !== 'undefined') {
    try {
      // Pre-generate graphic container card blob
      const imageBlob = await generateProductCardBlob(product, 'image/png', isLowestUnitPrice, undefined, isPriceHighlightedBlue);
      const htmlBlob = new Blob([htmlText], { type: 'text/html' });
      const textBlob = new Blob([summaryText], { type: 'text/plain' });

      // Strategy 1: Multi-MIME ClipboardItem (Supported in Chromium and modern browsers)
      // WhatsApp picks up 'image/png'; Word, Google Docs, Email pick up 'text/html'; text editors pick up 'text/plain'
      try {
        const multiItem = new window.ClipboardItem({
          'image/png': imageBlob,
          'text/html': htmlBlob,
          'text/plain': textBlob,
        });
        await navigator.clipboard.write([multiItem]);
        return {
          success: true,
          message: 'Container copiado com sucesso! Cole (Ctrl+V) no WhatsApp ou documento.',
        };
      } catch (multiErr) {
        console.warn('Multi-MIME ClipboardItem failed, falling back to pure image/png:', multiErr);
      }

      // Strategy 2: Single image/png ClipboardItem
      try {
        const imageItem = new window.ClipboardItem({
          'image/png': imageBlob,
        });
        await navigator.clipboard.write([imageItem]);
        return {
          success: true,
          message: 'Imagem do container copiada! Cole (Ctrl+V) no WhatsApp.',
        };
      } catch (imgErr) {
        console.warn('Single image/png ClipboardItem failed:', imgErr);
      }

      // Strategy 3: Single image/jpeg ClipboardItem
      try {
        const canCheck = typeof (window.ClipboardItem as any).supports === 'function';
        if (!canCheck || (window.ClipboardItem as any).supports('image/jpeg')) {
          const jpegBlob = await generateProductCardBlob(product, 'image/jpeg', isLowestUnitPrice, undefined, isPriceHighlightedBlue);
          const jpegItem = new window.ClipboardItem({
            'image/jpeg': jpegBlob,
          });
          await navigator.clipboard.write([jpegItem]);
          return {
            success: true,
            message: 'Imagem do container copiada! Cole (Ctrl+V) no WhatsApp.',
          };
        }
      } catch (jpegErr) {
        console.warn('Single image/jpeg ClipboardItem failed:', jpegErr);
      }

      // Strategy 4: Rich HTML + Plain Text ClipboardItem (renders full container with image in Office, Docs, Email)
      try {
        const richItem = new window.ClipboardItem({
          'text/html': htmlBlob,
          'text/plain': textBlob,
        });
        await navigator.clipboard.write([richItem]);
        return {
          success: true,
          message: 'Card do produto copiado! Cole com Ctrl+V.',
        };
      } catch (richErr) {
        console.warn('Rich HTML ClipboardItem failed:', richErr);
      }
    } catch (genErr) {
      console.error('Error generating product card for clipboard:', genErr);
    }
  }

  // Strategy 5: Fallback to writeText
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(summaryText);
      return {
        success: true,
        message: 'Dados do produto copiados! Cole onde quiser com Ctrl+V.',
      };
    } catch (textErr) {
      console.warn('writeText failed:', textErr);
    }
  }

  // Strategy 6: execCommand fallback
  try {
    const el = document.createElement('textarea');
    el.value = summaryText;
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    if (ok) {
      return {
        success: true,
        message: 'Dados do produto copiados! Cole com Ctrl+V.',
      };
    }
  } catch (e) {
    console.error('All clipboard operations failed:', e);
  }

  throw new Error('Não foi possível copiar para a área de transferência.');
}

/**
 * Downloads the product container card directly as a JPEG image file
 */
export async function downloadProductCardAsImage(
  product: Product,
  isLowestUnitPrice = false,
  isPriceHighlightedBlue = false
): Promise<void> {
  const blob = await generateProductCardBlob(product, 'image/jpeg', isLowestUnitPrice, undefined, isPriceHighlightedBlue);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `produto-${product.code}.jpg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
