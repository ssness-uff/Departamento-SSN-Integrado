import React, { useMemo, useState } from 'react';
import { AlertTriangle, Info, Plus, Sparkles } from 'lucide-react';
import {
  AlocacaoGrade,
  DiaSemana,
  SalaRegistro,
  TurnoType,
  UnifiedOperationsState,
} from '../../domain/types';
import { avaliarCapacidadeAlocacao } from '../../domain/integration';
import { chaveNormalizada, toCodCurto } from '../../domain/normalization';

interface GradeUnificadaTabProps {
  state: UnifiedOperationsState;
  semestre: string;
  alocacoesSemestre: AlocacaoGrade[];
  conflictingIds: Set<string>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  turnoView: 'Vespertino' | 'Noturno' | 'Todos';
  onTurnoViewChange: (t: 'Vespertino' | 'Noturno' | 'Todos') => void;
  onEditAlocacao: (alocacao: AlocacaoGrade) => void;
  onNewAlocacao: (preset?: { salaId?: string; dia?: DiaSemana; turno?: TurnoType; horario?: string }) => void;
}

const DIAS_GRADE: Array<{ dia: DiaSemana; label: string }> = [
  { dia: 'Seg', label: '2ª FEIRA' },
  { dia: 'Ter', label: '3ª FEIRA' },
  { dia: 'Qua', label: '4ª FEIRA' },
  { dia: 'Qui', label: '5ª FEIRA' },
  { dia: 'Sex', label: '6ª FEIRA' },
];

