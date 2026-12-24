import { SavedCatalogPdf } from '../types';

const STORAGE_KEY = 'catalogo_reval_saved_pdfs_archive_v1';

// Initial sample catalog if user hasn't saved anything yet
export const getInitialSavedPdfs = (): SavedCatalogPdf[] => {
  return [
    {
      id: 'pdf-sample-1',
      title: 'Encarte Especial Escolar & Papelaria',
      companyName: 'Reval Atacado de Papelaria',
      contactInfo: '(14) 3604-9000 • vendas@reval.net',
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(), // 2 days ago
      colorThemeHex: '#5ec6db',
      accentColorHex: '#0284c7',
      borderStyle: 'encarte',
      columns: 2,
      showPrices: true,
      showQuantities: false,
      showPackaging: true,
      showCategory: true,
      showDoodles: true,
      notes: 'Catálogo promocional enviado para os clientes da região central.',
      tags: ['Escolar', 'Promoção', 'Volta às Aulas'],
      items: [
        {
          product: {
            code: '051390',
            description: 'CADERNO BROCHURA 1/4 CAPA DURA 80 FLS FEMININO',
            packaging: 'PCT.C/05',
            supplier: 'FORONI',
            price: 34.5,
            priceFormatted: 'R$ 34,50',
            category: 'ESCOLAR',
            imageUrl: 'https://img.reval.net/051390.jpg',
            packagingUnits: 5,
            isMultiple: true,
            unitPrice: 6.9,
            unitPriceFormatted: 'R$ 6,90',
          },
          quantity: 2,
        },
        {
          product: {
            code: '084210',
            description: 'CANETA ESFEROGRAFICA 1.0MM AZUL CRISTAL',
            packaging: 'CX.C/50',
            supplier: 'BIC',
            price: 62.9,
            priceFormatted: 'R$ 62,90',
            category: 'ESCRITA',
            imageUrl: 'https://img.reval.net/084210.jpg',
            packagingUnits: 50,
            isMultiple: true,
            unitPrice: 1.25,
            unitPriceFormatted: 'R$ 1,25',
          },
          quantity: 1,
        },
        {
          product: {
            code: '012940',
            description: 'LÁPIS DE COR 24 CORES SEXTAVADO ECOLÁPIS',
            packaging: 'CX.C/01',
            supplier: 'FABER CASTELL',
            price: 28.9,
            priceFormatted: 'R$ 28,90',
            category: 'ESCOLAR',
            imageUrl: 'https://img.reval.net/012940.jpg',
            packagingUnits: 1,
            isMultiple: false,
            unitPrice: null,
            unitPriceFormatted: null,
          },
          quantity: 3,
        },
        {
          product: {
            code: '047812',
            description: 'BORRACHA BRANCA RECORD 20 COM CINTA PLÁSTICA',
            packaging: 'CX.C/20',
            supplier: 'MERCUR',
            price: 31.8,
            priceFormatted: 'R$ 31,80',
            category: 'ESCOLAR',
            imageUrl: 'https://img.reval.net/047812.jpg',
            packagingUnits: 20,
            isMultiple: true,
            unitPrice: 1.59,
            unitPriceFormatted: 'R$ 1,59',
          },
          quantity: 2,
        },
      ],
    },
    {
      id: 'pdf-sample-2',
      title: 'Tabela de Preços Escritório & Organização',
      companyName: 'Reval Atacado de Papelaria',
      contactInfo: 'reval.net/catalogo',
      createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(), // 5 days ago
      colorThemeHex: '#1e3a8a',
      accentColorHex: '#1d4ed8',
      borderStyle: 'frame',
      columns: 3,
      showPrices: true,
      showQuantities: true,
      showPackaging: true,
      showCategory: true,
      showDoodles: false,
      notes: 'Tabela mensal para cotações corporativas.',
      tags: ['Escritório', 'Corporativo', 'Mensal'],
      items: [
        {
          product: {
            code: '099142',
            description: 'PAPEL SULFITE A4 75G 500 FOLHAS REPORT PREMIUM',
            packaging: 'PCT.C/01',
            supplier: 'SUZANO',
            price: 26.9,
            priceFormatted: 'R$ 26,90',
            category: 'PAPÉIS',
            imageUrl: 'https://img.reval.net/099142.jpg',
            packagingUnits: 1,
            isMultiple: false,
            unitPrice: null,
            unitPriceFormatted: null,
          },
          quantity: 10,
        },
        {
          product: {
            code: '032155',
            description: 'GRAMPEADOR DE MESA 26/6 METAL CAPACIDADE 25 FLS',
            packaging: 'UN.C/01',
            supplier: 'BACCHI',
            price: 21.4,
            priceFormatted: 'R$ 21,40',
            category: 'ESCRITÓRIO',
            imageUrl: 'https://img.reval.net/032155.jpg',
            packagingUnits: 1,
            isMultiple: false,
            unitPrice: null,
            unitPriceFormatted: null,
          },
          quantity: 4,
        },
      ],
    },
  ];
};

export const loadSavedPdfs = (): SavedCatalogPdf[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = getInitialSavedPdfs();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item: SavedCatalogPdf) => ({
        ...item,
        companyName:
          !item.companyName || item.companyName === 'Reval Distribuidora'
            ? 'Reval Atacado de Papelaria'
            : item.companyName.replace(/Reval Distribuidora/gi, 'Reval Atacado de Papelaria'),
      }));
    }
    return [];
  } catch (error) {
    console.error('Erro ao carregar catálogo salvo de PDFs do localStorage:', error);
    return getInitialSavedPdfs();
  }
};

export const savePdfsList = (list: SavedCatalogPdf[]): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (error) {
    console.error('Erro ao persistir catálogo de PDFs no localStorage:', error);
  }
};

export const addSavedPdf = (
  pdf: Omit<SavedCatalogPdf, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
): SavedCatalogPdf => {
  const currentList = loadSavedPdfs();
  const newPdf: SavedCatalogPdf = {
    ...pdf,
    id: pdf.id || `pdf-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    createdAt: pdf.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const updatedList = [newPdf, ...currentList.filter((item) => item.id !== newPdf.id)];
  savePdfsList(updatedList);
  return newPdf;
};

export const updateSavedPdf = (
  id: string,
  updates: Partial<SavedCatalogPdf>
): SavedCatalogPdf | null => {
  const currentList = loadSavedPdfs();
  const index = currentList.findIndex((item) => item.id === id);
  if (index === -1) return null;

  const updated: SavedCatalogPdf = {
    ...currentList[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  currentList[index] = updated;
  savePdfsList(currentList);
  return updated;
};

export const deleteSavedPdf = (id: string): boolean => {
  const currentList = loadSavedPdfs();
  const filtered = currentList.filter((item) => item.id !== id);
  if (filtered.length !== currentList.length) {
    savePdfsList(filtered);
    return true;
  }
  return false;
};

export const exportSavedPdfsToJson = (): void => {
  const list = loadSavedPdfs();
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(list, null, 2));
  const downloadAnchor = document.createElement('a');
  const dateStr = new Date().toISOString().split('T')[0];
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `reval_arquivo_catalogos_pdf_${dateStr}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
};
