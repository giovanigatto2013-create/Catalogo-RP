import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Search,
  Plus,
  Download,
  RotateCcw,
  Trash2,
  PlusCircle,
  AlertCircle,
  CheckCircle2,
  X,
  FileSpreadsheet,
  Save,
  Building2,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  FolderOpen,
  Calendar,
  ClipboardPaste,
  Columns,
  FilePlus2,
} from 'lucide-react';
import { Client } from '../types';
import { normalizeText } from '../utils/parser';

const DRAFT_EXCEL_STORAGE_KEY = 'catalogo_reval_rascunho_excel_v1';
const DRAFT_QUOTES_STORAGE_KEY = 'catalogo_reval_rascunho_orcamentos_v1';
const NUM_COLS = 7;
const QUOTE_MIN_COLS = 4;
const QUOTE_MAX_COLS = 30;
const QUOTE_DEFAULT_ROWS = 12;

interface SavedDraftQuote {
  id: string;
  clientId?: string;
  clientName: string;
  note?: string;
  colCount: number;
  rows: string[][];
  createdAt: string;
  updatedAt: string;
}

interface DraftsViewProps {
  clients?: Client[];
}

// Pre-seeded initial data matching image_352de293.png
const DEFAULT_INITIAL_ROWS: string[][] = [
  ['Prazos Boletos', '+ R$ 400,00 (30Dias)', '+ R$ 450,00 (20/40Dias)', '+ R$ 500,00 (30/60Dias)(30/45/60Dias)', '+ R$ 750,00 (30/60/90Dias)', '+ R$ 1600,00 (30/60/90/120Dias)', ''],
  ['Prazos Cartão Crédito', '+ R$ 400,00 (1x)', '+ R$ 600,00 (2x)', '+ R$ 900,00 (3x)', '+ R$ 1200,00 (4x)', '', ''],
  ['Pedido Minimo', 'R$ 400,00', '', '', '', '', ''],
  ['Carregamentos', 'São José do Rio Preto', 'Segunda-Feira', 'Terça-Feira', 'Quarta-Feira', 'Quinta-Feira', 'Sexta-Feira'],
  ['Carregamentos', 'Barretos', 'Segunda-Feira', '---------------------', 'Quarta-Feira', 'Quinta-Feira', 'Sexta-Feira'],
  ['Carregamentos', 'Planalto', '---------------------', '---------------------', 'Quarta-Feira', '---------------------', '---------------------'],
  ['Carregamentos', 'Severínia', 'Segunda-Feira', '---------------------', 'Quarta-Feira', '---------------------', 'Sexta-Feira'],
  ['Carregamentos', 'Mendonça', '---------------------', '---------------------', 'Quarta-Feira', '---------------------', '---------------------'],
  ['Carregamentos', 'Buritama', '---------------------', '---------------------', 'Quarta-Feira', '---------------------', 'Sexta-Feira'],
  ['Carregamentos', 'Zacarias', '---------------------', '---------------------', 'Quarta-Feira', '---------------------', '---------------------'],
  ['Carregamentos', 'Mirassol', '---------------------', '---------------------', 'Quarta-Feira', '---------------------', 'Sexta-Feira'],
  ['Cadastro Reval', '• Clientes LTDA: Cópia do Contrato Social...', '', '', '', '', ''],
  ['Cadastro Reval', '• Clientes MEI: Cópia RG e CPF...', '. (Informação de visita)', '', '', '', ''],
  ['Cadastro Reval', '• Empresário Individual: Cópia doc...', '', '', '', '', ''],
  ['Cadastro Reval', '• Clientes S/A (Igrejas, Instituições):', 'Ata ou Estatuto, telefone de contato...', '', '', '', ''],
  ['', '', '', '', '', '', ''],
];

function createEmptyGrid(rowCount: number, colCount: number): string[][] {
  return Array.from({ length: rowCount }, () => new Array(colCount).fill(''));
}

function normalizeGrid(rawRows: string[][], colCount: number): string[][] {
  const safeCount = Math.max(QUOTE_MIN_COLS, colCount);
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return createEmptyGrid(QUOTE_DEFAULT_ROWS, safeCount);
  }
  return rawRows.map((row) => {
    const arr = Array.isArray(row) ? row.map((c) => (c == null ? '' : String(c))) : [];
    while (arr.length < safeCount) arr.push('');
    return arr.slice(0, safeCount);
  });
}

function getExcelColumnLabel(index: number): string {
  let label = '';
  let n = index;
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

function loadSavedQuotes(): SavedDraftQuote[] {
  try {
    const raw = localStorage.getItem(DRAFT_QUOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((q) => q && typeof q.id === 'string' && typeof q.clientName === 'string')
      .map((q) => {
        const colCount = Math.max(QUOTE_MIN_COLS, Number(q.colCount) || QUOTE_MIN_COLS);
        return {
          id: q.id,
          clientId: q.clientId || undefined,
          clientName: q.clientName,
          note: q.note || undefined,
          colCount,
          rows: normalizeGrid(q.rows, colCount),
          createdAt: q.createdAt || new Date().toISOString(),
          updatedAt: q.updatedAt || q.createdAt || new Date().toISOString(),
        };
      });
  } catch (err) {
    console.error('Erro ao carregar orçamentos salvos:', err);
    return [];
  }
}

function formatDateTimeBR(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function parseDelimitedText(rawText: string, delimiter: '\t' | ';'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < rawText.length; i++) {
    const ch = rawText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (rawText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (rawText[i + 1] === '\n') i++;
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c !== '') || rows.length === 0) {
    rows.push(row);
  }

  while (rows.length > 0 && rows[rows.length - 1].every((c) => c === '')) {
    rows.pop();
  }
  return rows;
}

function parsePastedTable(rawText: string): string[][] {
  if (!rawText) return [];
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  if (normalized.includes('\t')) {
    return parseDelimitedText(normalized, '\t');
  }
  if (normalized.includes(';')) {
    return parseDelimitedText(normalized, ';');
  }

  const lines = normalized.split('\n');
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.pop();
  }

  // Fallback for tables separated by 2+ spaces (e.g. copied from PDF/ERP)
  return lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return [''];
    if (/\s{2,}/.test(trimmed)) {
      return trimmed.split(/\s{2,}/).map((c) => c.trim());
    }
    return [trimmed];
  });
}

