import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, Check, X, CheckSquare, Square } from 'lucide-react';
import { normalizeText } from '../utils/parser';

interface SearchableSelectProps {
  id?: string;
  label: string;
  hideLabel?: boolean;
  compact?: boolean;
  icon?: React.ReactNode;
  value?: string;
  selectedValues?: string[];
  multiple?: boolean;
  options: string[];
  optionCounts?: Record<string, number>;
  placeholder: string;
  allOptionLabel: string;
  subtitle?: string;
  renderOptionLabel?: (option: string) => React.ReactNode;
  onChange?: (value: string) => void;
  onMultipleChange?: (values: string[]) => void;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  id,
  label,
  hideLabel = false,
  compact = false,
  icon,
  value = '',
  selectedValues = [],
  multiple = false,
  options,
  optionCounts,
  placeholder,
  allOptionLabel,
  subtitle,
  renderOptionLabel,
  onChange,
  onMultipleChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter options based on query
  const filteredOptions = useMemo(() => {
    if (!query.trim()) return options;
    const normalizedQuery = normalizeText(query.trim());
    const matches = options.filter((opt) => normalizeText(opt).includes(normalizedQuery));
    return matches.sort((a, b) => {
      const aNorm = normalizeText(a);
      const bNorm = normalizeText(b);
      const aStarts = aNorm.startsWith(normalizedQuery) ? 1 : 0;
      const bStarts = bNorm.startsWith(normalizedQuery) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
      return a.localeCompare(b, 'pt-BR');
    });
  }, [options, query]);

  // Single select handler
  const handleSingleSelect = (optionValue: string) => {
    onChange?.(optionValue);
    setIsOpen(false);
    setQuery('');
  };

  // Multi select toggle handler
  const handleToggleOption = (opt: string) => {
    const isSelected = selectedValues.includes(opt);
    const updated = isSelected
      ? selectedValues.filter((v) => v !== opt)
      : [...selectedValues, opt];
    onMultipleChange?.(updated);
  };

  // Select all visible options
  const handleSelectAllVisible = () => {
    const combined = Array.from(new Set([...selectedValues, ...filteredOptions]));
    onMultipleChange?.(combined);
  };

