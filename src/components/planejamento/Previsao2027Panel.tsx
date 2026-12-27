import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Mic,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  EnsalamentoParams,
  SalaRegistro,
  UnifiedOperationsState,
} from '../../domain/types';
import {
  calcComFolga,
  DEFAULT_ENSALAMENTO_PARAMS,
  isSalaTerceiroAndar,
  parseHistoricoTurmasCsv,
  PREVISAO_2027_1_REFERENCE,
} from '../../domain/ensalamento2027';

interface Previsao2027PanelProps {
  state: UnifiedOperationsState;
  params: EnsalamentoParams;
  onUpdateParams: (patch: Partial<EnsalamentoParams>) => void;
  onUpdateSalaMicrofone: (salaId: string, status: SalaRegistro['microfone']) => void;
  onCarregarSugestoes73: () => void;
  onGerarDistribuicaoAuto: () => void;
}

export const Previsao2027Panel: React.FC<Previsao2027PanelProps> = ({
  state,
  params,
  onUpdateParams,
  onUpdateSalaMicrofone,
  onCarregarSugestoes73,
  onGerarDistribuicaoAuto,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [csvSummary, setCsvSummary] = useState<{
    fileName: string;
    totalRows: number;
    duplicadas: number;
    disciplinas: number;
    resumo: Array<{ codigo: string; disciplina: string; totalInscritos: number; turmas: number; estimativaFraca: boolean }>;
  } | null>(null);
  const [showMicGrid, setShowMicGrid] = useState(false);

  const sizingMode = params.sizingMode || 'folga';
  const folga = Math.min(15, Math.max(10, params.folgaPercentual ?? DEFAULT_ENSALAMENTO_PARAMS.folgaPercentual));
  const compPct = Math.min(100, Math.max(50, params.comparecimentoPercentual ?? 85));
  const extrasCompPct = Math.min(10, Math.max(5, params.extrasPosComparecimentoPercentual ?? 10));
  const activeFormulaLabel =
    sizingMode === 'comparecimento'
      ? `${compPct}% comp. + ${extrasCompPct}% extras`
      : `folga +${folga}%`;
  const overrides = params.overridesPrevisao || {};
  const ingressantes = params.ingressantesSemestreAnterior ?? 170;

  const salas20271 = useMemo(
    () =>
      state.salas
        .filter((s) => !s.foraEnsalamento20271)
        .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true })),
    [state.salas]
  );

  const micPendentes = salas20271.filter(
    (s) => !s.microfone || s.microfone === 'nao_confirmado'
  ).length;

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseHistoricoTurmasCsv(text);
      setCsvSummary({
        fileName: file.name,
        totalRows: parsed.rows.length,
        duplicadas: parsed.duplicadasRemovidas,
        disciplinas: parsed.resumoPorDisciplina.length,
        resumo: parsed.resumoPorDisciplina.slice(0, 12),
      });
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho e controles principais */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] ssn-casarao-arch-top p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="ssn-eyebrow text-[var(--brand)]">
              Motor de Ensalamento 2027.1 · Prévia Segura
            </div>
            <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
              Previsão de Alunos, Dimensionamento &amp; Distribuição Automática
            </h3>
            <p className="text-xs text-[var(--ink-2)] mt-0.5">
              +10% cadeiras extras (bloqueia acima) · Espaço Avançado: 20 c/ mesas ou 60 s/ mesas (cadeiras pretas) · 3xx apenas terça · Entrantes .2 têm maior volume que .1.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCarregarSugestoes73}
              className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5 text-[var(--brand)]" />
              <span>Carregar 73 sugestões 2027.1</span>
            </button>
            <button
              type="button"
              onClick={onGerarDistribuicaoAuto}
              className="ssn-btn-press ssn-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Gerar prévia automática</span>
            </button>
          </div>
        </div>

        {/* Seletor de fórmula de dimensionamento */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--hairline)]">
          <div className="text-xs font-semibold text-[var(--ink-0)]">
            Fórmula de dimensionamento:{' '}
            <span className="font-mono-code text-[var(--brand)]">{activeFormulaLabel}</span>
          </div>
          <div className="ssn-segmented" role="radiogroup" aria-label="Seletor de fórmula de previsão">
            <button
              type="button"
              role="radio"
              aria-checked={sizingMode === 'folga'}
              onClick={() => onUpdateParams({ sizingMode: 'folga' })}
              className={`ssn-segmented-btn px-3 py-1 text-xs font-semibold cursor-pointer ${
                sizingMode === 'folga' ? 'is-active' : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
              }`}
            >
              Folga 10%–15%
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={sizingMode === 'comparecimento'}
              onClick={() => onUpdateParams({ sizingMode: 'comparecimento' })}
              className={`ssn-segmented-btn px-3 py-1 text-xs font-semibold cursor-pointer ${
                sizingMode === 'comparecimento' ? 'is-active' : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
              }`}
            >
              Comparecimento + Extras
            </button>
          </div>
        </div>

        {/* Parâmetros conforme modo selecionado */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {sizingMode === 'folga' ? (
            <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-0)]">
                <span>Folga para outros cursos</span>
                <span className="font-mono-code text-[var(--brand)]">{folga}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={15}
                step={1}
                value={folga}
                aria-label="Percentual de folga para outros cursos"
                onChange={(e) => onUpdateParams({ folgaPercentual: Number(e.target.value) })}
                className="w-full mt-2 accent-[var(--brand)]"
              />
              <div className="flex justify-between text-[11px] text-[var(--ink-2)] tabular-nums">
                <span>10% mín.</span>
                <span>teto 65 alunos</span>
                <span>15% padrão</span>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 space-y-2">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--ink-0)]">
                  <span>Comparecimento esperado</span>
                  <span className="font-mono-code text-[var(--brand)]">{compPct}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={1}
                  value={compPct}
                  aria-label="Percentual de comparecimento esperado"
                  onChange={(e) => onUpdateParams({ comparecimentoPercentual: Number(e.target.value) })}
                  className="w-full mt-1 accent-[var(--brand)]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-1)]">
                  <span>Extras (margem 5%–10%)</span>
                  <span className="font-mono-code text-[var(--brand)]">+{extrasCompPct}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={10}
                  step={1}
                  value={extrasCompPct}
                  aria-label="Percentual de extras após comparecimento"
                  onChange={(e) => onUpdateParams({ extrasPosComparecimentoPercentual: Number(e.target.value) })}
                  className="w-full mt-1 accent-[var(--brand)]"
                />
              </div>
            </div>
          )}

          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3">
            <label className="block text-xs font-semibold text-[var(--ink-0)]">
              Ingressantes do semestre anterior
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="number"
                min={50}
                max={400}
                value={ingressantes}
                onChange={(e) =>
                  onUpdateParams({
                    ingressantesSemestreAnterior: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-24 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs font-mono-code text-[var(--ink-0)]"
              />
              <span className="text-[11px] text-[var(--ink-2)] leading-tight">
                Fundamentos I (SSN00291) · Entrantes .2: 260–300 · .1: 166–170 (capacidades diferentes)
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 flex flex-col justify-between gap-2">
            <div className="text-xs font-semibold text-[var(--ink-0)]">
              Importar CSV histórico (VRU + VVU)
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="ssn-btn-press inline-flex items-center gap-1.5 rounded-md border border-[var(--hairline-strong)] bg-[var(--paper-1)] hover:bg-[var(--paper-2)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-0)] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Carregar CSV 2024.2–2026.2</span>
              </button>
              <button
                type="button"
                onClick={() => setShowMicGrid((v) => !v)}
                className="ssn-btn-press inline-flex items-center gap-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] hover:bg-[var(--paper-2)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-0)] cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Microfones ({micPendentes})</span>
              </button>
            </div>
          </div>
        </div>

        {/* Resumo CSV carregado */}
        {csvSummary && (
          <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)]/50 p-3 text-xs text-[var(--ink-0)] space-y-1.5">
            <div className="font-semibold flex flex-wrap items-center justify-between gap-2">
              <span>
                CSV lido: {csvSummary.fileName} · {csvSummary.totalRows} turma(s) válida(s) ·{' '}
                {csvSummary.duplicadas} duplicata(s) removida(s) · {csvSummary.disciplinas} disciplina(s)
              </span>
              <button
                type="button"
                onClick={() => setCsvSummary(null)}
                className="text-[11px] underline cursor-pointer"
              >
                Fechar resumo
              </button>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--ink-1)] tabular-nums">
              {csvSummary.resumo.map((r) => (
                <span key={r.codigo}>
                  <strong>{r.codigo}</strong>: {r.totalInscritos} insc. ({r.turmas}t)
                  {r.estimativaFraca ? ' · estimativa fraca' : ''}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Confirmação de Microfones (sem inventar atributos) */}
        {showMicGrid && (
          <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 space-y-2">
            <div className="text-xs font-semibold text-[var(--ink-0)]">
              Confirmação de microfone por sala (sem dados confirmados previamente — atualize manualmente)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {salas20271.map((s) => (
                <div
                  key={s.id}
                  className="rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] p-2 text-xs"
                >
                  <div className="font-bold text-[var(--ink-0)] tabular-nums">
                    {s.codigo}{' '}
                    <span className="font-normal text-[var(--ink-2)]">
                      ({s.capacidade}{isSalaTerceiroAndar(s.codigo) ? ' · 3ª' : ''})
                    </span>
                  </div>
                  <select
                    aria-label={`Microfone sala ${s.codigo}`}
                    value={s.microfone || 'nao_confirmado'}
                    onChange={(e) =>
                      onUpdateSalaMicrofone(
                        s.id,
                        e.target.value as SalaRegistro['microfone']
                      )
                    }
                    className="mt-1 w-full rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-1.5 py-1 text-[11px] text-[var(--ink-0)]"
                  >
                    <option value="nao_confirmado">A confirmar</option>
                    <option value="sim">Com microfone</option>
                    <option value="nao">Sem microfone</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Tabela Consolidada de Previsão (25 disciplinas) */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
              Tabela de Referência — Previsão 2027.1 (25 disciplinas)
            </h4>
            <p className="text-xs text-[var(--ink-2)]">
              Ajuste manual disponível na coluna Previsão · recálculo imediato com <strong>{activeFormulaLabel}</strong> e teto 65.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[var(--gold-ink)]">
            Optativas e novas sempre marcadas como “estimativa fraca”
          </span>
        </div>
        <div className="max-h-[420px] overflow-auto">
          <table className="ssn-table text-xs">
            <thead>
              <tr>
                <th>Código / Disciplina</th>
                <th className="text-right">2026.1</th>
                <th className="text-right">2026.2</th>
                <th className="text-right">Previsão</th>
                <th className="text-right">Turmas (Tab./73)</th>
                <th className="text-right">Por turma</th>
                <th className="text-right">Dimensionado</th>
                <th>Observação</th>
              </tr>
            </thead>
            <tbody>
              {PREVISAO_2027_1_REFERENCE.map((row) => {
                const overrideVal = overrides[row.codigo];
                const prevFinal = overrideVal !== undefined ? overrideVal : row.previsao;
                const porTurmaCalc = Math.round(prevFinal / Math.max(1, row.turmasTabela));
                const { comFolga } = calcComFolga(porTurmaCalc, row.codigo, params);
                const hasDiv = row.turmasTabela !== row.turmasPlano73;

                return (
                  <tr key={row.codigo}>
                    <td>
                      <div className="font-semibold text-[var(--ink-0)]">
                        {row.disciplina}
                      </div>
                      <div className="font-mono-code text-[11px] text-[var(--ink-2)]">
                        {row.codigo}
                        {row.isFundamentosI ? ' · base ingressantes' : ''}
                      </div>
                    </td>
                    <td className="text-right tabular-nums text-[var(--ink-1)]">{row.v20261}</td>
                    <td className="text-right tabular-nums text-[var(--ink-1)]">{row.v20262}</td>
                    <td className="text-right">
                      <input
                        type="number"
                        min={0}
                        max={300}
                        aria-label={`Previsão manual ${row.codigo}`}
                        value={prevFinal}
                        onChange={(e) => {
                          const next = Math.max(0, Number(e.target.value) || 0);
                          onUpdateParams({
                            overridesPrevisao: {
                              ...overrides,
                              [row.codigo]: next,
                            },
                          });
                        }}
                        className={`w-16 rounded border px-1.5 py-0.5 text-right font-mono-code text-xs ${
                          overrideVal !== undefined
                            ? 'border-[var(--gold)] bg-[var(--gold-soft)]/60 text-[var(--ink-0)] font-semibold'
                            : 'border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)]'
                        }`}
                      />
                    </td>
                    <td className="text-right tabular-nums">
                      <span className={hasDiv ? 'font-bold text-amber-700 dark:text-amber-300' : 'text-[var(--ink-0)]'}>
                        {row.turmasTabela} / {row.turmasPlano73}
                      </span>
                    </td>
                    <td className="text-right tabular-nums font-medium">{porTurmaCalc}</td>
                    <td className="text-right tabular-nums font-bold text-[var(--brand)]">
                      {comFolga}
                    </td>
                    <td className="text-[11px] text-[var(--ink-2)]">
                      {hasDiv && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 mr-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          Divergência
                        </span>
                      )}
                      {row.nota || (overrideVal !== undefined ? 'Ajuste manual' : '—')}
                      {overrideVal !== undefined && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextOv = { ...overrides };
                            delete nextOv[row.codigo];
                            onUpdateParams({ overridesPrevisao: nextOv });
                          }}
                          className="ml-2 underline text-[var(--brand)] cursor-pointer"
                        >
                          restaurar
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 border-t border-[var(--hairline)] bg-[var(--paper-0)] text-[11px] text-[var(--ink-2)] flex flex-wrap items-center justify-between gap-2">
          <span>
            Fora da tabela (presentes nas 73 sugestões): OTP I (3t), OTP II (3t), SAE I–III (13t · sem folga), Oficinas I–II (2t · sem folga), SSN00143 (2 blocos 2h) e 11 optativas (estimativa fraca).
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-1)]">
            <ArrowRight className="w-3 h-3" />
            Decisão final de turmas pertence à comissão.
          </span>
        </div>
      </div>
    </div>
  );
};
