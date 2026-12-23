import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, GitMerge, ShieldCheck, X } from 'lucide-react';
import { GoogleDocPreview, UnifiedOperationsState } from '../domain/types';
import {
  CadastrosUnificationSummary,
  parseCadastrosPasteText,
  unifyCadastrosFromWorkspace,
} from '../domain/unification';

interface UnificacaoCadastrosModalProps {
  open: boolean;
  state: UnifiedOperationsState;
  activeDocPreview?: GoogleDocPreview | null;
  onClose: () => void;
  onApplyUnification: (
    nextState: UnifiedOperationsState,
    summary: CadastrosUnificationSummary
  ) => void;
}

const SAMPLE_BATCHES: Record<'docentes' | 'salas' | 'disciplinas', string> = {
  docentes: [
    'Nome\tVinculo\tCargo\tAtivo',
    'ADRIANA RAMOS\tefetivo\tPadrão (12h)\tSim',
    'LENAUA DE VASCONCELOS COSTA LOBATO\tefetivo\tPadrão (12h)\tSim',
    'JAQUELINE BOTELHO\tefetivo\tPadrão (12h)\tSim',
    'Marina Oliveira Costa\tsubstituto\tSubstituto SSN\tSim',
  ].join('\n'),
  salas: [
    'Sala\tCapacidade\tBloco\tObservacao',
    'Sala 303\t55\tBloco E — ESS\tPreservada no ensalamento oficial',
    '201\t51\tBloco E — ESS\tDatashow s/ HDMI',
    'AV\t60\tBloco E — ESS\tEspaço Avançado modulável',
    '415\t42\tBloco E — ESS\tNova sala de seminários integrada via Sheets',
  ].join('\n'),
  disciplinas: [
    'Codigo\tNome\tTipo\tCH',
    'SSN00291\tFundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A\tobrigatoria\t4',
    'SSN00303\tOrientação de Projeto de Trabalho de Conclusão de Curso\ttcc\t4',
    'SSN00340\tSeminário Integrado de Pesquisa Social\toptativa\t4',
  ].join('\n'),
};

