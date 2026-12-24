import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Sparkles } from 'lucide-react';
import {
  VocabularySuggestion,
  VOCAB_CONFIG_CHANGED_EVENT,
  VOCAB_UPDATED_EVENT,
  getVocabularyConfig,
  learnCommittedText,
  learnAtWordBoundary,
  recordSuggestionSelection,
  getSuggestionsForInput,
  applySuggestionToValue,
  normalizeVocabKey,
} from '../utils/smartVocabulary';

type TextFieldElement = HTMLInputElement | HTMLTextAreaElement;

interface OverlayPosition {
  left: number;
  width: number;
  placement: 'below' | 'above';
  top?: number;
  bottom?: number;
}

const EXCLUDED_INPUT_TYPES = new Set([
  'hidden',
  'password',
  'number',
  'email',
  'url',
  'tel',
  'date',
  'datetime-local',
  'month',
  'week',
  'time',
  'color',
  'file',
  'range',
  'checkbox',
  'radio',
  'submit',
  'reset',
  'button',
  'image',
]);

const EXCLUDED_INPUT_MODES = new Set(['numeric', 'decimal', 'tel']);

function isEligibleTextElement(target: EventTarget | null): target is TextFieldElement {
  if (!target || !(target instanceof HTMLElement)) return false;

  if (target instanceof HTMLTextAreaElement) {
    if (target.disabled || target.readOnly) return false;
  } else if (target instanceof HTMLInputElement) {
    if (target.disabled || target.readOnly) return false;
    const type = (target.type || 'text').toLowerCase();
    if (EXCLUDED_INPUT_TYPES.has(type)) return false;
    if (type !== 'text' && type !== 'search' && type !== '') return false;
  } else {
    return false;
  }

  const inputMode = (target.getAttribute('inputmode') || '').toLowerCase();
  if (EXCLUDED_INPUT_MODES.has(inputMode)) return false;

  if (target.id === 'input-filter-barcode') return false;
  if (target.closest('[data-no-vocabulary="true"]')) return false;
  if (target.closest('[data-smart-vocabulary-ui="true"]')) return false;

  const rect = target.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;

  return true;
}