export const GradeUnificadaTab: React.FC<GradeUnificadaTabProps> = ({
  state,
  semestre,
  alocacoesSemestre,
  conflictingIds,
  searchQuery,
  onSearchChange,
  turnoView,
  onTurnoViewChange,
  onEditAlocacao,
  onNewAlocacao,
}) => {
  const [openAtencaoSalaId, setOpenAtencaoSalaId] = useState<string | null>(null);

  // Demanda do Mapa por codigo curto para exibir selo discreto nos cartões
  const demandaMapaPorCodigo = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const r of state.respostasFormulario.filter((x) => x.semestre === semestre)) {
      for (const d of r.disciplinasSelecionadas) {
        const cur = toCodCurto(d.codigo);
        if (!cur || cur === 'DISPENSADO') continue;
        const arr = map.get(cur) || [];
        if (!arr.includes(r.docenteNome)) arr.push(r.docenteNome);
        map.set(cur, arr);
      }
    }
    return map;
  }, [state.respostasFormulario, semestre]);

  const filteredAlocs = useMemo(() => {
    const q = chaveNormalizada(searchQuery);
    return alocacoesSemestre.filter((a) => {
      if (turnoView === 'Vespertino' && a.turno !== 'Tarde' && !/^1[46]/.test(a.horario)) {
        return false;
      }
      if (turnoView === 'Noturno' && a.turno !== 'Noite' && !/^18|^20/.test(a.horario)) {
        return false;
      }
      if (q) {
        const salaObj = state.salas.find((s) => s.id === a.salaId);
        const hay = chaveNormalizada(
          `${a.disciplinaCodigo} ${a.disciplinaNome} ${a.turma} ${a.docenteNome} ${a.salaId} ${salaObj?.codigo || ''} ${a.periodoCodigo || ''} ${a.enfase || ''}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [alocacoesSemestre, turnoView, searchQuery, state.salas]);

  // Exibe todas as salas que têm aula no filtro OU todas as salas oficiais se filtro vazio
  const salasRows = useMemo<SalaRegistro[]>(() => {
    const q = chaveNormalizada(searchQuery);
    const activeIds = new Set(filteredAlocs.map((a) => a.salaId));
    return [...state.salas]
      .filter((s) => {
        if (!q) return activeIds.size === 0 ? true : activeIds.has(s.id) || ['201', '203', '205', '207', '214', '216', '218', '303', '401', '414', 'AV'].includes(s.codigo);
        return activeIds.has(s.id) || chaveNormalizada(`${s.codigo} ${s.nome}`).includes(q);
      })
      .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
  }, [state.salas, filteredAlocs, searchQuery]);

  const defaultTurno: TurnoType = turnoView === 'Noturno' ? 'Noite' : 'Tarde';
  const defaultHorario = turnoView === 'Noturno' ? '18-22' : '14-18';

  return (
    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
      {/* Header Bar matching visual reference */}
      <div className="p-4 sm:px-5 border-b border-[var(--hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
            Grade Unificada · {semestre}
          </h3>
          <p className="text-xs text-[var(--ink-2)]">
            Cabeçalho fixo · botão azul Atenção embaixo da capacidade · tolerância de +8 cadeiras (não-bloqueante)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Selecionar turno da Grade Unificada"
            value={turnoView}
            onChange={(e) =>
              onTurnoViewChange(e.target.value as 'Vespertino' | 'Noturno' | 'Todos')
            }
            className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs font-semibold text-[var(--ink-0)]"
          >
            <option value="Vespertino">Vespertino (14h–18h)</option>
            <option value="Noturno">Noturno (18h–22h)</option>
            <option value="Todos">Todos os turnos</option>
          </select>

          <input
            type="search"
            aria-label="Filtrar disciplina, sala ou docente"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filtrar disciplina, sala ou docente..."
            className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs text-[var(--ink-0)] w-56 sm:w-64"
          />

          <button
            type="button"
            onClick={() => onNewAlocacao({ turno: defaultTurno, horario: defaultHorario })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Alocação</span>
          </button>
        </div>
      </div>

      {/* Unified Matrix Table */}
      <div className="max-h-[68vh] overflow-auto">
        <table className="w-full table-fixed border-collapse text-left text-xs tabular-nums min-w-[900px]">
          <thead className="sticky top-0 z-20">
            <tr className="bg-[var(--brand)] text-white">
              <th className="py-3 px-2.5 font-semibold uppercase tracking-wide text-[11px] w-[10%] border-r border-white/15">
                Sala / Cap.
              </th>
              {DIAS_GRADE.map((d) => (
                <th
                  key={d.dia}
                  className="py-3 px-2.5 font-semibold uppercase tracking-wide text-[11px] w-[18%] border-r border-white/15 last:border-r-0"
                >
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--hairline)]">
            {salasRows.map((sala) => {
              const capEfetiva = sala.modulacaoEspacoAvancado ?? sala.capacidade;
              const salaAlocs = filteredAlocs.filter((a) => a.salaId === sala.id);
              const temAlertaInfraOuCap =
                !sala.arCondicionado ||
                sala.datashowSemHdmi ||
                !sala.datashowSom ||
                salaAlocs.some((a) => avaliarCapacidadeAlocacao(a, state.salas).excesso > 0);
              const isOpen = openAtencaoSalaId === sala.id;

              return (
                <tr key={sala.id} className="align-top hover:bg-[var(--paper-0)]/60">
                  <td className="p-3 border-r border-[var(--hairline)] bg-[var(--paper-1)]">
                    <div className="font-bold text-sm text-[var(--ink-0)]">{sala.codigo}</div>
                    <div className="text-[11px] text-[var(--ink-2)]">{capEfetiva} lug.</div>

                    <div className="mt-1.5 relative">
                      <button
                        type="button"
                        onClick={() => setOpenAtencaoSalaId(isOpen ? null : sala.id)}
                        aria-expanded={isOpen}
                        title={
                          sala.infraResumo ||
                          sala.observacao ||
                          'Conferir capacidade (+8 tolerância) e infraestrutura'
                        }
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                          temAlertaInfraOuCap
                            ? 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-200'
                            : 'border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
                        }`}
                      >
                        <Info className="w-3 h-3" />
                        <span>Atenção</span>
                      </button>

                      {isOpen && (
                        <div className="mt-1.5 rounded-lg border border-blue-200 bg-blue-50/95 dark:bg-blue-950 dark:border-blue-800 p-2 text-[11px] text-[var(--ink-0)] w-48 z-30 relative">
                          <div className="font-semibold text-blue-800 dark:text-blue-200 mb-0.5">
                            {sala.nome} · {capEfetiva} (+8 tol. = {capEfetiva + 8})
                          </div>
                          <div className="text-[var(--ink-1)]">
                            {sala.infraResumo ||
                              `${sala.arCondicionado ? 'Com AC' : 'Sem AC'} · ${
                                sala.datashowSom ? 'Datashow/Som' : 'Sem datashow'
                              }`}
                          </div>
                          {sala.observacao && (
                            <div className="mt-1 text-[10px] text-[var(--ink-2)]">
                              {sala.observacao}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </td>

                  {DIAS_GRADE.map(({ dia }) => {
                    const items = salaAlocs
                      .filter((a) => a.dia === dia)
                      .sort((a, b) => a.horario.localeCompare(b.horario));

                    return (
                      <td
                        key={`${sala.id}-${dia}`}
                        className="p-1.5 border-r border-[var(--hairline)] last:border-r-0"
                      >
                        <div className="space-y-1.5">
                          {items.map((item) => {
                            const isEv = item.isEvento || item.periodoCodigo === 'EV';
                            const isConf = conflictingIds.has(item.id);
                            const aval = avaliarCapacidadeAlocacao(item, state.salas);
                            const demList =
                              demandaMapaPorCodigo.get(toCodCurto(item.disciplinaCodigo)) || [];

                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => onEditAlocacao(item)}
                                className={`w-full text-left rounded-lg border px-2.5 py-2 transition-colors cursor-pointer block ${
                                  isConf
                                    ? 'border-red-500 bg-red-50/80 dark:bg-red-950/40'
                                    : isEv
                                    ? 'border-[var(--gold)] bg-[var(--gold-soft)]/80 hover:bg-[var(--gold-soft)] dark:bg-[var(--gold)]/15'
                                    : 'border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)]'
                                }`}
                              >
                                <div className="font-bold text-[11px] text-[var(--ink-0)] leading-snug">
                                  {item.disciplinaCodigo}
                                  {item.turma ? ` ${item.turma}` : ''} ·{' '}
                                  <span className="font-semibold text-[var(--ink-2)]">
                                    {item.periodoCodigo || (item.isOptativa ? 'OP' : '—')} ·{' '}
                                    {item.horario}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[var(--ink-1)] font-medium leading-snug mt-0.5 line-clamp-2">
                                  {item.disciplinaNome}
                                </div>
                                <div className="text-[11px] text-[var(--ink-2)] mt-0.5 truncate">
                                  {item.docenteNome || 'Sem docente'}
                                </div>

                                {(isConf || aval.excesso > 0 || demList.length > 0) && (
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                    {isConf && (
                                      <span className="inline-flex items-center gap-0.5 rounded bg-red-600 text-white px-1.5 py-0.5 text-[10px] font-semibold">
                                        <AlertTriangle className="w-2.5 h-2.5" />
                                        Choque
                                      </span>
                                    )}
                                    {aval.excesso > 0 && (
                                      <span className="inline-flex items-center rounded bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200 px-1.5 py-0.5 text-[10px] font-semibold">
                                        +{aval.excesso} lug.
                                      </span>
                                    )}
                                    {demList.length > 0 && !isEv && (
                                      <span className="inline-flex items-center gap-0.5 rounded bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand)]/40 dark:text-[var(--accent-text)] px-1.5 py-0.5 text-[10px] font-semibold">
                                        <Sparkles className="w-2.5 h-2.5" />
                                        {demList.length} prof. no Mapa
                                      </span>
                                    )}
                                  </div>
                                )}
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() =>
                              onNewAlocacao({
                                salaId: sala.id,
                                dia,
                                turno: defaultTurno,
                                horario: defaultHorario,
                              })
                            }
                            aria-label={`Adicionar alocação na Sala ${sala.codigo} em ${dia}`}
                            className="w-full rounded-md border border-dashed border-transparent hover:border-[var(--hairline)] py-1 text-[10px] text-[var(--ink-2)] opacity-60 hover:opacity-100 hover:bg-[var(--paper-0)] cursor-pointer transition-opacity"
                          >
                            + Alocar
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}

            {salasRows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-xs text-[var(--ink-2)]">
                  Nenhuma alocação encontrada para o filtro selecionado.
                </td>
              </tr>
            )}
          </tbody>

          <tfoot>
            <tr className="bg-[var(--gold-soft)] text-[#111D13] font-semibold border-t-2 border-[var(--gold)]">
              <td colSpan={5} className="py-2.5 px-3 text-xs">
                Total de alocações no turno ({turnoView} · {semestre})
              </td>
              <td className="py-2.5 px-3 text-right text-xs tabular-nums">
                {filteredAlocs.length} célula(s) · {salasRows.length} sala(s)
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
