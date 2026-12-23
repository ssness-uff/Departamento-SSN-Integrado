import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, ArrowRight } from 'lucide-react';
import { CommandSearchItem, searchCommandItems } from '../domain/commandSearch';

interface CommandPaletteModalProps {
  open: boolean;
  items: CommandSearchItem[];
  onClose: () => void;
  onSelect: (item: CommandSearchItem) => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  items,
  onClose,
  onSelect,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const filtered = useMemo(() => searchCommandItems(items, query), [items, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-16 px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida da plataforma"
      onClick={onClose}
    >
      <div
        className="animate-modal-settle w-full max-w-xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--hairline)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--ink-2)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar docente, processo SEI, disciplina, checklist ou ação..."
            aria-label="Buscar na plataforma"
            className="w-full bg-transparent text-sm text-[var(--ink-0)] placeholder:text-[var(--ink-2)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida"
            className="rounded-md p-1 text-[var(--ink-2)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-[var(--hairline)]">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--ink-2)]">
              Nenhum item encontrado para "{query}".
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item);
                  onClose();
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--paper-0)] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[var(--ink-2)]">
                    <span className="font-semibold text-[#3F7A2E] dark:text-[var(--accent-text)]">
                      {item.categoria}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[var(--ink-0)] truncate">
                    {item.titulo}
                  </div>
                  <div className="text-xs text-[var(--ink-2)] truncate">
                    {item.subtitulo}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[var(--ink-2)] shrink-0" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