function setNativeFieldValue(el: TextFieldElement, nextValue: string): void {
  const prototype =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
  if (descriptor && typeof descriptor.set === 'function') {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function computeOverlayPosition(el: TextFieldElement): OverlayPosition | null {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const vv = window.visualViewport;
  const vpTop = vv ? vv.offsetTop : 0;
  const vpLeft = vv ? vv.offsetLeft : 0;
  const vpWidth = vv ? vv.width : window.innerWidth;
  const vpHeight = vv ? vv.height : window.innerHeight;
  const vpBottom = vpTop + vpHeight;

  const margin = 8;
  const barWidth = Math.min(Math.max(rect.width, 260), Math.max(220, vpWidth - margin * 2));
  let left = rect.left;
  if (left + barWidth > vpLeft + vpWidth - margin) {
    left = vpLeft + vpWidth - margin - barWidth;
  }
  if (left < vpLeft + margin) {
    left = vpLeft + margin;
  }

  const spaceBelow = vpBottom - rect.bottom;
  const spaceAbove = rect.top - vpTop;
  const flipAbove = spaceBelow < 56 && spaceAbove > spaceBelow;

  if (flipAbove) {
    return {
      left,
      width: barWidth,
      placement: 'above',
      bottom: Math.max(margin, window.innerHeight - rect.top + 4),
    };
  }

  return {
    left,
    width: barWidth,
    placement: 'below',
    top: Math.max(vpTop + 4, rect.bottom + 4),
  };
}

export const SmartVocabularyOverlay: React.FC = () => {
  const [enabled, setEnabled] = useState<boolean>(() => getVocabularyConfig().enabled);
  const [suggestions, setSuggestions] = useState<VocabularySuggestion[]>([]);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [dismissed, setDismissed] = useState<boolean>(false);
  const [position, setPosition] = useState<OverlayPosition | null>(null);
  const [queryPreview, setQueryPreview] = useState<string>('');

  const activeElRef = useRef<TextFieldElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const lastValueRef = useRef<WeakMap<TextFieldElement, string>>(new WeakMap());
  const burstLearnedRef = useRef<WeakMap<TextFieldElement, Set<string>>>(new WeakMap());
  const debounceTimerRef = useRef<number | null>(null);
  const blurHideTimerRef = useRef<number | null>(null);

  const suggestionsRef = useRef<VocabularySuggestion[]>(suggestions);
  suggestionsRef.current = suggestions;
  const highlightedIndexRef = useRef<number>(highlightedIndex);
  highlightedIndexRef.current = highlightedIndex;
  const dismissedRef = useRef<boolean>(dismissed);
  dismissedRef.current = dismissed;

  const getBurstSet = useCallback((el: TextFieldElement): Set<string> => {
    let set = burstLearnedRef.current.get(el);
    if (!set) {
      set = new Set<string>();
      burstLearnedRef.current.set(el, set);
    }
    return set;
  }, []);

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const hideOverlay = useCallback(() => {
    setSuggestions([]);
    setHighlightedIndex(-1);
    setPosition(null);
  }, []);

  const refreshForElement = useCallback(
    (el: TextFieldElement, allowShow: boolean) => {
      if (!document.contains(el) || !isEligibleTextElement(el)) {
        activeElRef.current = null;
        hideOverlay();
        return;
      }

      const val = el.value;
      const cursor = typeof el.selectionStart === 'number' ? el.selectionStart : val.length;
      setQueryPreview(val.slice(0, cursor).trim());

      if (!allowShow || dismissedRef.current) {
        setSuggestions([]);
        return;
      }

      const nextSuggestions = getSuggestionsForInput(val, cursor, 6);
      setSuggestions(nextSuggestions);
      setHighlightedIndex(-1);

      if (nextSuggestions.length > 0) {
        setPosition(computeOverlayPosition(el));
      } else {
        setPosition(null);
      }
    },
    [hideOverlay]
  );

  const applySuggestion = useCallback(
    (suggestion: VocabularySuggestion) => {
      const el = activeElRef.current;
      if (!el || !document.contains(el)) return;

      clearDebounce();

      const currentValue = el.value;
      const cursorPos =
        typeof el.selectionStart === 'number' ? el.selectionStart : currentValue.length;

      const { newValue, newCursorPos } = applySuggestionToValue(
        currentValue,
        cursorPos,
        suggestion
      );

      // Mark chosen term inside burst set so blur/idle doesn't double increment frequency
      const burstSet = getBurstSet(el);
      burstSet.add(normalizeVocabKey(suggestion.entry.text));
      recordSuggestionSelection(suggestion.entry.id);

      lastValueRef.current.set(el, newValue);
      setNativeFieldValue(el, newValue);

      if (document.activeElement !== el) {
        try {
          el.focus({ preventScroll: true });
        } catch {
          el.focus();
        }
      }

      const restoreSelection = () => {
        try {
          el.setSelectionRange(newCursorPos, newCursorPos);
        } catch {
          // Some input types may reject setSelectionRange
        }
      };
      restoreSelection();
      requestAnimationFrame(restoreSelection);

      // Hide suggestions immediately after completion so view stays clean
      setDismissed(true);
      dismissedRef.current = true;
      hideOverlay();
    },
    [clearDebounce, getBurstSet, hideOverlay]
  );

  // Sync enabled state from SettingsModal or external updates
  useEffect(() => {
    const handleConfigChange = (e: Event) => {
      const detail = (e as CustomEvent<{ enabled: boolean }>).detail;
      const nextEnabled =
        detail && typeof detail.enabled === 'boolean'
          ? detail.enabled
          : getVocabularyConfig().enabled;
      setEnabled(nextEnabled);
      if (!nextEnabled) {
        activeElRef.current = null;
        hideOverlay();
      }
    };

    const handleVocabUpdated = () => {
      const el = activeElRef.current;
      if (el && document.activeElement === el && !dismissedRef.current && suggestionsRef.current.length > 0) {
        refreshForElement(el, true);
      }
    };

    window.addEventListener(VOCAB_CONFIG_CHANGED_EVENT, handleConfigChange);
    window.addEventListener(VOCAB_UPDATED_EVENT, handleVocabUpdated);
    return () => {
      window.removeEventListener(VOCAB_CONFIG_CHANGED_EVENT, handleConfigChange);
      window.removeEventListener(VOCAB_UPDATED_EVENT, handleVocabUpdated);
    };
  }, [hideOverlay, refreshForElement]);

  // Global event delegation when module is enabled
  useEffect(() => {
    if (!enabled) return;

    const handleFocusIn = (e: FocusEvent) => {
      if (blurHideTimerRef.current !== null) {
        window.clearTimeout(blurHideTimerRef.current);
        blurHideTimerRef.current = null;
      }

      if (!isEligibleTextElement(e.target)) {
        activeElRef.current = null;
        hideOverlay();
        return;
      }

      const el = e.target;
      activeElRef.current = el;
      lastValueRef.current.set(el, el.value);
      burstLearnedRef.current.set(el, new Set<string>());
      setDismissed(false);
      dismissedRef.current = false;
      hideOverlay();
    };

    const handleInput = (e: Event) => {
      if (!isEligibleTextElement(e.target)) return;
      const el = e.target;

      activeElRef.current = el;
      const val = el.value;
      lastValueRef.current.set(el, val);

      const cursor = typeof el.selectionStart === 'number' ? el.selectionStart : val.length;
      const textUpToCursor = val.slice(0, cursor);
      const burstSet = getBurstSet(el);

      // Learn finished words/phrases when hitting space or delimiter
      if (textUpToCursor.length > 0 && /(?:\s|[.,;!?/])$/.test(textUpToCursor)) {
        learnAtWordBoundary(textUpToCursor, burstSet);
      }

      clearDebounce();
      if (val.trim().length >= 3) {
        debounceTimerRef.current = window.setTimeout(() => {
          const latestVal = lastValueRef.current.get(el) ?? el.value;
          learnCommittedText(latestVal, getBurstSet(el));
        }, 1400);
      }

      setDismissed(false);
      dismissedRef.current = false;
      refreshForElement(el, true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const el = activeElRef.current;
      if (!el || e.target !== el) return;

      const list = suggestionsRef.current;
      const isVisible = !dismissedRef.current && list.length > 0;
      const isSingleLine = el instanceof HTMLInputElement;

      if (isVisible && isSingleLine) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setHighlightedIndex((prev) => (prev + 1 >= list.length ? 0 : prev + 1));
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setHighlightedIndex((prev) => (prev <= 0 ? list.length - 1 : prev - 1));
          return;
        }
      }

      if (isVisible && e.key === 'Escape') {
        e.preventDefault();
        setDismissed(true);
        dismissedRef.current = true;
        hideOverlay();
        return;
      }

      if (e.key === 'Enter' && !e.shiftKey) {
        if (isVisible && highlightedIndexRef.current >= 0) {
          const chosen = list[highlightedIndexRef.current];
          if (chosen) {
            e.preventDefault();
            applySuggestion(chosen);
            return;
          }
        }
        // Learn committed text on Enter without hijacking normal form/search submit
        clearDebounce();
        const latestVal = lastValueRef.current.get(el) ?? el.value;
        learnCommittedText(latestVal, getBurstSet(el));
      }
    };

    const handleSubmit = (e: Event) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;
      const fields = form.querySelectorAll('input, textarea');
      fields.forEach((node) => {
        if (isEligibleTextElement(node)) {
          const latestVal = lastValueRef.current.get(node) ?? node.value;
          learnCommittedText(latestVal, getBurstSet(node));
        }
      });
    };

    const handleFocusOut = (e: FocusEvent) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        if (isEligibleTextElement(target)) {
          clearDebounce();
          const latestVal = lastValueRef.current.get(target) ?? target.value;
          learnCommittedText(latestVal, getBurstSet(target));
        }
      }

      if (blurHideTimerRef.current !== null) {
        window.clearTimeout(blurHideTimerRef.current);
      }

      blurHideTimerRef.current = window.setTimeout(() => {
        const currentFocus = document.activeElement;
        if (currentFocus && overlayRef.current?.contains(currentFocus)) {
          return;
        }
        if (currentFocus !== activeElRef.current) {
          activeElRef.current = null;
          hideOverlay();
        }
      }, 90);
    };

    const handleViewportUpdate = () => {
      const el = activeElRef.current;
      if (!el || !document.contains(el)) {
        if (el) {
          activeElRef.current = null;
          hideOverlay();
        }
        return;
      }
      if (!dismissedRef.current && suggestionsRef.current.length > 0) {
        setPosition(computeOverlayPosition(el));
      }
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('input', handleInput, true);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('submit', handleSubmit, true);
    document.addEventListener('focusout', handleFocusOut, true);
    window.addEventListener('scroll', handleViewportUpdate, true);
    window.addEventListener('resize', handleViewportUpdate);
    window.visualViewport?.addEventListener('resize', handleViewportUpdate);
    window.visualViewport?.addEventListener('scroll', handleViewportUpdate);

    return () => {
      clearDebounce();
      if (blurHideTimerRef.current !== null) {
        window.clearTimeout(blurHideTimerRef.current);
      }
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('input', handleInput, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('submit', handleSubmit, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      window.removeEventListener('scroll', handleViewportUpdate, true);
      window.removeEventListener('resize', handleViewportUpdate);
      window.visualViewport?.removeEventListener('resize', handleViewportUpdate);
      window.visualViewport?.removeEventListener('scroll', handleViewportUpdate);
    };
  }, [enabled, clearDebounce, getBurstSet, hideOverlay, refreshForElement, applySuggestion]);

  // Prevent document-level mousedown click-outside listeners and input blur on desktop
  useEffect(() => {
    const node = overlayRef.current;
    if (!node) return;
    const stopNativeMouseDown = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    node.addEventListener('mousedown', stopNativeMouseDown);
    return () => {
      node.removeEventListener('mousedown', stopNativeMouseDown);
    };
  }, [suggestions.length, position]);

  if (!enabled || dismissed || suggestions.length === 0 || !position) {
    return null;
  }

  const normalizedQuery = normalizeVocabKey(queryPreview);

  return createPortal(
    <div
      ref={overlayRef}
      data-smart-vocabulary-ui="true"
      role="listbox"
      aria-label="Sugestões de texto do vocabulário inteligente"
      style={{
        position: 'fixed',
        left: `${position.left}px`,
        width: `${position.width}px`,
        ...(position.placement === 'above'
          ? { bottom: `${position.bottom}px` }
          : { top: `${position.top}px` }),
        zIndex: 9999,
      }}
      className="pointer-events-auto animate-fade-in"
    >
      <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/90 shadow-lg ring-1 ring-black/5 dark:ring-white/10">
        <span
          className="text-blue-600 dark:text-blue-400 shrink-0 pl-0.5 flex items-center"
          title="Vocabulário Inteligente"
        >
          <Sparkles className="w-3.5 h-3.5" />
        </span>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0">
          {suggestions.map((item, idx) => {
            const isHighlighted = idx === highlightedIndex;
            const label = item.entry.text;
            const normLabel = normalizeVocabKey(label);
            const matchIdx =
              normalizedQuery.length >= 2 ? normLabel.indexOf(normalizedQuery) : -1;

            return (
              <button
                key={item.entry.id}
                type="button"
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.pointerType !== 'touch') {
                    e.preventDefault();
                  }
                }}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  applySuggestion(item);
                }}
                className={`shrink-0 max-w-[240px] truncate px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer select-none border ${
                  isHighlighted
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-slate-100/90 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border-slate-200/80 dark:border-slate-700/80 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:border-blue-300 dark:hover:border-blue-700'
                }`}
                title={`${label}${item.entry.type === 'phrase' ? ' (expressão)' : ''}`}
              >
                {matchIdx === 0 && normalizedQuery.length < label.length ? (
                  <>
                    <span className={isHighlighted ? 'font-bold text-white' : 'font-bold text-blue-700 dark:text-blue-300'}>
                      {label.slice(0, normalizedQuery.length)}
                    </span>
                    <span>{label.slice(normalizedQuery.length)}</span>
                  </>
                ) : (
                  <span>{label}</span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.pointerType !== 'touch') {
              e.preventDefault();
            }
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDismissed(true);
            dismissedRef.current = true;
            hideOverlay();
          }}
          className="shrink-0 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          title="Ocultar sugestões"
          aria-label="Ocultar sugestões"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>,
    document.body
  );
};
