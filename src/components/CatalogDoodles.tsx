import React from 'react';

export interface CatalogDoodlesProps {
  color?: string;
  isDarkBackground?: boolean;
}

/**
 * High-quality vector doodle motifs representing Stationery (Papelaria) and Toys (Brinquedos)
 * for the catalog PDF background.
 */

// 1. Lápis (Pencil)
export const SvgPencil: React.FC<{ className?: string; size?: number }> = ({ className, size = 38 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M37 7 L41 11 L16 36 L10 38 L12 32 Z" />
    <path d="M33 11 L37 15" />
    <path d="M16 36 L12 32" />
    <line x1="10" y1="38" x2="13" y2="35" />
    <line x1="22" y1="22" x2="30" y2="30" strokeDasharray="2 2" />
  </svg>
);

// 2. Tesoura Escolar (Scissors)
export const SvgScissors: React.FC<{ className?: string; size?: number }> = ({ className, size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="14" r="5.5" />
    <circle cx="12" cy="34" r="5.5" />
    <line x1="16.5" y1="17.5" x2="38" y2="36" />
    <line x1="16.5" y1="30.5" x2="38" y2="12" />
    <circle cx="26" cy="24" r="1.5" fill="currentColor" />
  </svg>
);

// 3. Régua Escolar (Ruler)
export const SvgRuler: React.FC<{ className?: string; size?: number }> = ({ className, size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={className}>
    <rect x="7" y="15" width="34" height="18" rx="2" />
    <line x1="13" y1="15" x2="13" y2="23" />
    <line x1="18" y1="15" x2="18" y2="20" />
    <line x1="24" y1="15" x2="24" y2="25" />
    <line x1="29" y1="15" x2="29" y2="20" />
    <line x1="35" y1="15" x2="35" y2="23" />
  </svg>
);

// 4. Clipe de Papel (Paperclip)
export const SvgPaperclip: React.FC<{ className?: string; size?: number }> = ({ className, size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M16 25 L16 14 C16 9.5 19.5 6 24 6 C28.5 6 32 9.5 32 14 L32 32 C32 37.5 27.5 42 22 42 C16.5 42 12 37.5 12 32 L12 18 C12 15 14.5 12.5 17.5 12.5 C20.5 12.5 23 15 23 18 L23 28" />
  </svg>
);

// 5. Caderno / Livro Aberto (Book / Notebook)
export const SvgBook: React.FC<{ className?: string; size?: number }> = ({ className, size = 38 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M24 16 C20 12 12 12 6 14 L6 36 C12 34 20 34 24 38 C28 34 36 34 42 36 L42 14 C36 12 28 12 24 16 Z" />
    <line x1="24" y1="16" x2="24" y2="38" />
    <line x1="10" y1="21" x2="19" y2="20" />
    <line x1="10" y1="27" x2="19" y2="26" />
    <line x1="29" y1="20" x2="38" y2="21" />
    <line x1="29" y1="26" x2="38" y2="27" />
  </svg>
);

// 6. Apontador (Sharpener)
export const SvgSharpener: React.FC<{ className?: string; size?: number }> = ({ className, size = 34 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="11" y="9" width="26" height="30" rx="4" />
    <path d="M11 18 C14 20 14 28 11 30" />
    <path d="M37 18 C34 20 34 28 37 30" />
    <line x1="17" y1="15" x2="31" y2="33" strokeWidth="2" />
    <circle cx="24" cy="24" r="2.2" fill="currentColor" />
  </svg>
);

// 7. Pincel / Paleta (Paint Palette)
export const SvgPalette: React.FC<{ className?: string; size?: number }> = ({ className, size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M24 8 C14 8 8 15 8 24 C8 33 15 40 24 40 C28 40 30 37 30 35 C30 33 28 32 28 30 C28 28 30 26 33 26 C38 26 40 22 40 18 C40 12 33 8 24 8 Z" />
    <circle cx="16" cy="18" r="1.8" fill="currentColor" />
    <circle cx="23" cy="14" r="1.8" fill="currentColor" />
    <circle cx="15" cy="27" r="1.8" fill="currentColor" />
    <circle cx="21" cy="32" r="1.8" fill="currentColor" />
  </svg>
);

// 8. Ursinho de Pelúcia (Teddy Bear)
export const SvgTeddyBear: React.FC<{ className?: string; size?: number }> = ({ className, size = 38 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="13" cy="13" r="4.5" />
    <circle cx="35" cy="13" r="4.5" />
    <ellipse cx="24" cy="22" rx="12" ry="10" />
    <circle cx="19.5" cy="20" r="1.5" fill="currentColor" />
    <circle cx="28.5" cy="20" r="1.5" fill="currentColor" />
    <ellipse cx="24" cy="24" rx="4" ry="3" />
    <path d="M23 23.5 L25 23.5 L24 25 Z" fill="currentColor" />
    <path d="M15 31 C12 33 10 38 12 41 C14 43 18 41 20 37" />
    <path d="M33 31 C36 33 38 38 36 41 C34 43 30 41 28 37" />
    <path d="M20 35 C22 37 26 37 28 35" />
  </svg>
);

// 9. Carrinho de Brinquedo (Toy Car)
export const SvgToyCar: React.FC<{ className?: string; size?: number }> = ({ className, size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M8 28 L14 18 C15 16 17 15 20 15 L28 15 C31 15 33 16 35 19 L40 28 L42 28 C43 28 44 29 44 30 L44 33 C44 34 43 35 42 35 L38 35 M10 35 L6 35 C5 35 4 34 4 33 L4 30 C4 29 5 28 6 28 L8 28 Z" />
    <path d="M17 18 L24 18 L24 26 L12.5 26 Z" />
    <path d="M27 18 L33 18 L36 26 L27 26 Z" />
    <circle cx="15" cy="35" r="4.5" />
    <circle cx="33" cy="35" r="4.5" />
  </svg>
);

// 10. Blocos de Montar LEGO (Building Block)
export const SvgBuildingBlock: React.FC<{ className?: string; size?: number }> = ({ className, size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="13" y="11" width="6" height="4" rx="1" />
    <rect x="29" y="11" width="6" height="4" rx="1" />
    <rect x="8" y="15" width="32" height="19" rx="2" />
    <line x1="8" y1="24.5" x2="40" y2="24.5" />
    <line x1="24" y1="15" x2="24" y2="34" />
    <circle cx="16" cy="29" r="1.5" />
    <circle cx="32" cy="29" r="1.5" />
  </svg>
);

// 11. Pipa com Rabinho (Kite)
export const SvgKite: React.FC<{ className?: string; size?: number }> = ({ className, size = 42 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polygon points="24,5 38,19 24,33 10,19" />
    <line x1="24" y1="5" x2="24" y2="33" />
    <line x1="10" y1="19" x2="38" y2="19" />
    <path d="M24 33 Q19 38 25 41 Q29 43 23 47" />
    <polygon points="21,37 25,36 23,38" fill="currentColor" />
    <polygon points="26,42 30,41 28,43" fill="currentColor" />
  </svg>
);

// 12. Foguete de Brinquedo (Toy Rocket)
export const SvgRocket: React.FC<{ className?: string; size?: number }> = ({ className, size = 38 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M24 5 C28 11 30 19 30 29 L18 29 C18 19 20 11 24 5 Z" />
    <circle cx="24" cy="17" r="3.2" />
    <path d="M18 24 L10 31 L18 30 Z" />
    <path d="M30 24 L38 31 L30 30 Z" />
    <path d="M21 32 L24 39 L27 32" />
  </svg>
);

// 13. Balão com Laço (Party Balloon)
export const SvgBalloon: React.FC<{ className?: string; size?: number }> = ({ className, size = 38 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <ellipse cx="24" cy="18" rx="12" ry="14" />
    <path d="M22 32 L26 32 L24 35 Z" fill="currentColor" />
    <path d="M24 35 Q19 39 25 42 Q21 45 23 48" />
    <path d="M18 12 Q16 16 17 20" strokeWidth="1.6" />
  </svg>
);

// 14. Peça de Quebra-Cabeça (Puzzle Piece)
export const SvgPuzzle: React.FC<{ className?: string; size?: number }> = ({ className, size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 12 L19 12 C19 9 21 7 24 7 C27 7 29 9 29 12 L36 12 L36 19 C39 19 41 21 41 24 C41 27 39 29 36 29 L36 36 L29 36 C29 39 27 41 24 41 C21 41 19 39 19 36 L12 36 L12 29 C9 29 7 27 7 24 C7 21 9 19 12 19 Z" />
  </svg>
);

// 15. Pião de Brinquedo (Spinning Top)
export const SvgSpinningTop: React.FC<{ className?: string; size?: number }> = ({ className, size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="24" y1="5" x2="24" y2="11" strokeWidth="2.8" />
    <circle cx="24" cy="5" r="2" fill="currentColor" />
    <path d="M12 15 L36 15 L24 35 Z" />
    <path d="M12 15 C12 11 36 11 36 15 Z" />
    <line x1="16" y1="21" x2="32" y2="21" />
    <line x1="19" y1="27" x2="29" y2="27" />
    <line x1="24" y1="35" x2="24" y2="39" strokeWidth="2.8" />
  </svg>
);

// 16. Estrelinha / Brilho (Sparkle Star)
export const SvgSparkle: React.FC<{ className?: string; size?: number }> = ({ className, size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M20 4 Q20 20 36 20 Q20 20 20 36 Q20 20 4 20 Q20 20 20 4 Z" />
  </svg>
);

/**
 * Full page background doodles wrapper for React preview
 */
export const CatalogDoodles: React.FC<CatalogDoodlesProps> = ({
  color,
  isDarkBackground = true,
}) => {
  const textColor = color || (isDarkBackground ? '#ffffff' : '#1e3a8a');
  const opacityClass = isDarkBackground ? 'opacity-40' : 'opacity-15';

  return (
    <div
      className={`absolute inset-0 pointer-events-none overflow-hidden z-0 select-none ${opacityClass}`}
      style={{ color: textColor }}
    >
      {/* 1. Lápis (Top-left corner above header) */}
      <div className="absolute top-2.5 left-3.5 -rotate-12 transform scale-95 sm:scale-100">
        <SvgPencil size={36} />
      </div>

      {/* 2. Foguete Espacial de Brinquedo (Top center) */}
      <div className="absolute top-2 left-[44%] rotate-12 transform scale-90 sm:scale-100">
        <SvgRocket size={34} />
      </div>

      {/* 3. Balão de Festa (Top-right corner) */}
      <div className="absolute top-2.5 right-4 rotate-6 transform scale-95 sm:scale-100">
        <SvgBalloon size={34} />
      </div>

      {/* 4. Tesoura Escolar (Upper right margin beside cards) */}
      <div className="absolute top-18 right-2.5 -rotate-25 transform scale-90 sm:scale-100">
        <SvgScissors size={34} />
      </div>

      {/* 5. Régua Escolar (Upper left margin beside cards) */}
      <div className="absolute top-20 left-2.5 rotate-15 transform scale-90 sm:scale-100">
        <SvgRuler size={34} />
      </div>

      {/* 6. Bloco LEGO (Mid-left edge) */}
      <div className="absolute top-[35%] left-2 -rotate-10 transform scale-90 sm:scale-100">
        <SvgBuildingBlock size={34} />
      </div>

      {/* 7. Ursinho de Pelúcia (Mid-right edge) */}
      <div className="absolute top-[36%] right-2.5 rotate-12 transform scale-95 sm:scale-105">
        <SvgTeddyBear size={38} />
      </div>

      {/* 8. Clipe de Papel (Center-left between rows) */}
      <div className="absolute top-[49%] left-3 rotate-45 transform scale-85 sm:scale-95">
        <SvgPaperclip size={30} />
      </div>

      {/* 9. Peça de Quebra-Cabeça (Center-right between rows) */}
      <div className="absolute top-[49%] right-3 -rotate-12 transform scale-85 sm:scale-95">
        <SvgPuzzle size={32} />
      </div>

      {/* 10. Carrinho de Brinquedo (Lower-left margin) */}
      <div className="absolute top-[67%] left-2.5 -rotate-6 transform scale-95 sm:scale-105">
        <SvgToyCar size={38} />
      </div>

      {/* 11. Pipa com Rabinho (Lower-right margin) */}
      <div className="absolute top-[66%] right-2.5 rotate-18 transform scale-95 sm:scale-105">
        <SvgKite size={38} />
      </div>

      {/* 12. Paleta de Pintura (Lower-left above footer) */}
      <div className="absolute bottom-11 left-4 rotate-12 transform scale-85 sm:scale-95">
        <SvgPalette size={32} />
      </div>

      {/* 13. Livro Aberto / Caderno (Bottom center above footer) */}
      <div className="absolute bottom-11 left-1/2 -translate-x-1/2 transform scale-90 sm:scale-100">
        <SvgBook size={34} />
      </div>

      {/* 14. Pião de Brinquedo (Lower-right above footer) */}
      <div className="absolute bottom-11 right-4 -rotate-15 transform scale-85 sm:scale-95">
        <SvgSpinningTop size={32} />
      </div>

      {/* 15. Apontador Escolar (Bottom left edge) */}
      <div className="absolute bottom-24 left-3 rotate-12 transform scale-80 sm:scale-90">
        <SvgSharpener size={28} />
      </div>

      {/* Sparkles / Estrelinhas de brilho decorativas */}
      <div className="absolute top-[16%] right-8 transform scale-75 opacity-70">
        <SvgSparkle size={20} />
      </div>
      <div className="absolute top-[58%] left-7 transform scale-75 opacity-70">
        <SvgSparkle size={20} />
      </div>
      <div className="absolute top-[82%] right-7 transform scale-75 opacity-70">
        <SvgSparkle size={20} />
      </div>
    </div>
  );
};

/**
 * Generates raw SVG HTML markup to inject into handleOpenPrintWindow
 */
export function generateCatalogDoodlesHtml(color: string = 'rgba(255,255,255,0.45)'): string {
  return `
    <div class="catalog-doodles-container" style="color: ${color};">
      <!-- 1. Lápis (Pencil) -->
      <div class="doodle-item doodle-pencil">
        <svg width="36" height="36" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M37 7 L41 11 L16 36 L10 38 L12 32 Z" />
          <path d="M33 11 L37 15" />
          <path d="M16 36 L12 32" />
          <line x1="10" y1="38" x2="13" y2="35" />
        </svg>
      </div>

      <!-- 2. Foguete de Brinquedo (Rocket) -->
      <div class="doodle-item doodle-rocket">
        <svg width="34" height="34" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M24 5 C28 11 30 19 30 29 L18 29 C18 19 20 11 24 5 Z" />
          <circle cx="24" cy="17" r="3.2" />
          <path d="M18 24 L10 31 L18 30 Z" />
          <path d="M30 24 L38 31 L30 30 Z" />
          <path d="M21 32 L24 39 L27 32" />
        </svg>
      </div>

      <!-- 3. Balão com Laço (Balloon) -->
      <div class="doodle-item doodle-balloon">
        <svg width="34" height="34" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <ellipse cx="24" cy="18" rx="12" ry="14" />
          <path d="M22 32 L26 32 L24 35 Z" fill="currentColor" />
          <path d="M24 35 Q19 39 25 42 Q21 45 23 48" />
          <path d="M18 12 Q16 16 17 20" stroke-width="1.6" />
        </svg>
      </div>

      <!-- 4. Tesoura Escolar (Scissors) -->
      <div class="doodle-item doodle-scissors">
        <svg width="34" height="34" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="14" r="5.5" />
          <circle cx="12" cy="34" r="5.5" />
          <line x1="16.5" y1="17.5" x2="38" y2="36" />
          <line x1="16.5" y1="30.5" x2="38" y2="12" />
          <circle cx="26" cy="24" r="1.5" fill="currentColor" />
        </svg>
      </div>

      <!-- 5. Régua Escolar (Ruler) -->
      <div class="doodle-item doodle-ruler">
        <svg width="34" height="34" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
          <rect x="7" y="15" width="34" height="18" rx="2" />
          <line x1="13" y1="15" x2="13" y2="23" />
          <line x1="18" y1="15" x2="18" y2="20" />
          <line x1="24" y1="15" x2="24" y2="25" />
          <line x1="29" y1="15" x2="29" y2="20" />
          <line x1="35" y1="15" x2="35" y2="23" />
        </svg>
      </div>

      <!-- 6. Bloco LEGO (Building Block) -->
      <div class="doodle-item doodle-lego">
        <svg width="34" height="34" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="13" y="11" width="6" height="4" rx="1" />
          <rect x="29" y="11" width="6" height="4" rx="1" />
          <rect x="8" y="15" width="32" height="19" rx="2" />
          <line x1="8" y1="24.5" x2="40" y2="24.5" />
          <line x1="24" y1="15" x2="24" y2="34" />
          <circle cx="16" cy="29" r="1.5" />
          <circle cx="32" cy="29" r="1.5" />
        </svg>
      </div>

      <!-- 7. Ursinho de Pelúcia (Teddy Bear) -->
      <div class="doodle-item doodle-bear">
        <svg width="38" height="38" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="13" cy="13" r="4.5" />
          <circle cx="35" cy="13" r="4.5" />
          <ellipse cx="24" cy="22" rx="12" ry="10" />
          <circle cx="19.5" cy="20" r="1.5" fill="currentColor" />
          <circle cx="28.5" cy="20" r="1.5" fill="currentColor" />
          <ellipse cx="24" cy="24" rx="4" ry="3" />
          <path d="M23 23.5 L25 23.5 L24 25 Z" fill="currentColor" />
          <path d="M15 31 C12 33 10 38 12 41 C14 43 18 41 20 37" />
          <path d="M33 31 C36 33 38 38 36 41 C34 43 30 41 28 37" />
          <path d="M20 35 C22 37 26 37 28 35" />
        </svg>
      </div>

      <!-- 8. Clipe de Papel (Paperclip) -->
      <div class="doodle-item doodle-clip">
        <svg width="30" height="30" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M16 25 L16 14 C16 9.5 19.5 6 24 6 C28.5 6 32 9.5 32 14 L32 32 C32 37.5 27.5 42 22 42 C16.5 42 12 37.5 12 32 L12 18 C12 15 14.5 12.5 17.5 12.5 C20.5 12.5 23 15 23 18 L23 28" />
        </svg>
      </div>

      <!-- 9. Peça de Quebra-Cabeça (Puzzle) -->
      <div class="doodle-item doodle-puzzle">
        <svg width="32" height="32" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 12 L19 12 C19 9 21 7 24 7 C27 7 29 9 29 12 L36 12 L36 19 C39 19 41 21 41 24 C41 27 39 29 36 29 L36 36 L29 36 C29 39 27 41 24 41 C21 41 19 39 19 36 L12 36 L12 29 C9 29 7 27 7 24 C7 21 9 19 12 19 Z" />
        </svg>
      </div>

      <!-- 10. Carrinho de Brinquedo (Car) -->
      <div class="doodle-item doodle-car">
        <svg width="38" height="38" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M8 28 L14 18 C15 16 17 15 20 15 L28 15 C31 15 33 16 35 19 L40 28 L42 28 C43 28 44 29 44 30 L44 33 C44 34 43 35 42 35 L38 35 M10 35 L6 35 C5 35 4 34 4 33 L4 30 C4 29 5 28 6 28 L8 28 Z" />
          <path d="M17 18 L24 18 L24 26 L12.5 26 Z" />
          <path d="M27 18 L33 18 L36 26 L27 26 Z" />
          <circle cx="15" cy="35" r="4.5" />
          <circle cx="33" cy="35" r="4.5" />
        </svg>
      </div>

      <!-- 11. Pipa com Rabinho (Kite) -->
      <div class="doodle-item doodle-kite">
        <svg width="38" height="38" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="24,5 38,19 24,33 10,19" />
          <line x1="24" y1="5" x2="24" y2="33" />
          <line x1="10" y1="19" x2="38" y2="19" />
          <path d="M24 33 Q19 38 25 41 Q29 43 23 47" />
          <polygon points="21,37 25,36 23,38" fill="currentColor" />
          <polygon points="26,42 30,41 28,43" fill="currentColor" />
        </svg>
      </div>

      <!-- 12. Paleta de Pintura (Palette) -->
      <div class="doodle-item doodle-palette">
        <svg width="32" height="32" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M24 8 C14 8 8 15 8 24 C8 33 15 40 24 40 C28 40 30 37 30 35 C30 33 28 32 28 30 C28 28 30 26 33 26 C38 26 40 22 40 18 C40 12 33 8 24 8 Z" />
          <circle cx="16" cy="18" r="1.8" fill="currentColor" />
          <circle cx="23" cy="14" r="1.8" fill="currentColor" />
          <circle cx="15" cy="27" r="1.8" fill="currentColor" />
          <circle cx="21" cy="32" r="1.8" fill="currentColor" />
        </svg>
      </div>

      <!-- 13. Livro Aberto / Caderno (Book) -->
      <div class="doodle-item doodle-book">
        <svg width="34" height="34" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M24 16 C20 12 12 12 6 14 L6 36 C12 34 20 34 24 38 C28 34 36 34 42 36 L42 14 C36 12 28 12 24 16 Z" />
          <line x1="24" y1="16" x2="24" y2="38" />
          <line x1="10" y1="21" x2="19" y2="20" />
          <line x1="10" y1="27" x2="19" y2="26" />
          <line x1="29" y1="20" x2="38" y2="21" />
          <line x1="29" y1="26" x2="38" y2="27" />
        </svg>
      </div>

      <!-- 14. Pião de Brinquedo (Spinning Top) -->
      <div class="doodle-item doodle-top">
        <svg width="32" height="32" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="24" y1="5" x2="24" y2="11" stroke-width="2.8" />
          <circle cx="24" cy="5" r="2" fill="currentColor" />
          <path d="M12 15 L36 15 L24 35 Z" />
          <path d="M12 15 C12 11 36 11 36 15 Z" />
          <line x1="16" y1="21" x2="32" y2="21" />
          <line x1="19" y1="27" x2="29" y2="27" />
          <line x1="24" y1="35" x2="24" y2="39" stroke-width="2.8" />
        </svg>
      </div>

      <!-- 15. Apontador (Sharpener) -->
      <div class="doodle-item doodle-sharpener">
        <svg width="28" height="28" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="11" y="9" width="26" height="30" rx="4" />
          <path d="M11 18 C14 20 14 28 11 30" />
          <path d="M37 18 C34 20 34 28 37 30" />
          <line x1="17" y1="15" x2="31" y2="33" stroke-width="2" />
          <circle cx="24" cy="24" r="2.2" fill="currentColor" />
        </svg>
      </div>

      <!-- Sparkles -->
      <div class="doodle-item doodle-sparkle-1">
        <svg width="20" height="20" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
          <path d="M20 4 Q20 20 36 20 Q20 20 20 36 Q20 20 4 20 Q20 20 20 4 Z" />
        </svg>
      </div>
      <div class="doodle-item doodle-sparkle-2">
        <svg width="20" height="20" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
          <path d="M20 4 Q20 20 36 20 Q20 20 20 36 Q20 20 4 20 Q20 20 20 4 Z" />
        </svg>
      </div>
      <div class="doodle-item doodle-sparkle-3">
        <svg width="20" height="20" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
          <path d="M20 4 Q20 20 36 20 Q20 20 20 36 Q20 20 4 20 Q20 20 20 4 Z" />
        </svg>
      </div>
    </div>
  `;
}
