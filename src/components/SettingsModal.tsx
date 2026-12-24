import React, { useState, useEffect } from 'react';
import {
  X,
  Settings,
  RefreshCw,
  Sun,
  Moon,
  Monitor,
  Check,
  Download,
  Smartphone,
  CheckCircle2,
  CreditCard,
  Plus,
  Trash2,
  RotateCcw,
  Sparkles,
  Layers,
  ChevronDown,
  Info,
  Users,
  SlidersHorizontal,
  ClipboardList,
  BookOpen,
  Search,
} from 'lucide-react';
import { ThemeMode } from '../utils/theme';
import { CatalogGridColumns } from '../types';
import { usePwaInstall } from '../utils/usePwaInstall';
import {
  VocabularyConfig,
  VocabularyEntry,
  VOCAB_CONFIG_CHANGED_EVENT,
  VOCAB_UPDATED_EVENT,
  getVocabularyConfig,
  setVocabularyConfig,
  loadVocabulary,
  clearVocabularyHistory,
  removeVocabularyEntry,
  getTopVocabularyEntries,
} from '../utils/smartVocabulary';
import {
  PaymentTermGroup,
  loadPaymentTermGroups,
  savePaymentTermGroups,
  resetPaymentTermGroups,
  addOptionToGroup,
  removeOptionFromGroup,
  addPaymentGroup,
  removePaymentGroup,
} from '../utils/paymentTermsStorage';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  onRefreshData: () => void;
  isRefreshing: boolean;
  totalProducts: number;
  lastUpdated: Date | null;
  onSyncClientsFromSheet?: () => void;
  isSyncingClients?: boolean;
  totalClients?: number;
  lastClientsSync?: string | Date | null;
  onOpenPasteCodesModal?: () => void;
  gridColumns?: CatalogGridColumns;
  onGridColumnsChange?: (cols: CatalogGridColumns) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  theme,
  onThemeChange,
  onRefreshData,
  isRefreshing,
  totalProducts,
  lastUpdated,
  onSyncClientsFromSheet,
  isSyncingClients = false,
  totalClients,
  lastClientsSync,
  onOpenPasteCodesModal,
  gridColumns = 2,
  onGridColumnsChange,
}) => {
  const { isInstallable, isInstalled, triggerInstall } = usePwaInstall();
  const [installSuccess, setInstallSuccess] = useState(false);

  // Active section tab: 'payment_terms' | 'options' | 'general'
  const [activeSection, setActiveSection] = useState<'payment_terms' | 'options' | 'general'>('payment_terms');

  // Payment term groups state
  const [groups, setGroups] = useState<PaymentTermGroup[]>(() => loadPaymentTermGroups());

  // Adding option inline state
  const [addingToGroupId, setAddingToGroupId] = useState<string | null>(null);
  const [newOptionName, setNewOptionName] = useState('');
  const [newOptionMinText, setNewOptionMinText] = useState('');

  // Adding brand new group modal / toggle
  const [isAddingGroup, setIsAddingGroup] = useState(false);
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState<'boleto' | 'cartao' | 'outros'>('boleto');
  const [newGroupMinAmount, setNewGroupMinAmount] = useState('');
  const [newGroupInitialOption, setNewGroupInitialOption] = useState('');

  // Reset confirmation state
  const [confirmReset, setConfirmReset] = useState(false);

  // Smart Vocabulary state
  const [vocabConfig, setVocabConfigState] = useState<VocabularyConfig>(() => getVocabularyConfig());
  const [vocabEntriesCount, setVocabEntriesCount] = useState<number>(() => loadVocabulary().length);
  const [topVocabEntries, setTopVocabEntries] = useState<VocabularyEntry[]>(() => getTopVocabularyEntries(18));
  const [confirmClearVocab, setConfirmClearVocab] = useState(false);
  const [showVocabPreview, setShowVocabPreview] = useState(false);
  const [vocabClearedSuccess, setVocabClearedSuccess] = useState(false);

  useEffect(() => {
    const syncVocabState = () => {
      const count = loadVocabulary().length;
      setVocabConfigState(getVocabularyConfig());
      setVocabEntriesCount(count);
      setTopVocabEntries(getTopVocabularyEntries(18));
      if (count > 0) {
        setVocabClearedSuccess(false);
      }
    };
    if (isOpen) {
      syncVocabState();
      setConfirmClearVocab(false);
      setVocabClearedSuccess(false);
    }
    window.addEventListener(VOCAB_UPDATED_EVENT, syncVocabState);
    window.addEventListener(VOCAB_CONFIG_CHANGED_EVENT, syncVocabState);
    return () => {
      window.removeEventListener(VOCAB_UPDATED_EVENT, syncVocabState);
      window.removeEventListener(VOCAB_CONFIG_CHANGED_EVENT, syncVocabState);
    };
  }, [isOpen]);

  const handleToggleVocab = () => {
    const updated = setVocabularyConfig({ enabled: !vocabConfig.enabled });
    setVocabConfigState(updated);
  };

  const handleClearVocabHistory = () => {
    clearVocabularyHistory();
    setVocabEntriesCount(0);
    setTopVocabEntries([]);
    setConfirmClearVocab(false);
    setShowVocabPreview(false);
    setVocabClearedSuccess(true);
  };

  const handleRemoveVocabItem = (entryId: string) => {
    const remaining = removeVocabularyEntry(entryId);
    setVocabEntriesCount(remaining.length);
    setTopVocabEntries(getTopVocabularyEntries(18));
  };

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    const installed = await triggerInstall();
    if (installed) {
      setInstallSuccess(true);
    }
  };

  const formattedDate = lastUpdated
    ? new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'medium',
      }).format(lastUpdated)
    : 'Nesta sessão';

  const formattedClientsSync = lastClientsSync
    ? typeof lastClientsSync === 'string'
      ? lastClientsSync.includes('T') || lastClientsSync.includes('-')
        ? new Intl.DateTimeFormat('pt-BR', {
            dateStyle: 'short',
            timeStyle: 'medium',
          }).format(new Date(lastClientsSync))
        : lastClientsSync
      : new Intl.DateTimeFormat('pt-BR', {
          dateStyle: 'short',
          timeStyle: 'medium',
        }).format(lastClientsSync)
    : null;

  // Total count of all options
  const totalOptionsCount = groups.reduce((acc, g) => acc + g.options.length, 0);

  const handleAddOption = (groupId: string) => {
    if (!newOptionName.trim()) return;
    const updated = addOptionToGroup(groupId, newOptionName, newOptionMinText);
    setGroups(updated);
    setNewOptionName('');
    setNewOptionMinText('');
    setAddingToGroupId(null);
  };

  const handleRemoveOption = (groupId: string, optionId: string) => {
    const updated = removeOptionFromGroup(groupId, optionId);
    setGroups(updated);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupTitle.trim()) return;
    const minVal = parseFloat(newGroupMinAmount.replace(/\D/g, '')) || undefined;
    const updated = addPaymentGroup({
      title: newGroupTitle.trim(),
      category: newGroupCategory,
      minAmount: minVal,
      initialOption: newGroupInitialOption.trim() || undefined,
    });
    setGroups(updated);
    setIsAddingGroup(false);
    setNewGroupTitle('');
    setNewGroupMinAmount('');
    setNewGroupInitialOption('');
  };

  const handleRemoveGroup = (groupId: string) => {
    if (confirm('Deseja excluir esta faixa de pagamento?')) {
      const updated = removePaymentGroup(groupId);
      setGroups(updated);
    }
  };

  const handleResetDefaults = () => {
    const defaults = resetPaymentTermGroups();
    setGroups(defaults);
    setConfirmReset(false);
  };

  return (
    <div
      id="settings-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-fade-in"
      onClick={onClose}
    >
      <div
        id="settings-modal-card"
        className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 transition-all flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#1E3A8A] dark:bg-slate-800 text-white flex items-center justify-between border-b border-blue-950 dark:border-slate-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/10 dark:bg-white/5 border border-white/20 rounded-xl">
              <Settings className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white leading-tight">
                Configurações
              </h3>
              <p className="text-xs text-white/80 dark:text-slate-300">
                Formas de pagamento comerciais, aparência e sistema
              </p>
            </div>
          </div>

          <button
            id="btn-close-settings"
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
            title="Fechar configurações"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-2 px-5 sm:px-6 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 shrink-0 overflow-x-auto">
          <button
            id="btn-tab-payment-terms"
            type="button"
            onClick={() => setActiveSection('payment_terms')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSection === 'payment_terms'
                ? 'bg-[#1E3A8A] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-750'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Formas de Pagamento</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeSection === 'payment_terms'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {totalOptionsCount}
            </span>
          </button>

          <button
            id="btn-tab-options"
            type="button"
            onClick={() => setActiveSection('options')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSection === 'options'
                ? 'bg-[#1E3A8A] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-750'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Opções do Catálogo</span>
          </button>

          <button
            id="btn-tab-general-settings"
            type="button"
            onClick={() => setActiveSection('general')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSection === 'general'
                ? 'bg-[#1E3A8A] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-750'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Aparência & Sistema</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
          {activeSection === 'payment_terms' ? (
            /* PAYMENT TERMS MANAGEMENT SECTION */
            <div className="space-y-5">
              {/* Header Info Banner */}
              <div className="p-4 bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-[#1E3A8A] text-white shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                      Condições Comerciais e Formas de Pagamento
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      Organizadas por faixa de pedido mínimo (Sem Financeiro) e Cartão de Crédito.
                      Essas condições ficam disponíveis para seleção rápida ao emitir o Pedido em PDF.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsAddingGroup(true)}
                    className="px-3 py-1.5 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nova Faixa</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Restaurar lista padrão original Reval"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Padrão</span>
                  </button>
                </div>
              </div>

              {/* Reset Confirmation Alert */}
              {confirmReset && (
                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl flex items-center justify-between gap-3 animate-fade-in text-xs">
                  <span className="font-semibold text-amber-900 dark:text-amber-200">
                    Deseja restaurar todas as condições originais padrão Reval?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2.5 py-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 rounded-lg font-bold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleResetDefaults}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold shadow-2xs"
                    >
                      Restaurar
                    </button>
                  </div>
                </div>
              )}

              {/* Add New Group Form Card */}
              {isAddingGroup && (
                <form
                  onSubmit={handleCreateGroup}
                  className="p-4 bg-slate-50 dark:bg-slate-800/60 border-2 border-dashed border-blue-300 dark:border-blue-700 rounded-2xl space-y-3 animate-fade-in"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase text-blue-900 dark:text-blue-300">
                      Cadastrar Nova Faixa / Grupo
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAddingGroup(false)}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Título da Faixa *
                      </label>
                      <input
                        type="text"
                        value={newGroupTitle}
                        onChange={(e) => setNewGroupTitle(e.target.value)}
                        placeholder="Ex: Acima de R$ 2.000,00 (Sem Financeiro)"
                        required
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Tipo de Pagamento
                      </label>
                      <select
                        value={newGroupCategory}
                        onChange={(e) => setNewGroupCategory(e.target.value as any)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white"
                      >
                        <option value="boleto">Boleto (Sem Financeiro)</option>
                        <option value="cartao">Cartão de Crédito</option>
                        <option value="outros">Outro</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Primeira Condição (Opcional)
                      </label>
                      <input
                        type="text"
                        value={newGroupInitialOption}
                        onChange={(e) => setNewGroupInitialOption(e.target.value)}
                        placeholder="Ex: 30/60/90/120/150 Dias"
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="flex items-end justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsAddingGroup(false)}
                        className="px-3 py-2 text-xs font-bold text-slate-600 hover:text-slate-900"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-[#1E3A8A] text-white rounded-xl text-xs font-bold shadow-xs hover:bg-blue-900"
                      >
                        Salvar Faixa
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Organized Groups List */}
              <div className="space-y-4">
                {groups.map((group) => {
                  const isCard = group.category === 'cartao';
                  return (
                    <div
                      key={group.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all"
                    >
                      {/* Group Header */}
                      <div className="flex items-center justify-between gap-3 mb-3.5 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`p-1.5 rounded-lg ${
                              isCard
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-blue-100 text-[#1E3A8A] dark:bg-blue-950 dark:text-blue-300'
                            }`}
                          >
                            <CreditCard className="w-4 h-4" />
                          </div>
                          <div>
                            <h5 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tracking-tight">
                              {group.title}
                            </h5>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                              {group.options.length}{' '}
                              {group.options.length === 1 ? 'condição cadastrada' : 'condições cadastradas'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAddingToGroupId(addingToGroupId === group.id ? null : group.id);
                              setNewOptionName('');
                              setNewOptionMinText('');
                            }}
                            className="px-2.5 py-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveGroup(group.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                            title="Remover faixa inteira"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Add Option Form for this group */}
                      {addingToGroupId === group.id && (
                        <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 mb-3 space-y-2 animate-fade-in">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            Nova condição para "{group.title}"
                          </span>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={newOptionName}
                              onChange={(e) => setNewOptionName(e.target.value)}
                              placeholder={isCard ? 'Ex: 5x no cartão' : 'Ex: 15/30/45 Dias'}
                              className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-white"
                              autoFocus
                            />
                            {isCard && (
                              <input
                                type="text"
                                value={newOptionMinText}
                                onChange={(e) => setNewOptionMinText(e.target.value)}
                                placeholder="Ex: Pedido Mínimo R$ 1.500,00"
                                className="sm:w-56 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-900 dark:text-white"
                              />
                            )}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleAddOption(group.id)}
                                className="px-3 py-1.5 bg-[#1E3A8A] text-white rounded-lg text-xs font-bold hover:bg-blue-900 shadow-2xs"
                              >
                                Adicionar
                              </button>
                              <button
                                type="button"
                                onClick={() => setAddingToGroupId(null)}
                                className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Options Chips / List */}
                      {group.options.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {group.options.map((opt) => (
                            <div
                              key={opt.id}
                              className={`group/opt inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all text-xs font-bold ${
                                isCard
                                  ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-950 dark:text-amber-200'
                                  : 'bg-slate-50 dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <span>{opt.name}</span>
                              {opt.minAmountText && (
                                <span className="text-[10px] font-semibold text-amber-800 dark:text-amber-400 bg-amber-100/80 dark:bg-amber-900/60 px-1.5 py-0.5 rounded">
                                  {opt.minAmountText}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveOption(group.id, opt.id)}
                                className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-0.5 rounded opacity-50 group-hover/opt:opacity-100 transition-opacity cursor-pointer"
                                title="Remover condição"
                              >
                                <X className="w-3 h-3 stroke-[2.5]" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic">
                          Nenhuma condição cadastrada nesta faixa.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : activeSection === 'options' ? (
            /* OPTIONS / TOOLS SECTION */
            <div className="space-y-5 animate-fade-in">
              <div className="p-4 bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-2xl flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-[#1E3A8A] text-white shrink-0">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">
                    Opções e Ferramentas do Catálogo
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Recursos especiais de produtividade para montagem ágil de catálogos e geração de listas de produtos.
                  </p>
                </div>
              </div>

              {/* Layout de Colunas do Catálogo */}
              {onGridColumnsChange && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-all">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h5 className="text-sm font-black text-slate-900 dark:text-white">
                        Colunas do Catálogo
                      </h5>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Escolha quantas colunas exibir. Ao aumentar, as imagens ficam mais compactas sem distorcer.
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2.5 py-1 rounded-lg shrink-0">
                      0{gridColumns} colunas
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {([2, 3, 4] as CatalogGridColumns[]).map((cols) => {
                      const active = gridColumns === cols;
                      return (
                        <button
                          key={cols}
                          id={`btn-options-grid-cols-${cols}`}
                          type="button"
                          onClick={() => onGridColumnsChange(cols)}
                          className={`flex flex-col items-center justify-center gap-2 p-3 rounded-xl border transition-all cursor-pointer ${
                            active
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 ring-2 ring-blue-600/30 font-bold shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-750'
                          }`}
                        >
                          <div className="flex items-center gap-1 h-6">
                            {Array.from({ length: cols }).map((_, idx) => (
                              <span
                                key={idx}
                                className={`h-5 rounded-xs transition-colors ${
                                  cols === 4 ? 'w-2.5' : cols === 3 ? 'w-3' : 'w-4'
                                } ${
                                  active
                                    ? 'bg-blue-600 dark:bg-blue-400'
                                    : 'bg-slate-300 dark:bg-slate-600'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-xs font-bold">0{cols} colunas</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Colar Códigos e Gerar Catálogo Card */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition-all">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 shadow-2xs">
                      <ClipboardList className="w-5 h-5" />
                    </div>
                    <div>
                      <h5 className="text-sm font-black text-slate-900 dark:text-white">
                        Colar Códigos e Gerar Catálogo
                      </h5>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        Cole uma lista contendo códigos ou referências da Reval para buscar os itens instantaneamente e gerar o catálogo em PDF correspondente.
                      </p>
                    </div>
                  </div>

                  <button
                    id="btn-settings-paste-codes"
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPasteCodesModal?.();
                    }}
                    className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer shrink-0"
                  >
                    <ClipboardList className="w-4 h-4" />
                    <span>Colar Códigos</span>
                  </button>
                </div>
              </div>

              {/* Sugestões de Palavras da Pesquisa Card */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition-all">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-blue-100 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 shadow-2xs">
                      <Search className="w-5 h-5" />
                    </div>
                    <div>
                      <h5 className="text-sm font-black text-slate-900 dark:text-white">
                        Sugestões de Palavras da Pesquisa de Produtos
                      </h5>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        Apague todas as sugestões de palavras aprendidas e exibidas abaixo do campo de pesquisa de produtos.
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1.5">
                        Sugestões salvas atualmente:{' '}
                        <span className="font-bold text-slate-800 dark:text-white">
                          {vocabEntriesCount.toLocaleString('pt-BR')}
                        </span>
                      </p>
                    </div>
                  </div>

                  {vocabClearedSuccess ? (
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Sugestões apagadas</span>
                    </div>
                  ) : confirmClearVocab ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmClearVocab(false)}
                        className="px-3 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        id="btn-confirm-clear-search-suggestions"
                        type="button"
                        onClick={handleClearVocabHistory}
                        className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                      >
                        Confirmar Exclusão
                      </button>
                    </div>
                  ) : (
                    <button
                      id="btn-clear-search-suggestions"
                      type="button"
                      onClick={() => setConfirmClearVocab(true)}
                      disabled={vocabEntriesCount === 0}
                      className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 disabled:opacity-45 disabled:hover:bg-rose-600 disabled:active:scale-100 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:cursor-not-allowed shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Apagar Sugestões</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* GENERAL APPEARANCE & SYSTEM SECTION */
            <div className="space-y-6">
              {/* Opções do Catálogo Quick Access */}
              {onOpenPasteCodesModal && (
                <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                      <ClipboardList className="w-4 h-4" />
                    </div>
                    <div>
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                        Colar Códigos e Gerar Catálogo
                      </h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Opção para montar catálogo colando lista de códigos
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPasteCodesModal();
                    }}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>Abrir</span>
                  </button>
                </div>
              )}

              {/* Theme Switcher Section */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
                    Aparência da Tela
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {theme === 'light' ? 'Tema Claro' : theme === 'dark' ? 'Tema Escuro' : 'Sistema'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {/* Light Mode Button */}
                  <button
                    type="button"
                    id="btn-theme-light"
                    onClick={() => onThemeChange('light')}
                    className={`flex flex-col items-center justify-center gap-2 p-3.5 rounded-xl border transition-all cursor-pointer ${
                      theme === 'light'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 ring-2 ring-blue-600/30 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-750'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg transition-colors ${
                        theme === 'light'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Sun className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold">Claro</span>
                  </button>

                  {/* Dark Mode Button */}
                  <button
                    type="button"
                    id="btn-theme-dark"
                    onClick={() => onThemeChange('dark')}
                    className={`flex flex-col items-center justify-center gap-2 p-3.5 rounded-xl border transition-all cursor-pointer ${
                      theme === 'dark'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 ring-2 ring-blue-600/30 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-750'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg transition-colors ${
                        theme === 'dark'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Moon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold">Escuro</span>
                  </button>

                  {/* System Theme Button */}
                  <button
                    type="button"
                    id="btn-theme-system"
                    onClick={() => onThemeChange('system')}
                    className={`flex flex-col items-center justify-center gap-2 p-3.5 rounded-xl border transition-all cursor-pointer ${
                      theme === 'system'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 ring-2 ring-blue-600/30 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-750'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg transition-colors ${
                        theme === 'system'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Monitor className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold">Automático</span>
                  </button>
                </div>
              </div>

              {/* Layout de Colunas do Catálogo */}
              {onGridColumnsChange && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
                      Layout de Colunas
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      0{gridColumns} colunas
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {([2, 3, 4] as CatalogGridColumns[]).map((cols) => {
                      const active = gridColumns === cols;
                      return (
                        <button
                          key={cols}
                          id={`btn-grid-cols-${cols}`}
                          type="button"
                          onClick={() => onGridColumnsChange(cols)}
                          className={`flex flex-col items-center justify-center gap-2 p-3.5 rounded-xl border transition-all cursor-pointer ${
                            active
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 ring-2 ring-blue-600/30 font-bold shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-750'
                          }`}
                        >
                          <div className="flex items-center gap-1 h-7">
                            {Array.from({ length: cols }).map((_, idx) => (
                              <span
                                key={idx}
                                className={`h-6 rounded-xs transition-colors ${
                                  cols === 4 ? 'w-2.5' : cols === 3 ? 'w-3' : 'w-4'
                                } ${
                                  active
                                    ? 'bg-blue-600 dark:bg-blue-400'
                                    : 'bg-slate-300 dark:bg-slate-600'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-xs font-semibold">0{cols} colunas</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Smart Vocabulary Section */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
                    Vocabulário Inteligente
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                      vocabConfig.enabled
                        ? 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800'
                        : 'text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {vocabConfig.enabled ? 'Ativo' : 'Desativado'}
                  </span>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                        <BookOpen className="w-4 h-4" />
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                          Aprendizado Automático de Digitação
                        </h5>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                          Aprende palavras e expressões digitadas para oferecer sugestões rápidas sem interferir no teclado do dispositivo.
                        </p>
                      </div>
                    </div>

                    <button
                      id="btn-toggle-smart-vocabulary"
                      type="button"
                      role="switch"
                      aria-checked={vocabConfig.enabled}
                      onClick={handleToggleVocab}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        vocabConfig.enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                      title={vocabConfig.enabled ? 'Desativar vocabulário inteligente' : 'Ativar vocabulário inteligente'}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${
                          vocabConfig.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600 dark:text-slate-400 font-medium">
                        Termos aprendidos:
                      </span>
                      <span className="font-bold text-slate-800 dark:text-white">
                        {vocabEntriesCount.toLocaleString('pt-BR')}
                      </span>
                      {vocabEntriesCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowVocabPreview((prev) => !prev)}
                          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {showVocabPreview ? 'Ocultar lista' : 'Gerenciar'}
                        </button>
                      )}
                    </div>

                    {vocabClearedSuccess ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 rounded-lg border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Sugestões apagadas</span>
                      </span>
                    ) : vocabEntriesCount > 0 ? (
                      confirmClearVocab ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            id="btn-confirm-clear-vocab"
                            type="button"
                            onClick={handleClearVocabHistory}
                            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            Confirmar limpeza
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearVocab(false)}
                            className="px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          id="btn-clear-vocab-history"
                          type="button"
                          onClick={() => setConfirmClearVocab(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg border border-rose-200 dark:border-rose-800/70 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Apagar Sugestões de Palavras</span>
                        </button>
                      )
                    ) : (
                      <button
                        id="btn-clear-vocab-history"
                        type="button"
                        disabled
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-slate-400 dark:text-slate-500 rounded-lg border border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-60"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Apagar Sugestões de Palavras</span>
                      </button>
                    )}
                  </div>

                  {showVocabPreview && topVocabEntries.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                      <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                        Expressões e palavras mais usadas:
                      </p>
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                        {topVocabEntries.map((entry) => (
                          <span
                            key={entry.id}
                            className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200"
                          >
                            <span className="truncate max-w-[180px]" title={entry.text}>
                              {entry.text}
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold">
                              ×{entry.frequency}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveVocabItem(entry.id)}
                              className="p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded cursor-pointer"
                              title={`Remover "${entry.text}"`}
                              aria-label={`Remover ${entry.text}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Sync / Data Refresh Section */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider block mb-2.5">
                  Sincronização de Dados
                </span>

                <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400 font-medium">
                      Produtos no Catálogo:
                    </span>
                    <span className="font-bold text-slate-800 dark:text-white">
                      {totalProducts.toLocaleString('pt-BR')} itens
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400 font-medium">
                      Última atualização:
                    </span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {formattedDate}
                    </span>
                  </div>

                  <button
                    id="btn-force-refresh"
                    type="button"
                    onClick={onRefreshData}
                    disabled={isRefreshing}
                    className="w-full flex items-center justify-center gap-2 bg-[#1E3A8A] hover:bg-blue-900 active:scale-[0.98] disabled:opacity-50 text-white font-bold py-2.5 px-4 rounded-xl transition-all shadow-xs text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
                  >
                    <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                    <span>{isRefreshing ? 'Sincronizando...' : 'Forçar Atualização do Catálogo'}</span>
                  </button>
                </div>

                {/* Planilha de Clientes (Google Sheets) */}
                <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3 mt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400 font-medium flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      Planilha de Clientes (Google Sheets):
                    </span>
                    <span className="font-bold text-slate-800 dark:text-white">
                      {totalClients !== undefined ? `${totalClients.toLocaleString('pt-BR')} cadastrados` : 'Aba Clientes'}
                    </span>
                  </div>

                  {formattedClientsSync && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400 font-medium">
                        Última sincronização:
                      </span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {formattedClientsSync}
                      </span>
                    </div>
                  )}

                  {onSyncClientsFromSheet && (
                    <button
                      id="btn-sync-clients-sheet-settings"
                      type="button"
                      onClick={onSyncClientsFromSheet}
                      disabled={isSyncingClients}
                      className="w-full flex items-center justify-center gap-2 bg-[#1E3A8A] hover:bg-blue-900 active:scale-[0.98] disabled:opacity-50 text-white font-bold py-2.5 px-4 rounded-xl transition-all shadow-xs text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
                      title="Atualizar lista diretamente da aba Clientes do Google Sheets"
                    >
                      <RefreshCw className={`w-4 h-4 stroke-[2.5] ${isSyncingClients ? 'animate-spin' : ''}`} />
                      <span>{isSyncingClients ? 'Atualizando Clientes...' : 'Atualizar da Planilha'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* PWA / Install Application Section */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs uppercase font-bold text-slate-400 dark:text-slate-400 tracking-wider">
                    Instalar no Dispositivo
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                    Acesso Rápido Offline
                  </span>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Instale o <strong>Catálogo Reval</strong> diretamente na tela inicial do seu celular, tablet ou computador para ter uma experiência rápida como aplicativo nativo.
                  </p>

                  {isInstalled || installSuccess ? (
                    <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-3 text-emerald-800 dark:text-emerald-300 text-xs font-medium">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Aplicativo instalado no dispositivo!</span>
                    </div>
                  ) : isInstallable ? (
                    <button
                      id="btn-install-pwa"
                      type="button"
                      onClick={handleInstallClick}
                      className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold py-2.5 px-4 rounded-xl transition-all shadow-md shadow-emerald-200 dark:shadow-none text-xs sm:text-sm cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Instalar Aplicativo</span>
                    </button>
                  ) : (
                    <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/60 rounded-xl p-3">
                      <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        Como instalar no navegador:
                      </p>
                      <ul className="list-disc list-inside space-y-0.5 text-[10.5px]">
                        <li><strong>No Chrome / Edge (PC):</strong> Clique no ícone de instalar na barra de endereços (ao lado da estrela de favoritos).</li>
                        <li><strong>No Android (Chrome):</strong> Toque no menu (⋮) e selecione <em>"Instalar aplicativo"</em> ou <em>"Adicionar à tela inicial"</em>.</li>
                        <li><strong>No iPhone / iPad (Safari):</strong> Toque no botão de Compartilhar (⎋) e escolha <em>"Adicionar à Tela de Início"</em>.</li>
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-50 dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-400">
            {activeSection === 'payment_terms'
              ? `${groups.length} faixas comerciais configuradas`
              : activeSection === 'options'
              ? 'Opções e ferramentas do catálogo'
              : 'Catálogo Reval v1.0'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
          >
            Concluído
          </button>
        </div>
      </div>
    </div>
  );
};