  // Clear all selections
  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (multiple) {
      onMultipleChange?.([]);
    } else {
      onChange?.('');
    }
    setQuery('');
  };

  const handleOpen = () => {
    setIsOpen(true);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  // Trigger text label
  const renderTriggerLabel = () => {
    if (!multiple) {
      return (
        <span
          className={`truncate ${compact ? 'text-xs font-bold' : 'text-sm'} ${
            value
              ? 'text-slate-900 dark:text-white font-semibold'
              : 'text-slate-700 dark:text-slate-300'
          }`}
        >
          {value || allOptionLabel}
        </span>
      );
    }

    if (selectedValues.length === 0) {
      return (
        <span className={`truncate ${compact ? 'text-xs font-bold' : 'text-sm'} text-slate-700 dark:text-slate-300`}>
          {allOptionLabel}
        </span>
      );
    }

    if (selectedValues.length === 1) {
      const single = selectedValues[0];
      const count = optionCounts?.[single];
      return (
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-blue-600 text-white shrink-0">
            1
          </span>
          {renderOptionLabel ? (
            <div className="min-w-0 truncate">{renderOptionLabel(single)}</div>
          ) : (
            <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
              {single}
            </span>
          )}
          {typeof count === 'number' && (
            <span className="text-[11px] font-normal text-slate-400 shrink-0">({count})</span>
          )}
        </div>
      );
    }

    return (
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-blue-600 text-white shrink-0">
          {selectedValues.length}
        </span>
        <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
          {selectedValues.slice(0, 2).join(', ')}
          {selectedValues.length > 2 ? ` (+${selectedValues.length - 2})` : ''}
        </span>
      </div>
    );
  };

  const hasSelections = multiple ? selectedValues.length > 0 : Boolean(value);

  return (
    <div
      className={`flex flex-col relative ${isOpen ? 'z-50' : 'z-10'} ${compact ? '' : 'gap-1'}`}
      ref={containerRef}
    >
      {!hideLabel && (
        <div className="flex items-center justify-between mb-0.5">
          <label className="text-[10px] uppercase font-bold text-slate-400">{label}</label>
          {multiple && selectedValues.length > 0 && (
            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
              {selectedValues.length} {selectedValues.length === 1 ? 'selecionado' : 'selecionados'}
            </span>
          )}
        </div>
      )}

      {/* Main Trigger Button */}
      <div
        id={id}
        onClick={handleOpen}
        className={`w-full transition-all flex items-center justify-between cursor-pointer select-none border ${
          compact
            ? `h-9 text-xs font-bold rounded-lg px-2.5 sm:px-3 py-1.5 ${
                isOpen
                  ? 'border-blue-600 ring-2 ring-blue-600/20 bg-white dark:bg-slate-800'
                  : hasSelections
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60'
                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`
            : `text-sm font-medium rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-100 ${
                isOpen
                  ? 'border-blue-600 ring-2 ring-blue-600/20 bg-white dark:bg-slate-800'
                  : hasSelections
                  ? 'border-blue-300 dark:border-blue-700 bg-blue-50/30 dark:bg-blue-950/20 hover:border-blue-400'
                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100/60 dark:hover:bg-slate-750'
              }`
        }`}
      >
        <div className="min-w-0 flex-1 flex items-center gap-1.5">
          {icon}
          {renderTriggerLabel()}
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-1.5">
          {hasSelections && (
            <button
              type="button"
              onClick={handleClear}
              className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
              title="Limpar seleção"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
            }`}
          />
        </div>
      </div>

      {/* Popover Dropdown */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-1.5 w-full sm:min-w-[320px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl z-50 overflow-hidden animate-fade-in flex flex-col max-h-96 ring-1 ring-black/5">
          {/* Subtitle notice (e.g. for dynamic filtered brands) */}
          {subtitle && (
            <div className="px-3 py-1.5 bg-blue-50/90 dark:bg-blue-950/70 border-b border-blue-100 dark:border-blue-900/60 text-[11px] font-semibold text-blue-700 dark:text-blue-300 flex items-center justify-between">
              <span className="truncate">{subtitle}</span>
              <span className="px-1.5 py-0.2 bg-blue-200/80 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded text-[10px] font-bold shrink-0 ml-1">
                {options.length}
              </span>
            </div>
          )}

          {/* Search Input */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-850 sticky top-0 z-10">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 absolute left-2.5 text-slate-400 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                data-no-vocabulary="true"
                className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-medium"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                  title="Limpar texto"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Multi-select Quick Tools */}
            {multiple && (
              <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-200/60 dark:border-slate-750 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <button
                  type="button"
                  onClick={handleSelectAllVisible}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                >
                  Marcar visíveis ({filteredOptions.length})
                </button>
                {selectedValues.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onMultipleChange?.([])}
                    className="text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    Desmarcar todos
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Options List */}
          <div className="overflow-y-auto flex-1 p-1 divide-y divide-slate-100/60 dark:divide-slate-800/60">
            {/* Single Select "All" Option */}
            {!multiple && !query && (
              <button
                type="button"
                onClick={() => handleSingleSelect('')}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                  !value
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 font-bold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{allOptionLabel}</span>
                {!value && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
              </button>
            )}

            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt) => {
                const count = optionCounts?.[opt];

                if (multiple) {
                  const isSelected = selectedValues.includes(opt);
                  return (
                    <div
                      key={opt}
                      onClick={() => handleToggleOption(opt)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer select-none ${
                        isSelected
                          ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-bold'
                          : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-all ${
                            isSelected
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        {renderOptionLabel ? (
                          <div className="min-w-0 truncate flex-1">{renderOptionLabel(opt)}</div>
                        ) : (
                          <span className="truncate">{opt}</span>
                        )}
                      </div>

                      {typeof count === 'number' && (
                        <span
                          className={`text-[11px] px-1.5 py-0.2 rounded-md font-mono shrink-0 ml-2 ${
                            isSelected
                              ? 'bg-blue-200/70 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 font-bold'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {count} {count === 1 ? 'item' : 'itens'}
                        </span>
                      )}
                    </div>
                  );
                }

                // Single Select item
                const isSelected = value === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSingleSelect(opt)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 font-bold'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
                    }`}
                  >
                    {renderOptionLabel ? (
                      <div className="min-w-0 truncate flex-1">{renderOptionLabel(opt)}</div>
                    ) : (
                      <span className="truncate">{opt}</span>
                    )}
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      {typeof count === 'number' && (
                        <span className="text-[11px] px-1.5 py-0.2 rounded font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                          {count}
                        </span>
                      )}
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="py-6 px-4 text-center text-xs text-slate-400 dark:text-slate-500">
                Nenhuma opção encontrada para "{query}"
              </div>
            )}
          </div>

          {/* Footer count & actions */}
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 font-semibold flex justify-between items-center">
            <span>
              {multiple
                ? `${selectedValues.length} de ${options.length} selecionados`
                : `${filteredOptions.length} de ${options.length} opções`}
            </span>

            <div className="flex items-center gap-2">
              {hasSelections && (
                <button
                  type="button"
                  onClick={() => handleClear()}
                  className="text-slate-500 hover:text-red-600 dark:hover:text-red-400 text-xs font-medium cursor-pointer"
                >
                  Limpar
                </button>
              )}
              {multiple && (
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                >
                  Concluir
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
