import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Edit3, GitMerge, Plus, X } from 'lucide-react';
import {
  DuplicateDocenteGroup,
  NameMergeMapping,
  aplicarUnificacaoNomesDocentes,
} from '../../domain/unification';
import { UnifiedOperationsState } from '../../domain/types';

interface UnificacaoNomesModalProps {
  open: boolean;
  state: UnifiedOperationsState;
  duplicidades: DuplicateDocenteGroup[];
  origemModulo: 'Mapa & Formulário' | 'Planejamento & Salas';
  onClose: () => void;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
}

interface EditableGroupDraft {
  id: string;
  selected: boolean;
  targetCanonical: string;
  aliases: string[];
  motivo: string;
  variantes: DuplicateDocenteGroup['variantes'];
}

export const UnificacaoNomesModal: React.FC<UnificacaoNomesModalProps> = ({
  open,
  state,
  duplicidades,
  origemModulo,
  onClose,
  onCommitState,
}) => {
  const [drafts, setDrafts] = useState<EditableGroupDraft[]>([]);
  const [manualOrigem, setManualOrigem] = useState('');
  const [manualDestino, setManualDestino] = useState('');

  useEffect(() => {
    if (!open) return;
    setDrafts(
      duplicidades.map((g) => ({
        id: g.id,
        selected: true,
        targetCanonical: g.sugestaoCanonica,
        aliases: g.variantes.map((v) => v.nomeOriginal),
        motivo: g.motivo,
        variantes: g.variantes,
      }))
    );
    setManualOrigem('');
    setManualDestino('');
  }, [open, duplicidades]);

  if (!open) return null;

  const selectedCount = drafts.filter(
    (d) => d.selected && d.targetCanonical.trim() && d.aliases.length > 0
  ).length;
  const hasManualRule = Boolean(manualOrigem.trim() && manualDestino.trim());
  const totalRulesReady = selectedCount + (hasManualRule ? 1 : 0);

  const handleConfirm = () => {
    const mappings: NameMergeMapping[] = drafts
      .filter((d) => d.selected && d.targetCanonical.trim() && d.aliases.length > 0)
      .map((d) => ({
        aliases: d.aliases,
        targetCanonical: d.targetCanonical.trim(),
      }));

    if (manualOrigem.trim() && manualDestino.trim()) {
      mappings.push({
        aliases: [manualOrigem.trim()],
        targetCanonical: manualDestino.trim(),
      });
    }

    if (mappings.length === 0) return;

    onCommitState(
      (prev) => aplicarUnificacaoNomesDocentes(prev, mappings).nextState,
      `Unificação de ${mappings.length} grupo(s) de nomes confirmada e aplicada.`
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unif-nomes-title"
    >
      <div className="w-full max-w-3xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden my-6">
        <div className="px-5 py-4 border-b border-[var(--hairline)] bg-[var(--brand-2)] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GitMerge className="w-5 h-5 text-[#F5DF95]" />
            <div>
              <h3 id="unif-nomes-title" className="font-serif-editorial text-base font-semibold">
                Revisão &amp; Unificação de Nomes de Docentes ({origemModulo})
              </h3>
              <p className="text-[11px] text-[#DCE9DC]">
                Confirme os agrupamentos detectados e edite a grafia final antes de atualizar os dados
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de unificação de nomes"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
          {/* Aviso obrigatório de confirmação antes da alteração */}
          <div className="rounded-xl border border-[var(--gold)]/60 bg-[var(--gold-soft)] dark:bg-[var(--gold)]/15 p-3.5 flex items-start gap-2.5 text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1 leading-relaxed">
              <div className="font-bold">Confirmação necessária antes da alteração</div>
              <p>
                Ao confirmar, os nomes selecionados serão unificados simultaneamente em{' '}
                <strong>Cadastro Mestre, Grade Horária, Fila de Optativas, Formulário, Mapa, Plenárias, Ementas e Funcional</strong>{' '}
                e gravados no dicionário permanente do sistema para que não retornem após recarregamento ou sincronização com o Google Sheets.
                Clique em qualquer variante ou edite livremente o campo <em>Nome Canônico Final</em> antes de aplicar.
              </p>
            </div>
          </div>

          {drafts.length === 0 ? (
            <div className="rounded-xl border border-[var(--brand)]/30 bg-[var(--brand-soft)]/60 dark:bg-[var(--brand-soft)] p-4 flex items-center gap-2 text-[var(--accent-text)] dark:text-[var(--accent-text)]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Nenhuma duplicidade automática pendente no momento. Você ainda pode realizar uma unificação manual abaixo caso encontre duas grafias diferentes.
              </span>
            </div>
          ) : (
            <div className="space-y-3">
              {drafts.map((g, idx) => (
                <div
                  key={g.id}
                  className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                    g.selected
                      ? 'border-[var(--brand)]/50 bg-[var(--paper-0)]'
                      : 'border-[var(--hairline)] bg-[var(--paper-1)] opacity-60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-[var(--ink-0)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={g.selected}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, selected: e.target.checked } : item
                            )
                          )
                        }
                      />
                      <span>Aplicar unificação deste grupo</span>
                    </label>
                    <span className="rounded-md bg-[var(--gold-soft)] dark:bg-[var(--gold)]/20 text-[var(--gold-ink)] dark:text-[var(--gold-ink)] px-2 py-0.5 text-[10px] font-bold">
                      {g.motivo}
                    </span>
                  </div>

                  {/* Variantes detectadas (clicáveis para preencher o nome alvo) */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[var(--ink-2)]">
                      Variações encontradas:
                    </span>
                    {g.variantes.map((v) => (
                      <button
                        key={v.nomeOriginal}
                        type="button"
                        onClick={() =>
                          setDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, targetCanonical: v.nomeOriginal, selected: true }
                                : item
                            )
                          )
                        }
                        title={`Clique para usar "${v.nomeOriginal}" como nome final · Origens: ${v.origens.join(', ')}`}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] cursor-pointer ${
                          g.targetCanonical.trim() === v.nomeOriginal
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--accent-text)] font-semibold'
                            : 'border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-1)] hover:border-[var(--brand)]'
                        }`}
                      >
                        <span>{v.nomeOriginal}</span>
                        <span className="text-[10px] text-[var(--ink-2)]">
                          ({v.ocorrencias}x · {v.origens[0]})
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Campo editável para corrigir o nome final antes de gravar */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label
                      htmlFor={`canon-input-${g.id}`}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Nome Canônico Final (editável):</span>
                    </label>
                    <input
                      id={`canon-input-${g.id}`}
                      type="text"
                      value={g.targetCanonical}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDrafts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, targetCanonical: val } : item
                          )
                        );
                      }}
                      className="flex-1 min-w-[240px] rounded-lg border border-[var(--brand)]/45 bg-[var(--paper-1)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-0)]"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Regra manual adicional */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-2">
            <div className="font-semibold text-[var(--ink-0)] flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>Unificação Manual Complementar (opcional)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                list="ssn-unif-docentes-datalist"
                value={manualOrigem}
                onChange={(e) => setManualOrigem(e.target.value)}
                placeholder="Nome antigo / incorreto a substituir..."
                className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                list="ssn-unif-docentes-datalist"
                value={manualDestino}
                onChange={(e) => setManualDestino(e.target.value)}
                placeholder="Nome oficial unificado final..."
                className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5 text-xs"
              />
            </div>
            <datalist id="ssn-unif-docentes-datalist">
              {state.docentes.map((d) => (
                <option key={d.id} value={d.nome} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--hairline)] bg-[var(--paper-0)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--ink-2)]">
            {totalRulesReady} unificação(ões) pronta(s) para confirmação
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={totalRulesReady === 0}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] disabled:opacity-50 text-white font-semibold cursor-pointer"
            >
              <GitMerge className="w-3.5 h-3.5" />
              <span>Confirmar e Aplicar Unificação ({totalRulesReady})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
