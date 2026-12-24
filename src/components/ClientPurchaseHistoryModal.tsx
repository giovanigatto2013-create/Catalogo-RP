import React, { useMemo, useState } from 'react';
import { Calendar, PackageCheck, Plus, Trash2, X } from 'lucide-react';
import { Client, ClientPurchaseBatch } from '../types';
import { deletePurchaseBatch, getClientPurchases } from '../utils/purchasesStorage';
import { formatBRL } from '../utils/parser';

interface ClientPurchaseHistoryModalProps {
  client: Client | null;
  isOpen: boolean;
  purchasesVersion?: number;
  onClose: () => void;
  onOpenPurchasesForClient?: (client: Client) => void;
  onPurchasesChanged?: () => void;
}

export const ClientPurchaseHistoryModal: React.FC<ClientPurchaseHistoryModalProps> = ({
  client,
  isOpen,
  purchasesVersion = 0,
  onClose,
  onOpenPurchasesForClient,
  onPurchasesChanged,
}) => {
  const [localVersion, setLocalVersion] = useState(0);
  const [batchToDelete, setBatchToDelete] = useState<ClientPurchaseBatch | null>(null);

  const batches = useMemo(() => {
    if (!isOpen || !client) return [];
    void purchasesVersion;
    void localVersion;
    return getClientPurchases(client.id, client.razaoSocial);
  }, [isOpen, client, purchasesVersion, localVersion]);

  if (!isOpen || !client) return null;

  return (
    <>
      <div
        id="modal-client-purchases-history"
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fade-in"
        onClick={onClose}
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
                    {batches.length} lote(s)
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold truncate mt-0.5">
                  {client.razaoSocial}
                  {client.cidade && ` · ${client.cidade}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              aria-label="Fechar histórico de compras"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
            {batches.length > 0 ? (
              <>
                {/* Summary Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Lotes de Compra
                    </span>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {batches.length}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Total de Peças
                    </span>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {batches.reduce((acc, b) => acc + (b.totalQuantity || 0), 0)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Total Gasto
                    </span>
                    <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                      {formatBRL(batches.reduce((acc, b) => acc + (b.totalValue || 0), 0))}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      Última Compra
                    </span>
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      {batches[0]?.date || '-'}
                    </span>
                  </div>
                </div>

                {/* Batches List */}
                <div className="space-y-3">
                  {batches.map((batch) => (
                    <div
                      key={batch.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xs"
                    >
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Compra realizada em {batch.date}
                          </span>
                          {batch.notes && (
                            <span className="text-[11px] text-slate-400 italic">
                              ({batch.notes})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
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
                            aria-label="Excluir este lote de compra"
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
                  onClose();
                  onOpenPurchasesForClient(client);
                }}
                className="px-4 py-2 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ir para Aba Comprados</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer ml-auto"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>

      {/* Delete Batch Confirmation Modal */}
      {batchToDelete && (
        <div
          className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setBatchToDelete(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  Excluir lote de compra?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Tem certeza que deseja excluir a compra de {batchToDelete.date}?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setBatchToDelete(null)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deletePurchaseBatch(batchToDelete.id);
                  setBatchToDelete(null);
                  setLocalVersion((v) => v + 1);
                  onPurchasesChanged?.();
                }}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
