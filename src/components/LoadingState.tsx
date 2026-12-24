import React from 'react';
import { Loader2 } from 'lucide-react';

export const LoadingState: React.FC = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Progress banner */}
      <div className="flex flex-col items-center justify-center p-8 text-center mb-8">
        <div className="p-3 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-2xl mb-3 animate-pulse">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Carregando catálogo Reval...</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Buscando produtos atualizados diretamente da planilha do Google Sheets.
        </p>
      </div>

      {/* Grid skeleton with 2 cards per row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between animate-pulse"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="h-6 w-28 bg-slate-200 dark:bg-slate-800 rounded-md" />
                <div className="h-5 w-16 bg-slate-100 dark:bg-slate-850 rounded-md" />
              </div>
              <div className="h-52 bg-slate-100 dark:bg-slate-850 rounded-xl mb-4" />
              <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-4/5 mb-3" />
              <div className="space-y-2 mb-6">
                <div className="h-4 bg-slate-100 dark:bg-slate-850 rounded w-1/2" />
                <div className="h-4 bg-slate-100 dark:bg-slate-850 rounded w-2/3" />
                <div className="h-4 bg-slate-100 dark:bg-slate-850 rounded w-1/3" />
              </div>
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-1/3 mb-3" />
              <div className="h-11 bg-slate-200 dark:bg-slate-800 rounded-xl w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