export const UnificacaoCadastrosModal: React.FC<UnificacaoCadastrosModalProps> = ({
  open,
  state,
  activeDocPreview,
  onClose,
  onApplyUnification,
}) => {
  const [origem, setOrigem] = useState<'Google Sheets' | 'Google Docs' | 'Google Drive'>(
    'Google Sheets'
  );
  const [kind, setKind] = useState<'docentes' | 'salas' | 'disciplinas'>('docentes');
  const [rawText, setRawText] = useState<string>(SAMPLE_BATCHES.docentes);

  const previewResult = useMemo(() => {
    const parsed = parseCadastrosPasteText(kind, rawText);
    parsed.origem = origem;
    return unifyCadastrosFromWorkspace(state, parsed);
  }, [state, kind, origem, rawText]);

  if (!open) return null;

  const { summary, nextState } = previewResult;
  const totalChanges =
    summary.docentesAdicionados +
    summary.docentesAtualizados +
    summary.salasAdicionadas +
    summary.salasAtualizadas +
    summary.disciplinasAdicionadas +
    summary.disciplinasAtualizadas;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unificar Cadastros Mestres do Workspace"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[var(--brand-2)] text-white flex items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-editorial text-base font-semibold flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-[#D4A017]" />
              <span>Unificar Cadastros Mestres (Drive / Sheets / Docs)</span>
            </h3>
            <p className="text-[11px] text-[#DCE9DC] mt-0.5">
              Deduplica e atualiza apenas Docentes, Salas e Disciplinas. A Grade Horária ({state.alocacoesGrade.length} alocações) e respostas existentes não são sobrescritas.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <div className="rounded-lg border border-[#A9C78B] bg-[var(--brand-soft)] px-3.5 py-2.5 flex items-start gap-2 text-[var(--accent-text)]">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent-text)]" />
            <div>
              <strong>Escopo restrito a cadastros:</strong> aliases conhecidos (ex.: <em>LENAUA</em>, <em>JAQUELINE BOTELHO</em>) e códigos de sala (<em>Sala 303 → 303</em>) são unificados automaticamente sem duplicar registros nem expor CPF/SIAPE.
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="font-semibold text-[var(--ink-0)]">
                Origem:
                <select
                  value={origem}
                  onChange={(e) => setOrigem(e.target.value as typeof origem)}
                  className="ml-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                >
                  <option value="Google Sheets">Google Sheets</option>
                  <option value="Google Docs">Google Docs</option>
                  <option value="Google Drive">Google Drive</option>
                </select>
              </label>

              <label className="font-semibold text-[var(--ink-0)]">
                Cadastro alvo:
                <select
                  value={kind}
                  onChange={(e) => {
                    const nextKind = e.target.value as typeof kind;
                    setKind(nextKind);
                    setRawText(SAMPLE_BATCHES[nextKind]);
                  }}
                  className="ml-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                >
                  <option value="docentes">Docentes (Efetivos / Substitutos)</option>
                  <option value="salas">Salas & Capacidades</option>
                  <option value="disciplinas">Disciplinas do Catálogo</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-2">
              {activeDocPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setOrigem('Google Docs');
                    setRawText(activeDocPreview.contentText);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand)] text-[var(--accent-text)] px-2.5 py-1 font-semibold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Usar texto do Doc aberto
                </button>
              )}
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_BATCHES[kind])}
                className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                Carregar exemplo ({kind})
              </button>
            </div>
          </div>

          <textarea
            aria-label="Dados de cadastro para unificação"
            rows={6}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Cole linhas do Google Sheets, CSV ou Google Docs..."
            className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 font-mono-code text-xs"
          />

          {/* Live Diff Summary */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-2.5">
            <div className="font-semibold text-[var(--ink-0)] flex items-center justify-between">
              <span>Prévia da Unificação ({origem})</span>
              <span className="text-[11px] text-[var(--accent-text)] font-semibold">
                {summary.alocacoesPreservadas} alocações da Grade intactas
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 tabular-nums">
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] p-2.5">
                <div className="text-[11px] text-[var(--ink-2)]">Docentes</div>
                <div className="font-semibold text-[var(--ink-0)] mt-0.5">
                  +{summary.docentesAdicionados} novos · {summary.docentesAtualizados} atualiz. ·{' '}
                  <span className="text-[var(--accent-text)]">{summary.docentesDeduplicados} dedup.</span>
                </div>
              </div>
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] p-2.5">
                <div className="text-[11px] text-[var(--ink-2)]">Salas</div>
                <div className="font-semibold text-[var(--ink-0)] mt-0.5">
                  +{summary.salasAdicionadas} novas · {summary.salasAtualizadas} atualiz. ·{' '}
                  <span className="text-[var(--accent-text)]">{summary.salasDeduplicadas} dedup.</span>
                </div>
              </div>
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] p-2.5">
                <div className="text-[11px] text-[var(--ink-2)]">Disciplinas</div>
                <div className="font-semibold text-[var(--ink-0)] mt-0.5">
                  +{summary.disciplinasAdicionadas} novas · {summary.disciplinasAtualizadas} atualiz. ·{' '}
                  <span className="text-[var(--accent-text)]">{summary.disciplinasDeduplicadas} dedup.</span>
                </div>
              </div>
            </div>

            {summary.detalhes.length > 0 && (
              <ul className="list-disc pl-5 text-[11px] text-[var(--ink-1)] space-y-0.5">
                {summary.detalhes.slice(0, 6).map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="px-5 py-3 bg-[var(--paper-0)] border-t border-[var(--hairline)] flex items-center justify-between gap-2">
          <div className="text-[11px] text-[var(--ink-2)]">
            Alterações líquidas detectadas: <strong>{totalChanges}</strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--hairline)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyUnification(nextState, summary);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Aplicar Unificação nos Cadastros</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
