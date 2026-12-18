import React, { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import {
  DESIGN_VARIANTS,
  DesignVariantId,
} from '../../utils/designAndPrint';

interface DesignVariantSwitcherProps {
  value: DesignVariantId;
  onChange: (next: DesignVariantId) => void;
}

export const DesignVariantSwitcher: React.FC<DesignVariantSwitcherProps> = ({
  value,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const active = DESIGN_VARIANTS.find((v) => v.id === value) || DESIGN_VARIANTS[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label="Trocar versão visual da interface"
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
      >
        <Palette className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
        <span className="hidden lg:inline">{active.code} · {active.shortName}</span>
        <span className="lg:hidden">{active.code}</span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Comparar três versões visuais"
          className="animate-modal-settle fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 z-50 w-[min(320px,calc(100vw-24px))] rounded-[var(--radius-card)] border border-[var(--hairline-strong)] bg-[var(--paper-1)] shadow-xl p-2"
        >
          <div className="px-2.5 pt-1.5 pb-2 border-b border-[var(--hairline)]">
            <div className="text-xs font-semibold text-[var(--ink-0)]">
              Comparar versões visuais
            </div>
            <div className="text-[11px] text-[var(--ink-2)] mt-0.5">
              Alterne em tempo real e mantenha a preferida salva neste navegador.
            </div>
          </div>

          <div className="py-1.5 space-y-1">
            {DESIGN_VARIANTS.map((variant) => {
              const selected = variant.id === value;
              return (
                <button
                  key={variant.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(variant.id);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-[var(--radius-control)] border transition-colors cursor-pointer flex items-start gap-2.5 ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-transparent hover:bg-[var(--paper-0)]'
                  }`}
                >
                  <div className="flex flex-col gap-1 shrink-0 pt-0.5">
                    <div className="flex items-center gap-0.5" aria-hidden="true">
                      {variant.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="w-3 h-3 rounded-[2px] border border-black/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--ink-0)]">
                        {variant.code} · {variant.name}
                      </span>
                      {selected && (
                        <Check className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--ink-2)] leading-snug mt-0.5">
                      {variant.tagline}
                    </div>
                    <div className="text-[10px] text-[var(--ink-2)] mt-0.5">
                      {variant.reference}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