function parseHtmlTableMatrix(html: string): string[][] | null {
  if (!html || !/<table[\s>]/i.test(html)) return null;
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const table = doc.querySelector('table');
    if (!table) return null;
    const trList = Array.from(table.querySelectorAll('tr'));
    if (trList.length === 0) return null;

    const matrix: string[][] = [];
    for (const tr of trList) {
      const cells = Array.from(tr.querySelectorAll(':scope > th, :scope > td'));
      if (cells.length === 0) continue;
      const rowValues: string[] = [];
      for (const cell of cells) {
        const text = (cell.textContent || '')
          .replace(/\u00a0/g, ' ')
          .replace(/\r?\n/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const colSpan = Math.max(1, parseInt(cell.getAttribute('colspan') || '1', 10) || 1);
        rowValues.push(text);
        for (let s = 1; s < colSpan; s++) {
          rowValues.push('');
        }
      }
      matrix.push(rowValues);
    }

    while (matrix.length > 0 && matrix[matrix.length - 1].every((c) => c === '')) {
      matrix.pop();
    }
    return matrix.length > 0 ? matrix : null;
  } catch {
    return null;
  }
}

function extractClipboardMatrix(clipboardData: DataTransfer): string[][] {
  const html = clipboardData.getData('text/html');
  const htmlMatrix = parseHtmlTableMatrix(html);
  if (htmlMatrix && htmlMatrix.length > 0) {
    return htmlMatrix;
  }
  const plain = clipboardData.getData('text/plain');
  return parsePastedTable(plain);
}

