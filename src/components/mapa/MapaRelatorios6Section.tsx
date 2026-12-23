import React, { useMemo, useState } from 'react';
import { BarChart3, Printer } from 'lucide-react';
import { UnifiedOperationsState } from '../../domain/types';
import {
  computeMapaRelatorioAlocacao,
  computeMapaRelatorioAta,
  computeMapaRelatorioCobertura,
  computeMapaRelatorioComparacao,
  computeMapaRelatorioDossie,
  computeMapaRelatorioOrientacao,
} from '../../domain/integration';

export type MapaRelatorioId =
  | 'alocacao'
  | 'cobertura'
  | 'orientacao'
  | 'dossie'
  | 'comparacao'
  | 'ata';

interface MapaRelatorios6SectionProps {
  state: UnifiedOperationsState;
  semestre: string;
  compareSemestre: string;
  onCompareSemestreChange: (sem: string) => void;
  availableSemestres: string[];
  docenteFilter: string;
  searchQuery: string;
  onPrintRelatorio: (
    mode: MapaRelatorioId | 'all',
    orientacaoScope?: 'todos' | 'com_vagas' | 'sem_vagas',
    dossieScope?: 'todos' | 'pesquisa' | 'extensao'
  ) => void;
}

export const MapaRelatorios6Section: React.FC<MapaRelatorios6SectionProps> = ({
  state,
  semestre,
  compareSemestre,
  onCompareSemestreChange,
  availableSemestres,
  docenteFilter,
  searchQuery,
  onPrintRelatorio,
}) => {
  const [activeReport, setActiveReport] = useState<MapaRelatorioId>('alocacao');
  const [coberturaFilter, setCoberturaFilter] = useState<'todas' | 'sem' | 'multiplo' | 'simples'>('todas');
  const [orientacaoFilter, setOrientacaoFilter] = useState<'todos' | 'com_vagas' | 'sem_vagas'>('todos');
  const [dossieFilter, setDossieFilter] = useState<'todos' | 'pesquisa' | 'extensao'>('todos');

  const alocacao = useMemo(
    () => computeMapaRelatorioAlocacao(state, semestre, docenteFilter, searchQuery),
    [state, semestre, docenteFilter, searchQuery]
  );
  const cobertura = useMemo(
    () => computeMapaRelatorioCobertura(state, semestre, docenteFilter, searchQuery, coberturaFilter),
    [state, semestre, docenteFilter, searchQuery, coberturaFilter]
  );
  const orientacao = useMemo(
    () => computeMapaRelatorioOrientacao(state, semestre, docenteFilter, searchQuery),
    [state, semestre, docenteFilter, searchQuery]
  );
  const dossie = useMemo(
    () => computeMapaRelatorioDossie(state, semestre, docenteFilter, searchQuery),
    [state, semestre, docenteFilter, searchQuery]
  );
  const comparacao = useMemo(
    () => computeMapaRelatorioComparacao(state, semestre, compareSemestre),
    [state, semestre, compareSemestre]
  );
  const ata = useMemo(
    () => computeMapaRelatorioAta(state, semestre, docenteFilter, searchQuery),
    [state, semestre, docenteFilter, searchQuery]
  );

  const reportTabs: Array<{ id: MapaRelatorioId; label: string }> = [
    { id: 'alocacao', label: '1. Alocação de Disciplinas' },
    { id: 'cobertura', label: '2. Cobertura da Grade' },
    { id: 'orientacao', label: '3. Orientação & Temas' },
    { id: 'dossie', label: '4. Dossiê Pesquisa & Extensão' },
    { id: 'comparacao', label: '5. Comparação Semestral' },
    { id: 'ata', label: '6. Ata / Resumo Executivo' },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-[var(--brand-2)] text-white p-4 sm:px-5 border-b-2 border-[var(--gold)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif-editorial text-lg font-semibold flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#D4A017]" />
            <span>Relatórios & Análises Executivas · {semestre}</span>
          </h3>
          <p className="text-xs text-[#DCE9DC] mt-0.5">
            Painéis analíticos consolidados para deliberação departamental, sem exposição de dados pessoais sensíveis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onPrintRelatorio(
                activeReport,
                activeReport === 'orientacao' ? orientacaoFilter : undefined,
                activeReport === 'dossie' ? dossieFilter : undefined
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir este relatório</span>
          </button>
          <button
            type="button"
            onClick={() => onPrintRelatorio('all')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gold)] hover:opacity-90 text-[#111D13] px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir todos</span>
          </button>
        </div>
      </div>

      {/* Subtabs for the 6 Reports */}
      <div
        role="tablist"
        aria-label="Relatórios Analíticos do Mapa"
        className="flex flex-wrap gap-1.5 p-1.5 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)]"
      >
        {reportTabs.map((rt) => (
          <button
            key={rt.id}
            type="button"
            role="tab"
            aria-selected={activeReport === rt.id}
            onClick={() => setActiveReport(rt.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeReport === rt.id
                ? 'bg-[var(--brand)] text-white'
                : 'text-[var(--ink-2)] hover:text-[var(--ink-0)] hover:bg-[var(--paper-0)]'
            }`}
          >
            {rt.label}
          </button>
        ))}
      </div>

      {/* Report 1: Alocação de Disciplinas */}
      {activeReport === 'alocacao' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MetricBox label="Escolhas registradas" value={alocacao.totalEscolhas} />
            <MetricBox label="Códigos distintos" value={alocacao.codigosDistintos} />
            <MetricBox label="Com concorrência (2+)" value={alocacao.concorrentes} tone="gold" />
            <MetricBox label="Dispensas (Chefia/Lic.)" value={alocacao.dispensas} />
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[700px]">
              <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                <tr>
                  <th className="py-2.5 px-4">Código</th>
                  <th className="py-2.5 px-4">Disciplina</th>
                  <th className="py-2.5 px-4">Turno</th>
                  <th className="py-2.5 px-4">Docentes Interessados</th>
                  <th className="py-2.5 px-4 text-center">Qtd</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {alocacao.grupos.map((g, i) => (
                  <tr key={`${g.codigo}-${g.turno}-${i}`} className="hover:bg-[var(--paper-0)]/60">
                    <td className="py-2 px-4 font-mono-code font-semibold text-[var(--accent-text)]">
                      {g.codigo}
                    </td>
                    <td className="py-2 px-4 font-medium">{g.disciplina}</td>
                    <td className="py-2 px-4">{g.turno}</td>
                    <td className="py-2 px-4">{g.docentes.join(', ')}</td>
                    <td className="py-2 px-4 text-center">
                      <span
                        className={`rounded px-2 py-0.5 font-semibold ${
                          g.codigo !== 'DISPENSADO' && g.docentes.length > 1
                            ? 'bg-[var(--gold-soft)] text-[#111D13]'
                            : 'bg-[var(--paper-0)] text-[var(--ink-1)]'
                        }`}
                      >
                        {g.docentes.length}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {alocacao.impactos.length > 0 && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4">
              <div className="text-xs font-semibold text-[var(--ink-0)] mb-2">
                Impactos de Gestão & Licenças sobre a Oferta ({alocacao.impactos.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                    <tr>
                      <th className="py-1.5 px-2">Docente</th>
                      <th className="py-1.5 px-2">Cargo</th>
                      <th className="py-1.5 px-2">Licença</th>
                      <th className="py-1.5 px-2">Observação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {alocacao.impactos.map((imp) => (
                      <tr key={imp.docente}>
                        <td className="py-1.5 px-2 font-semibold">{imp.docente}</td>
                        <td className="py-1.5 px-2">{imp.cargo}</td>
                        <td className="py-1.5 px-2">{imp.licenca || '—'}</td>
                        <td className="py-1.5 px-2 text-[var(--ink-2)]">{imp.observacao}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Report 2: Cobertura da Grade Obrigatória */}
      {activeReport === 'cobertura' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MetricBox label="Obrigatórias no catálogo" value={cobertura.totalObr} />
            <MetricBox label="Cobertas (%)" value={`${cobertura.cobertas} (${cobertura.pctCob}%)`} tone="green" />
            <MetricBox label="Sem indicação" value={cobertura.semInd} tone="danger" />
            <MetricBox label="Concorrência (2+)" value={cobertura.multiplas} tone="gold" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['todas', 'Todas'],
                ['sem', 'Sem indicação'],
                ['multiplo', 'Concorrência (2+)'],
                ['simples', '1 docente'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setCoberturaFilter(k)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  coberturaFilter === k
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-2)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[700px]">
              <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                <tr>
                  <th className="py-2.5 px-4">Código</th>
                  <th className="py-2.5 px-4">Disciplina Obrigatória / Estágio</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Docentes & Turnos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {cobertura.itens.map((it) => (
                  <tr key={it.codigo} className="hover:bg-[var(--paper-0)]/60">
                    <td className="py-2 px-4 font-mono-code font-semibold">{it.codigo}</td>
                    <td className="py-2 px-4 font-medium">{it.nome}</td>
                    <td className="py-2 px-4">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                          it.statusKey === 'sem'
                            ? 'bg-red-100 text-red-800'
                            : it.statusKey === 'multiplo'
                            ? 'bg-[var(--gold-soft)] text-[#111D13]'
                            : 'bg-[var(--brand-soft)] text-[var(--accent-text)]'
                        }`}
                      >
                        {it.statusLbl}
                      </span>
                    </td>
                    <td className="py-2 px-4">
                      {it.docentes.length > 0
                        ? `${it.docentes.join(', ')} (${it.turnos.join('/') || '—'})`
                        : 'Aguardando definição / substituto'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report 3: Orientação & Temas */}
      {activeReport === 'orientacao' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MetricBox label="Docentes com vaga" value={orientacao.comV.length} tone="green" />
            <MetricBox label="Novas vagas somadas" value={orientacao.vagasTot} />
            <MetricBox label="Orientandos atuais (Grad/Pós)" value={`${orientacao.gradTot} / ${orientacao.posTot}`} />
            <MetricBox label="Indisponíveis" value={orientacao.indisp.length} />
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['todos', `Todos (${orientacao.rows.length})`],
                  ['com_vagas', `Apenas com vagas (${orientacao.comV.length})`],
                  ['sem_vagas', `Apenas sem vagas + justificativas (${orientacao.indisp.length})`],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setOrientacaoFilter(k)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                    orientacaoFilter === k
                      ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-2)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onPrintRelatorio('orientacao', 'com_vagas')}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand)] bg-[var(--brand-soft)] hover:bg-[#DCE9DC] text-[var(--accent-text)] px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3 h-3" />
                <span>3a. Imprimir Disponíveis para Orientação</span>
              </button>
              <button
                type="button"
                onClick={() => onPrintRelatorio('orientacao', 'sem_vagas')}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--gold)] bg-[var(--gold-soft)] hover:bg-[#F4E4AD] text-[#111D13] px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3 h-3" />
                <span>3b. Imprimir Indisponíveis &amp; Justificativas</span>
              </button>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 ${
              orientacaoFilter === 'todos' ? 'lg:grid-cols-2' : ''
            } gap-4`}
          >
            {orientacaoFilter !== 'sem_vagas' && (
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
                <div className="px-4 py-2.5 bg-[var(--brand-soft)] text-[var(--accent-text)] text-xs font-semibold">
                  Docentes com Vagas para Orientação ({orientacao.comV.length})
                </div>
                <table className="w-full border-collapse text-left text-xs tabular-nums">
                  <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                    <tr>
                      <th className="py-2 px-3">Docente</th>
                      <th className="py-2 px-3">Vagas</th>
                      <th className="py-2 px-3">Atuais</th>
                      <th className="py-2 px-3">Temas (1 linha por docente)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {orientacao.temasPorDocente.map((item) => {
                      const rawRow = orientacao.comV.find((x) => x.docente === item.docente);
                      return (
                        <tr key={item.docente}>
                          <td className="py-2 px-3 font-semibold">{item.docente}</td>
                          <td className="py-2 px-3 font-bold text-[var(--accent-text)]">{item.vagas}</td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {rawRow ? `${rawRow.orientandosGraduacao}G · ${rawRow.orientandosPos}P` : '—'}
                          </td>
                          <td className="py-2 px-3 text-[var(--ink-1)]">{item.temasLine}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {orientacaoFilter !== 'com_vagas' && (
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
                <div className="px-4 py-2.5 bg-[var(--gold-soft)] text-[#111D13] text-xs font-semibold">
                  Sem Vagas &amp; Justificativas ({orientacao.indisp.length})
                </div>
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                    <tr>
                      <th className="py-2 px-3">Docente</th>
                      <th className="py-2 px-3">Atuais</th>
                      <th className="py-2 px-3">Justificativa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {orientacao.indisp.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 px-3 font-semibold">{r.docente}</td>
                        <td className="py-2 px-3 tabular-nums whitespace-nowrap">
                          {r.orientandosGraduacao}G · {r.orientandosPos}P
                        </td>
                        <td className="py-2 px-3 text-[var(--ink-2)]">
                          {r.justificativa || 'Sem novas vagas no período'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {orientacaoFilter !== 'sem_vagas' && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4">
              <div className="text-xs font-semibold text-[var(--ink-0)] mb-2">
                Temas de Pesquisa Disponíveis para Orientação — Consolidado por Docente ({orientacao.temasPorDocente.length})
              </div>
              <div className="space-y-1.5 text-xs">
                {orientacao.temasPorDocente.map((item) => (
                  <div
                    key={`tpd-${item.docente}`}
                    className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 flex flex-wrap items-baseline gap-x-2"
                  >
                    <strong className="text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                      {item.docente} ({item.vagas} vaga{Number(item.vagas) === 1 ? '' : 's'}):
                    </strong>
                    <span className="text-[var(--ink-1)]">{item.temasLine}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Report 4: Dossiê Pesquisa & Extensão */}
      {activeReport === 'dossie' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MetricBox label="Núcleos / Pesquisa (únicos)" value={dossie.pesquisas.length} tone="green" />
            <MetricBox label="Pesquisadores envolvidos" value={dossie.pesqDocsCount} />
            <MetricBox label="Ações de Extensão (únicas)" value={dossie.extensoes.length} />
            <MetricBox label="Grupos visuais consolidados" value={dossie.gruposVisuaisAtivos} tone="gold" />
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['todos', `4. Pesquisa & Extensão (${dossie.pesquisas.length + dossie.extensoes.length})`],
                  ['pesquisa', `4a. Dossiê de Pesquisa (${dossie.pesquisas.length})`],
                  ['extensao', `4b. Dossiê de Extensão (${dossie.extensoes.length})`],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setDossieFilter(k)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                    dossieFilter === k
                      ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-2)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onPrintRelatorio('dossie', undefined, 'pesquisa')}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand)] bg-[var(--brand-soft)] hover:bg-[#DCE9DC] text-[var(--accent-text)] px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3 h-3" />
                <span>4a. Imprimir Dossiê de Pesquisa</span>
              </button>
              <button
                type="button"
                onClick={() => onPrintRelatorio('dossie', undefined, 'extensao')}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--gold)] bg-[var(--gold-soft)] hover:bg-[#F4E4AD] text-[#111D13] px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3 h-3" />
                <span>4b. Imprimir Dossiê de Extensão</span>
              </button>
            </div>
          </div>

          {dossieFilter !== 'extensao' && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-x-auto">
              <div className="px-4 py-2.5 bg-[var(--brand-2)] text-white text-xs font-semibold">
                4a. Pesquisa — Grupo / Núcleo (1º) acima de Projeto Isolado (2º) · Ordem Alfabética (A–Z)
              </div>
              <table className="w-full border-collapse text-left text-xs min-w-[820px]">
                <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                  <tr>
                    <th className="py-2 px-3">Modalidade</th>
                    <th className="py-2 px-3">Núcleo / Grupo ou Projeto</th>
                    <th className="py-2 px-3">Pesquisadoras/es SSN (A–Z)</th>
                    <th className="py-2 px-3">Linhas de Pesquisa</th>
                    <th className="py-2 px-3">Bolsistas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {dossie.pesquisas.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 px-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                            p.modalidade === 'Projeto Isolado'
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-[var(--brand-soft)] text-[var(--accent-text)]'
                          }`}
                        >
                          {p.modalidade || 'Grupo / Núcleo'}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-semibold">{p.nucleoGrupo}</td>
                      <td className="py-2 px-3">{p.pesquisadores.join(', ')}</td>
                      <td className="py-2 px-3">{p.linhasPesquisa}</td>
                      <td className="py-2 px-3">
                        {p.possuiBolsistas === 'Sim' ? p.tipoBolsa || 'Sim' : 'Não'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {dossieFilter !== 'pesquisa' && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-x-auto">
              <div className="px-4 py-2.5 bg-[var(--brand)] text-white text-xs font-semibold">
                4b. Extensão — Docentes em Ordem Alfabética (A–Z) · Programa → Projeto → Curso
              </div>
              <table className="w-full border-collapse text-left text-xs min-w-[760px]">
                <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                  <tr>
                    <th className="py-2 px-3">Coordenação SSN (A–Z)</th>
                    <th className="py-2 px-3">Tipo</th>
                    <th className="py-2 px-3">Título da Ação</th>
                    <th className="py-2 px-3">Período / Bolsa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {dossie.extensoes.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2 px-3 font-semibold">{e.coordenacao.join(', ')}</td>
                      <td className="py-2 px-3 font-semibold text-[var(--accent-text)]">{e.tipo}</td>
                      <td className="py-2 px-3 font-semibold">{e.tituloAcao}</td>
                      <td className="py-2 px-3">
                        {e.periodoAcao} · {e.possuiBolsistas === 'Sim' ? e.tipoBolsa || 'Com bolsa' : 'Sem bolsa'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Report 5: Comparação entre Semestres */}
      {activeReport === 'comparacao' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-semibold text-[var(--ink-0)]">
              Comparando semestre atual <strong>{semestre}</strong> contra:
            </div>
            <select
              aria-label="Selecionar semestre para comparação"
              value={compareSemestre}
              onChange={(e) => onCompareSemestreChange(e.target.value)}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-semibold"
            >
              <option value="">— Selecione outro semestre —</option>
              {availableSemestres
                .filter((s) => s !== semestre)
                .map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
            </select>
          </div>

          {!comparacao.temComp ? (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-8 text-center text-xs text-[var(--ink-2)]">
              Selecione um semestre anterior diferente de {semestre} para calcular os deltas automáticos.
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                  <tr>
                    <th className="py-2.5 px-4">Indicador Departamental</th>
                    <th className="py-2.5 px-4 text-right">{comparacao.semAnterior}</th>
                    <th className="py-2.5 px-4 text-right">{comparacao.semAtual}</th>
                    <th className="py-2.5 px-4 text-right">Delta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {comparacao.linhasInd.map((l) => (
                    <tr key={l.indicador}>
                      <td className="py-2 px-4 font-medium">{l.indicador}</td>
                      <td className="py-2 px-4 text-right">{l.ant}</td>
                      <td className="py-2 px-4 text-right font-semibold">{l.atual}</td>
                      <td className="py-2 px-4 text-right">
                        <span
                          className={`rounded px-2 py-0.5 font-semibold ${
                            l.cls === 'ok'
                              ? 'bg-[var(--brand-soft)] text-[var(--accent-text)]'
                              : l.cls === 'warn'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-[var(--paper-0)] text-[var(--ink-2)]'
                          }`}
                        >
                          {l.deltaTxt}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Report 6: Ata / Resumo Executivo */}
      {activeReport === 'ata' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 text-xs leading-relaxed">
            <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
              Resumo Executivo para Ata de Plenária Departamental · {semestre}
            </h4>
            <p className="text-[var(--ink-1)]">
              Adesão ao Mapa de Produção Docente de <strong>{ata.metricas.percentualAdesao}%</strong>{' '}
              ({ata.metricas.entregasTotais} entregas contabilizadas sobre {ata.metricas.efetivosAtivos} docentes efetivos ativos, sendo {ata.metricas.formEnvios} via formulário e {ata.metricas.validadosManuais} validações manuais). Registram-se{' '}
              <strong>{ata.metricas.disciplinasTotal}</strong> escolhas de disciplinas ({ata.metricas.codigosDistintos} códigos distintos e {ata.metricas.dispensasCount} dispensas),{' '}
              <strong>{ata.metricas.optativasInteressados}</strong> interessados em optativas,{' '}
              <strong>{ata.metricas.vagasOrientacaoSomadas}</strong> novas vagas de orientação,{' '}
              <strong>{ata.metricas.pesquisaUnicos}</strong> núcleos/projetos de pesquisa e{' '}
              <strong>{ata.metricas.extensaoUnicos}</strong> ações de extensão. Alertas pendentes de conferência: <strong>{ata.alertasAbertos}</strong>.
            </p>
            <div>
              <div className="font-semibold text-[var(--ink-0)] mb-1">
                Sugestões encaminhadas pelo corpo docente ({ata.sugestoes.length}):
              </div>
              <ul className="list-disc pl-5 space-y-1 text-[var(--ink-1)]">
                {ata.sugestoes.map((s) => (
                  <li key={s.id}>
                    <strong>{s.docente}:</strong> {s.sugestao}
                  </li>
                ))}
                {ata.sugestoes.length === 0 && (
                  <li>Nenhuma sugestão registrada neste semestre.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const MetricBox: React.FC<{
  label: string;
  value: string | number;
  tone?: 'default' | 'green' | 'gold' | 'danger';
}> = ({ label, value, tone = 'default' }) => {
  const color =
    tone === 'green'
      ? 'text-[var(--accent-text)]'
      : tone === 'gold'
      ? 'text-[var(--gold-ink)]'
      : tone === 'danger'
      ? 'text-red-700'
      : 'text-[var(--ink-0)]';
  return (
    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
      <div className="text-[11px] font-semibold text-[var(--ink-2)]">{label}</div>
      <div className={`mt-1 font-serif-editorial text-xl font-bold tabular-nums ${color}`}>
        {value}
      </div>
    </div>
  );
};
