import { Product, Client } from '../types';

export function parsePackagingQuantity(str: string): number {
  if (!str) return 1;
  const s = str.trim().toUpperCase();

  // Known single-unit words
  const singleKeywords = [
    'UNIDADE',
    'UN',
    'UNID',
    'UNDADE',
    'PECA',
    'PÇ',
    'BLISTER',
    'CARTELA',
    'CAIXA',
    'PACOTE',
    'ROLO',
    'ESTOJO',
    'BLOCO',
    'ENVELOPE',
    'BOBINA',
    'CAIXINHA',
    'POTE',
    'KIT',
    'DISPENSER',
    'DISPLAY',
    'FARDO',
    'PAR',
    'JOGO',
    'KILO',
    'CARRETEL',
    'MALETA',
    'BANDEJA',
    'BALDE',
    'TUBO',
    'CONJUNTO',
  ];
  if (singleKeywords.includes(s)) {
    return 1;
  }
  if (s === 'DUZIA' || s === 'DÚZIA') return 12;
  if (s === 'CENTO') return 100;
  if (s === 'MILHEIRO') return 1000;

  // Handles: PCT.C/80, CX.C/12, DP.C/24, CT.C/02, BL.C/03, KIT.C/06, EST.C/02, CX. C/12, C/10, C/ 10, PCT.C10, BL.C10, CX.C10, C/01
  const cMatch = s.match(/(?:C\/|C\s*\/|C\s+|COM\s+|X\s*|\/|\-|\s+C)(\d+)/i);
  if (cMatch) {
    const qty = parseInt(cMatch[1], 10);
    if (qty > 0) return qty;
  }

  // Handles: POTE-12, POTE- 24, POTE/60, POTE 60, POTE.C/12
  const poteMatch = s.match(/POTE[\s\-\/\.C]+(\d+)/i);
  if (poteMatch) {
    const qty = parseInt(poteMatch[1], 10);
    if (qty > 0) return qty;
  }

  // Handles: 10 UNIDADES, 10UN, 10 UN, 50 FOLHAS, 100FL, 450FL, 20U
  const numMatch = s.match(/^(\d+)\s*(?:UNIDADES|UNIDADE|UNIDS|UNID|UN|FLS|FL|FOLHAS|PCS|PÇS|PECAS|PEÇAS|U)?$/i);
  if (numMatch) {
    const qty = parseInt(numMatch[1], 10);
    if (qty > 0) return qty;
  }

  return 1;
}

const COLLECTIVE_PACKAGING_KEYWORDS = new Set([
  'CAIXA',
  'CAIXINHA',
  'PACOTE',
  'FARDO',
  'DISPLAY',
  'BANDEJA',
  'CARTELA',
  'BLISTER',
  'TUBO',
  'POTE',
  'KIT',
  'ESTOJO',
  'JOGO',
  'CONJUNTO',
]);

export function hasExplicitPackagingQuantity(str: string): boolean {
  if (!str) return false;
  const s = str.trim().toUpperCase();
  if (!s) return false;

  if (s === 'DUZIA' || s === 'DÚZIA' || s === 'CENTO' || s === 'MILHEIRO') {
    return true;
  }

  if (/(?:C\/|C\s*\/|C\s+|COM\s+|X\s*|\/|\-|\s+C)(\d+)/i.test(s)) return true;
  if (/POTE[\s\-\/\.C]+(\d+)/i.test(s)) return true;
  if (/^(\d+)\s*(?:UNIDADES|UNIDADE|UNIDS|UNID|UN|FLS|FL|FOLHAS|PCS|PÇS|PECAS|PEÇAS|U)?$/i.test(s)) {
    return true;
  }

  return false;
}