export const DraftsView: React.FC<DraftsViewProps> = ({ clients = [] }) => {
  // Active mode inside the Rascunho tab: general spreadsheet vs Orçamento
  const [activeMode, setActiveMode] = useState<'draft' | 'quotes'>('draft');

  // Load general draft rows from localStorage or initialize with default sample
  const [rows, setRows] = useState<string[][]>(() => {
    try {
      const raw = localStorage.getItem(DRAFT_EXCEL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((row: string[]) => {
            const arr = Array.isArray(row) ? [...row] : [];
            while (arr.length < NUM_COLS) arr.push('');
            return arr;
          });
        }
      }
    } catch (err) {
      console.error('Erro ao carregar rascunho:', err);
    }
    return DEFAULT_INITIAL_ROWS;
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type?: 'success' | 'error' } | null>(null);

  // Saved Quotes (Orçamentos) state - completely independent of product catalog
  const [savedQuotes, setSavedQuotes] = useState<SavedDraftQuote[]>(() => loadSavedQuotes());
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [selectedQuoteClientId, setSelectedQuoteClientId] = useState<string | undefined>(undefined);
  const [quoteClientName, setQuoteClientName] = useState<string>('');
  const [quoteNote, setQuoteNote] = useState<string>('');
  const [quoteColCount, setQuoteColCount] = useState<number>(QUOTE_MIN_COLS);
  const [quoteRows, setQuoteRows] = useState<string[][]>(() =>
    createEmptyGrid(QUOTE_DEFAULT_ROWS, QUOTE_MIN_COLS)
  );
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
  const [quoteListSearch, setQuoteListSearch] = useState('');
  const [quoteToDelete, setQuoteToDelete] = useState<SavedDraftQuote | null>(null);
  const [isClearQuoteModalOpen, setIsClearQuoteModalOpen] = useState(false);
  const [isPastePanelOpen, setIsPastePanelOpen] = useState(true);
  const [pasteBuffer, setPasteBuffer] = useState('');
  const [pasteHtmlMatrix, setPasteHtmlMatrix] = useState<string[][] | null>(null);

  const clientDropdownRef = useRef<HTMLDivElement>(null);
  const quoteEditorRef = useRef<HTMLDivElement>(null);
  const pasteTextareaRef = useRef<HTMLTextAreaElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Save general draft to localStorage whenever rows change
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_EXCEL_STORAGE_KEY, JSON.stringify(rows));
    } catch (err) {
      console.error('Erro ao salvar rascunho no localStorage:', err);
    }
  }, [rows]);

  // Save quotes to localStorage whenever savedQuotes changes
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_QUOTES_STORAGE_KEY, JSON.stringify(savedQuotes));
    } catch (err) {
      console.error('Erro ao salvar orçamentos no localStorage:', err);
    }
  }, [savedQuotes]);

  // Close client dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setIsClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter registered clients for Orçamento selector
  const filteredClients = useMemo(() => {
    if (!quoteClientName.trim()) {
      return clients.slice(0, 40);
    }
    const norm = normalizeText(quoteClientName);
    return clients
      .filter((c) => {
        return (
          normalizeText(c.razaoSocial).includes(norm) ||
          normalizeText(c.telefone || '').includes(norm) ||
          (c.cidade && normalizeText(c.cidade).includes(norm)) ||
          (c.comprador && normalizeText(c.comprador).includes(norm))
        );
      })
      .slice(0, 50);
  }, [clients, quoteClientName]);

  // Filter saved quotes list
  const filteredSavedQuotes = useMemo(() => {
    if (!quoteListSearch.trim()) return savedQuotes;
    const norm = normalizeText(quoteListSearch);
    return savedQuotes.filter((q) => {
      if (normalizeText(q.clientName).includes(norm)) return true;
      if (q.note && normalizeText(q.note).includes(norm)) return true;
      return q.rows.some((row) => row.some((cell) => normalizeText(cell).includes(norm)));
    });
  }, [savedQuotes, quoteListSearch]);

  // ============================
  // General Draft handlers
  // ============================
  const handleCellChange = useCallback((rowIndex: number, colIndex: number, value: string) => {
    setRows((prev) =>
      prev.map((r, rIdx) => {
        if (rIdx !== rowIndex) return r;
        const newCols = [...r];
        newCols[colIndex] = value;
        return newCols;
      })
    );
  }, []);

  const handleCellPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    startRowIndex: number,
    startColIndex: number
  ) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text || (!text.includes('\t') && !text.includes('\n'))) {
      return;
    }

    e.preventDefault();
    const pasteLines = text.split(/\r?\n/).filter((l, idx, arr) => !(idx === arr.length - 1 && l === ''));
    if (pasteLines.length === 0) return;

    setRows((prev) => {
      const newRows = prev.map((row) => [...row]);
      pasteLines.forEach((line, rOffset) => {
        const targetRow = startRowIndex + rOffset;
        const cells = line.split('\t');
        while (newRows.length <= targetRow) {
          newRows.push(new Array(NUM_COLS).fill(''));
        }
        cells.forEach((val, cOffset) => {
          const targetCol = startColIndex + cOffset;
          if (targetCol < NUM_COLS) {
            newRows[targetRow][targetCol] = val;
          }
        });
      });
      return newRows;
    });

    showToast(`Colados dados da planilha a partir da linha ${startRowIndex + 1}.`);
  };

  const handleAddLine = () => {
    setRows((prev) => [...prev, new Array(NUM_COLS).fill('')]);
  };

  const handleAddFiveLines = () => {
    setRows((prev) => [...prev, ...createEmptyGrid(5, NUM_COLS)]);
  };

  const handleInsertLineBelow = (rowIndex: number) => {
    setRows((prev) => {
      const newRows = [...prev];
      newRows.splice(rowIndex + 1, 0, new Array(NUM_COLS).fill(''));
      return newRows;
    });
  };

  const handleDeleteRow = (rowIndex: number) => {
    setRows((prev) => {
      if (prev.length <= 1) return [new Array(NUM_COLS).fill('')];
      return prev.filter((_, idx) => idx !== rowIndex);
    });
  };

  const handleClearAll = () => {
    setRows(createEmptyGrid(16, NUM_COLS));
    setIsClearModalOpen(false);
    showToast('Rascunho limpo com sucesso.');
  };

  const handleExportCSV = () => {
    const csvContent = rows
      .map((row) =>
        row
          .map((cell) => `"${(cell || '').replace(/"/g, '""')}"`)
          .join(';')
      )
      .join('\r\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rascunho_reval_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('CSV exportado com sucesso.');
  };

  const filteredRowIndices = useMemo(() => {
    if (!searchTerm.trim()) {
      return rows.map((_, idx) => idx);
    }
    const term = searchTerm.toLowerCase();
    const indices: number[] = [];
    rows.forEach((row, idx) => {
      if (row.some((cell) => cell.toLowerCase().includes(term))) {
        indices.push(idx);
      }
    });
    return indices;
  }, [rows, searchTerm]);

  // ============================
  // Orçamento (Quote) handlers
  // ============================
  const handleQuoteCellChange = useCallback((rowIndex: number, colIndex: number, value: string) => {
    setQuoteRows((prev) =>
      prev.map((r, rIdx) => {
        if (rIdx !== rowIndex) return r;
        const newCols = [...r];
        newCols[colIndex] = value;
        return newCols;
      })
    );
  }, []);

  const detectedPasteMatrix = useMemo(() => {
    if (pasteHtmlMatrix && pasteHtmlMatrix.length > 0) return pasteHtmlMatrix;
    if (!pasteBuffer.trim()) return [];
    return parsePastedTable(pasteBuffer);
  }, [pasteHtmlMatrix, pasteBuffer]);

  const detectedPasteCols = useMemo(() => {
    if (detectedPasteMatrix.length === 0) return 0;
    return detectedPasteMatrix.reduce((max, row) => Math.max(max, row.length), 0);
  }, [detectedPasteMatrix]);

  const handleBulkPasteAreaPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const html = e.clipboardData.getData('text/html');
    const htmlMatrix = parseHtmlTableMatrix(html);
    if (htmlMatrix && htmlMatrix.length > 0) {
      e.preventDefault();
      setPasteHtmlMatrix(htmlMatrix);
      setPasteBuffer(htmlMatrix.map((r) => r.join('\t')).join('\n'));
      return;
    }
    setPasteHtmlMatrix(null);
  };

  const applyMatrixToQuoteGrid = useCallback(
    (matrix: string[][], startRowIndex: number, startColIndex: number, mode: 'append' | 'replace') => {
      if (matrix.length === 0) return;

      const maxColsNeeded = matrix.reduce(
        (max, lineCells) => Math.max(max, (mode === 'replace' ? 0 : startColIndex) + lineCells.length),
        mode === 'replace' ? QUOTE_MIN_COLS : quoteColCount
      );
      const finalColCount = Math.min(Math.max(QUOTE_MIN_COLS, maxColsNeeded), QUOTE_MAX_COLS);

      setQuoteColCount(finalColCount);
      setQuoteRows((prev) => {
        if (mode === 'replace') {
          const totalRows = Math.max(QUOTE_DEFAULT_ROWS, matrix.length);
          const nextRows = createEmptyGrid(totalRows, finalColCount);
          matrix.forEach((cells, rOffset) => {
            cells.forEach((val, cOffset) => {
              if (cOffset < finalColCount) {
                nextRows[rOffset][cOffset] = val;
              }
            });
          });
          return nextRows;
        }

        const nextRows = prev.map((row) => {
          const copy = [...row];
          while (copy.length < finalColCount) copy.push('');
          return copy;
        });

        matrix.forEach((cells, rOffset) => {
          const targetRow = startRowIndex + rOffset;
          while (nextRows.length <= targetRow) {
            nextRows.push(new Array(finalColCount).fill(''));
          }
          cells.forEach((val, cOffset) => {
            const targetCol = startColIndex + cOffset;
            if (targetCol < finalColCount) {
              nextRows[targetRow][targetCol] = val;
            }
          });
        });

        return nextRows;
      });
    },
    [quoteColCount]
  );

  const handleQuoteCellPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    startRowIndex: number,
    startColIndex: number
  ) => {
    const html = e.clipboardData.getData('text/html');
    const htmlMatrix = parseHtmlTableMatrix(html);
    const text = e.clipboardData.getData('text/plain');

    const isMultiCell =
      (htmlMatrix && (htmlMatrix.length > 1 || htmlMatrix.some((r) => r.length > 1))) ||
      (text && (text.includes('\t') || text.includes('\n') || text.includes(';') || /\s{2,}/.test(text)));

    if (!isMultiCell) {
      return;
    }

    e.preventDefault();
    const matrix = htmlMatrix && htmlMatrix.length > 0 ? htmlMatrix : extractClipboardMatrix(e.clipboardData);
    if (matrix.length === 0) return;

    const colsDetected = matrix.reduce((max, r) => Math.max(max, r.length), 0);
    applyMatrixToQuoteGrid(matrix, startRowIndex, startColIndex, 'append');

    showToast(
      `${matrix.length} ${matrix.length === 1 ? 'linha' : 'linhas'} × ${colsDetected} ${colsDetected === 1 ? 'coluna' : 'colunas'} coladas a partir da linha ${startRowIndex + 1}.`
    );
  };

  const handleInsertPasteBuffer = (mode: 'append' | 'replace' = 'append') => {
    if (detectedPasteMatrix.length === 0) {
      showToast('Cole várias linhas ou colunas no campo antes de inserir.', 'error');
      pasteTextareaRef.current?.focus();
      return;
    }

    const lastNonEmptyIdx = (() => {
      for (let i = quoteRows.length - 1; i >= 0; i--) {
        if (quoteRows[i].some((c) => c.trim() !== '')) return i;
      }
      return -1;
    })();
    const startRowIndex = mode === 'replace' ? 0 : lastNonEmptyIdx + 1;

    applyMatrixToQuoteGrid(detectedPasteMatrix, startRowIndex, 0, mode);

    const rowCount = detectedPasteMatrix.length;
    const colCount = detectedPasteCols;
    setPasteBuffer('');
    setPasteHtmlMatrix(null);
    showToast(
      mode === 'replace'
        ? `Planilha substituída por ${rowCount} ${rowCount === 1 ? 'linha' : 'linhas'} × ${colCount} ${colCount === 1 ? 'coluna' : 'colunas'}.`
        : `${rowCount} ${rowCount === 1 ? 'linha' : 'linhas'} × ${colCount} ${colCount === 1 ? 'coluna' : 'colunas'} adicionadas ao orçamento.`
    );
  };

  const handleFocusPastePanel = () => {
    setIsPastePanelOpen(true);
    setTimeout(() => {
      pasteTextareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      pasteTextareaRef.current?.focus();
    }, 60);
  };

  const handleQuoteAddLine = () => {
    setQuoteRows((prev) => [...prev, new Array(quoteColCount).fill('')]);
  };

  const handleQuoteAddFiveLines = () => {
    setQuoteRows((prev) => [...prev, ...createEmptyGrid(5, quoteColCount)]);
  };

  const handleQuoteAddColumn = () => {
    if (quoteColCount >= QUOTE_MAX_COLS) {
      showToast(`Limite máximo de ${QUOTE_MAX_COLS} colunas atingido.`, 'error');
      return;
    }
    const nextCols = quoteColCount + 1;
    setQuoteColCount(nextCols);
    setQuoteRows((prev) => prev.map((r) => [...r, '']));
  };

  const handleQuoteRemoveLastColumn = () => {
    if (quoteColCount <= QUOTE_MIN_COLS) return;
    const nextCols = quoteColCount - 1;
    setQuoteColCount(nextCols);
    setQuoteRows((prev) => prev.map((r) => r.slice(0, nextCols)));
  };

  const handleQuoteInsertLineBelow = (rowIndex: number) => {
    setQuoteRows((prev) => {
      const next = [...prev];
      next.splice(rowIndex + 1, 0, new Array(quoteColCount).fill(''));
      return next;
    });
  };

  const handleQuoteDeleteRow = (rowIndex: number) => {
    setQuoteRows((prev) => {
      if (prev.length <= 1) return [new Array(quoteColCount).fill('')];
      return prev.filter((_, idx) => idx !== rowIndex);
    });
  };

  const handleStartNewQuote = () => {
    setEditingQuoteId(null);
    setSelectedQuoteClientId(undefined);
    setQuoteClientName('');
    setQuoteNote('');
    setQuoteColCount(QUOTE_MIN_COLS);
    setQuoteRows(createEmptyGrid(QUOTE_DEFAULT_ROWS, QUOTE_MIN_COLS));
    setIsClientDropdownOpen(false);
  };

  const handleClearCurrentQuoteGrid = () => {
    setQuoteRows(createEmptyGrid(QUOTE_DEFAULT_ROWS, quoteColCount));
    setIsClearQuoteModalOpen(false);
    showToast('Planilha de orçamento limpa.');
  };

  const handleSaveQuote = () => {
    const trimmedName = quoteClientName.trim();
    if (!trimmedName) {
      showToast('Selecione ou digite o nome do cliente antes de salvar.', 'error');
      setIsClientDropdownOpen(true);
      return;
    }

    const hasContent = quoteRows.some((r) => r.some((c) => c.trim() !== ''));
    if (!hasContent) {
      showToast('Escreva ou cole alguma informação na planilha antes de salvar.', 'error');
      return;
    }

    const now = new Date().toISOString();
    const cleanedRows = normalizeGrid(quoteRows, quoteColCount);

    if (editingQuoteId) {
      setSavedQuotes((prev) =>
        prev
          .map((q) =>
            q.id === editingQuoteId
              ? {
                  ...q,
                  clientId: selectedQuoteClientId,
                  clientName: trimmedName,
                  note: quoteNote.trim() || undefined,
                  colCount: quoteColCount,
                  rows: cleanedRows,
                  updatedAt: now,
                }
              : q
          )
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
      showToast(`Orçamento de "${trimmedName}" atualizado!`);
    } else {
      const newQuote: SavedDraftQuote = {
        id: `quote-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        clientId: selectedQuoteClientId,
        clientName: trimmedName,
        note: quoteNote.trim() || undefined,
        colCount: quoteColCount,
        rows: cleanedRows,
        createdAt: now,
        updatedAt: now,
      };
      setSavedQuotes((prev) => [newQuote, ...prev]);
      setEditingQuoteId(newQuote.id);
      showToast(`Orçamento salvo para "${trimmedName}"!`);
    }
  };

  const handleOpenSavedQuote = (quote: SavedDraftQuote) => {
    setActiveMode('quotes');
    setEditingQuoteId(quote.id);
    setSelectedQuoteClientId(quote.clientId);
    setQuoteClientName(quote.clientName);
    setQuoteNote(quote.note || '');
    setQuoteColCount(Math.max(QUOTE_MIN_COLS, quote.colCount));
    setQuoteRows(normalizeGrid(quote.rows, quote.colCount));
    setIsClientDropdownOpen(false);
    setTimeout(() => {
      quoteEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleConfirmDeleteQuote = () => {
    if (!quoteToDelete) return;
    const deletedName = quoteToDelete.clientName;
    setSavedQuotes((prev) => prev.filter((q) => q.id !== quoteToDelete.id));
    if (editingQuoteId === quoteToDelete.id) {
      handleStartNewQuote();
    }
    setQuoteToDelete(null);
    showToast(`Orçamento de "${deletedName}" excluído.`);
  };

  const handleExportQuoteExcel = (quote: {
    clientName: string;
    colCount: number;
    rows: string[][];
  }) => {
    const nonEmptyRows = quote.rows.filter((r) => r.some((c) => c.trim() !== ''));
    const dataToExport = (nonEmptyRows.length > 0 ? nonEmptyRows : quote.rows).map((r) =>
      r.slice(0, quote.colCount)
    );

    const worksheet = XLSX.utils.aoa_to_sheet(dataToExport);
    worksheet['!cols'] = Array.from({ length: quote.colCount }, () => ({ wch: 24 }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Orcamento');

    const safeClient = (quote.clientName || 'cliente')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .trim()
      .slice(0, 60);
    const today = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `orcamento-${safeClient}-${today}.xlsx`);
    showToast(`Excel do orçamento de "${quote.clientName || 'cliente'}" exportado!`);
  };

  const countFilledRows = (grid: string[][]) =>
    grid.filter((r) => r.some((c) => c.trim() !== '')).length;

  return (
    <div className="flex-1 bg-slate-50 dark:bg-slate-950 transition-colors py-4 sm:py-6">
      <div className="max-w-[1600px] mx-auto px-2 sm:px-4 lg:px-6 space-y-3">
        {/* Toast Alert */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-semibold animate-fade-in border border-slate-700">
            {toastMessage.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        )}

        {activeMode === 'draft' ? (
          <>
            {/* Top Action Bar for General Draft */}
            <div className="bg-white dark:bg-slate-900 p-2 sm:p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Search on the Left */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar no rascunho..."
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all font-medium"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Action Buttons on the Right */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
                {/* Orçamento Button */}
                <button
                  id="btn-draft-open-orcamento"
                  type="button"
                  onClick={() => setActiveMode('quotes')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition-all cursor-pointer active:scale-95"
                  title="Abrir planilha de orçamento por cliente (sem vínculo com o catálogo)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 stroke-[2.2]" />
                  <span>Orçamento</span>
                  {savedQuotes.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-white/20 text-white leading-tight">
                      {savedQuotes.length}
                    </span>
                  )}
                </button>

                {/* + Linha */}
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="inline-flex items-center gap-1 px-3 py-2 bg-[#00966B] hover:bg-[#00825c] text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition-all cursor-pointer active:scale-95"
                  title="Adicionar 1 Linha"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>+ Linha</span>
                </button>

                {/* + 5 Linhas */}
                <button
                  type="button"
                  onClick={handleAddFiveLines}
                  className="inline-flex items-center gap-1 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer active:scale-95 shadow-2xs"
                  title="Adicionar 5 Linhas"
                >
                  <Plus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>+ 5 Linhas</span>
                </button>

                {/* Exportar CSV */}
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer active:scale-95 shadow-2xs"
                  title="Exportar dados como arquivo CSV"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Exportar CSV</span>
                </button>

                {/* Limpar */}
                <button
                  type="button"
                  onClick={() => setIsClearModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer"
                  title="Limpar todas as linhas do rascunho"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Limpar</span>
                </button>
              </div>
            </div>

            {/* Excel Spreadsheet Grid */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto min-h-[500px] max-h-[78vh] overflow-y-auto">
                <table className="w-full border-collapse text-xs table-fixed">
                  <colgroup>
                    <col className="w-12" />
                    <col className="w-48 sm:w-56" />
                    <col className="w-52 sm:w-64" />
                    <col className="w-44 sm:w-52" />
                    <col className="w-44 sm:w-52" />
                    <col className="w-44 sm:w-52" />
                    <col className="w-44 sm:w-52" />
                    <col className="w-44 sm:w-52" />
                    <col className="w-16" />
                  </colgroup>
                  <tbody>
                    {filteredRowIndices.map((rowIndex) => {
                      const row = rows[rowIndex] || [];
                      const rowNumber = rowIndex + 1;

                      return (
                        <tr
                          key={rowIndex}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group"
                        >
                          <td className="text-center font-medium text-slate-400 dark:text-slate-500 select-none py-2 px-1 border-r border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 text-[11px]">
                            {rowNumber}
                          </td>

                          {Array.from({ length: NUM_COLS }).map((_, colIndex) => {
                            const cellValue = row[colIndex] || '';
                            const isMatch =
                              searchTerm.trim() &&
                              cellValue.toLowerCase().includes(searchTerm.toLowerCase());

                            return (
                              <td
                                key={colIndex}
                                className={`p-0 border-r border-b border-slate-100 dark:border-slate-800 ${
                                  isMatch ? 'bg-amber-50 dark:bg-amber-950/40' : ''
                                }`}
                              >
                                <input
                                  type="text"
                                  value={cellValue}
                                  onChange={(e) => handleCellChange(rowIndex, colIndex, e.target.value)}
                                  onPaste={(e) => handleCellPaste(e, rowIndex, colIndex)}
                                  className="w-full h-full px-2.5 py-2 bg-transparent text-slate-800 dark:text-slate-100 text-xs sm:text-[13px] font-normal focus:outline-none focus:bg-blue-50/30 dark:focus:bg-blue-950/20 focus:ring-1 focus:ring-emerald-500 transition-colors"
                                  placeholder=""
                                />
                              </td>
                            );
                          })}

                          <td className="text-center py-1.5 px-1.5 border-b border-slate-100 dark:border-slate-800 whitespace-nowrap bg-white dark:bg-slate-900">
                            <div className="flex items-center justify-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => handleInsertLineBelow(rowIndex)}
                                className="p-1 text-teal-600 hover:text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-lg cursor-pointer transition-colors"
                                title="Inserir linha abaixo"
                                aria-label="Inserir linha abaixo"
                              >
                                <PlusCircle className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteRow(rowIndex)}
                                className="p-1 text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg cursor-pointer transition-colors"
                                title="Excluir esta linha"
                                aria-label="Excluir esta linha"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="px-4 py-2 bg-slate-50 dark:bg-slate-850/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                <span>
                  Total de Linhas: <strong className="text-slate-700 dark:text-slate-300">{rows.length}</strong>
                  {searchTerm && ` (${filteredRowIndices.length} correspondentes)`}
                </span>
                <span>Edite diretamente em qualquer célula ou cole tabelas com Ctrl+V</span>
              </div>
            </div>

            {/* Compact Saved Orçamentos Quick Access in main Rascunho view */}
            {savedQuotes.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-[#1E3A8A] dark:text-blue-400" />
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      Orçamentos Salvos ({savedQuotes.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveMode('quotes')}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Ver todos / Novo
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {savedQuotes.slice(0, 12).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => handleOpenSavedQuote(q)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-blue-50 dark:bg-slate-800 dark:hover:bg-blue-950/50 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-all cursor-pointer"
                    >
                      <Building2 className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-blue-400 shrink-0" />
                      <span className="truncate max-w-[200px]">{q.clientName}</span>
                      {q.note && (
                        <span className="text-[10px] text-slate-400 truncate max-w-[100px]">
                          · {q.note}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          /* ORÇAMENTO (FREE-FORM EXCEL QUOTE BY CLIENT) */
          <div ref={quoteEditorRef} className="space-y-4">
            {/* Top Bar */}
            <div className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  id="btn-quote-back-to-draft"
                  type="button"
                  onClick={() => setActiveMode('draft')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight">
                      Orçamento
                    </h2>
                    {editingQuoteId && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        Editando salvo
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Planilha livre (sem vínculo com o catálogo de produtos). Digite ou cole dados diretamente nas células.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-start lg:justify-end">
                <button
                  type="button"
                  onClick={handleStartNewQuote}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer active:scale-95"
                  title="Começar um novo orçamento em branco"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Novo</span>
                </button>

                <button
                  id="btn-quote-paste-text"
                  type="button"
                  onClick={handleFocusPastePanel}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer active:scale-95"
                  title="Ir para o campo de colar várias linhas e colunas"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Colar Linhas/Colunas</span>
                </button>

                <button
                  type="button"
                  onClick={handleQuoteAddLine}
                  className="inline-flex items-center gap-1 px-2.5 py-2 bg-[#00966B] hover:bg-[#00825c] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer active:scale-95"
                  title="Adicionar 1 Linha"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>+ Linha</span>
                </button>

                <button
                  type="button"
                  onClick={handleQuoteAddFiveLines}
                  className="inline-flex items-center gap-1 px-2.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer active:scale-95"
                  title="Adicionar 5 Linhas"
                >
                  <Plus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>+ 5</span>
                </button>

                <button
                  type="button"
                  onClick={handleQuoteAddColumn}
                  className="inline-flex items-center gap-1 px-2.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer active:scale-95"
                  title="Adicionar coluna à planilha"
                >
                  <Columns className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>+ Coluna</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleExportQuoteExcel({
                      clientName: quoteClientName || 'orcamento',
                      colCount: quoteColCount,
                      rows: quoteRows,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer active:scale-95"
                  title="Exportar planilha do orçamento em Excel (.xlsx)"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Excel</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsClearQuoteModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-rose-600 hover:text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold rounded-xl transition-all cursor-pointer"
                  title="Limpar células deste orçamento"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Limpar</span>
                </button>

                <button
                  id="btn-save-draft-quote"
                  type="button"
                  onClick={handleSaveQuote}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold rounded-xl shadow-sm transition-all cursor-pointer active:scale-95"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingQuoteId ? 'Atualizar Orçamento' : 'Salvar Orçamento'}</span>
                </button>
              </div>
            </div>

            {/* Client Selection Card */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2 relative" ref={clientDropdownRef}>
                  <label
                    htmlFor="input-quote-client-select"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Cliente *
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="input-quote-client-select"
                      type="text"
                      autoComplete="off"
                      data-no-vocabulary="true"
                      value={quoteClientName}
                      onChange={(e) => {
                        setQuoteClientName(e.target.value);
                        setSelectedQuoteClientId(undefined);
                        setIsClientDropdownOpen(true);
                      }}
                      onFocus={() => setIsClientDropdownOpen(true)}
                      placeholder="Selecione um cliente cadastrado ou digite o nome..."
                      className="w-full pl-10 pr-16 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all font-semibold"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                      {quoteClientName && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuoteClientName('');
                            setSelectedQuoteClientId(undefined);
                          }}
                          className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                          title="Limpar cliente"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsClientDropdownOpen((prev) => !prev)}
                        className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        title="Abrir lista de clientes"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-150 ${
                            isClientDropdownOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {isClientDropdownOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/60">
                      {filteredClients.length > 0 ? (
                        filteredClients.map((client) => {
                          const isSelected = selectedQuoteClientId === client.id;
                          return (
                            <button
                              key={client.id}
                              type="button"
                              onClick={() => {
                                setSelectedQuoteClientId(client.id);
                                setQuoteClientName(client.razaoSocial);
                                setIsClientDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-50 dark:bg-blue-900/40 text-[#1E3A8A] dark:text-blue-200'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-xs sm:text-sm block truncate">
                                  {client.razaoSocial}
                                </span>
                                <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-0.5 flex-wrap">
                                  {client.cidade && <span>{client.cidade}</span>}
                                  {client.telefone && <span>{client.telefone}</span>}
                                  {client.comprador && <span>Comprador: {client.comprador}</span>}
                                </div>
                              </div>
                              {isSelected && (
                                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                              )}
                            </button>
                          );
                        })
                      ) : (
                        <div className="px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                          {quoteClientName.trim() ? (
                            <>
                              Nenhum cliente cadastrado encontrado. Você pode salvar usando o nome digitado{' '}
                              <strong className="text-slate-800 dark:text-white">"{quoteClientName.trim()}"</strong>.
                            </>
                          ) : (
                            'Nenhum cliente cadastrado disponível.'
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="input-quote-note"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Observação / Referência (Opcional)
                  </label>
                  <input
                    id="input-quote-note"
                    type="text"
                    value={quoteNote}
                    onChange={(e) => setQuoteNote(e.target.value)}
                    placeholder="Ex: Cotação escolar, Janeiro..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Inline Bulk Paste Panel (Multiple Rows & Columns directly on Orçamento screen) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
              <div
                onClick={() => setIsPastePanelOpen((prev) => !prev)}
                className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-400 shrink-0">
                    <ClipboardPaste className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        Colar várias linhas e colunas
                      </span>
                      {detectedPasteMatrix.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {detectedPasteMatrix.length} {detectedPasteMatrix.length === 1 ? 'linha' : 'linhas'} ×{' '}
                          {detectedPasteCols} {detectedPasteCols === 1 ? 'coluna' : 'colunas'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Cole direto do Excel, Google Sheets, tabela da web ou texto separado por Tab ou ponto e vírgula (;).
                    </p>
                  </div>
                </div>
                {isPastePanelOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </div>

              {isPastePanelOpen && (
                <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <textarea
                    id="textarea-quote-bulk-paste"
                    ref={pasteTextareaRef}
                    rows={4}
                    value={pasteBuffer}
                    onPaste={handleBulkPasteAreaPaste}
                    onChange={(e) => {
                      setPasteHtmlMatrix(null);
                      setPasteBuffer(e.target.value);
                    }}
                    placeholder="Clique aqui e pressione Ctrl+V (ou segure e escolha Colar) para inserir várias linhas e colunas de uma só vez..."
                    data-no-vocabulary="true"
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all resize-y"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {detectedPasteMatrix.length > 0
                        ? `Pronto para inserir ${detectedPasteMatrix.length} ${detectedPasteMatrix.length === 1 ? 'linha' : 'linhas'} e ${detectedPasteCols} ${detectedPasteCols === 1 ? 'coluna' : 'colunas'}.`
                        : 'As colunas e linhas da planilha aumentam automaticamente conforme o conteúdo colado.'}
                    </span>

                    <div className="flex items-center gap-2 flex-wrap">
                      {(pasteBuffer || pasteHtmlMatrix) && (
                        <button
                          type="button"
                          onClick={() => {
                            setPasteBuffer('');
                            setPasteHtmlMatrix(null);
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          Limpar
                        </button>
                      )}
                      <button
                        id="btn-quote-paste-replace"
                        type="button"
                        onClick={() => handleInsertPasteBuffer('replace')}
                        disabled={detectedPasteMatrix.length === 0}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        Substituir Planilha
                      </button>
                      <button
                        id="btn-quote-paste-append"
                        type="button"
                        onClick={() => handleInsertPasteBuffer('append')}
                        disabled={detectedPasteMatrix.length === 0}
                        className="px-3.5 py-1.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5" />
                        <span>Adicionar na Planilha</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Orçamento Excel-like Grid (minimum 4 columns) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto min-h-[380px] max-h-[65vh] overflow-y-auto">
                <table className="w-full border-collapse text-xs table-fixed">
                  <colgroup>
                    <col className="w-12" />
                    {Array.from({ length: quoteColCount }).map((_, idx) => (
                      <col key={idx} className="w-52 sm:w-60" />
                    ))}
                    <col className="w-16" />
                  </colgroup>
                  <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th className="py-2 px-1 border-r border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-500 dark:text-slate-400 select-none">
                        #
                      </th>
                      {Array.from({ length: quoteColCount }).map((_, colIndex) => {
                        const isLastRemovable =
                          quoteColCount > QUOTE_MIN_COLS && colIndex === quoteColCount - 1;
                        return (
                          <th
                            key={colIndex}
                            className="py-2 px-2.5 border-r border-b border-slate-200 dark:border-slate-700 text-[11px] font-black text-slate-600 dark:text-slate-300 text-center relative select-none"
                          >
                            <span>{getExcelColumnLabel(colIndex)}</span>
                            {isLastRemovable && (
                              <button
                                type="button"
                                onClick={handleQuoteRemoveLastColumn}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                title="Remover esta coluna"
                                aria-label="Remover última coluna"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </th>
                        );
                      })}
                      <th className="py-2 px-1 border-b border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-400 select-none">
                        Ações
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {quoteRows.map((row, rowIndex) => (
                      <tr
                        key={rowIndex}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group"
                      >
                        <td className="text-center font-medium text-slate-400 dark:text-slate-500 select-none py-2 px-1 border-r border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 text-[11px]">
                          {rowIndex + 1}
                        </td>
                        {Array.from({ length: quoteColCount }).map((_, colIndex) => (
                          <td
                            key={colIndex}
                            className="p-0 border-r border-b border-slate-100 dark:border-slate-800"
                          >
                            <input
                              type="text"
                              value={row[colIndex] || ''}
                              onChange={(e) => handleQuoteCellChange(rowIndex, colIndex, e.target.value)}
                              onPaste={(e) => handleQuoteCellPaste(e, rowIndex, colIndex)}
                              className="w-full h-full px-2.5 py-2 bg-transparent text-slate-800 dark:text-slate-100 text-xs sm:text-[13px] font-normal focus:outline-none focus:bg-blue-50/40 dark:focus:bg-blue-950/30 focus:ring-1 focus:ring-blue-500 transition-colors"
                              placeholder=""
                            />
                          </td>
                        ))}
                        <td className="text-center py-1.5 px-1.5 border-b border-slate-100 dark:border-slate-800 whitespace-nowrap bg-white dark:bg-slate-900">
                          <div className="flex items-center justify-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => handleQuoteInsertLineBelow(rowIndex)}
                              className="p-1 text-teal-600 hover:text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-lg cursor-pointer transition-colors"
                              title="Inserir linha abaixo"
                              aria-label="Inserir linha abaixo"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuoteDeleteRow(rowIndex)}
                              className="p-1 text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg cursor-pointer transition-colors"
                              title="Excluir esta linha"
                              aria-label="Excluir esta linha"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="px-4 py-2 bg-slate-50 dark:bg-slate-850/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                <span>
                  <strong className="text-slate-700 dark:text-slate-300">{quoteColCount}</strong> colunas ·{' '}
                  <strong className="text-slate-700 dark:text-slate-300">{countFilledRows(quoteRows)}</strong>{' '}
                  {countFilledRows(quoteRows) === 1 ? 'linha preenchida' : 'linhas preenchidas'} de {quoteRows.length}
                </span>
                <span>Cole várias linhas e colunas no campo acima ou direto em qualquer célula (Ctrl+V)</span>
              </div>
            </div>

            {/* Saved Orçamentos List inside the same Rascunho tab */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-400">
                    <FolderOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Orçamentos Salvos ({savedQuotes.length})
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Clique em um orçamento para abrir, editar ou exportar em Excel.
                    </p>
                  </div>
                </div>

                {savedQuotes.length > 0 && (
                  <div className="relative w-full sm:w-72">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={quoteListSearch}
                      onChange={(e) => setQuoteListSearch(e.target.value)}
                      placeholder="Buscar orçamento por cliente..."
                      data-no-vocabulary="true"
                      className="w-full pl-8 pr-7 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {quoteListSearch && (
                      <button
                        type="button"
                        onClick={() => setQuoteListSearch('')}
                        className="p-0.5 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {filteredSavedQuotes.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredSavedQuotes.map((q) => {
                    const filledRows = countFilledRows(q.rows);
                    const isEditing = editingQuoteId === q.id;
                    const firstFilledRow = q.rows.find((r) => r.some((c) => c.trim() !== ''));
                    const previewText = firstFilledRow
                      ? firstFilledRow.filter((c) => c.trim() !== '').slice(0, 4).join(' | ')
                      : '';

                    return (
                      <div
                        key={q.id}
                        className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                          isEditing
                            ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-400 dark:border-blue-600 shadow-xs'
                            : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-blue-700'
                        }`}
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Building2 className="w-4 h-4 text-[#1E3A8A] dark:text-blue-400 shrink-0" />
                              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {q.clientName}
                              </h4>
                            </div>
                            {isEditing && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-600 text-white shrink-0">
                                Aberto
                              </span>
                            )}
                          </div>

                          {q.note && (
                            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                              {q.note}
                            </p>
                          )}

                          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatDateTimeBR(q.updatedAt)}
                            </span>
                            <span>
                              {filledRows} {filledRows === 1 ? 'linha' : 'linhas'} · {q.colCount} col.
                            </span>
                          </div>

                          {previewText && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-slate-200/70 dark:border-slate-700/60 truncate font-mono">
                              {previewText}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                          <button
                            type="button"
                            onClick={() => handleOpenSavedQuote(q)}
                            className="flex-1 px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            {isEditing ? 'Em edição' : 'Abrir'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportQuoteExcel(q)}
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                            title="Exportar em Excel (.xlsx)"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>.xlsx</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuoteToDelete(q)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title="Excluir orçamento"
                            aria-label={`Excluir orçamento de ${q.clientName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-850 border border-dashed border-slate-200 dark:border-slate-800">
                  <FileSpreadsheet className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {savedQuotes.length === 0
                      ? 'Nenhum orçamento salvo ainda.'
                      : 'Nenhum orçamento encontrado para essa busca.'}
                  </p>
                  {savedQuotes.length === 0 && (
                    <p className="text-[11px] text-slate-400 mt-1">
                      Selecione o cliente acima, digite ou cole os dados na planilha e clique em "Salvar Orçamento".
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Clear General Draft Confirmation Modal */}
        {isClearModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
            onClick={() => setIsClearModalOpen(false)}
          >
            <div
              className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-6 h-6 stroke-[2.5]" />
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white text-center mb-1">
                Limpar Rascunho?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-5 leading-relaxed">
                Tem certeza que deseja apagar todo o conteúdo da planilha de rascunho? Esta ação não pode ser desfeita.
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsClearModalOpen(false)}
                  className="flex-1 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="flex-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
                >
                  Limpar Tudo
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Clear Active Quote Confirmation Modal */}
        {isClearQuoteModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
            onClick={() => setIsClearQuoteModalOpen(false)}
          >
            <div
              className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-6 h-6 stroke-[2.5]" />
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white text-center mb-1">
                Limpar Planilha do Orçamento?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-5 leading-relaxed">
                As células exibidas agora serão limpas. Orçamentos já salvos só serão alterados se você clicar em "Atualizar Orçamento".
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsClearQuoteModalOpen(false)}
                  className="flex-1 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleClearCurrentQuoteGrid}
                  className="flex-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
                >
                  Limpar Células
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Saved Quote Confirmation Modal */}
        {quoteToDelete && (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
            onClick={() => setQuoteToDelete(null)}
          >
            <div
              className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-6 h-6 stroke-[2.5]" />
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white text-center mb-1">
                Excluir Orçamento?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-5 leading-relaxed">
                Tem certeza que deseja excluir o orçamento salvo de{' '}
                <strong className="text-slate-900 dark:text-white">{quoteToDelete.clientName}</strong>? Esta ação não pode ser desfeita.
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setQuoteToDelete(null)}
                  className="flex-1 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteQuote}
                  className="flex-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
                >
                  Excluir
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
