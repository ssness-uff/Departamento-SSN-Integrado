import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  GitMerge,
  Play,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { RouteMode, UnifiedOperationsState } from '../domain/types';
import {
  applyFormularioSubmission,
  computeGradeConflicts,
  replicateSemestreGrade,
} from '../domain/integration';
import { runPrototypeIntegrityChecks } from '../domain/unification';

interface PrototypeTestLabModalProps {
  open: boolean;
  state: UnifiedOperationsState;
  onClose: () => void;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onOpenUnificacaoModal: () => void;
  onSwitchRouteMode: (mode: RouteMode) => void;
  onResetDemoState: () => void;
}

export const PrototypeTestLabModal: React.FC<PrototypeTestLabModalProps> = ({
  open,
  state,
  onClose,
  onCommitState,
  onOpenUnificacaoModal,
  onSwitchRouteMode,
  onResetDemoState,
}) => {
  const [simSemestre, setSimSemestre] = useState<'2026.2' | '2027.1'>('2026.2');
  const [lastSimReport, setLastSimReport] = useState<string | null>(null);

  const checks = useMemo(() => runPrototypeIntegrityChecks(state), [state]);
  const conflicts = useMemo(
    () =>
      computeGradeConflicts(
        state.alocacoesGrade.filter((a) => a.semestre === state.semestreAtivo),
        state.docenteAliasMap
      ),
    [state.alocacoesGrade, state.semestreAtivo, state.docenteAliasMap]
  );

  if (!open) return null;

  const passedCount = checks.filter((c) => c.passou).length;

  const handleSimulateForm = () => {
    const testDoc =
      state.docentes.find((d) => d.ativo && d.vinculo === 'efetivo') || state.docentes[0];
    onCommitState((prev) =>
      applyFormularioSubmission(prev, {
        semestre: simSemestre,
        docenteId: testDoc.id,
        docenteNome: testDoc.nome,
        isSubstituto: false,
        disciplinasSelecionadas: [
          {
            codigo: 'SSN00303',
            nome: 'TCC Oculta (deve ser filtrada)',
            turno: 'Tarde',
            diaPreferido: 'Seg',
            horarioPreferido: '14:00–18:00',
          },
          {
            codigo: 'SSN00291',
            nome: 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A',
            turno: 'Noite',
            diaPreferido: 'Qua',
            horarioPreferido: '18:00–22:00',
          },
        ],
        interesseOptativa: true,
        optativaTema: 'Simulação Protótipo · Estado e Direitos Sociais',
        programacaoLicenca: 'Capacitação 2027 (só visível em .1)',
        observacoes: `Envio simulado pelo Laboratório de Testes (${simSemestre})`,
        origem: 'simulador-interno',
      })
    );
    setLastSimReport(
      simSemestre === '2026.2'
        ? `Simulação ${simSemestre} executada: SSN00303 filtrada automaticamente e licença ocultada pela regra .2.`
        : `Simulação ${simSemestre} executada: SSN00303 filtrada e programação de licença registrada (regra .1).`
    );
  };

  const handleTestReplication = () => {
    const res = replicateSemestreGrade(state, '2026.2', '2027.1');
    setLastSimReport(
      `Simulação de replicação (2026.2 → 2027.1): ${res.addedCount} nova(s) alocação(ões) seriam replicadas em modo rascunho sem duplicar as existentes.`
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Auditoria e Diagnóstico do Sistema Integrado SSN"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[var(--brand-2)] text-white flex items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-editorial text-base font-semibold flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#D4A017]" />
              <span>Auditoria &amp; Diagnóstico do Sistema Integrado SSN</span>
            </h3>
            <p className="text-[11px] text-[#DCE9DC] mt-0.5">
              Verifique regras de negócio (.1/.2, Sala 303, TCC oculto, Zero-PII, Unificação de Cadastros) e simule fluxos com segurança.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Integrity Checklist */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm text-[var(--ink-0)]">
                Auditoria Automática de Regras ({passedCount}/{checks.length} aprovadas)
              </span>
              <span className="rounded px-2 py-0.5 text-[11px] font-semibold bg-[var(--brand-soft)] text-[var(--accent-text)] tabular-nums">
                Choques em {state.semestreAtivo}: {conflicts.uniquePairsCount}{' '}
                <span className="font-normal opacity-85">
                  (S {conflicts.byTipoCounts.sala} · D {conflicts.byTipoCounts.docente} · P {conflicts.byTipoCounts.periodo})
                </span>
              </span>
            </div>

            <div className="divide-y divide-[var(--hairline)] rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)]">
              {checks.map((chk) => (
                <div key={chk.id} className="p-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    {chk.passou ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold text-[var(--ink-0)]">{chk.nome}</div>
                      <div className="text-[11px] text-[var(--ink-2)]">{chk.detalhe}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                      chk.passou ? 'bg-[var(--brand-soft)] text-[var(--accent-text)]' : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {chk.passou ? 'OK' : 'FALHA'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Simulators */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-3">
            <div className="font-semibold text-[var(--ink-0)]">
              Simuladores Controlados (Auditoria Interna)
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Semestre para simular envio de formulário"
                value={simSemestre}
                onChange={(e) => setSimSemestre(e.target.value as '2026.2' | '2027.1')}
                className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="2026.2">Semestre .2 (2026.2 · oculta licença)</option>
                <option value="2027.1">Semestre .1 (2027.1 · exibe licença)</option>
              </select>

              <button
                type="button"
                onClick={handleSimulateForm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Simular Envio Formulário</span>
              </button>

              <button
                type="button"
                onClick={handleTestReplication}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] hover:bg-[var(--paper-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <span>Testar Replicação 2026.2 → 2027.1</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUnificacaoModal();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand)] text-[var(--accent-text)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5" />
                <span>Testar Unificação de Cadastros</span>
              </button>
            </div>

            {lastSimReport && (
              <div className="rounded-lg bg-[var(--brand-soft)] border border-[#A9C78B] p-2.5 text-[11px] font-medium text-[var(--accent-text)]">
                {lastSimReport}
              </div>
            )}

            <div className="pt-2 border-t border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="?mode=form&perfil=respondente"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  className="inline-flex items-center rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Abrir Link do Formulário (?mode=form)
                </a>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSwitchRouteMode('gestao-manual');
                  }}
                  className="rounded-lg bg-[var(--gold)] text-[#111D13] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Abrir Painel Gestores (?mode=gestao-manual)
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onResetDemoState();
                  setLastSimReport('Estado inicial restaurado com os dados oficiais de demonstração.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Dados Demo</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
