import React, { useMemo, useState } from 'react';
import { resolveAppAsset } from '../utils/assets';
import {
  CheckSquare,
  Copy,
  ExternalLink,
  Printer,
  Square,
  Workflow,
} from 'lucide-react';
import {
  CrossAlert,
  ModuloHubId,
  RouteMode,
  UnifiedOperationsState,
} from '../domain/types';
import { computeChecklistDashboardStats } from '../domain/integration';
import { computeOverviewBarSeries } from '../utils/designAndPrint';

interface OverviewDashboardViewProps {
  state: UnifiedOperationsState;
  alerts: CrossAlert[];
  onNavigateModule: (mod: ModuloHubId) => void;
  onToggleChecklist: (id: string) => void;
  onToggleAutomation: (id: string) => void;
  onSwitchRouteMode: (mode: RouteMode) => void;
  onCopyShareLink: (mode: RouteMode, label: string) => void;
  onPrintSummary: () => void;
}

export const OverviewDashboardView: React.FC<OverviewDashboardViewProps> = ({
  state,
  alerts,
  onNavigateModule,
  onToggleChecklist,
  onToggleAutomation,
  onSwitchRouteMode,
  onCopyShareLink,
  onPrintSummary,
}) => {
  const [chartHorizon, setChartHorizon] = useState<'semestral' | 'anual'>('semestral');

  const checklistStats = useMemo(
    () => computeChecklistDashboardStats(state.checklists, state.manuaisVivos),
    [state.checklists, state.manuaisVivos]
  );

  const docentesAtivos = state.docentes.filter((d) => d.ativo).length;
  const seiAbertos = state.sei.filter((s) => s.situacao !== 'Concluído').length;
  const ementasSemestre = state.ementas.filter((e) => e.semestre === state.semestreAtivo);
  const ementasOk = ementasSemestre.filter((e) => e.enviou === 'Sim' && e.modelo === 'Sim').length;

  const barData = useMemo(
    () => computeOverviewBarSeries(state, chartHorizon),
    [state, chartHorizon]
  );

  const maxBar = Math.max(...barData.map((d) => Math.max(d.planejado, d.executado)), 1);

  // Donut distribution data
  const totalCheck = Math.max(1, checklistStats.total);
  const pctDone = Math.round((checklistStats.concluidos / totalCheck) * 100);
  const seiConcluidos = state.sei.filter((s) => s.situacao === 'Concluído').length;

  const urgentTasks = useMemo(() => {
    return [...state.checklists]
      .sort((a, b) => {
        if (a.concluido !== b.concluido) return a.concluido ? 1 : -1;
        const prioScore = { critica: 0, alta: 1, media: 2 };
        return prioScore[a.prioridade] - prioScore[b.prioridade];
      })
      .slice(0, 6);
  }, [state.checklists]);

  return (
    <div id="ssn-overview-print" className="space-y-6">
      {/* Institutional Tab Header with Official SSN/ESS/UFF Crest */}
      <div className="ssn-tab-head">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="ssn-brand-crest-frame w-14 h-14 shadow-xs">
            <img
              src={resolveAppAsset('ssn_crest_seal')}
              alt="Selo institucional do Departamento de Serviço Social de Niterói — ESS/UFF"
              className="w-full h-full object-contain"
              width={56}
              height={56}
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0">
            <div className="ssn-eyebrow text-[var(--brand)]">
              Universidade Federal Fluminense · ESS · SSN
            </div>
            <h2 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-[var(--ink-0)] leading-tight">
              Painel Executivo · <span className="font-mono-code text-lg sm:text-xl">{state.semestreAtivo}</span>
            </h2>
            <p className="text-xs text-[var(--ink-3)] mt-0.5">
              Operações acadêmicas, processos e conformidade integrados em tempo real.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onPrintSummary}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-lg border border-[var(--line-2)] bg-[var(--paper-1)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Resumo</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('planejamento')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-lg bg-[var(--brand-2)] text-white hover:bg-[var(--brand)] cursor-pointer whitespace-nowrap"
          >
            <span>Abrir Grade Horária</span>
          </button>
        </div>
      </div>

      {/* KPI Strip — Uniform Height Flat Cards */}
      <div className="ssn-kpi-grid">
        <button
          type="button"
          onClick={() => onNavigateModule('planejamento')}
          className="ssn-kpi-card text-left cursor-pointer"
        >
          <div className="ssn-eyebrow">
            Corpo Docente Ativo · {state.semestreAtivo}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-serif-editorial text-2xl font-semibold text-[var(--ink-0)] tabular-nums">
              {docentesAtivos}
            </span>
            <span className="font-mono-code text-[11px] font-semibold text-[var(--brand)] tabular-nums truncate">
              {state.alocacoesGrade.length} turmas
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('sei-scdp')}
          className="ssn-kpi-card text-left cursor-pointer"
        >
          <div className="ssn-eyebrow">
            Processos SEI & SCDP
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-serif-editorial text-2xl font-semibold text-[var(--ink-0)] tabular-nums">
              {seiAbertos}
            </span>
            <span className="font-mono-code text-[11px] font-semibold text-[var(--gold-ink)] tabular-nums truncate">
              {seiConcluidos} concluídos
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('workspace')}
          className="ssn-kpi-card text-left cursor-pointer"
        >
          <div className="ssn-eyebrow">
            Manuais Vivos & Checklists
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-serif-editorial text-2xl font-semibold text-[var(--ink-0)] tabular-nums">
              {checklistStats.percentualGeral}%
            </span>
            <span className="font-mono-code text-[11px] text-[var(--ink-2)] tabular-nums truncate">
              {checklistStats.concluidos}/{checklistStats.total} itens
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('colegiado')}
          className="ssn-kpi-card text-left cursor-pointer"
        >
          <div className="ssn-eyebrow">
            Ementas Conformes · {state.semestreAtivo}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-serif-editorial text-2xl font-semibold text-[var(--ink-0)] tabular-nums">
              {ementasOk}/{ementasSemestre.length}
            </span>
            <span className="font-mono-code text-[11px] text-[var(--ink-2)] tabular-nums truncate">
              {alerts.length} alertas
            </span>
          </div>
        </button>
      </div>

      {/* Separated Public Form & Manager-Only Dashboard Quick Access Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#3F7A2E] dark:text-[var(--accent-text)]">
              Link Separado · Envio Docente
            </div>
            <div className="text-sm font-semibold text-[var(--ink-0)]">
              Formulário Semestral de Planejamento & Produção
            </div>
            <div className="text-xs text-[var(--ink-2)] mt-0.5">
              Rota isolada para docentes preencherem disciplinas, pesquisa e optativas.
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onCopyShareLink('form', 'Link do Formulário Docente')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar Link</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchRouteMode('form')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Formulário</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
              Link Exclusivo para Gestores · Acesso Restrito
            </div>
            <div className="text-sm font-semibold text-[var(--ink-0)]">
              Dashboards Consolidados do Manual / Checklist
            </div>
            <div className="text-xs text-[var(--ink-2)] mt-0.5">
              Visão executiva de conformidade por setor, prazos críticos e manuais vivos.
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onCopyShareLink('gestao-manual', 'Link Exclusivo de Gestores')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar Link</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchRouteMode('gestao-manual')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Painel Gestor</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick Module Strip: GEDOC, Patrimônio & Concursos */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigateModule('gedoc')}
          className="text-left rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5 hover:border-[var(--brand)]/50 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-[#3F7A2E] dark:text-[var(--accent-text)]">
            Gerador de Documentos
          </div>
          <div className="mt-0.5 text-sm font-semibold text-[var(--ink-0)]">
            18 Modelos & Auditoria IN 26
          </div>
          <div className="text-xs text-[var(--ink-2)] tabular-nums">
            {(state.gedocDocumentos || []).length} documento(s) salvo(s)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('patrimonio')}
          className="text-left rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5 hover:border-[var(--brand)]/50 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-[#3F7A2E] dark:text-[var(--accent-text)]">
            Patrimônio & Compras
          </div>
          <div className="mt-0.5 text-sm font-semibold text-[var(--ink-0)]">
            Inventário & Pedidos Anuais
          </div>
          <div className="text-xs text-[var(--ink-2)] tabular-nums">
            {(state.patrimonioBens || []).length} bens · {(state.patrimonioCompras || []).length} compras
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('concursos')}
          className="text-left rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5 hover:border-[var(--brand)]/50 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
            Concursos & Seleções Docentes
          </div>
          <div className="mt-0.5 text-sm font-semibold text-[var(--ink-0)]">
            8 Fases · Barema & Classificação
          </div>
          <div className="text-xs text-[var(--ink-2)] tabular-nums">
            {(state.concursosCertames || []).length} certame(s) ativo(s)
          </div>
        </button>
      </div>

      {/* Main Split Grid: Charts & Workflow Automations (Left) + Real-Time Tasks & Schedule (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          {/* Visual Analytics Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* Grouped Bar Chart (Planejado vs Executado) */}
            <div className="md:col-span-8 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Andamento Real por Frente · {state.semestreAtivo}
                  </h3>
                  <div className="text-xs text-[var(--ink-2)]">
                    Total previsto (verde) · Concluído ou encaminhado (dourado)
                  </div>
                </div>
                <div className="flex items-center gap-1 p-1 rounded-[var(--radius-control)] bg-[var(--paper-0)] border border-[var(--hairline)]">
                  <button
                    type="button"
                    onClick={() => setChartHorizon('semestral')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] cursor-pointer transition-colors ${
                      chartHorizon === 'semestral'
                        ? 'bg-[var(--paper-1)] text-[var(--ink-0)] shadow-xs'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                    }`}
                  >
                    Por frente
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartHorizon('anual')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] cursor-pointer transition-colors ${
                      chartHorizon === 'anual'
                        ? 'bg-[var(--paper-1)] text-[var(--ink-0)] shadow-xs'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                    }`}
                  >
                    Por semestre
                  </button>
                </div>
              </div>

              <div className="relative grid grid-cols-6 gap-3 items-end h-48 pt-6 border-b border-[var(--hairline)] pb-2">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--hairline)] opacity-70"
                />
                {barData.map((item) => {
                  const hPlan = Math.round((item.planejado / maxBar) * 116);
                  const hExec = Math.round((item.executado / maxBar) * 116);
                  return (
                    <div
                      key={item.label}
                      title={item.detalhe}
                      className="relative z-10 flex flex-col items-center gap-1.5"
                    >
                      <div className="flex items-end gap-1.5 h-36">
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="text-[10px] font-medium text-[var(--ink-2)] tabular-nums">
                            {item.planejado}
                          </span>
                          <div
                            className="w-3.5 rounded-t bg-[var(--accent)] transition-all"
                            style={{ height: `${hPlan}px` }}
                            title={`Previsto: ${item.planejado} (${item.detalhe})`}
                          />
                        </div>
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="text-[10px] font-medium text-[var(--gold-ink)] dark:text-[var(--gold-ink)] tabular-nums">
                            {item.executado}
                          </span>
                          <div
                            className="w-3.5 rounded-t bg-[var(--gold)] transition-all"
                            style={{ height: `${hExec}px` }}
                            title={`Concluído: ${item.executado} (${item.detalhe})`}
                          />
                        </div>
                      </div>
                      <span className="text-[11px] text-[var(--ink-2)] tabular-nums truncate max-w-full">
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 text-xs text-[var(--ink-2)]">
                <span className="truncate">Dados reais do estado atual</span>
                <button
                  type="button"
                  onClick={onPrintSummary}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>Imprimir Relatório A4</span>
                </button>
              </div>
            </div>

            {/* Donut Summary Card */}
            <div className="md:col-span-4 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 flex flex-col justify-between">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Adesão aos Manuais
                </h3>
                <div className="text-xs text-[var(--ink-2)]">
                  Checklists concluídos
                </div>
              </div>

              <div className="my-4 flex items-center justify-center">
                <svg viewBox="0 0 120 120" className="w-28 h-28">
                  <circle
                    cx="60"
                    cy="60"
                    r="44"
                    fill="none"
                    stroke="var(--paper-2)"
                    strokeWidth="14"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="44"
                    fill="none"
                    stroke="#3F7A2E"
                    strokeWidth="14"
                    strokeDasharray={`${(pctDone / 100) * 276.46} 276.46`}
                    strokeLinecap="round"
                    transform="rotate(-90 60 60)"
                  />
                  <text
                    x="60"
                    y="64"
                    textAnchor="middle"
                    className="fill-[var(--ink-0)] font-semibold text-lg tabular-nums"
                  >
                    {pctDone}%
                  </text>
                </svg>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ink-2)]">Concluídos</span>
                  <span className="font-semibold text-[var(--ink-0)] tabular-nums">
                    {checklistStats.concluidos}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ink-2)]">Críticos Pendentes</span>
                  <span className="font-semibold text-[#B45309] dark:text-[var(--gold-ink)] tabular-nums">
                    {checklistStats.criticosPendentes}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Workflow Automation Rules */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Workflow className="w-4 h-4 text-[#3F7A2E] dark:text-[var(--accent-text)]" />
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Automações de Fluxos de Trabalho
                </h3>
              </div>
              <span className="text-xs text-[var(--ink-2)] tabular-nums">
                {state.automacoes.filter((a) => a.ativa).length} de {state.automacoes.length} ativas
              </span>
            </div>

            <div className="divide-y divide-[var(--hairline)]">
              {state.automacoes.map((rule) => (
                <div
                  key={rule.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--ink-0)]">
                      {rule.nome}
                    </div>
                    <div className="text-xs text-[var(--ink-2)] mt-0.5">
                      Gatilho: {rule.gatilho} · Ação: {rule.acaoAutomatica}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs text-[var(--ink-2)] tabular-nums">
                      {rule.execucoes} execuções
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleAutomation(rule.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                        rule.ativa
                          ? 'bg-[var(--brand)] text-white border-[var(--brand)]'
                          : 'bg-[var(--paper-0)] text-[var(--ink-2)] border-[var(--hairline)]'
                      }`}
                    >
                      {rule.ativa ? 'Ativa' : 'Pausada'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cross-Project Alerts Table */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                Alertas Integrados entre Projetos
              </h3>
              <span className="text-xs text-[var(--ink-2)] tabular-nums">
                {alerts.length} ocorrências ativas
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                    <th className="py-2 pr-3 font-semibold">Origem</th>
                    <th className="py-2 pr-3 font-semibold">Ocorrência</th>
                    <th className="py-2 pr-3 font-semibold">Detalhe</th>
                    <th className="py-2 text-right font-semibold">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {alerts.slice(0, 6).map((al) => (
                    <tr key={al.id} className="hover:bg-[var(--paper-0)]">
                      <td className="py-2.5 pr-3 whitespace-nowrap font-semibold text-[var(--ink-1)]">
                        {al.categoria}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-[var(--ink-0)]">
                        {al.titulo}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--ink-2)]">
                        {al.detalhe}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onNavigateModule(al.modulo)}
                          className="text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] hover:underline cursor-pointer"
                        >
                          Tratar →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right-Hand Column: Real-Time Tasks & Activity */}
        <div className="xl:col-span-4 space-y-6">
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                Tarefas em Tempo Real
              </h3>
              <button
                type="button"
                onClick={() => onNavigateModule('workspace')}
                className="text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                Ver todas
              </button>
            </div>

            <div className="space-y-2.5">
              {urgentTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onToggleChecklist(task.id)}
                  className="w-full text-left rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 hover:border-[var(--brand)]/50 transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  {task.concluido ? (
                    <CheckSquare className="w-4 h-4 text-[#3F7A2E] dark:text-[var(--accent-text)] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-[var(--ink-2)] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs font-semibold leading-snug ${
                        task.concluido
                          ? 'line-through text-[var(--ink-2)]'
                          : 'text-[var(--ink-0)]'
                      }`}
                    >
                      {task.titulo}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--ink-2)] tabular-nums">
                      <span>{task.setor}</span>
                      <span aria-hidden="true">·</span>
                      <span>Prazo {task.prazo}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5">
            <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)] mb-3">
              Registro de Eventos Automáticos
            </h3>
            <div className="space-y-3">
              {state.atividadesRecentes.slice(0, 5).map((act) => (
                <div
                  key={act.id}
                  className="border-b border-[var(--hairline)] last:border-b-0 pb-2.5 last:pb-0"
                >
                  <div className="text-xs font-semibold text-[var(--ink-0)]">
                    {act.regra}
                  </div>
                  <div className="text-xs text-[var(--ink-2)] mt-0.5">
                    {act.detalhe}
                  </div>
                  <div className="text-[11px] text-[var(--ink-2)] mt-1 tabular-nums">
                    {act.ator} · {new Date(act.timestamp).toLocaleDateString('pt-BR')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
