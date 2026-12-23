import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmMutationDialogProps {
  open: boolean;
  title: string;
  description: string;
  affectedItems: string[];
  confirmLabel?: string;
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmMutationDialog: React.FC<ConfirmMutationDialogProps> = ({
  open,
  title,
  description,
  affectedItems,
  confirmLabel = 'Confirmar Gravação',
  isBusy = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-mutation-title"
    >
      <div className="animate-modal-settle w-full max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--gold-soft)] text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3
              id="confirm-mutation-title"
              className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar confirmação"
            className="rounded-lg p-1.5 text-[var(--ink-2)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-[var(--ink-1)] leading-relaxed">{description}</p>

        {affectedItems.length > 0 && (
          <div className="mt-4 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3">
            <div className="text-xs font-semibold text-[var(--ink-2)] mb-1.5">
              Itens que serão gravados ou criados ({affectedItems.length}):
            </div>
            <ul className="space-y-1 text-xs text-[var(--ink-1)]">
              {affectedItems.map((item, idx) => (
                <li key={idx} className="truncate">
                  • {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] disabled:opacity-60 cursor-pointer"
          >
            {isBusy ? 'Sincronizando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