export function parsePackagingFromDescription(description: string, packaging: string): number {
  if (!description) return 1;
  const s = description.trim();
  if (!s) return 1;

  // 1. Multipack na descrição (ex.: "10blistersx2unids.", "12 Blisters X 2 Unid", "05 Pctx500 Fls", "12tubosx12minas")
  const multiMatch = s.match(
    /(?:^|\s)(\d+)\s*(?:blisters?|cxs?|caixas?|caixinhas?|pcts?|pacotes?|estojos?|est|tubos?|tb|cartelas?|potes?|pts?|frascos?|bandejas?|kits?)\s*x\s*\d+/i
  );
  if (multiMatch) {
    const qty = parseInt(multiMatch[1], 10);
    if (qty > 1) return qty;
  }

  // Multipack compacto sem palavra intermediária, mas com unidade contável no final (ex.: "Cartela 8 X 2un", "Kit 8x30fls")
  const bareMultiMatch = s.match(
    /(?:^|\s)(\d+)\s*x\s*\d+\s*(?:fls?|folhas?|unids?|unid|un\.?|pcs?|p[çc]s?|minas|palitos|pilhas)(?=\s|$|\.|\(|-)/i
  );
  if (bareMultiMatch) {
    const qty = parseInt(bareMultiMatch[1], 10);
    if (qty > 1) return qty;
  }

  const embUpper = (packaging || '').trim().toUpperCase();
  if (!COLLECTIVE_PACKAGING_KEYWORDS.has(embUpper)) {
    return 1;
  }

  const nonUnitTailRegex =
    /^(?:mm|cm|m\b|km|g\b|gr\b|kg|kilo|ml|l\b|fls?|folhas?|folha|f\b|cor|cores|encaixes?|pontas?|cheirinhos?|aromas?|modelos?|tamanhos?|metros?|nomes?)/i;

  // 2. Prefixo de embalagem na descrição (ex.: "Cx.C/36 Blister", "Pct.C/50 Cartelas", "Bandeja C/50 Unid.", "Tubo C/40pilha")
  const pkgPrefixC = s.match(
    /\b(?:cx\.?|caixa|bl\.?|blister|ct\.?|cartela|pct\.?|pacote|dp\.?|display|bandeja|tubo|pote|fardo|master)\.?\s*(?:c\/|com\s+)\s*(\d+)\s*(?:blisters?|pcts?|pacotes?|cxs?|caixas?|pts?|potes?|cartelas?|estojos?|tubos?|unids?|unid|und\.?|uni\b|un\.?|unidades?|pilhas?|pcs?|p[çc]s?|pecas?|pe[çc]as?|jg|jogos?|j\b)?(?=\s|$|\.|\(|-)/i
  );
  if (pkgPrefixC) {
    const afterIdx = (pkgPrefixC.index ?? 0) + pkgPrefixC[0].length;
    const tail = s.slice(afterIdx).trim();
    if (!nonUnitTailRegex.test(tail)) {
      const qty = parseInt(pkgPrefixC[1], 10);
      if (qty > 1) return qty;
    }
  }

  // 3. "C/10", "C/14pts.", "Com 12 Pilhas", "C/50un."
  const cUnitMatch = s.match(
    /(?:c\/|com)\s*(\d+)\s*(?:blisters?|pcts?|pacotes?|cxs?|caixas?|pts?|potes?|cartelas?|estojos?|tubos?|unids?|unid|und\.?|uni\b|un\.?|unidades?|pilhas?|pcs?|p[çc]s?|pecas?|pe[çc]as?|jg|jogos?|j\b)?(?=\s|$|\.|\(|-)/i
  );
  if (cUnitMatch) {
    const afterIdx = (cUnitMatch.index ?? 0) + cUnitMatch[0].length;
    const tail = s.slice(afterIdx).trim();
    if (!nonUnitTailRegex.test(tail)) {
      const qty = parseInt(cUnitMatch[1], 10);
      if (qty > 1) return qty;
    }
  }

  // 4. Quantidade explícita acompanhada de unidade discreta (ex.: "50 Unidades", "100 Uni", "24pc")
  const explicitUnitMatch = s.match(
    /(?:^|\s)(\d+)\s*(?:blisters?|unids?|unid|und|uni|unidades?|pilhas?|pcs?|p[çc]s?|pc|pecas?|pe[çc]as?|un\.?)(?=\s|$|\.|\(|-)/i
  );
  if (explicitUnitMatch) {
    const qty = parseInt(explicitUnitMatch[1], 10);
    if (qty > 1) return qty;
  }

  return 1;
}

export function parsePrice(priceStr: string): number {
  if (!priceStr) return 0;
  const clean = priceStr
    .replace(/R\$\s*/gi, '')
    .trim()
    .replace(/\./g, '')
    .replace(',', '.');
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
}

export function formatBRL(value: number): string {
  if (typeof value !== 'number' || isNaN(value)) return 'R$ 0,00';
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function normalizeText(text: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Limpa e prepara o termo digitado pelo usuário na barra de pesquisa,
 * garantindo suporte e reconhecimento a caracteres como '/' (ex: 1/4, c/10, pct.c/10)
 * e ',' (ex: decimais como 2,5 e termos separados por vírgula como "caneta, azul").
 */
export function cleanSearchQuery(raw: string): string {
  if (!raw) return '';
  // Normaliza espaços ao redor de barras: '1 / 4' -> '1/4', 'c / 10' -> 'c/10'
  let s = raw.replace(/\s*\/\s*/g, '/');
  // Substitui vírgulas que NÃO estão entre dígitos por espaço (ex: "caderno, 1/4" -> "caderno  1/4", "cola,40g" -> "cola 40g")
  s = s.replace(/(?<!\d),(?!\d)|(?<!\d),(?=\d)|(?<=\d),(?!\d)/g, ' ');
  // Substitui pontos que NÃO estão entre dígitos por espaço (ex: "pct.c/100" -> "pct c/100")
  s = s.replace(/(?<!\d)\.|\.(?!\d)/g, ' ');
  return s.trim();
}

/**
 * Extrai palavras e termos pesquisáveis de um texto de produto,
 * preservando termos com barra ('1/4', 'c/10') e decimais com vírgula e ponto ('2,5', '2.5').
 */
export function extractSearchableWords(text: string): string[] {
  if (!text) return [];
  const words = new Set<string>();
  let normalized = normalizeText(text).replace(/\s*\/\s*/g, '/');
  // Pontos e vírgulas que não são separadores decimais viram espaços
  normalized = normalized.replace(/(?<!\d)\.|\.(?!\d)/g, ' ');
  normalized = normalized.replace(/(?<!\d),(?!\d)|(?<!\d),(?=\d)|(?<=\d),(?!\d)/g, ' ');

  const tokens = normalized.split(/[\s\-()\[\]\"\'\:\;\|\+\*]+/);

  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    if (!raw) continue;
    const clean = raw.replace(/^[^a-z0-9\/]+|[^a-z0-9\/]+$/g, '');
    if (!clean) continue;

    words.add(clean);

    // Se contém vírgula ou ponto, adiciona a variante recíproca (ex: 2,5 <-> 2.5)
    if (clean.includes(',')) {
      words.add(clean.replace(/,/g, '.'));
    }
    if (clean.includes('.')) {
      words.add(clean.replace(/\./g, ','));
    }

    // Se contém barra (ex: 1/4 ou c/10), adiciona também partes e versão contígua
    if (clean.includes('/')) {
      words.add(clean.replace(/\//g, ''));
      const parts = clean.split('/');
      for (let j = 0; j < parts.length; j++) {
        if (parts[j]) words.add(parts[j]);
      }
    }

    // Dimensões como '2,5x200mm' ou '2.5x200'
    const dimMatch = clean.match(/^(\d+(?:[,\.]\d+)?)(?:x|\*)(\d+(?:[,\.]\d+)?(?:mm|cm|m)?)$/);
    if (dimMatch) {
      words.add(dimMatch[1]);
      words.add(dimMatch[1].replace(',', '.'));
      words.add(dimMatch[1].replace('.', ','));
      words.add(dimMatch[2]);
    }
  }

  // Palavras alfanuméricas puras legadas
  const legacyWords = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  for (let i = 0; i < legacyWords.length; i++) {
    words.add(legacyWords[i]);
  }

  return Array.from(words);
}

export function parseCSV(text: string): string[][] {
  const lines: string[][] = [];
  let row: string[] = [];
  let inQuotes = false;
  let cur = '';

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      row.push(cur.trim());
      cur = '';
    } else if ((c === '\r' || c === '\n') && !inQuotes) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur.trim());
      if (row.some((x) => x.length > 0)) lines.push(row);
      row = [];
      cur = '';
    } else {
      cur += c;
    }
  }

  if (cur || row.length > 0) {
    row.push(cur.trim());
    if (row.some((x) => x.length > 0)) lines.push(row);
  }

  return lines;
}

export function processCSVToProducts(csvText: string): Product[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => h.trim());

  const codeIdx = header.findIndex((h) => /c[óo]digo/i.test(h));
  const descIdx = header.findIndex((h) => /descri[çc][ãa]o/i.test(h));
  const embIdx = header.findIndex((h) => /embalagem/i.test(h));
  const suppIdx = header.findIndex((h) => /fornecedor/i.test(h));
  const priceIdx = header.findIndex((h) => /pre[çc]o/i.test(h));
  const deIdx = header.findIndex((h) => {
    const clean = h.trim().toLowerCase().replace(/:$/, '');
    return (
      clean === 'de' ||
      clean === 'de r$' ||
      clean === 'de (r$)' ||
      /^(?:pre[çc]o|valor)\s*de$/i.test(clean)
    );
  });
  const catIdx = header.findIndex((h) => /categoria/i.test(h));
  const imgIdx = header.findIndex((h) => /imagem/i.test(h));
  const barcodeIdx = header.findIndex((h) => /cod.*barra|c[oó]digo.*barra/i.test(h));
  const refIdx = header.findIndex((h) => /refer[eê]ncia/i.test(h));
  const favIdx = header.findIndex((h) => /favorito/i.test(h));
  // Identify all standard non-status columns
  const knownIndices = new Set([
    codeIdx,
    descIdx,
    embIdx,
    suppIdx,
    priceIdx,
    deIdx,
    catIdx,
    imgIdx,
    barcodeIdx,
    refIdx,
    favIdx,
  ].filter((idx) => idx >= 0));

  // Collect all columns in the spreadsheet named "status" (or matching /status/i)
  const statusIndices: number[] = [];
  header.forEach((h, idx) => {
    if (!knownIndices.has(idx) && /status/i.test(h)) {
      statusIndices.push(idx);
    }
  });

  // If fewer than 3 status columns were identified by name, also check adjacent unassigned columns
  // (e.g. columns J, K, L in Google Sheets where J is Status and K/L are status columns 2 & 3)
  if (statusIndices.length > 0 && statusIndices.length < 3) {
    const baseIdx = statusIndices[0];
    for (let offset = 1; offset <= 3; offset++) {
      const candidateIdx = baseIdx + offset;
      if (
        !statusIndices.includes(candidateIdx) &&
        !knownIndices.has(candidateIdx) &&
        candidateIdx < header.length
      ) {
        const h = header[candidateIdx];
        if (
          h === undefined ||
          h === '' ||
          /status/i.test(h) ||
          !/c[óo]digo|descri|embalagem|fornecedor|pre[çc]o|categoria|imagem|barra|refer[eê]ncia/i.test(h)
        ) {
          statusIndices.push(candidateIdx);
          if (statusIndices.length >= 3) break;
        }
      }
    }
  }

  const products: Product[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const code = (codeIdx >= 0 ? r[codeIdx] : '') || '';
    const description = (descIdx >= 0 ? r[descIdx] : '') || '';

    // Ignore empty lines
    if (!code && !description) continue;

    const packaging = (embIdx >= 0 ? r[embIdx] : '') || 'UNIDADE';
    const supplier = (suppIdx >= 0 ? r[suppIdx] : '') || 'Geral';
    const priceRaw = (priceIdx >= 0 ? r[priceIdx] : '') || '0';
    const price = parsePrice(priceRaw);
    const category = (catIdx >= 0 ? r[catIdx] : '') || 'GERAL';
    const rawImg = (imgIdx >= 0 ? r[imgIdx] : '') || '';
    let imageUrl = '';
    if (rawImg && !rawImg.includes('000000.jpg') && !rawImg.includes('#')) {
      imageUrl = rawImg.trim().replace(/^http:\/\//i, 'https://');
    } else if (code) {
      const cleanDigits = code.replace(/\D/g, '');
      if (cleanDigits) {
        imageUrl = `https://www.reval.net/imagem/produtos/p/${cleanDigits.padStart(6, '0')}.jpg`;
      }
    }
    const barcode = barcodeIdx >= 0 ? r[barcodeIdx] : undefined;
    const reference = refIdx >= 0 ? r[refIdx] : undefined;

    // Extract, clean, and combine status values across all 3 status columns
    const collectedStatuses: string[] = [];
    const seenStatusNorm = new Set<string>();

    for (const sIdx of statusIndices) {
      if (sIdx < r.length) {
        const rawCell = r[sIdx];
        if (rawCell && typeof rawCell === 'string') {
          const trimmedVal = rawCell.trim();
          // Filter out spreadsheet formulas errors like #N/A, #REF!, #VALUE!, and empty tokens
          if (
            trimmedVal &&
            !trimmedVal.startsWith('#') &&
            !/^#n\/?a/i.test(trimmedVal) &&
            !/^null$/i.test(trimmedVal) &&
            !/^undefined$/i.test(trimmedVal) &&
            trimmedVal !== '-' &&
            trimmedVal !== '--'
          ) {
            // If cell itself has delimited items (e.g. "Mais Vendido / Campanha"), split them
            const subParts = trimmedVal
              .split(/\s*;\s*|\s*\|\s*|\s+\/\s+|(?<!\d)\/(?!\d)|\n+/)
              .map((p) => p.trim())
              .filter(Boolean);

            const itemsToAdd = subParts.length > 0 ? subParts : [trimmedVal];
            for (const item of itemsToAdd) {
              const norm = normalizeText(item);
              if (norm && !seenStatusNorm.has(norm)) {
                seenStatusNorm.add(norm);
                collectedStatuses.push(item);
              }
            }
          }
        }
      }
    }

    const status = collectedStatuses.length > 0 ? collectedStatuses.join(' / ') : undefined;
    const statuses = collectedStatuses.length > 0 ? collectedStatuses : undefined;

    let packagingUnits = parsePackagingQuantity(packaging);
    if (packagingUnits <= 1 && !hasExplicitPackagingQuantity(packaging)) {
      const descUnits = parsePackagingFromDescription(description, packaging);
      if (descUnits > 1) {
        packagingUnits = descUnits;
      }
    }
    const isMultiple = packagingUnits > 1;
    const unitPrice = isMultiple && price > 0 ? price / packagingUnits : null;

    // Favoritos da coluna "Favoritos"
    const favRaw = (favIdx >= 0 && favIdx < r.length ? r[favIdx] : '') || '';
    const isFavorite = Boolean(
      favRaw &&
      !favRaw.startsWith('#') &&
      !/^#n\/?a/i.test(favRaw.trim()) &&
      !/^(?:0|false|nao|não|null|undefined|-|--)$/i.test(favRaw.trim())
    );

    const normDesc = normalizeText(description);
    const searchStr = normalizeText(
      `${code} ${description} ${supplier} ${category} ${packaging} ${reference || ''} ${barcode || ''} ${status || ''} ${isFavorite ? 'favorito favoritos' : ''}`
    );

    // Preço original da coluna "De"
    const deRaw = (deIdx >= 0 && deIdx < r.length ? r[deIdx] : '') || '';
    let originalPrice: number | null = null;
    if (
      deRaw &&
      !deRaw.startsWith('#') &&
      !/^#n\/?a/i.test(deRaw.trim()) &&
      !/^null$/i.test(deRaw.trim()) &&
      !/^undefined$/i.test(deRaw.trim()) &&
      deRaw !== '-' &&
      deRaw !== '--'
    ) {
      const parsedDe = parsePrice(deRaw);
      if (parsedDe > 0) {
        originalPrice = parsedDe;
      }
    }

    products.push({
      code,
      description,
      packaging,
      supplier,
      price,
      priceFormatted: formatBRL(price),
      originalPrice,
      originalPriceFormatted: originalPrice ? formatBRL(originalPrice) : null,
      category,
      imageUrl,
      barcode,
      reference,
      packagingUnits,
      isMultiple,
      unitPrice,
      unitPriceFormatted: unitPrice !== null ? formatBRL(unitPrice) : null,
      searchStr,
      normDesc,
      status,
      statuses,
      isFavorite,
    });
  }
  // Sempre iniciar o catálogo em ordem alfabética Descrição (A → Z)
  products.sort((a, b) => a.description.localeCompare(b.description, 'pt-BR'));

  return products;
}

export function processCSVToClients(csvText: string): Client[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const nameIdx = header.findIndex(
    (h) => h.includes('raz') || h.includes('nome') || h.includes('cliente')
  );
  const phoneIdx = header.findIndex(
    (h) => h.includes('tel') || h.includes('cel') || h.includes('fone')
  );
  const cityIdx = header.findIndex(
    (h) => h.includes('cid') || h.includes('municip') || h.includes('uf')
  );
  const compradorIdx = header.findIndex((h) => h.includes('comprador'));
  const proxVisitaIdx = header.findIndex(
    (h) => (h.includes('prox') || h.includes('próx')) && (h.includes('visita') || h.includes('vis'))
  );
  const visitarIdx = header.findIndex(
    (h) => (h.includes('visitar') || h.includes('visita')) && !h.includes('prox') && !h.includes('próx')
  );
  const enderecoObsIdx = header.findIndex(
    (h) => h.includes('endere') || h.includes('obs')
  );
  const ultCompraIdx = header.findIndex(
    (h) => (h.includes('ult') || h.includes('últ')) || (h.includes('compra') && !h.includes('comprador'))
  );

  const now = new Date().toISOString();
  const clients: Client[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const razaoSocial = (nameIdx >= 0 && r[nameIdx] ? r[nameIdx].trim() : '') || '';
    if (!razaoSocial) continue;

    const telefone = (phoneIdx >= 0 && r[phoneIdx] ? r[phoneIdx].trim() : '') || '';
    const cidade = (cityIdx >= 0 && r[cityIdx] ? r[cityIdx].trim() : '') || '';
    const comprador = (compradorIdx >= 0 && r[compradorIdx] ? r[compradorIdx].trim() : '') || '';
    const visitar = (visitarIdx >= 0 && r[visitarIdx] ? r[visitarIdx].trim() : '') || '';
    const proxVisita = (proxVisitaIdx >= 0 && r[proxVisitaIdx] ? r[proxVisitaIdx].trim() : '') || '';
    const enderecoObs = (enderecoObsIdx >= 0 && r[enderecoObsIdx] ? r[enderecoObsIdx].trim() : '') || '';
    const ultCompra = (ultCompraIdx >= 0 && r[ultCompraIdx] ? r[ultCompraIdx].trim() : '') || '';

    clients.push({
      id: `cli-${i}-${razaoSocial.replace(/\W+/g, '-').toLowerCase().slice(0, 24)}`,
      razaoSocial,
      telefone,
      cidade: cidade || undefined,
      comprador: comprador || undefined,
      visitar: visitar || undefined,
      proxVisita: proxVisita || undefined,
      enderecoObs: enderecoObs || undefined,
      obs: enderecoObs || undefined,
      ultCompra: ultCompra || undefined,
      createdAt: now,
    });
  }

  // Ordenar clientes em ordem alfabética por Razão Social
  clients.sort((a, b) => a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR'));

  return clients;
}
