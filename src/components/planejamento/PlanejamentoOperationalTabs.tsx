import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  Copy,
  Eye,
  EyeOff,
  GitMerge,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AfastamentoRegistro,
  AlocacaoGrade,
  DiaSemana,
  FilaOptativaItem,
  ProjecaoTurma,
  TurnoType,
  UnifiedOperationsState,
} from '../../domain/types';
import {
  computeDocentesCargaGrade,
  computeProjecaoStatus,
  filtrarLicencasPossibilidades,
  findDocenteOptativaNaGrade,
  isAfastamentoAtivoInSemestre,
} from '../../domain/integration';
import { chaveNormalizada, sortAfastamentosDesc } from '../../domain/normalization';
import { DocenteSelectField } from '../shared/EntityPickers';

// 1. DOCENTES & CH
export const DocentesCargaTab: React.FC<{
  state: UnifiedOperationsState;
  semestre: string;
  searchQuery: string;
  onToggleOcultoSemestre: (docenteNome: string) => void;
  onUpdateQtdDisciplinas?: (docenteId: string, qtd: number) => void;
  onEditAlocacao: (aloc: AlocacaoGrade) => void;
}> = ({
  state,
  semestre,
  searchQuery,
  onToggleOcultoSemestre,
  onUpdateQtdDisciplinas,
  onEditAlocacao,
}) => {
  const [sortBy, setSortBy] = useState<'nome' | 'cargo' | 'ch'>('nome');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const rows = useMemo(() => {
    const q = chaveNormalizada(searchQuery);
    const list = computeDocentesCargaGrade(state, semestre).filter((r) => {
      if (!q) return true;
      return chaveNormalizada(
        `${r.docente.nome} ${r.cargoExibicao} ${r.turmas
          .map((t) => `${t.disciplinaCodigo} ${t.turma}`)
          .join(' ')}`
      ).includes(q);
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'ch') return (a.chAlocada - b.chAlocada) * mult;
      if (sortBy === 'cargo')
        return a.cargoExibicao.localeCompare(b.cargoExibicao, 'pt-BR') * mult;
      return a.docente.nome.localeCompare(b.docente.nome, 'pt-BR') * mult;
    });
  }, [state, semestre, searchQuery, sortBy, sortDir]);

  const toggleSort = (col: 'nome' | 'cargo' | 'ch') => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  return (
    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
      <div className="p-4 sm:px-5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
            Docentes & Carga Horária · {semestre}
          </h3>
          <p className="text-xs text-[var(--ink-2)]">
            Cargo sincronizado do Cadastro/Mapa · limites 4h (chefia/direção), 8h (coordenações) e 12h (padrão) · sem exposição de SIAPE
          </p>
        </div>
        <div className="text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] tabular-nums">
          {rows.filter((r) => !r.ocultoNoSemestre).length} docentes ativos em {semestre}
        </div>
      </div>

      <div className="max-h-[66vh] overflow-auto">
        <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[820px]">
          <thead className="sticky top-0 z-20 bg-[var(--brand)] text-white">
            <tr>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => toggleSort('nome')}
                  className="inline-flex items-center gap-1 font-semibold uppercase text-[11px] cursor-pointer"
                >
                  Docente <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3 px-3 font-semibold uppercase text-[11px]">Vínculo</th>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => toggleSort('cargo')}
                  className="inline-flex items-center gap-1 font-semibold uppercase text-[11px] cursor-pointer"
                >
                  Cargo (Cadastro / Mapa) <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => toggleSort('ch')}
                  className="inline-flex items-center gap-1 font-semibold uppercase text-[11px] cursor-pointer"
                >
                  CH Alocada / Alvo <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3 px-3 font-semibold uppercase text-[11px]">Disciplinas (0–5)</th>
              <th className="py-3 px-3 font-semibold uppercase text-[11px]">Turmas & Situação</th>
              <th className="py-3 px-3 font-semibold uppercase text-[11px] text-right">Semestre</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {rows.map((r) => (
              <tr
                key={r.docente.id}
                className={r.ocultoNoSemestre ? 'opacity-50 bg-[var(--paper-0)]' : 'hover:bg-[var(--paper-0)]/60'}
              >
                <td className="py-2.5 px-3 font-semibold text-[var(--ink-0)]">
                  {r.docente.nome}
                </td>
                <td className="py-2.5 px-3 text-[var(--ink-2)] capitalize">{r.docente.vinculo}</td>
                <td className="py-2.5 px-3 text-[var(--ink-1)]">{r.cargoExibicao}</td>
                <td className="py-2.5 px-3 font-semibold">
                  <span
                    className={
                      r.situacao === 'acima_limite' || r.turmas.length > 4
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-[var(--accent-text)] dark:text-[var(--accent-text)]'
                    }
                  >
                    {r.chAlocada}h / {r.chEsperada}h
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <select
                    aria-label={`Quantidade de disciplinas de ${r.docente.nome}`}
                    value={r.docente.qtdDisciplinas ?? Math.min(5, Math.max(0, r.turmas.length))}
                    onChange={(e) => onUpdateQtdDisciplinas?.(r.docente.id, Number(e.target.value))}
                    className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold tabular-nums"
                  >
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex flex-wrap items-center gap-1">
                    {r.turmas.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onEditAlocacao(t)}
                        className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                      >
                        {t.disciplinaCodigo} ({t.turma || t.periodoCodigo}) · {t.dia} {t.horario}
                      </button>
                    ))}
                    {r.turmas.length > 4 && (
                      <span className="rounded bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200 px-2 py-0.5 text-[10px] font-semibold">
                        Acima de 4 turmas
                      </span>
                    )}
                    {r.situacao === 'afastado' && (
                      <span className="rounded bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200 px-2 py-0.5 text-[10px] font-semibold">
                        Verificar afastamento
                      </span>
                    )}
                    {r.situacao === 'sem_turmas' && (
                      <span className="text-[11px] text-[var(--ink-2)]">Sem turmas alocadas</span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onToggleOcultoSemestre(r.docente.nome)}
                    className="inline-flex items-center gap-1 rounded border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-2 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    {r.ocultoNoSemestre ? (
                      <>
                        <Eye className="w-3 h-3" /> Restaurar
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" /> Retirar de {semestre}
                      </>
                    )}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-[var(--gold-soft)] text-[#111D13] font-semibold border-t-2 border-[var(--gold)]">
              <td colSpan={3} className="py-2.5 px-3 text-xs">
                Total listado ({rows.length} docentes)
              </td>
              <td className="py-2.5 px-3 text-xs tabular-nums">
                {rows.reduce((s, r) => s + r.chAlocada, 0)}h alocadas
              </td>
              <td colSpan={3} className="py-2.5 px-3 text-right text-xs">
                {rows.filter((r) => r.situacao === 'acima_limite' || r.turmas.length > 4).length} acima do limite ·{' '}
                {rows.filter((r) => r.situacao === 'afastado').length} c/ afastamento ativo
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

// 2. LISTA EDITÁVEL (EDICAO DIRETA TIPO PLANILHA)
export const ListaEditavelTab: React.FC<{
  state: UnifiedOperationsState;
  semestre: string;
  alocacoesSemestre: AlocacaoGrade[];
  searchQuery: string;
  sortCol: 'codigo' | 'turma' | 'sala' | 'dia' | 'horario' | 'docente' | 'periodo';
  sortDir: 'asc' | 'desc';
  onSortChange: (col: 'codigo' | 'turma' | 'sala' | 'dia' | 'horario' | 'docente' | 'periodo') => void;
  onUpdateField: (id: string, patch: Partial<AlocacaoGrade>) => void;
  onDuplicate: (aloc: AlocacaoGrade) => void;
  onDelete: (id: string) => void;
  onNewAlocacao: () => void;
}> = ({
  state,
  semestre,
  alocacoesSemestre,
  searchQuery,
  sortCol,
  sortDir,
  onSortChange,
  onUpdateField,
  onDuplicate,
  onDelete,
  onNewAlocacao,
}) => {
  const list = useMemo(() => {
    const q = chaveNormalizada(searchQuery);
    const filtered = alocacoesSemestre.filter((a) => {
      if (!q) return true;
      return chaveNormalizada(
        `${a.disciplinaCodigo} ${a.disciplinaNome} ${a.turma} ${a.docenteNome} ${a.salaId} ${a.periodoCodigo || ''} ${a.enfase || ''}`
      ).includes(q);
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const getVal = (x: AlocacaoGrade) => {
        if (sortCol === 'turma') return x.turma;
        if (sortCol === 'sala') return x.salaId;
        if (sortCol === 'dia') return x.dia;
        if (sortCol === 'horario') return x.horario;
        if (sortCol === 'docente') return x.docenteNome;
        if (sortCol === 'periodo') return x.periodoCodigo || '';
        return x.disciplinaCodigo;
      };
      return getVal(a).localeCompare(getVal(b), 'pt-BR', { numeric: true }) * mult;
    });
  }, [alocacoesSemestre, searchQuery, sortCol, sortDir]);

  const thSortBtn = (
    col: 'codigo' | 'turma' | 'sala' | 'dia' | 'horario' | 'docente' | 'periodo',
    label: string
  ) => (
    <th className="py-3 px-2.5">
      <button
        type="button"
        onClick={() => onSortChange(col)}
        className="inline-flex items-center gap-1 font-semibold uppercase text-[11px] cursor-pointer whitespace-nowrap"
      >
        {label}
        {sortCol === col ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ' ↕'}
      </button>
    </th>
  );

  return (
    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
      <div className="p-4 sm:px-5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
            Lista Editável · {semestre}
          </h3>
          <p className="text-xs text-[var(--ink-2)]">
            Edição direta por célula (código, turma, sala, dia, horário, docente, período e ênfase) · ordenação mantida na impressão A4
          </p>
        </div>
        <button
          type="button"
          onClick={onNewAlocacao}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Adicionar Linha</span>
        </button>
      </div>

      <div className="max-h-[66vh] overflow-auto">
        <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[980px]">
          <thead className="sticky top-0 z-20 bg-[var(--brand)] text-white">
            <tr>
              {thSortBtn('codigo', 'Código')}
              {thSortBtn('turma', 'Turma')}
              {thSortBtn('sala', 'Sala')}
              {thSortBtn('dia', 'Dia')}
              {thSortBtn('horario', 'Horário')}
              {thSortBtn('docente', 'Docente(s)')}
              {thSortBtn('periodo', 'Período')}
              <th className="py-3 px-2.5 font-semibold uppercase text-[11px]">Ênfase / Evento</th>
              <th className="py-3 px-2.5 font-semibold uppercase text-[11px] text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {list.map((row) => (
              <tr key={row.id} className="hover:bg-[var(--paper-0)]/60">
                <td className="py-1.5 px-2">
                  {row.isOptativa || String(row.periodoCodigo || '').trim().toUpperCase() === 'OP' ? (
                    <div className="space-y-1 min-w-[205px]">
                      <select
                        aria-label={`Disciplina optativa de ${row.id}`}
                        value={
                          state.disciplinasCatalogo.some(
                            (c) => c.tipo === 'optativa' && c.codigo === row.disciplinaCodigo
                          )
                            ? row.disciplinaCodigo
                            : ''
                        }
                        onChange={(e) => {
                          const cod = e.target.value;
                          const found = state.disciplinasCatalogo.find((c) => c.codigo === cod);
                          if (found) {
                            onUpdateField(row.id, {
                              disciplinaCodigo: found.codigo,
                              disciplinaNome: found.nome,
                              chSemanal: found.chSemanal,
                              isOptativa: true,
                              isEvento: false,
                            });
                          }
                        }}
                        className="w-full rounded border border-[var(--gold)]/60 bg-[var(--gold-soft)]/50 dark:bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                      >
                        <option value="">
                          {row.disciplinaCodigo
                            ? `${row.disciplinaCodigo} — ${row.disciplinaNome || 'Optativa'}`
                            : '— Selecionar optativa (Código — Nome) —'}
                        </option>
                        {state.disciplinasCatalogo
                          .filter((c) => c.tipo === 'optativa')
                          .map((c) => (
                            <option key={c.codigo} value={c.codigo}>
                              {c.codigo} — {c.nome}
                            </option>
                          ))}
                      </select>
                      <input
                        aria-label={`Código de ${row.id}`}
                        value={row.disciplinaCodigo}
                        onChange={(e) =>
                          onUpdateField(row.id, { disciplinaCodigo: e.target.value.toUpperCase() })
                        }
                        className="w-full rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-0.5 text-[11px] font-mono-code"
                      />
                    </div>
                  ) : (
                    <div className="space-y-0.5 min-w-[140px]">
                      <input
                        aria-label={`Código de ${row.id}`}
                        value={row.disciplinaCodigo}
                        onChange={(e) => {
                          const code = e.target.value.toUpperCase();
                          const found = state.disciplinasCatalogo.find((c) => c.codigo === code);
                          onUpdateField(row.id, {
                            disciplinaCodigo: code,
                            ...(found ? { disciplinaNome: found.nome, chSemanal: found.chSemanal } : {}),
                          });
                        }}
                        className="w-28 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-mono-code font-semibold"
                      />
                      <div className="text-[10px] text-[var(--ink-2)] truncate max-w-[190px]" title={row.disciplinaNome}>
                        {row.disciplinaNome}
                      </div>
                    </div>
                  )}
                </td>
                <td className="py-1.5 px-2">
                  <input
                    aria-label={`Turma de ${row.id}`}
                    value={row.turma}
                    onChange={(e) => onUpdateField(row.id, { turma: e.target.value.toUpperCase() })}
                    className="w-14 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold"
                  />
                </td>
                <td className="py-1.5 px-2">
                  <select
                    aria-label={`Sala de ${row.id}`}
                    value={row.salaId}
                    onChange={(e) => onUpdateField(row.id, { salaId: e.target.value })}
                    className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                  >
                    {state.salas.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.codigo}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-1.5 px-2">
                  <select
                    aria-label={`Dia de ${row.id}`}
                    value={row.dia}
                    onChange={(e) => onUpdateField(row.id, { dia: e.target.value as DiaSemana })}
                    className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-1.5 py-1 text-xs"
                  >
                    {(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as DiaSemana[]).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-1.5 px-2">
                  <input
                    aria-label={`Horário de ${row.id}`}
                    value={row.horario}
                    onChange={(e) => {
                      const hor = e.target.value;
                      const turno: TurnoType = /^1[89]|^2[0-3]/.test(hor) ? 'Noite' : 'Tarde';
                      onUpdateField(row.id, { horario: hor, turno });
                    }}
                    className="w-20 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                  />
                </td>
                <td className="py-1.5 px-2 min-w-[220px]">
                  <DocenteSelectField
                    value={row.docenteNome}
                    onChange={(nome) => onUpdateField(row.id, { docenteNome: nome })}
                    docentes={state.docentes}
                    includeSemDocente={true}
                    allowCustom={true}
                    compact={true}
                  />
                </td>
                <td className="py-1.5 px-2">
                  <input
                    aria-label={`Período de ${row.id}`}
                    value={row.periodoCodigo || ''}
                    onChange={(e) =>
                      onUpdateField(row.id, {
                        periodoCodigo: e.target.value.toUpperCase(),
                        isOptativa: e.target.value.toUpperCase() === 'OP',
                        isEvento: e.target.value.toUpperCase() === 'EV',
                      })
                    }
                    className="w-14 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                  />
                </td>
                <td className="py-1.5 px-2">
                  <input
                    aria-label={`Ênfase de ${row.id}`}
                    value={row.enfase || row.disciplinaNome}
                    onChange={(e) => onUpdateField(row.id, { enfase: e.target.value })}
                    className="w-48 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                  />
                </td>
                <td className="py-1.5 px-2 text-right whitespace-nowrap space-x-1">
                  <button
                    type="button"
                    onClick={() => onDuplicate(row)}
                    title="Duplicar linha"
                    aria-label={`Duplicar ${row.disciplinaCodigo} ${row.turma}`}
                    className="p-1.5 rounded border border-[var(--hairline)] hover:bg-[var(--paper-2)] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(row.id)}
                    title="Excluir linha"
                    aria-label={`Excluir ${row.disciplinaCodigo} ${row.turma}`}
                    className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-[var(--gold-soft)] text-[#111D13] font-semibold border-t-2 border-[var(--gold)]">
              <td colSpan={8} className="py-2.5 px-3 text-xs">
                Total listado em {semestre} (ordem preservada na impressão)
              </td>
              <td className="py-2.5 px-3 text-right text-xs tabular-nums">
                {list.length} registros
              </td>
            </tr>
          </tfoot>
        </table>
        <datalist id="ssn-docentes-datalist">
          {state.docentes.map((d) => (
            <option key={d.id} value={d.nome} />
          ))}
        </datalist>
      </div>
    </div>
  );
};

// 3. AFASTAMENTOS & LICENÇAS
export const AfastamentosTab: React.FC<{
  state: UnifiedOperationsState;
  semestre: string;
  searchQuery: string;
  canEdit?: boolean;
  onAddAfastamento: () => void;
  onUpdateAfastamento: (id: string, patch: Partial<AfastamentoRegistro>) => void;
  onDeleteAfastamento: (id: string) => void;
}> = ({
  state,
  semestre,
  searchQuery,
  canEdit = true,
  onAddAfastamento,
  onUpdateAfastamento,
  onDeleteAfastamento,
}) => {
  const [anoFiltro, setAnoFiltro] = useState<string>('ALL');

  const anosDisponiveis = useMemo(
    () => Array.from(new Set(state.afastamentos.map((a) => a.ano))).sort((a, b) => b - a),
    [state.afastamentos]
  );

  const sortedAfastamentos = useMemo(() => {
    const q = chaveNormalizada(searchQuery);
    return sortAfastamentosDesc(state.afastamentos).filter((a) => {
      if (anoFiltro !== 'ALL' && String(a.ano) !== anoFiltro) return false;
      if (q) {
        return chaveNormalizada(
          `${a.docenteNome} ${a.tipo} ${a.instituicao} ${a.plenaria || ''} ${a.ano}`
        ).includes(q);
      }
      return true;
    });
  }, [state.afastamentos, anoFiltro, searchQuery]);

  const licencasMapa = useMemo(
    () =>
      filtrarLicencasPossibilidades(
        (state.mapaLicencas || []).filter((l) => l.semestre === semestre)
      ),
    [state.mapaLicencas, semestre]
  );

  return (
    <div className="space-y-4">
      {licencasMapa.length > 0 && (
        <div className="rounded-xl border border-[var(--gold)]/50 bg-[var(--gold-soft)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <div className="text-xs font-bold text-[#111D13] dark:text-[#F7ECC8]">
                Possibilidades de Afastamento Futuras (Capacitação / Pós-doc · {semestre}) · {licencasMapa.length} registro(s)
              </div>
              <div className="text-[11px] text-[var(--gold-ink)]">
                Exibe apenas intenções registradas no formulário para capacitação ou pós-doc (especialização).
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {licencasMapa.map((l) => (
              <div
                key={l.id}
                className="rounded-lg border border-[var(--gold)]/40 bg-[var(--paper-1)] px-3 py-1.5 text-xs"
              >
                <strong>{l.docente}</strong> · {l.modalidade} ({l.ano || 'Ano previsto'}) —{' '}
                <span className="text-[var(--ink-2)]">{l.especificacao || 'Intenção registrada'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
              Afastamentos & Licenças (2018–{anosDisponiveis[0] || 2026})
            </h3>
            <p className="text-xs text-[var(--ink-2)]">
              Ordenação decrescente por ano · edição direta e cruzamento automático com a Grade de {semestre}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Filtrar afastamentos por ano"
              value={anoFiltro}
              onChange={(e) => setAnoFiltro(e.target.value)}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-2 text-xs font-semibold"
            >
              <option value="ALL">Todos os anos ({state.afastamentos.length})</option>
              {anosDisponiveis.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!canEdit}
              onClick={onAddAfastamento}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] disabled:opacity-45 disabled:cursor-not-allowed text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Linha</span>
            </button>
          </div>
        </div>

        {!canEdit && (
          <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 font-medium">
            Modo somente leitura para Afastamentos &amp; Licenças: a alteração cadastral de afastamentos é exclusiva do perfil Departamento SSN.
          </div>
        )}

        <div className="max-h-[64vh] overflow-auto">
          <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[920px]">
            <thead className="sticky top-0 z-20 bg-[var(--brand)] text-white">
              <tr>
                <th className="py-3 px-2.5 font-semibold uppercase text-[11px] w-20">Ano</th>
                <th className="py-3 px-2.5 font-semibold uppercase text-[11px]">Docente</th>
                <th className="py-3 px-2.5 font-semibold uppercase text-[11px]">Tipo / Modalidade</th>
                <th className="py-3 px-2.5 font-semibold uppercase text-[11px]">Início</th>
                <th className="py-3 px-2.5 font-semibold uppercase text-[11px]">Término</th>
                <th className="py-3 px-2.5 font-semibold uppercase text-[11px]">Instituição / Plenária</th>
                <th className="py-3 px-2.5 font-semibold uppercase text-[11px]">Status</th>
                <th className="py-3 px-2.5 font-semibold uppercase text-[11px]">Ativo em {semestre}</th>
                <th className="py-3 px-2.5 font-semibold uppercase text-[11px] text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {sortedAfastamentos.map((af) => {
                const ativoSem = isAfastamentoAtivoInSemestre(af, semestre);
                return (
                  <tr key={af.id} className="hover:bg-[var(--paper-0)]/60">
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        aria-label={`Ano afastamento ${af.id}`}
                        disabled={!canEdit}
                        value={af.ano}
                        onChange={(e) =>
                          onUpdateAfastamento(af.id, { ano: Number(e.target.value) || 2026 })
                        }
                        className="w-16 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold disabled:opacity-60"
                      />
                    </td>
                    <td className="py-1.5 px-2 min-w-[210px]">
                      <DocenteSelectField
                        value={af.docenteNome}
                        onChange={(nome) => onUpdateAfastamento(af.id, { docenteNome: nome })}
                        docentes={state.docentes}
                        allowCustom={true}
                        compact={true}
                        disabled={!canEdit}
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <select
                        aria-label={`Tipo afastamento ${af.id}`}
                        disabled={!canEdit}
                        value={af.tipo}
                        onChange={(e) =>
                          onUpdateAfastamento(af.id, {
                            tipo: e.target.value as AfastamentoRegistro['tipo'],
                          })
                        }
                        className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs disabled:opacity-60"
                      >
                        {[
                          'Pós-Doutorado',
                          'Doutorado',
                          'Capacitação',
                          'Licença Capacitação',
                          'Licença Prêmio',
                          'Licença Saúde',
                          'Licença Médica',
                          'Licença Cônjuge',
                          'Aposentadoria',
                          'Missão / Evento',
                        ].map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="date"
                        aria-label={`Início afastamento ${af.id}`}
                        disabled={!canEdit}
                        value={af.inicio}
                        onChange={(e) => onUpdateAfastamento(af.id, { inicio: e.target.value })}
                        className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-1.5 py-1 text-xs disabled:opacity-60"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="date"
                        aria-label={`Término afastamento ${af.id}`}
                        disabled={!canEdit}
                        value={af.termino}
                        onChange={(e) => onUpdateAfastamento(af.id, { termino: e.target.value })}
                        className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-1.5 py-1 text-xs disabled:opacity-60"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        aria-label={`Instituição afastamento ${af.id}`}
                        disabled={!canEdit}
                        value={af.instituicao}
                        onChange={(e) =>
                          onUpdateAfastamento(af.id, { instituicao: e.target.value })
                        }
                        className="w-36 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs disabled:opacity-60"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <select
                        aria-label={`Status afastamento ${af.id}`}
                        disabled={!canEdit}
                        value={af.status}
                        onChange={(e) =>
                          onUpdateAfastamento(af.id, {
                            status: e.target.value as AfastamentoRegistro['status'],
                          })
                        }
                        className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs disabled:opacity-60"
                      >
                        {['Ativo', 'Programado', 'Concluído', 'Cancelado'].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1.5 px-2 font-semibold">
                      {ativoSem ? (
                        <span className="rounded bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 px-2 py-0.5 text-[10px]">
                          ATIVO
                        </span>
                      ) : (
                        <span className="text-[var(--ink-2)]">—</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => onDeleteAfastamento(af.id)}
                        aria-label={`Remover afastamento de ${af.docenteNome}`}
                        className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// 4. FILA DE OPTATIVAS × DEPARTAMENTO SSN
export const FilaOptativasTab: React.FC<{
  state: UnifiedOperationsState;
  semestre: string;
  searchQuery: string;
  canRotate?: boolean;
  onMoveFila: (id: string, dir: -1 | 1) => void;
  onUpdateFilaItem: (id: string, patch: Partial<FilaOptativaItem>) => void;
  onRemoveFilaItem: (id: string) => void;
  onAddFilaItem: (docenteNome: string) => void;
  onSetQtdOptativas: (qtd: number) => void;
  onValidarGirarFila: (itemId?: string) => void;
  onOpenCriteriosModal: () => void;
}> = ({
  state,
  semestre,
  searchQuery,
  canRotate = true,
  onMoveFila,
  onUpdateFilaItem,
  onRemoveFilaItem,
  onAddFilaItem,
  onSetQtdOptativas,
  onValidarGirarFila,
  onOpenCriteriosModal,
}) => {
  const [sortCol, setSortCol] = useState<'ordem' | 'docente' | 'historico'>('ordem');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [novoDocFila, setNovoDocFila] = useState('');

  const qtdPlanejada = Math.min(15, Math.max(5, state.qtdOptativasPlanejada ?? 7));

  const mapaOptByDoc = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of (state.mapaOptativas || []).filter((x) => x.semestre === semestre)) {
      map.set(
        chaveNormalizada(o.docente),
        `Solicitou: ${o.disciplinaOptativa || o.nucleo} (${o.turno})`
      );
    }
    return map;
  }, [state.mapaOptativas, semestre]);

  const gradeMatchesByDoc = useMemo(() => {
    const map = new Map<string, AlocacaoGrade>();
    for (const f of state.filaOptativas) {
      const m = findDocenteOptativaNaGrade(state.alocacoesGrade, semestre, f.docenteNome);
      if (m) map.set(f.id, m);
    }
    return map;
  }, [state.filaOptativas, state.alocacoesGrade, semestre]);

  const items = useMemo(() => {
    const q = chaveNormalizada(searchQuery);
    const filtered = state.filaOptativas.filter((f) => {
      if (!q) return true;
      return chaveNormalizada(
        `${f.docenteNome} ${f.historicoPrioridade || ''} ${f.observacao || ''} ${f.disciplinaNome}`
      ).includes(q);
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortCol === 'docente') return a.docenteNome.localeCompare(b.docenteNome, 'pt-BR') * mult;
      if (sortCol === 'historico')
        return (a.historicoPrioridade || '').localeCompare(b.historicoPrioridade || '', 'pt-BR') * mult;
      return (a.ordem - b.ordem) * mult;
    });
  }, [state.filaOptativas, searchQuery, sortCol, sortDir]);

  const toggleSort = (c: 'ordem' | 'docente' | 'historico') => {
    if (sortCol === c) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortCol(c);
      setSortDir('asc');
    }
  };

  const activeCriteriaCount = (state.criteriosOptativas || []).filter((c) => c.ativo).length;
  const matchedBatchCount = gradeMatchesByDoc.size;

  return (
    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
      <div className="p-4 sm:px-5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
            Fila de Optativas × Departamento SSN ({qtdPlanejada} vagas planejadas)
          </h3>
          <p className="text-xs text-[var(--ink-2)]">
            Departamento SSN &amp; Comissão decidem o quantitativo semestral (5 a 15 turmas) ·{' '}
            <strong>{activeCriteriaCount} critérios ativos</strong> · validação automática contra a Grade de {semestre}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs font-semibold">
            <span className="text-[var(--ink-2)]">Optativas no semestre:</span>
            <select
              aria-label="Quantidade planejada de disciplinas optativas"
              disabled={!canRotate}
              value={qtdPlanejada}
              onChange={(e) => onSetQtdOptativas(Number(e.target.value))}
              className="bg-transparent font-bold text-[var(--accent-text)] dark:text-[var(--accent-text)] outline-none cursor-pointer disabled:opacity-60"
            >
              {[5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((n) => (
                <option key={n} value={n}>
                  {n} disciplinas
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            disabled={!canRotate || matchedBatchCount === 0}
            onClick={() => onValidarGirarFila()}
            title="Valida todos os docentes que ministraram optativa na Grade deste semestre e os move para o fim da fila"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--gold)] bg-[var(--gold-soft)] hover:bg-[#F4E4AD] disabled:opacity-50 disabled:cursor-not-allowed text-[#111D13] px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <span>Validar Grade &amp; Girar Fila ({matchedBatchCount})</span>
          </button>

          <div className="flex items-center gap-1.5">
            <DocenteSelectField
              value={novoDocFila}
              onChange={(nome) => setNovoDocFila(nome)}
              docentes={state.docentes}
              placeholder="+ Docente na fila..."
              allowCustom={true}
              compact={true}
              disabled={!canRotate}
              className="w-48"
            />
            <button
              type="button"
              disabled={!canRotate || !novoDocFila}
              onClick={() => {
                if (novoDocFila) {
                  onAddFilaItem(novoDocFila);
                  setNovoDocFila('');
                }
              }}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] disabled:opacity-50 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Adicionar
            </button>
          </div>

          <button
            type="button"
            disabled={!canRotate}
            onClick={onOpenCriteriosModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] disabled:opacity-50 disabled:cursor-not-allowed text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Ler / Editar Critérios ({activeCriteriaCount})</span>
          </button>
        </div>
      </div>

      {!canRotate && (
        <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 font-medium">
          Visualização protegida: a alteração de ordem, giro da fila de optativas e critérios é restrita ao perfil Departamento SSN.
        </div>
      )}

      <div className="max-h-[65vh] overflow-auto">
        <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[920px]">
          <thead className="sticky top-0 z-20 bg-[var(--brand)] text-white">
            <tr>
              <th className="py-3 px-3 w-16">
                <button
                  type="button"
                  onClick={() => toggleSort('ordem')}
                  className="inline-flex items-center gap-1 font-semibold uppercase text-[11px] cursor-pointer"
                >
                  # {sortCol === 'ordem' ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}
                </button>
              </th>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => toggleSort('docente')}
                  className="inline-flex items-center gap-1 font-semibold uppercase text-[11px] cursor-pointer"
                >
                  Docente ↕
                </button>
              </th>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => toggleSort('historico')}
                  className="inline-flex items-center gap-1 font-semibold uppercase text-[11px] cursor-pointer"
                >
                  Histórico / Prioridade ↕
                </button>
              </th>
              <th className="py-3 px-3 font-semibold uppercase text-[11px]">
                Observação / Validação na Grade ({semestre})
              </th>
              <th className="py-3 px-3 font-semibold uppercase text-[11px] text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {items.map((item) => {
              const sinalMapa = mapaOptByDoc.get(chaveNormalizada(item.docenteNome));
              const matchedAloc = gradeMatchesByDoc.get(item.id);
              const dentroDasVagas = item.ordem <= qtdPlanejada;
              return (
                <tr
                  key={item.id}
                  className={
                    dentroDasVagas
                      ? 'bg-[var(--brand-soft)]/45 dark:bg-[var(--brand)]/15 hover:bg-[var(--brand-soft)]/75'
                      : 'hover:bg-[var(--paper-0)]/60'
                  }
                >
                  <td className="py-2.5 px-3 font-bold text-[var(--ink-0)]">
                    <div className="flex flex-col items-start gap-0.5">
                      <span>{item.ordem}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                          dentroDasVagas
                            ? 'bg-[var(--brand)] text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {dentroDasVagas ? `Top ${qtdPlanejada}` : 'Espera'}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-[var(--ink-0)]">
                    <div>{item.docenteNome}</div>
                    <div className="text-[11px] text-[var(--ink-2)] font-mono-code">
                      Turma {item.turmaCodigo || '—'} · {item.turnoPreferencial}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      aria-label={`Histórico na fila de ${item.docenteNome}`}
                      disabled={!canRotate}
                      value={item.historicoPrioridade || ''}
                      onChange={(e) =>
                        onUpdateFilaItem(item.id, { historicoPrioridade: e.target.value })
                      }
                      className="w-full min-w-[220px] rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs disabled:opacity-60"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="space-y-1">
                      <input
                        aria-label={`Observação da fila de ${item.docenteNome}`}
                        disabled={!canRotate}
                        value={item.observacao || ''}
                        onChange={(e) => onUpdateFilaItem(item.id, { observacao: e.target.value })}
                        placeholder="Observação ou deliberação da comissão..."
                        className="w-full min-w-[200px] rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs disabled:opacity-60"
                      />
                      <div className="flex flex-wrap gap-1">
                        {matchedAloc ? (
                          <span className="inline-flex rounded bg-[var(--gold-soft)] border border-[var(--gold)] text-[#111D13] px-2 py-0.5 text-[11px] font-semibold">
                            Confirmada na Grade: {matchedAloc.disciplinaCodigo} ({matchedAloc.turma})
                          </span>
                        ) : (
                          <span className="inline-flex rounded bg-[var(--paper-0)] border border-[var(--hairline)] text-[var(--ink-2)] px-2 py-0.5 text-[11px]">
                            Sem optativa alocada em {semestre}
                          </span>
                        )}
                        {sinalMapa && (
                          <span className="inline-flex rounded bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand)]/40 dark:text-[var(--accent-text)] px-2 py-0.5 text-[11px] font-semibold">
                            {sinalMapa}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                    {matchedAloc && (
                      <button
                        type="button"
                        disabled={!canRotate}
                        onClick={() => onValidarGirarFila(item.id)}
                        title="Validar entrada na Grade e mover para o final da fila"
                        className="px-2 py-1.5 rounded border border-[var(--gold)] bg-[var(--gold-soft)] hover:bg-[#F4E4AD] disabled:opacity-45 disabled:cursor-not-allowed text-[#111D13] text-[11px] font-semibold cursor-pointer"
                      >
                        Validar &amp; Fim
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!canRotate}
                      onClick={() => onMoveFila(item.id, -1)}
                      aria-label={`Subir ${item.docenteNome} na fila`}
                      className="p-1.5 rounded border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canRotate}
                      onClick={() => onMoveFila(item.id, 1)}
                      aria-label={`Descer ${item.docenteNome} na fila`}
                      className="p-1.5 rounded border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canRotate}
                      onClick={() => onRemoveFilaItem(item.id)}
                      className="px-2.5 py-1.5 rounded bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                    >
                      Remover
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// 5. PROJEÇÃO & PENDÊNCIAS CRUZADAS
export const ProjecaoPendenciasTab: React.FC<{
  state: UnifiedOperationsState;
  semestre: string;
  conflicts: {
    conflitosDocente: string[];
    conflitosSala: string[];
    conflitosPeriodo: string[];
    conflictPairs?: Array<{
      tipo: 'sala' | 'docente' | 'periodo';
      label: string;
      aId: string;
      bId: string;
      aLabel: string;
      bLabel: string;
    }>;
  };
  onRemoveAlocacao?: (id: string) => void;
  onUpdateProjecao: (id: string, patch: Partial<ProjecaoTurma>) => void;
  onAddProjecao: () => void;
  onReplicateSemestre: (origem: string, destino: string) => void;
  onAggregateLacunas: (origem: string, destino: string) => void;
  onToggleSemestreConfirmado: () => void;
}> = ({
  state,
  semestre,
  conflicts,
  onRemoveAlocacao,
  onUpdateProjecao,
  onAddProjecao,
  onReplicateSemestre,
  onAggregateLacunas,
  onToggleSemestreConfirmado,
}) => {
  const statusSem = state.semestreStatus?.[semestre] || 'confirmado';
  const dispensasMapa = useMemo(() => {
    return state.respostasFormulario
      .filter((r) => r.semestre === semestre)
      .filter((r) => r.disciplinasSelecionadas.some((d) => d.codigo === 'DISPENSADO'));
  }, [state.respostasFormulario, semestre]);

  return (
    <div className="space-y-5">
      {/* Gestão do Semestre & Replicação */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-[var(--ink-0)]">
            Fluxo Semestral · {semestre} ({statusSem === 'rascunho' ? 'Rascunho aberto' : 'Confirmado'})
          </div>
          <div className="text-xs text-[var(--ink-2)]">
            Replique a grade anterior ou importe apenas lacunas faltantes sem sobrescrever turmas já preenchidas.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {semestre !== '2026.2' && (
            <>
              <button
                type="button"
                onClick={() => onAggregateLacunas('2026.2', semestre)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand)] text-[var(--accent-text)] dark:text-[var(--accent-text)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--paper-0)] cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5" />
                <span>Agregar Lacunas de 2026.2</span>
              </button>
              <button
                type="button"
                onClick={() => onReplicateSemestre('2026.2', semestre)}
                className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--paper-2)] cursor-pointer"
              >
                Replicar Base 2026.2 → {semestre}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onToggleSemestreConfirmado}
            className="rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            {statusSem === 'rascunho' ? 'Confirmar Grade Semestral' : 'Reabrir como Rascunho'}
          </button>
        </div>
      </div>

      {/* Projeção Coordenação (60/65) */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
              Projeção da Coordenação · Referência 60 Alunos/Turma
            </h3>
            <p className="text-xs text-[var(--ink-2)]">
              Faixa 55–65 gera aviso preventivo; acima de 65 alunos/turma recomenda abertura de 2ª turma.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddProjecao}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Projeção</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                <th className="py-2 pr-3 font-semibold">Código</th>
                <th className="py-2 pr-3 font-semibold">Disciplina</th>
                <th className="py-2 pr-3 font-semibold">Turno</th>
                <th className="py-2 pr-3 font-semibold">Alunos Estimados</th>
                <th className="py-2 pr-3 font-semibold">Turmas</th>
                <th className="py-2 font-semibold">Diagnóstico Automático</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {state.projecoes.map((proj) => {
                const st = computeProjecaoStatus(proj);
                return (
                  <tr key={proj.id}>
                    <td className="py-2 pr-3 font-mono-code font-semibold">
                      {proj.disciplinaCodigo}
                    </td>
                    <td className="py-2 pr-3 text-[var(--ink-0)]">{proj.disciplinaNome}</td>
                    <td className="py-2 pr-3">{proj.turno}</td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        min={1}
                        max={250}
                        aria-label={`Estimativa de alunos para ${proj.disciplinaCodigo}`}
                        value={proj.alunosEstimados}
                        onChange={(e) =>
                          onUpdateProjecao(proj.id, {
                            alunosEstimados: Number(e.target.value) || 0,
                          })
                        }
                        className="w-20 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        min={1}
                        max={6}
                        aria-label={`Turmas planejadas de ${proj.disciplinaCodigo}`}
                        value={proj.turmasPlanejadas}
                        onChange={(e) =>
                          onUpdateProjecao(proj.id, {
                            turmasPlanejadas: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-16 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2 font-semibold">
                      <span
                        className={
                          st.status === 'segunda-turma'
                            ? 'text-[#B45309] dark:text-[var(--gold-ink)]'
                            : st.status === 'atencao'
                            ? 'text-blue-700 dark:text-blue-300'
                            : 'text-[var(--accent-text)] dark:text-[var(--accent-text)]'
                        }
                      >
                        {st.mensagem}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Choques & Dispensas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5">
          <h4 className="font-serif-editorial text-sm font-semibold text-[var(--ink-0)] mb-2 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-[#D4A017]" />
            <span>Pendências & Choques Detectados ({semestre})</span>
          </h4>
          {conflicts.conflitosSala.length === 0 &&
          conflicts.conflitosDocente.length === 0 &&
          conflicts.conflitosPeriodo.length === 0 ? (
            <p className="text-xs text-[var(--accent-text)] dark:text-[var(--accent-text)]">
              Nenhum choque de sala, docente ou período obrigatório detectado em {semestre}.
            </p>
          ) : conflicts.conflictPairs && conflicts.conflictPairs.length > 0 && onRemoveAlocacao ? (
            <ul className="space-y-2 text-xs text-[var(--ink-1)]">
              {conflicts.conflictPairs.map((pair, i) => (
                <li
                  key={`cpair-${pair.tipo}-${pair.aId}-${pair.bId}-${i}`}
                  className="rounded-lg border border-red-200/80 dark:border-red-900/40 bg-red-50/50 dark:bg-red-950/20 px-3 py-2 space-y-1.5"
                >
                  <div className="font-semibold text-[var(--ink-0)]">
                    [{pair.tipo === 'sala' ? 'Sala' : pair.tipo === 'docente' ? 'Docente' : 'Período'}]{' '}
                    {pair.label}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRemoveAlocacao(pair.aId)}
                      className="rounded border border-red-300 bg-white dark:bg-[var(--paper-1)] px-2 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Remover {pair.aLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveAlocacao(pair.bId)}
                      className="rounded border border-red-300 bg-white dark:bg-[var(--paper-1)] px-2 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Remover {pair.bLabel}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="space-y-1.5 text-xs text-[var(--ink-1)]">
              {conflicts.conflitosSala.map((c, i) => (
                <li key={`cs-${i}`}>• [Sala] {c}</li>
              ))}
              {conflicts.conflitosDocente.map((c, i) => (
                <li key={`cd-${i}`}>• [Docente] {c}</li>
              ))}
              {conflicts.conflitosPeriodo.map((c, i) => (
                <li key={`cp-${i}`}>• [Período] {c}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5">
          <h4 className="font-serif-editorial text-sm font-semibold text-[var(--ink-0)] mb-2">
            Dispensas de Encargo Vindas do Mapa ({dispensasMapa.length})
          </h4>
          {dispensasMapa.length === 0 ? (
            <p className="text-xs text-[var(--ink-2)]">
              Nenhuma dispensa registrada via formulário para {semestre}.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs text-[var(--ink-1)]">
              {dispensasMapa.map((d) => (
                <li key={d.id}>
                  <strong>{d.docenteNome}</strong> · {d.observacoes || 'Chefia / Direção / Licença'}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
