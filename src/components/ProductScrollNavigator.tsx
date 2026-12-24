import React, { useState, useEffect, useRef } from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';

interface ProductScrollNavigatorProps {
  activeTab?: string;
}

export const ProductScrollNavigator: React.FC<ProductScrollNavigatorProps> = ({
  activeTab = 'catalog',
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const hideTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isHoveredRef = useRef(false);

  const showNavigator = () => {
    setIsVisible(true);
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
    }
    // Auto-hide after 3.5 seconds of inactivity if not hovered
    hideTimeoutRef.current = setTimeout(() => {
      if (!isHoveredRef.current) {
        setIsVisible(false);
      }
    }, 3500);
  };

  useEffect(() => {
    if (activeTab !== 'catalog') {
      setIsVisible(false);
      return;
    }

    // Detect click specifically on the scrollbar area (right edge of the window)
    const handlePointerDown = (e: PointerEvent | MouseEvent) => {
      const scrollbarWidth = 24; // typical scrollbar thickness range (12-24px)
      if (window.innerWidth - e.clientX <= scrollbarWidth) {
        showNavigator();
      }
    };

    // Detect scrolling (scrollbar dragging, track click, mouse wheel, touch)
    const handleScroll = () => {
      showNavigator();
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll, { capture: true });
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }
    };
  }, [activeTab]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showNavigator();
  };

  const scrollToEnd = () => {
    // Scroll to the bottom of the products list / pagination
    const target =
      document.getElementById('products-catalog-grid') ||
      document.getElementById('products-catalog-table') ||
      document.getElementById('pagination-catalog');

    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'end' });
    } else {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: 'smooth',
      });
    }
    showNavigator();
  };

  if (activeTab !== 'catalog') return null;

  return (
    <div
      id="product-scroll-navigator"
      onMouseEnter={() => {
        isHoveredRef.current = true;
        if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
        hideTimeoutRef.current = setTimeout(() => {
          setIsVisible(false);
        }, 2000);
      }}
      className={`fixed right-3 sm:right-5 bottom-24 z-40 flex flex-col items-center gap-1.5 transition-all duration-300 ease-out select-none ${
        isVisible
          ? 'opacity-100 translate-x-0 pointer-events-auto scale-100'
          : 'opacity-0 translate-x-4 pointer-events-none scale-90'
      }`}
      aria-label="Navegação rápida da lista de produtos"
    >
      {/* Botão Subir (Início da lista) */}
      <button
        id="btn-scroll-to-start"
        type="button"
        onClick={scrollToTop}
        title="Rolar para o Início da Lista de Produtos"
        aria-label="Subir para o início da lista"
        className="w-10 h-10 bg-[#1E3A8A] hover:bg-blue-900 active:scale-95 text-white dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-blue-300 rounded-xl shadow-lg shadow-blue-950/30 border border-white/20 dark:border-slate-700 flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
      >
        <ArrowUp className="w-5 h-5 stroke-[2.5]" />
      </button>

      {/* Botão Descer (Fim da lista) */}
      <button
        id="btn-scroll-to-end"
        type="button"
        onClick={scrollToEnd}
        title="Rolar para o Fim da Lista de Produtos"
        aria-label="Descer para o fim da lista"
        className="w-10 h-10 bg-[#1E3A8A] hover:bg-blue-900 active:scale-95 text-white dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-blue-300 rounded-xl shadow-lg shadow-blue-950/30 border border-white/20 dark:border-slate-700 flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
      >
        <ArrowDown className="w-5 h-5 stroke-[2.5]" />
      </button>
    </div>
  );
};
