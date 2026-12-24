import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Client, TableViewMode, ClientPurchaseBatch } from '../types';
import { normalizeText, formatBRL } from '../utils/parser';
import { getPurchaseCountsByClient, getClientPurchases, deletePurchaseBatch } from '../utils/purchasesStorage';
import {
  Users,
  Search,
  Plus,
  Edit2,
  Trash2,
  Phone,
  Building2,
  X,
  Check,
  FileText,
  UserCheck,
  ClipboardList,
  AlertCircle,
  Sparkles,
  RefreshCw,
  MapPin,
  Tag,
  LayoutGrid,
  Table,
  ChevronDown,
  CheckCircle2,
  Calendar,
  ShoppingBag,
  Clock,
  PackageCheck,
} from 'lucide-react';

interface ClientsViewProps {
  clients: Client[];
  onAddClient: (data: {
    razaoSocial: string;
    telefone: string;
    cidade?: string;
    comprador?: string;
    visitar?: string;
    proxVisita?: string;
    enderecoObs?: string;
    obs?: string;
    ultCompra?: string;
  }) => void;
  onAddClientsBulk?: (
    list: Array<{
      razaoSocial: string;
      telefone: string;
      cidade?: string;
      comprador?: string;
      visitar?: string;
      proxVisita?: string;
      enderecoObs?: string;
      obs?: string;
      ultCompra?: string;
    }>
  ) => void;
  onUpdateClient: (
    id: string,
    data: {
      razaoSocial: string;
      telefone: string;
      cidade?: string;
      comprador?: string;
      visitar?: string;
      proxVisita?: string;
      enderecoObs?: string;
      obs?: string;
      ultCompra?: string;
    }
  ) => void;
  onDeleteClient: (id: string) => void;
  onSelectClientForOrder?: (client: Client) => void;
  onSyncClientsFromSheet?: (isManual?: boolean) => Promise<void>;
  isSyncingClients?: boolean;
  lastSyncTime?: string | null;
  viewMode?: TableViewMode;
  onViewModeChange?: (mode: TableViewMode) => void;
  onOpenPurchasesForClient?: (client: Client) => void;
}

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  onAddClient,
  onAddClientsBulk,
  onUpdateClient,
  onDeleteClient,
  onSelectClientForOrder,
  onSyncClientsFromSheet,
  isSyncingClients = false,
  lastSyncTime,
  viewMode = 'full_list',
  onViewModeChange,
  onOpenPurchasesForClient,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [citySearch, setCitySearch] = useState('');
  const [isCityDropdownOpen, setIsCityDropdownOpen] = useState(false);
  const cityDropdownRef = useRef<HTMLDivElement>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [viewingHistoryClient, setViewingHistoryClient] = useState<Client | null>(null);
  const [batchToDelete, setBatchToDelete] = useState<ClientPurchaseBatch | null>(null);
  const [purchasesVersion, setPurchasesVersion] = useState(0);

  // Purchase summary counts by client ID or normalized name
  const purchaseCounts = useMemo(() => getPurchaseCountsByClient(), [clients, viewingHistoryClient, purchasesVersion]);

  // Purchases for the currently inspected client in modal
  const viewingBatches = useMemo(() => {
    if (!viewingHistoryClient) return [];
    return getClientPurchases(viewingHistoryClient.id, viewingHistoryClient.razaoSocial);
  }, [viewingHistoryClient, purchasesVersion]);

  // Close city dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (cityDropdownRef.current && !cityDropdownRef.current.contains(e.target as Node)) {
        setIsCityDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Form states: Razão Social, Telefone, Cidade, Comprador, Visitar, Próx Visita, Endereço / Obs, Ult Compra
  const [razaoSocial, setRazaoSocial] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cidade, setCidade] = useState('');
  const [comprador, setComprador] = useState('');
  const [visitar, setVisitar] = useState('');
  const [proxVisita, setProxVisita] = useState('');
  const [enderecoObs, setEnderecoObs] = useState('');
  const [ultCompra, setUltCompra] = useState('');
  const [obs, setObs] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Bulk import modal state
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkInputText, setBulkInputText] = useState('');
  const [parsedBulkList, setParsedBulkList] = useState<
    Array<{
      razaoSocial: string;
      telefone: string;
      cidade?: string;
      comprador?: string;
      visitar?: string;
      proxVisita?: string;
      enderecoObs?: string;
      obs?: string;
      ultCompra?: string;
    }>
  >([]);

  // Delete confirmation modal state
  const [clientToDelete, setClientToDelete] = useState<Client | null>(null);

  // Phone auto-mask helper: (99) 99999-9999 or (99) 9999-9999
  const formatPhone = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 2) return digits;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) {
      return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    }
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTelefone(formatPhone(e.target.value));
  };

  const handleOpenAddModal = () => {
    setEditingClient(null);
    setRazaoSocial('');
    setTelefone('');
    setCidade('');
    setComprador('');
    setVisitar('');
    setProxVisita('');
    setEnderecoObs('');
    setUltCompra('');
    setObs('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (client: Client) => {
    setEditingClient(client);
    setRazaoSocial(client.razaoSocial);
    setTelefone(client.telefone || '');
    setCidade(client.cidade || '');
    setComprador(client.comprador || '');
    setVisitar(client.visitar || '');
    setProxVisita(client.proxVisita || '');
    setEnderecoObs(client.enderecoObs || client.obs || '');
    setUltCompra(client.ultCompra || '');
    setObs(client.enderecoObs || client.obs || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingClient(null);
    setFormError(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!razaoSocial.trim()) {
      setFormError('Por favor, informe a Razão Social do cliente.');
      return;
    }

    const payload = {
      razaoSocial: razaoSocial.trim(),
      telefone: telefone.trim(),
      cidade: cidade.trim() || undefined,
      comprador: comprador.trim() || undefined,
      visitar: visitar.trim() || undefined,
      proxVisita: proxVisita.trim() || undefined,
      enderecoObs: enderecoObs.trim() || undefined,
      obs: enderecoObs.trim() || undefined,
      ultCompra: ultCompra.trim() || undefined,
    };

    if (editingClient) {
      onUpdateClient(editingClient.id, payload);
    } else {
      onAddClient(payload);
    }

    handleCloseModal();
  };

  // Smart parser for copy-pasted text from Excel, Google Sheets, WhatsApp, or Notepad
  const parseBulkText = (
    text: string
  ): Array<{ razaoSocial: string; telefone: string; cidade?: string; obs?: string }> => {
    const lines = text.split(/\r?\n/);
    const results: Array<{ razaoSocial: string; telefone: string; cidade?: string; obs?: string }> = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // Skip common table headers if pasted by accident
      const lower = line.toLowerCase();
      if (
        (lower.includes('razão') || lower.includes('razao') || lower.includes('nome')) &&
        (lower.includes('telefone') || lower.includes('tel') || lower.includes('cidade') || lower.includes('obs'))
      ) {
        continue;
      }

      let name = '';
      let phone = '';
      let city = '';
      let observation = '';

      if (line.includes('\t')) {
        // Tab-separated (Excel / Google Sheets)
        const parts = line.split('\t').map((p) => p.trim());
        name = parts[0] || '';
        phone = parts[1] || '';
        city = parts[2] || '';
        observation = parts[3] || '';
      } else if (line.includes(';')) {
        // Semicolon-separated
        const parts = line.split(';').map((p) => p.trim());
        name = parts[0] || '';
        phone = parts[1] || '';
        city = parts[2] || '';
        observation = parts[3] || '';
      } else if (line.includes(' | ')) {
        // Pipe separated
        const parts = line.split(' | ').map((p) => p.trim());
        name = parts[0] || '';
        phone = parts[1] || '';
        city = parts[2] || '';
        observation = parts[3] || '';
      } else if (line.includes(' - ')) {
        // Dash with spaces
        const parts = line.split(' - ').map((p) => p.trim());
        name = parts[0] || '';
        phone = parts[1] || '';
        city = parts[2] || '';
      } else {
        // Try regex match for phone number inside string
        const phoneMatch = line.match(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?(?:9?\d{4}[-\s]?\d{4}|\d{8,11})/);
        if (phoneMatch) {
          phone = phoneMatch[0];
          name = line.replace(phone, '').replace(/[:\-–]/g, '').trim();
        } else {
          name = line;
        }
      }

      // If the columns were inverted (phone first, name second), auto swap
      const nameDigits = name.replace(/\D/g, '');
      const phoneDigits = phone.replace(/\D/g, '');
      if (nameDigits.length >= 8 && phoneDigits.length < 8 && name.replace(/[^a-zA-ZÀ-ÿ]/g, '').length === 0) {
        const temp = name;
        name = phone;
        phone = temp;
      }

      if (name.trim()) {
        results.push({
          razaoSocial: name.trim(),
          telefone: formatPhone(phone),
          cidade: city.trim() || undefined,
          obs: observation.trim() || undefined,
        });
      }
    }

    return results;
  };

  const handleBulkInputChange = (val: string) => {
    setBulkInputText(val);
    setParsedBulkList(parseBulkText(val));
  };

  const handleOpenBulkModal = () => {
    setBulkInputText('');
    setParsedBulkList([]);
    setIsBulkModalOpen(true);
  };

  const handleCloseBulkModal = () => {
    setIsBulkModalOpen(false);
    setBulkInputText('');
    setParsedBulkList([]);
  };

  const handleRemoveBulkItem = (index: number) => {
    const updated = parsedBulkList.filter((_, i) => i !== index);
    setParsedBulkList(updated);
  };

  const handleSaveBulk = () => {
    if (parsedBulkList.length === 0) return;
    if (onAddClientsBulk) {
      onAddClientsBulk(parsedBulkList);
    } else {
      parsedBulkList.forEach((item) => onAddClient(item));
    }
    handleCloseBulkModal();
  };

  // List of distinct cities defined according to registered clients (cadastro de cidades)
  const registeredCities = useMemo(() => {
    const citySet = new Set<string>();
    clients.forEach((c) => {
      if (c.cidade && c.cidade.trim()) {
        citySet.add(c.cidade.trim());
      }
    });
    return Array.from(citySet).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [clients]);

  // Count of registered clients per city
  const cityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    clients.forEach((c) => {
      if (c.cidade && c.cidade.trim()) {
        const city = c.cidade.trim();
        counts[city] = (counts[city] || 0) + 1;
      }
    });
    return counts;
  }, [clients]);

  // Filtered city options matching the city search term for dropdown suggestions
  const filteredCityOptions = useMemo(() => {
    if (!citySearch.trim()) return registeredCities;
    const norm = normalizeText(citySearch);
    return registeredCities.filter((city) => normalizeText(city).includes(norm));
  }, [registeredCities, citySearch]);

  // Filter clients considering BOTH search fields simultaneously
  const filteredClients = useMemo(() => {
    const generalNorm = normalizeText(searchTerm);
    const cityNorm = normalizeText(citySearch);

    if (!generalNorm && !cityNorm) return clients;

    return clients.filter((c) => {
      // 1. General search: Razão Social, Telefone, Cidade, Comprador, Visitar, Endereço / Obs, Ult Compra
      const matchesGeneral =
        !generalNorm ||
        normalizeText(c.razaoSocial).includes(generalNorm) ||
        normalizeText(c.telefone).includes(generalNorm) ||
        (c.cidade && normalizeText(c.cidade).includes(generalNorm)) ||
        (c.comprador && normalizeText(c.comprador).includes(generalNorm)) ||
        (c.visitar && normalizeText(c.visitar).includes(generalNorm)) ||
        (c.proxVisita && normalizeText(c.proxVisita).includes(generalNorm)) ||
        (c.enderecoObs && normalizeText(c.enderecoObs).includes(generalNorm)) ||
        (c.ultCompra && normalizeText(c.ultCompra).includes(generalNorm)) ||
        (c.obs && normalizeText(c.obs).includes(generalNorm));

      // 2. City search: client's cidade matches city search
      const matchesCity =
        !cityNorm ||
        (c.cidade && normalizeText(c.cidade).includes(cityNorm));

      // Must satisfy both search criteria
      return matchesGeneral && matchesCity;
    });
  }, [clients, searchTerm, citySearch]);

  return (
    <div className="flex-1 bg-slate-50 dark:bg-slate-950 transition-colors py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Header Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 dark:border-slate-800 mb-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-400 rounded-2xl border border-blue-100 dark:border-blue-900/40 shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  Clientes
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 dark:bg-blue-950 text-[#1E3A8A] dark:text-blue-300 border border-blue-200 dark:border-blue-900/60">
                  {clients.length} {clients.length === 1 ? 'cliente' : 'clientes'}
                </span>
                {lastSyncTime && (
                  <span
                    title={`Sincronizado com a planilha Google Sheets${typeof lastSyncTime === 'string' ? ` (${lastSyncTime})` : ''}`}
                    className="p-1 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 rounded-lg border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center cursor-help"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                  </span>
                )}
              </div>
            </div>

            {/* Actions: Bulk Import & Add Single Client (Icon-only with hover labels) + View Toggle */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {/* Cadastrar em Massa - Icon only with hover tooltip */}
              <div className="relative group">
                <button
                  id="btn-bulk-add-clients"
                  type="button"
                  onClick={handleOpenBulkModal}
                  className="h-11 w-11 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl flex items-center justify-center shadow-md hover:shadow-lg transition-all cursor-pointer"
                  title="Cadastrar em Massa"
                  aria-label="Cadastrar em Massa"
                >
                  <ClipboardList className="w-5 h-5 stroke-[2.5]" />
                </button>
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-bold rounded-lg shadow-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50 border border-slate-700">
                  Cadastrar em Massa
                </div>
              </div>

              {/* Novo Cliente - Icon only with hover tooltip */}
              <div className="relative group">
                <button
                  id="btn-add-client"
                  type="button"
                  onClick={handleOpenAddModal}
                  className="h-11 w-11 bg-[#1E3A8A] hover:bg-blue-900 active:scale-95 text-white rounded-xl flex items-center justify-center shadow-md hover:shadow-lg transition-all cursor-pointer shrink-0"
                  title="Novo Cliente"
                  aria-label="Novo Cliente"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </button>
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-bold rounded-lg shadow-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50 border border-slate-700">
                  Novo Cliente
                </div>
              </div>

              {/* Toggle de Visualização (Modo Lista Completa / Modo Tabela) */}
              <div
                role="group"
                aria-label="Opções de visualização de clientes"
                className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs gap-1 h-11"
              >
                <button
                  type="button"
                  id="btn-clients-view-full-list"
                  onClick={() => onViewModeChange?.('full_list')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    viewMode === 'full_list'
                      ? 'bg-white dark:bg-slate-700 text-[#1E3A8A] dark:text-blue-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                  title="Modo Lista Completa"
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span className="hidden sm:inline">Cards</span>
                </button>
                <button
                  type="button"
                  id="btn-clients-view-table"
                  onClick={() => onViewModeChange?.('table')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    viewMode === 'table'
                      ? 'bg-white dark:bg-slate-700 text-[#1E3A8A] dark:text-blue-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                  title="Modo Tabela"
                >
                  <Table className="w-4 h-4" />
                  <span className="hidden sm:inline">Tabela</span>
                </button>
              </div>
            </div>
          </div>

          {/* Search Bar & City Search on the same line */}
          <div className="mt-5 flex items-center gap-2 sm:gap-3">
            {/* General Search Input */}
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="input-search-clients"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Pesquisar cliente por Razão Social, Telefone, Cidade ou Observação..."
                className="w-full pl-10 pr-9 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all font-medium"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  title="Limpar pesquisa geral"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Small City Search field with filter defined according to registered cities */}
            <div ref={cityDropdownRef} className="relative w-40 sm:w-56 md:w-64 shrink-0">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="input-search-city"
                type="text"
                autoComplete="off"
                value={citySearch}
                onChange={(e) => {
                  setCitySearch(e.target.value);
                  setIsCityDropdownOpen(true);
                }}
                onFocus={() => setIsCityDropdownOpen(true)}
                placeholder="Filtrar cidade..."
                title="Pesquisar ou selecionar cidade cadastrada"
                className="w-full pl-9 pr-14 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all font-medium truncate"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {citySearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setCitySearch('');
                      setIsCityDropdownOpen(false);
                    }}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    title="Limpar cidade"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsCityDropdownOpen((prev) => !prev)}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  title="Ver cidades cadastradas"
                >
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isCityDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {/* Dropdown with registered cities options */}
              {isCityDropdownOpen && (
                <div className="absolute right-0 left-0 top-full mt-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/50">
                  <button
                    type="button"
                    onClick={() => {
                      setCitySearch('');
                      setIsCityDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs font-semibold flex items-center justify-between transition-colors ${
                      !citySearch
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750'
                    }`}
                  >
                    <span>Todas as Cidades</span>
                    <span className="text-[10px] text-slate-400 font-normal">({clients.length})</span>
                  </button>
                  {filteredCityOptions.length > 0 ? (
                    filteredCityOptions.map((city) => {
                      const count = cityCounts[city] || 0;
                      const isSelected = city.toLowerCase() === citySearch.toLowerCase().trim();
                      return (
                        <button
                          key={city}
                          type="button"
                          onClick={() => {
                            setCitySearch(city);
                            setIsCityDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors ${
                            isSelected
                              ? 'bg-blue-50 text-blue-700 font-bold dark:bg-blue-900/40 dark:text-blue-300'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750'
                          }`}
                        >
                          <span className="truncate pr-2">{city}</span>
                          <span className="text-[10px] text-slate-400 shrink-0 font-medium">({count})</span>
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-3 py-2.5 text-xs text-slate-400 text-center">
                      Nenhuma cidade correspondente
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clients List / Cards OR Table View */}
        {filteredClients.length > 0 ? (
          viewMode === 'full_list' ? (
            /* Modo Lista Completa: Cards com tons pastéis alternados em azul e amarelo */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredClients.map((client, index) => {
                const isBlue = index % 2 === 0;
                return (
                  <div
                    key={client.id}
                    id={`client-card-${client.id}`}
                    className={`rounded-2xl p-5 border shadow-sm hover:shadow-md transition-all flex flex-col justify-between group ${
                      isBlue
                        ? 'bg-blue-50/60 dark:bg-blue-950/25 border-blue-200/70 dark:border-blue-900/50 hover:border-blue-400 dark:hover:border-blue-600'
                        : 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-200/70 dark:border-amber-900/50 hover:border-amber-400 dark:hover:border-amber-600'
                    }`}
                  >
                    <div>
                      {/* Top Row: Icon & Actions */}
                      <div className="flex items-start justify-between gap-3 mb-2.5">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 border transition-colors ${
                            isBlue
                              ? 'bg-white/90 dark:bg-blue-900/40 text-[#1E3A8A] dark:text-blue-300 border-blue-200/70 dark:border-blue-800/60 group-hover:bg-[#1E3A8A] group-hover:text-white'
                              : 'bg-white/90 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60 group-hover:bg-amber-700 group-hover:text-white'
                          }`}
                        >
                          <Building2 className="w-5 h-5" />
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(client)}
                            title="Editar cliente"
                            className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setClientToDelete(client)}
                            title="Excluir cliente"
                            className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Dados do Cliente no Topo */}
                      <div className="mb-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                          Razão Social
                        </span>
                        <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug break-words">
                          {client.razaoSocial}
                        </h3>
                      </div>

                      {/* Telefone e Cidade */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-3 text-xs">
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {client.telefone || 'Não informado'}
                          </span>
                        </div>

                        {client.cidade && (
                          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="font-medium">{client.cidade}</span>
                          </div>
                        )}
                      </div>

                      {/* Colunas da planilha "Clientes" organizadas no card: Comprador, Visitar, Endereço / Obs, Ult Compra */}
                      <div className="space-y-2 pt-2.5 border-t border-slate-200/60 dark:border-slate-800/80 mb-3">
                        {/* Linha 1: Comprador e Visitar lado a lado */}
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {/* Coluna Comprador */}
                          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 min-w-0 shadow-2xs">
                            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-0.5">
                              <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                                Comprador
                              </span>
                            </div>
                            <p
                              className="font-semibold text-slate-800 dark:text-slate-100 truncate text-xs"
                              title={client.comprador || '-'}
                            >
                              {client.comprador || '-'}
                            </p>
                          </div>

                          {/* Coluna Visitar */}
                          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 min-w-0 shadow-2xs">
                            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-0.5">
                              <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                                Visitar
                              </span>
                            </div>
                            <p
                              className="font-semibold text-slate-800 dark:text-slate-100 truncate text-xs"
                              title={client.visitar || '-'}
                            >
                              {client.visitar || '-'}
                            </p>
                          </div>
                        </div>

                        {/* Linha 2: Prox Visita e Ult Compra lado a lado */}
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {/* Coluna Prox Visita */}
                          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 min-w-0 shadow-2xs">
                            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-0.5">
                              <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                                Próx Visita
                              </span>
                            </div>
                            <p
                              className="font-semibold text-slate-800 dark:text-slate-100 truncate text-xs"
                              title={client.proxVisita || '-'}
                            >
                              {client.proxVisita || '-'}
                            </p>
                          </div>

                          {/* Coluna Ult Compra */}
                          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 min-w-0 shadow-2xs">
                            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-0.5">
                              <ShoppingBag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                                Ult Compra
                              </span>
                            </div>
                            <p
                              className="font-bold text-slate-800 dark:text-slate-100 truncate text-xs"
                              title={client.ultCompra || '-'}
                            >
                              {client.ultCompra || '-'}
                            </p>
                          </div>
                        </div>

                        {/* Linha 3: Endereço / Obs */}
                        <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs shadow-2xs">
                          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-1">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 shrink-0" />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                              Endereço / Obs
                            </span>
                          </div>
                          <p
                            className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed break-words"
                            title={client.enderecoObs || client.obs || '-'}
                          >
                            {client.enderecoObs || client.obs || '-'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Rodapé: Ação de Gerar Pedido e Histórico de Compras */}
                    <div
                      className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 ${
                        isBlue
                          ? 'border-blue-200/60 dark:border-blue-900/40'
                          : 'border-amber-200/60 dark:border-amber-900/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setViewingHistoryClient(client)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95 ${
                          purchaseCounts[client.id] || purchaseCounts[normalizeText(client.razaoSocial)]
                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80'
                            : 'bg-white/80 hover:bg-white text-slate-700 dark:bg-slate-800/80 dark:hover:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                        title="Ver histórico de compras deste cliente"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        <span>
                          {purchaseCounts[client.id] || purchaseCounts[normalizeText(client.razaoSocial)]
                            ? `Comprados (${(purchaseCounts[client.id] || purchaseCounts[normalizeText(client.razaoSocial)]).totalItems})`
                            : 'Comprados'}
                        </span>
                      </button>

                      {onSelectClientForOrder && (
                        <button
                          type="button"
                          onClick={() => onSelectClientForOrder(client)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95"
                          title="Iniciar pedido para este cliente"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Gerar Pedido</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Modo Tabela: Tabela organizada com tons pastéis alternados em azul e amarelo */
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-100/80 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700 font-extrabold text-[11px] uppercase tracking-wider">
                      <th className="py-3.5 px-4 whitespace-nowrap">Cliente / Razão Social</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Telefone</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Cidade</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Comprador</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Visitar</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Próx. Visita</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Ult Compra</th>
                      <th className="py-3.5 px-4">Endereço / Obs</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                    {filteredClients.map((client, index) => {
                      const isBlue = index % 2 === 0;
                      return (
                        <tr
                          key={client.id}
                          className={`transition-colors group ${
                            isBlue
                              ? 'bg-blue-50/40 hover:bg-blue-100/60 dark:bg-blue-950/20 dark:hover:bg-blue-950/40'
                              : 'bg-amber-50/40 hover:bg-amber-100/60 dark:bg-amber-950/20 dark:hover:bg-amber-950/40'
                          }`}
                        >
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white align-middle">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                                  isBlue
                                    ? 'bg-white dark:bg-blue-900/50 text-[#1E3A8A] dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                    : 'bg-white dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                }`}
                              >
                                <Building2 className="w-4 h-4" />
                              </div>
                              <span className="font-black text-slate-900 dark:text-white leading-tight">
                                {client.razaoSocial}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap align-middle">
                            <div className="flex items-center gap-1.5 font-semibold">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{client.telefone || 'Não informado'}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap align-middle">
                            {client.cidade ? (
                              <div className="flex items-center gap-1.5 font-medium">
                                <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                <span>{client.cidade}</span>
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap align-middle font-medium">
                            {client.comprador || '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap align-middle font-medium">
                            {client.visitar || '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap align-middle font-medium">
                            {client.proxVisita || '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap align-middle font-bold text-slate-800 dark:text-slate-100">
                            {client.ultCompra || '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 align-middle max-w-xs md:max-w-md">
                            {client.enderecoObs || client.obs ? (
                              <p className="leading-relaxed break-words font-medium text-slate-700 dark:text-slate-200" title={client.enderecoObs || client.obs}>
                                {client.enderecoObs || client.obs}
                              </p>
                            ) : (
                              <span className="text-slate-400 text-xs">-</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap align-middle">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewingHistoryClient(client)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                  purchaseCounts[client.id] || purchaseCounts[normalizeText(client.razaoSocial)]
                                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                                title="Ver histórico de compras deste cliente"
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                <span className="hidden xl:inline">
                                  {purchaseCounts[client.id] || purchaseCounts[normalizeText(client.razaoSocial)]
                                    ? `Comprados (${(purchaseCounts[client.id] || purchaseCounts[normalizeText(client.razaoSocial)]).totalItems})`
                                    : 'Comprados'}
                                </span>
                              </button>
                              {onSelectClientForOrder && (
                                <button
                                  type="button"
                                  onClick={() => onSelectClientForOrder(client)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95"
                                  title="Iniciar pedido para este cliente"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Gerar Pedido</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(client)}
                                title="Editar cliente"
                                className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white/80 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setClientToDelete(client)}
                                title="Excluir cliente"
                                className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white/80 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : (
          /* Empty State */
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 shadow-sm max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-400 flex items-center justify-center mx-auto mb-4 border border-blue-100 dark:border-blue-900/40">
              <Users className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              {searchTerm || citySearch ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              {searchTerm || citySearch
                ? 'Nenhum resultado para os filtros de pesquisa informados. Tente ajustar os termos ou a cidade.'
                : 'Os clientes podem ser sincronizados automaticamente com a aba Clientes do Google Sheets.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {searchTerm || citySearch ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setCitySearch('');
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Limpar pesquisas
                </button>
              ) : (
                <>
                  {onSyncClientsFromSheet && (
                    <button
                      type="button"
                      onClick={() => onSyncClientsFromSheet(true)}
                      disabled={isSyncingClients}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer flex items-center gap-2"
                    >
                      <RefreshCw className={`w-4 h-4 ${isSyncingClients ? 'animate-spin' : ''}`} />
                      <span>Atualizar da Planilha</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleOpenAddModal}
                    className="px-5 py-2.5 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Cadastrar Primeiro Cliente</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bulk Add Clients Modal (Copiar & Colar) */}
      {isBulkModalOpen && (
        <div
          id="modal-bulk-add-clients-backdrop"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
          onClick={handleCloseBulkModal}
        >
          <div
            className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 bg-emerald-600 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-white/10 text-white">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white leading-tight">
                    Cadastrar Clientes em Massa
                  </h3>
                  <p className="text-xs text-emerald-100">
                    Copie e cole colunas da planilha (Razão Social, Telefone, Cidade, Obs)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseBulkModal}
                className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Cole aqui o texto ou linhas da tabela:
                </label>
                <textarea
                  value={bulkInputText}
                  onChange={(e) => handleBulkInputChange(e.target.value)}
                  placeholder={`Exemplo copiado do Google Sheets:\n001327-ANONI E ANONI LTDA ME\t(11) 99105-1353\tVOTUPORANGA/SP\tInativo\n006343-LUCIANA MARTINEZ LTDA\t(17) 3562-1830\tTABAPUA/SP`}
                  rows={6}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white dark:focus:bg-slate-800 transition-all resize-y"
                  autoFocus
                />
              </div>

              {/* Preview recognized clients */}
              {parsedBulkList.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Clientes Reconhecidos ({parsedBulkList.length})</span>
                    </span>
                  </div>

                  <div className="max-h-56 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50 dark:bg-slate-950/40">
                    {parsedBulkList.map((item, idx) => (
                      <div key={idx} className="p-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="flex-1 min-w-0">
                          <span className="font-bold text-slate-900 dark:text-white truncate block">
                            {item.razaoSocial}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
                            <span>{item.telefone || 'Sem telefone'}</span>
                            {item.cidade && <span>• {item.cidade}</span>}
                            {item.obs && <span>• {item.obs}</span>}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveBulkItem(idx)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          title="Remover da lista"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-850 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleCloseBulkModal}
                className="px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveBulk}
                disabled={parsedBulkList.length === 0}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Cadastrar {parsedBulkList.length} Clientes</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Client Modal */}
      {isModalOpen && (
        <div
          id="modal-add-client-backdrop"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
          onClick={handleCloseModal}
        >
          <div
            className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#1E3A8A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-white/10 text-white">
                  <UserCheck className="w-4 h-4" />
                </div>
                <h3 className="text-base font-black text-white">
                  {editingClient ? 'Editar Cliente' : 'Novo Cliente'}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSave} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs font-bold text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              {/* Campo 1: Razão Social */}
              <div>
                <label
                  htmlFor="input-client-razao-social"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-blue-400" />
                  <span>Razão Social *</span>
                </label>
                <input
                  id="input-client-razao-social"
                  type="text"
                  value={razaoSocial}
                  onChange={(e) => setRazaoSocial(e.target.value)}
                  placeholder="Ex: 001327-ANONI E ANONI LTDA ME"
                  required
                  autoFocus
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-2xs"
                />
              </div>

              {/* Campo 2: Telefone */}
              <div>
                <label
                  htmlFor="input-client-telefone"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-blue-400" />
                  <span>Telefone / WhatsApp</span>
                </label>
                <input
                  id="input-client-telefone"
                  type="text"
                  value={telefone}
                  onChange={handlePhoneChange}
                  placeholder="(00) 00000-0000"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-2xs"
                />
              </div>

              {/* Campo 3: Cidade */}
              <div>
                <label
                  htmlFor="input-client-cidade"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-blue-400" />
                  <span>Cidade / UF</span>
                </label>
                <input
                  id="input-client-cidade"
                  type="text"
                  value={cidade}
                  onChange={(e) => setCidade(e.target.value)}
                  placeholder="Ex: VOTUPORANGA/SP"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-2xs"
                />
              </div>

              {/* Grid: Comprador e Visitar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="input-client-comprador"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-blue-400" />
                    <span>Comprador</span>
                  </label>
                  <input
                    id="input-client-comprador"
                    type="text"
                    value={comprador}
                    onChange={(e) => setComprador(e.target.value)}
                    placeholder="Nome do comprador"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-2xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="input-client-visitar"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Visitar</span>
                  </label>
                  <input
                    id="input-client-visitar"
                    type="text"
                    value={visitar}
                    onChange={(e) => setVisitar(e.target.value)}
                    placeholder="Ex: Ok, 30/10/2026, Ligar"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-2xs"
                  />
                </div>
              </div>

              {/* Grid: Próx Visita e Ult Compra */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="input-client-prox-visita"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Próx Visita</span>
                  </label>
                  <input
                    id="input-client-prox-visita"
                    type="text"
                    value={proxVisita}
                    onChange={(e) => setProxVisita(e.target.value)}
                    placeholder="Ex: 30/10/2026, Em breve"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-2xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="input-client-ult-compra"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Ult Compra</span>
                  </label>
                  <input
                    id="input-client-ult-compra"
                    type="text"
                    value={ultCompra}
                    onChange={(e) => setUltCompra(e.target.value)}
                    placeholder="Ex: 26/02/2026"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-2xs"
                  />
                </div>
              </div>

              {/* Campo: Endereço / Obs */}
              <div>
                <label
                  htmlFor="input-client-endereco-obs"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                  <span>Endereço / Obs</span>
                </label>
                <textarea
                  id="input-client-endereco-obs"
                  rows={2}
                  value={enderecoObs || obs}
                  onChange={(e) => {
                    setEnderecoObs(e.target.value);
                    setObs(e.target.value);
                  }}
                  placeholder="Ex: RUA EXEMPLO, 123 - CENTRO"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-2xs resize-none"
                />
              </div>

              {/* Form Buttons */}
              <div className="pt-4 flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>{editingClient ? 'Salvar Alterações' : 'Cadastrar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {clientToDelete && (
        <div
          id="modal-delete-client-backdrop"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setClientToDelete(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-6 h-6 stroke-[2.5]" />
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white text-center mb-1">
              Excluir Cliente?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-5">
              Tem certeza que deseja remover <strong>"{clientToDelete.razaoSocial}"</strong>? Essa ação não pode ser desfeita.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setClientToDelete(null)}
                className="flex-1 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteClient(clientToDelete.id);
                  setClientToDelete(null);
                }}
                className="flex-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Client Purchase History Modal */}
      {viewingHistoryClient && (
        <div
          id="modal-client-purchases-history"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fade-in"
          onClick={() => setViewingHistoryClient(null)}
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-400 shrink-0">
                  <PackageCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                      Histórico de Compras
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-[#1E3A8A] dark:text-blue-300">
                      {viewingBatches.length} lote(s)
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold truncate mt-0.5">
                    {viewingHistoryClient.razaoSocial}
                    {viewingHistoryClient.cidade && ` · ${viewingHistoryClient.cidade}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingHistoryClient(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {viewingBatches.length > 0 ? (
                <>
                  {/* Summary Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Lotes de Compra</span>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {viewingBatches.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Total de Peças</span>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {viewingBatches.reduce((acc, b) => acc + (b.totalQuantity || 0), 0)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Gasto</span>
                      <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatBRL(viewingBatches.reduce((acc, b) => acc + (b.totalValue || 0), 0))}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Última Compra</span>
                      <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                        {viewingBatches[0]?.date || '-'}
                      </span>
                    </div>
                  </div>

                  {/* Batches Accordions */}
                  <div className="space-y-3">
                    {viewingBatches.map((batch) => (
                      <div
                        key={batch.id}
                        className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xs"
                      >
                        <div className="p-3 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              Compra realizada em {batch.date}
                            </span>
                            {batch.notes && (
                              <span className="text-[11px] text-slate-400 italic">
                                ({batch.notes})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5">
                            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                              <span>{batch.items?.length || 0} produtos</span>
                              <span>·</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                {formatBRL(batch.totalValue)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setBatchToDelete(batch)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
                              title="Excluir este lote de compra"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="p-2 overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="text-slate-400 text-[10px] uppercase font-bold border-b border-slate-100 dark:border-slate-800">
                                <th className="py-1.5 px-2">Código</th>
                                <th className="py-1.5 px-2">Produto</th>
                                <th className="py-1.5 px-2 text-right">Preço</th>
                                <th className="py-1.5 px-2 text-center">Quant.</th>
                                <th className="py-1.5 px-2 text-right">Subtotal</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                              {batch.items.map((it, idx) => (
                                <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                  <td className="py-1.5 px-2 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                                    {it.code}
                                  </td>
                                  <td className="py-1.5 px-2 text-slate-800 dark:text-slate-200 min-w-[180px]">
                                    {it.product}
                                  </td>
                                  <td className="py-1.5 px-2 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                    {formatBRL(it.price)}
                                  </td>
                                  <td className="py-1.5 px-2 text-center font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                    {it.quantity}
                                  </td>
                                  <td className="py-1.5 px-2 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                    {formatBRL(it.subtotal)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
                  <PackageCheck className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Nenhum produto comprado registrado para este cliente.
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    Você pode colar a lista de compras desse cliente na aba "Comprados" para alimentar este histórico.
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              {onOpenPurchasesForClient && (
                <button
                  type="button"
                  onClick={() => {
                    const cli = viewingHistoryClient;
                    setViewingHistoryClient(null);
                    onOpenPurchasesForClient(cli);
                  }}
                  className="px-4 py-2 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95 flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ir para Aba Comprados</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewingHistoryClient(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer ml-auto"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Batch Confirmation Modal inside ClientsView */}
      {batchToDelete && (
        <div
          id="modal-delete-batch-clients-view-backdrop"
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setBatchToDelete(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-6 h-6 stroke-[2.5]" />
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white text-center mb-1">
              Excluir Compra?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-5 leading-relaxed">
              Tem certeza que deseja excluir o registro de compra de{' '}
              <strong className="text-slate-900 dark:text-white">{batchToDelete.date}</strong> (
              {batchToDelete.items?.length || 0} produtos · {formatBRL(batchToDelete.totalValue)})? Essa ação não pode ser desfeita.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBatchToDelete(null)}
                className="flex-1 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deletePurchaseBatch(batchToDelete.id);
                  setBatchToDelete(null);
                  setPurchasesVersion((v) => v + 1);
                }}
                className="flex-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
