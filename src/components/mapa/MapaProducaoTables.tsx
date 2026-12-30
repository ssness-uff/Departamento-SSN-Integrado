import React, { useMemo, useState } from 'react';
import {
  ClipboardPaste,
  Copy,
  CopyPlus,
  Plus,
  Printer,
  Trash2,
  Users,
} from 'lucide-react';
import {
  DiaSemana,
  MapaExtensaoAcao,
  MapaLicencaRegistro,
  MapaOptativaRegistro,
  MapaOrientacaoRegistro,
  MapaPesquisaProjeto,
  MapaSugestaoRegistro,
  TurnoType,
  UnifiedOperationsState,
} from '../../domain/types';
import {
  chaveNormalizada,
  isDisciplinaOcultaTcc,
  toCodCompleto,
} from '../../domain/normalization';
import { DocenteSelectField } from '../shared/EntityPickers';

interface DiscRowItem {
  respId: string;
  docenteNome: string;
  isSubstituto: boolean;
  discIdx: number;
  codigo: string;
  nome: string;
  turno: TurnoType | 'A critério da Comissão de Planejamento' | 'Ambas';
  diaPreferido: DiaSemana;
  horarioPreferido: string;
}

export const MapaDisciplinasTable: React.FC<{
  state: UnifiedOperationsState;
  semestre: string;
  docenteFilter: string;
  searchQuery: string;
  onUpdateDiscCell: (
    respId: string,
    discIdx: number,
    patch: Partial<{
      codigo: string;
      nome: string;
      turno: TurnoType | 'A critério da Comissão de Planejamento' | 'Ambas';
      diaPreferido: DiaSemana;
      horarioPreferido: string;
    }>
  ) => void;
  onAddDiscRowForDocente: (respId: string, docenteNome: string) => void;
  onAddDiscLineForDocente?: (payload: {
    docenteNome: string;
    codigo: string;
    nome: string;
    turno: TurnoType | 'A critério da Comissão de Planejamento';
    diaPreferido: DiaSemana;
  }) => void;
  onDeleteDiscRows: (targets: Array<{ respId: string; discIdx: number }>) => void;
  onDuplicateDiscRows: (targets: Array<{ respId: string; discIdx: number }>) => void;
  onLinhaParaTodos: () => void;
  onTrazerOutroSemestre: () => void;
  onOpenColarModal: () => void;
  onOpenPrint: () => void;
}> = ({
  state,
  semestre,
  docenteFilter,
  searchQuery,
  onUpdateDiscCell,
  onAddDiscRowForDocente,
  onAddDiscLineForDocente,
  onDeleteDiscRows,
  onDuplicateDiscRows,
  onLinhaParaTodos,
  onTrazerOutroSemestre,
  onOpenColarModal,
  onOpenPrint,
}) => {
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [sortCol, setSortCol] = useState<'docente' | 'disciplina' | 'turno'>('docente');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [customRowKeys, setCustomRowKeys] = useState<string[]>([]);

  const catalogGrad = useMemo(
    () =>
      state.disciplinasCatalogo
        .filter((d) => !isDisciplinaOcultaTcc(d.codigo))
        .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR')),
    [state.disciplinasCatalogo]
  );

  const [newDocente, setNewDocente] = useState<string>(
    () => state.docentes.find((d) => d.ativo)?.nome || state.docentes[0]?.nome || ''
  );
  const [newDiscCod, setNewDiscCod] = useState<string>(
    () =>
      state.disciplinasCatalogo.find((d) => !isDisciplinaOcultaTcc(d.codigo))?.codigo ||
      'SSN00291'
  );
  const [newTurno, setNewTurno] = useState<
    TurnoType | 'A critério da Comissão de Planejamento'
  >('Tarde');
  const [newDia, setNewDia] = useState<DiaSemana>('Seg');

  const groupedByDocente = useMemo(() => {
    const q = chaveNormalizada(searchQuery);
    const dFilter = chaveNormalizada(docenteFilter);
    const resps = state.respostasFormulario
      .filter((r) => r.semestre === semestre)
      .filter((r) => !dFilter || chaveNormalizada(r.docenteNome) === dFilter);

    const groups = resps
      .map((resp) => {
        const rows: DiscRowItem[] = resp.disciplinasSelecionadas
          .map((d, discIdx) => ({
            respId: resp.id,
            docenteNome: resp.docenteNome,
            isSubstituto: resp.isSubstituto,
            discIdx,
            codigo: d.codigo,
            nome: d.nome,
            turno: d.turno,
            diaPreferido: d.diaPreferido,
            horarioPreferido: d.horarioPreferido,
          }))
          .filter((item) => {
            if (!q) return true;
            return chaveNormalizada(
              `${item.docenteNome} ${item.codigo} ${item.nome} ${item.turno} ${item.diaPreferido}`
            ).includes(q);
          });
        return {
          respId: resp.id,
          docenteNome: resp.docenteNome,
          isSubstituto: resp.isSubstituto,
          rows,
        };
      })
      .filter((g) => g.rows.length > 0);

    const mult = sortDir === 'asc' ? 1 : -1;
    groups.sort((a, b) => {
      if (sortCol === 'disciplina') {
        return (a.rows[0]?.nome || '').localeCompare(b.rows[0]?.nome || '', 'pt-BR') * mult;
      }
      if (sortCol === 'turno') {
        return String(a.rows[0]?.turno || '').localeCompare(String(b.rows[0]?.turno || ''), 'pt-BR') * mult;
      }
      return a.docenteNome.localeCompare(b.docenteNome, 'pt-BR') * mult;
    });
    return groups;
  }, [state.respostasFormulario, semestre, docenteFilter, searchQuery, sortCol, sortDir]);

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const selectedTargets = useMemo(() => {
    return selectedKeys.map((k) => {
      const [respId, idxStr] = k.split('|');
      return { respId, discIdx: Number(idxStr) };
    });
  }, [selectedKeys]);

  const toggleSort = (col: 'docente' | 'disciplina' | 'turno') => {
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-4">
      {/* Dark Green Banner matching screenshot 4 */}
      <div className="rounded-xl bg-[var(--brand-2)] text-white p-4 sm:px-5 border-b-2 border-[var(--gold)]">
        <h3 className="font-serif-editorial text-lg font-semibold">Disciplinas da Graduação</h3>
        <p className="text-xs text-[#DCE9DC] mt-0.5">
          Clique em qualquer célula para editar diretamente. Use o <strong>+</strong> ao lado do nome do docente para criar uma linha nova agrupada por rowSpan.
        </p>
      </div>

      {/* Main Card Container */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--ink-0)]">
              Disciplinas da Graduação · {semestre}
            </div>
            <div className="text-[11px] text-[var(--ink-2)]">
              Edição direta · salva automaticamente no painel
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onLinhaParaTodos}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Linha para todos</span>
            </button>
            <button
              type="button"
              onClick={onTrazerOutroSemestre}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <CopyPlus className="w-3.5 h-3.5" />
              <span>Trazer de outro semestre</span>
            </button>
            <button
              type="button"
              onClick={onOpenColarModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Colar linhas</span>
            </button>
            <button
              type="button"
              onClick={onOpenPrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>
          </div>
        </div>

        {/* Barra de Adição Rápida (Docente + Disciplina atrelada ao código) */}
        {onAddDiscLineForDocente && (
          <div className="px-4 sm:px-5 py-2.5 bg-[var(--paper-0)] border-b border-[var(--hairline)] flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[var(--ink-2)] uppercase text-[10px] tracking-wider">
              Adicionar Linha:
            </span>
            <select
              aria-label="Docente para nova linha"
              value={newDocente}
              onChange={(e) => setNewDocente(e.target.value)}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs max-w-[210px]"
            >
              {state.docentes
                .filter((d) => d.ativo)
                .map((d) => (
                  <option key={d.id} value={d.nome}>
                    {d.nome}
                  </option>
                ))}
            </select>
            <select
              aria-label="Disciplina vinculada ao código"
              value={newDiscCod}
              onChange={(e) => setNewDiscCod(e.target.value)}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs max-w-[260px]"
            >
              {catalogGrad.map((d) => (
                <option key={d.codigo} value={d.codigo}>
                  {d.codigo} — {d.nome}
                </option>
              ))}
            </select>
            <select
              aria-label="Turno da nova linha"
              value={newTurno}
              onChange={(e) =>
                setNewTurno(
                  e.target.value as TurnoType | 'A critério da Comissão de Planejamento'
                )
              }
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1.5 text-xs"
            >
              <option value="Tarde">Vespertino</option>
              <option value="Noite">Noturno</option>
              <option value="A critério da Comissão de Planejamento">
                A critério da Comissão
              </option>
            </select>
            <select
              aria-label="Dia da nova linha"
              value={newDia}
              onChange={(e) => setNewDia(e.target.value as DiaSemana)}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1.5 text-xs"
            >
              {(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as DiaSemana[]).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const picked = catalogGrad.find((d) => d.codigo === newDiscCod);
                if (!newDocente || !picked) return;
                onAddDiscLineForDocente({
                  docenteNome: newDocente,
                  codigo: picked.codigo,
                  nome: picked.nome,
                  turno: newTurno,
                  diaPreferido: newDia,
                });
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Linha</span>
            </button>
          </div>
        )}

        {/* Batch Bar */}
        {selectedKeys.length > 0 && (
          <div className="bg-[var(--gold-soft)] border-b border-[var(--gold)]/50 px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#111D13] dark:text-[#F7ECC8]">
              {selectedKeys.length} linha(s) selecionada(s)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onDuplicateDiscRows(selectedTargets);
                  setSelectedKeys([]);
                }}
                className="inline-flex items-center gap-1 rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1 font-semibold cursor-pointer"
              >
                <Copy className="w-3 h-3" /> Duplicar selecionadas
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteDiscRows(selectedTargets);
                  setSelectedKeys([]);
                }}
                className="inline-flex items-center gap-1 rounded bg-red-600 text-white px-2.5 py-1 font-semibold cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Excluir selecionadas
              </button>
              <button
                type="button"
                onClick={() => setSelectedKeys([])}
                className="underline text-[var(--ink-1)] cursor-pointer"
              >
                Limpar
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto max-h-[65vh]">
          <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[680px]">
            <thead className="sticky top-0 z-10 bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
              <tr>
                <th className="py-2.5 px-3 w-8"></th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('docente')}
                    className="font-semibold uppercase text-[11px] cursor-pointer"
                  >
                    Docente {sortCol === 'docente' ? (sortDir === 'asc' ? '▲' : '▼') : '▲▼'}
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold uppercase text-[11px]">Código</th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('disciplina')}
                    className="font-semibold uppercase text-[11px] cursor-pointer"
                  >
                    Disciplina {sortCol === 'disciplina' ? (sortDir === 'asc' ? '▲' : '▼') : '▲▼'}
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('turno')}
                    className="font-semibold uppercase text-[11px] cursor-pointer"
                  >
                    Turno {sortCol === 'turno' ? (sortDir === 'asc' ? '▲' : '▼') : '▲▼'}
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold uppercase text-[11px]">Dia Preferido</th>
                <th className="py-2.5 px-3 font-semibold uppercase text-[11px] text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {groupedByDocente.map((group) =>
                group.rows.map((row, idxInGroup) => {
                  const rowKey = `${row.respId}|${row.discIdx}`;
                  const checked = selectedKeys.includes(rowKey);
                  return (
                    <tr key={rowKey} className="hover:bg-[var(--paper-0)]/60">
                      <td className="py-2 px-3">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar ${row.codigo} de ${group.docenteNome}`}
                          checked={checked}
                          onChange={() => toggleKey(rowKey)}
                        />
                      </td>
                      {idxInGroup === 0 && (
                        <td
                          rowSpan={group.rows.length}
                          className="py-2.5 px-2.5 align-top border-r border-[var(--hairline)] bg-[var(--paper-1)] w-44"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-semibold text-[var(--ink-0)]">
                                {group.docenteNome}
                              </div>
                              <div className="text-[11px] text-[var(--ink-2)] mt-0.5">
                                {group.rows.length}{' '}
                                {group.rows.length === 1 ? 'registro' : 'registros'}
                                {group.isSubstituto ? ' · Substituto' : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onAddDiscRowForDocente(group.respId, group.docenteNome)}
                              title={`Adicionar disciplina para ${group.docenteNome}`}
                              aria-label={`Adicionar linha de disciplina para ${group.docenteNome}`}
                              className="rounded border border-[#A9C78B] bg-[var(--brand-soft)] hover:bg-[#DCE9DC] text-[var(--accent-text)] px-1.5 py-0.5 text-xs font-bold cursor-pointer shrink-0"
                            >
                              +
                            </button>
                          </div>
                        </td>
                      )}
                      <td className="py-1.5 px-1.5">
                        <input
                          aria-label={`Código disciplina linha ${rowKey}`}
                          value={row.codigo}
                          onChange={(e) =>
                            onUpdateDiscCell(row.respId, row.discIdx, {
                              codigo: e.target.value.toUpperCase(),
                            })
                          }
                          className="w-20 rounded border border-transparent hover:border-[var(--hairline)] focus:border-[var(--brand)] bg-transparent px-1 py-1 font-mono-code text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        {(() => {
                          const matchedCat = catalogGrad.find(
                            (d) =>
                              toCodCompleto(d.codigo) === toCodCompleto(row.codigo) ||
                              d.codigo === row.codigo
                          );
                          const isCustom =
                            customRowKeys.includes(rowKey) ||
                            (!matchedCat && Boolean(row.nome || row.codigo));
                          return isCustom ? (
                            <div className="flex items-center gap-1">
                              <input
                                aria-label={`Nome disciplina linha ${rowKey}`}
                                value={row.nome}
                                onChange={(e) =>
                                  onUpdateDiscCell(row.respId, row.discIdx, { nome: e.target.value })
                                }
                                placeholder="Nome da disciplina..."
                                className="w-full min-w-[180px] rounded border border-[var(--hairline)] focus:border-[var(--brand)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomRowKeys((prev) => prev.filter((k) => k !== rowKey))
                                }
                                title="Voltar para lista oficial de disciplinas"
                                className="rounded border border-[var(--hairline)] px-1.5 py-1 text-[10px] text-[var(--ink-2)] hover:bg-[var(--paper-2)] cursor-pointer"
                              >
                                Lista
                              </button>
                            </div>
                          ) : (
                            <select
                              aria-label={`Disciplina linha ${rowKey}`}
                              value={matchedCat?.codigo || ''}
                              onChange={(e) => {
                                if (e.target.value === '__CUSTOM__') {
                                  setCustomRowKeys((prev) => [...prev, rowKey]);
                                  return;
                                }
                                const picked = catalogGrad.find((d) => d.codigo === e.target.value);
                                if (picked) {
                                  onUpdateDiscCell(row.respId, row.discIdx, {
                                    codigo: picked.codigo,
                                    nome: picked.nome,
                                  });
                                }
                              }}
                              className="w-full max-w-[280px] rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                            >
                              <option value="">— Selecionar disciplina —</option>
                              {catalogGrad.map((d) => (
                                <option key={d.codigo} value={d.codigo}>
                                  {d.nome}
                                </option>
                              ))}
                              <option value="__CUSTOM__">Outra (editar manualmente)...</option>
                            </select>
                          );
                        })()}
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          aria-label={`Turno linha ${rowKey}`}
                          value={
                            row.turno === 'Ambas'
                              ? 'A critério da Comissão de Planejamento'
                              : row.turno
                          }
                          onChange={(e) =>
                            onUpdateDiscCell(row.respId, row.discIdx, {
                              turno: e.target.value as
                                | TurnoType
                                | 'A critério da Comissão de Planejamento',
                            })
                          }
                          className="rounded border border-transparent hover:border-[var(--hairline)] bg-transparent px-1.5 py-1 text-xs"
                        >
                          <option value="Tarde">Vespertino</option>
                          <option value="Noite">Noturno</option>
                          <option value="A critério da Comissão de Planejamento">
                            A critério da Comissão de Planejamento
                          </option>
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          aria-label={`Dia preferido linha ${rowKey}`}
                          value={row.diaPreferido}
                          onChange={(e) =>
                            onUpdateDiscCell(row.respId, row.discIdx, {
                              diaPreferido: e.target.value as DiaSemana,
                            })
                          }
                          className="rounded border border-transparent hover:border-[var(--hairline)] bg-transparent px-1.5 py-1 text-xs"
                        >
                          {(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as DiaSemana[]).map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 px-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() =>
                            onDuplicateDiscRows([{ respId: row.respId, discIdx: row.discIdx }])
                          }
                          aria-label={`Duplicar linha ${row.codigo}`}
                          className="p-1 rounded border border-[var(--hairline)] hover:bg-[var(--paper-2)] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDeleteDiscRows([{ respId: row.respId, discIdx: row.discIdx }])
                          }
                          aria-label={`Excluir linha ${row.codigo}`}
                          className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
              {groupedByDocente.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-[var(--ink-2)]">
                    Nenhum registro encontrado para {semestre} com o filtro atual.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// Generic inline editor banner + wrapper for Optativas, Orientação, Pesquisa, Extensão, Licenças, Sugestões
export const MapaAbasEditaveis: React.FC<{
  tab: 'optativas' | 'orientacao' | 'pesquisa' | 'extensao' | 'licencas' | 'sugestoes';
  state: UnifiedOperationsState;
  semestre: string;
  docenteFilter: string;
  searchQuery: string;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onOpenColarModal: () => void;
  onOpenPrint: (orientacaoScope?: 'com_vagas' | 'sem_vagas') => void;
}> = ({
  tab,
  state,
  semestre,
  docenteFilter,
  searchQuery,
  onCommitState,
  onOpenColarModal,
  onOpenPrint,
}) => {
  const [optNucleoFilter, setOptNucleoFilter] = useState<string>('todos');
  const q = chaveNormalizada(searchQuery);
  const dF = chaveNormalizada(docenteFilter);

  const optNucleosDisponiveis = useMemo(() => {
    const base = new Set<string>([
      'Não tenho interesse.',
      'Vida Social e Formação Social Brasileira.',
      'Políticas Sociais e Serviço Social.',
      'Serviço Social, geração e classes sociais.',
      'Fundamentos do Serviço Social.',
    ]);
    (state.mapaOptativas || [])
      .filter((o) => o.semestre === semestre)
      .forEach((o) => {
        if (o.nucleo?.trim()) base.add(o.nucleo.trim());
      });
    return Array.from(base);
  }, [state.mapaOptativas, semestre]);

  const metaMap: Record<typeof tab, { titulo: string; desc: string }> = {
    optativas: {
      titulo: 'Optativas Solicitadas',
      desc: 'Interesses em tópicos variáveis por núcleo/ênfase e turno · sincronizado com a Fila de Optativas.',
    },
    orientacao: {
      titulo: 'Orientação (TCC & Pós-Graduação)',
      desc: 'Vagas para o próximo período, orientandos atuais, áreas/temas de interesse e justificativas.',
    },
    pesquisa: {
      titulo: 'Pesquisa (Núcleos, Grupos & Linhas)',
      desc: 'Edite pesquisadores/as, docentes externos e bolsistas diretamente na célula. Alertas detecta núcleos parecidos.',
    },
    extensao: {
      titulo: 'Extensão (Programas, Projetos & Cursos)',
      desc: 'Edite tipo da ação, coordenação, período e bolsa diretamente na célula.',
    },
    licencas: {
      titulo: 'Programação de Licenças',
      desc: 'Intenções de pós-doutorado e licenças capacitação/prêmio alimentam automaticamente o Planejamento.',
    },
    sugestoes: {
      titulo: 'Sugestões & Feedback Docente',
      desc: 'Contribuições encaminhadas pelos docentes no formulário semestral para deliberação do Colegiado.',
    },
  };

  const handleAdd = () => {
    const firstDoc = state.docentes[0]?.nome || 'Adriana Ramos';
    if (tab === 'optativas') {
      const novo: MapaOptativaRegistro = {
        id: `MOP-${Date.now()}`,
        semestre,
        docente: firstDoc,
        nucleo: 'Fundamentos',
        disciplinaOptativa: 'Nova Tópicos Variáveis',
        turno: 'Vespertino',
        confirmado: 'Não',
      };
      onCommitState(
        (prev) => ({ ...prev, mapaOptativas: [novo, ...(prev.mapaOptativas || [])] }),
        'Nova linha de optativa adicionada.'
      );
    } else if (tab === 'orientacao') {
      const novo: MapaOrientacaoRegistro = {
        id: `MOR-${Date.now()}`,
        semestre,
        docente: firstDoc,
        vagasProximoPeriodo: '2',
        orientandosGraduacao: 0,
        orientandosPos: 0,
        temas: 'Políticas Sociais; Questão Social',
        justificativa: '',
      };
      onCommitState(
        (prev) => ({ ...prev, mapaOrientacoes: [novo, ...(prev.mapaOrientacoes || [])] }),
        'Nova linha de orientação adicionada.'
      );
    } else if (tab === 'pesquisa') {
      const novo: MapaPesquisaProjeto = {
        id: `MPQ-${Date.now()}`,
        semestre,
        modalidade: 'Grupo / Núcleo',
        nucleoGrupo: 'Novo Núcleo / Grupo de Pesquisa',
        pesquisadores: [firstDoc],
        docentesExternos: [],
        linhasPesquisa: 'Questão Social e Serviço Social',
        possuiBolsistas: 'Não',
        tipoBolsa: '',
      };
      onCommitState(
        (prev) => ({ ...prev, mapaPesquisas: [novo, ...(prev.mapaPesquisas || [])] }),
        'Novo projeto/núcleo de pesquisa adicionado.'
      );
    } else if (tab === 'extensao') {
      const novo: MapaExtensaoAcao = {
        id: `MEX-${Date.now()}`,
        semestre,
        tipo: 'Projeto',
        tituloAcao: 'Nova Ação de Extensão SSN',
        coordenacao: [firstDoc],
        docentesExternos: [],
        periodoAcao: semestre,
        possuiBolsistas: 'Não',
        tipoBolsa: '',
      };
      onCommitState(
        (prev) => ({ ...prev, mapaExtensoes: [novo, ...(prev.mapaExtensoes || [])] }),
        'Nova ação de extensão adicionada.'
      );
    } else if (tab === 'licencas') {
      const novo: MapaLicencaRegistro = {
        id: `MLI-${Date.now()}`,
        semestre,
        docente: firstDoc,
        modalidade: 'Licença Capacitação',
        ano: semYear(semestre),
        especificacao: 'Previsão 90 dias',
      };
      onCommitState(
        (prev) => ({ ...prev, mapaLicencas: [novo, ...(prev.mapaLicencas || [])] }),
        'Nova programação de licença adicionada.'
      );
    } else {
      const novo: MapaSugestaoRegistro = {
        id: `MSU-${Date.now()}`,
        semestre,
        docente: firstDoc,
        sugestao: 'Nova sugestão departamental',
      };
      onCommitState(
        (prev) => ({ ...prev, mapaSugestoes: [novo, ...(prev.mapaSugestoes || [])] }),
        'Nova sugestão adicionada.'
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-[var(--brand-2)] text-white p-4 sm:px-5 border-b-2 border-[var(--gold)]">
        <h3 className="font-serif-editorial text-lg font-semibold">{metaMap[tab].titulo}</h3>
        <p className="text-xs text-[#DCE9DC] mt-0.5">{metaMap[tab].desc}</p>
      </div>

      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[var(--ink-0)]">
            {metaMap[tab].titulo} · {semestre}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tab === 'optativas' && (
              <select
                aria-label="Filtrar optativas por núcleo"
                value={optNucleoFilter}
                onChange={(e) => setOptNucleoFilter(e.target.value)}
                className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs"
              >
                <option value="todos">Todos os núcleos (inclui Não tenho interesse.)</option>
                {optNucleosDisponiveis.map((nuc) => (
                  <option key={nuc} value={nuc}>
                    {nuc}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleAdd}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Nova linha
            </button>
            <button
              type="button"
              onClick={onOpenColarModal}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" /> Colar linhas
            </button>
            {tab === 'orientacao' ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenPrint('com_vagas')}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--accent-text)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimir: Com interesse
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPrint('sem_vagas')}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--gold)]/60 bg-[var(--gold-soft)] text-[#111D13] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimir: Sem interesse + motivo
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onOpenPrint()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />{' '}
                {tab === 'licencas' ? 'Imprimir licenças programadas' : 'Imprimir'}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[65vh]">
          {tab === 'optativas' && (
            <table className="w-full border-collapse text-left text-xs min-w-[780px]">
              <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                <tr>
                  <th className="py-2.5 px-3">Docente</th>
                  <th className="py-2.5 px-3">Núcleo</th>
                  <th className="py-2.5 px-3">Disciplina Optativa</th>
                  <th className="py-2.5 px-3">Turno</th>
                  <th className="py-2.5 px-3">Confirmado</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {(state.mapaOptativas || [])
                  .filter(
                    (o) =>
                      o.semestre === semestre &&
                      (!dF || chaveNormalizada(o.docente) === dF) &&
                      (optNucleoFilter === 'todos' ||
                        chaveNormalizada(o.nucleo) === chaveNormalizada(optNucleoFilter)) &&
                      (!q ||
                        chaveNormalizada(
                          `${o.docente} ${o.nucleo} ${o.disciplinaOptativa} ${o.turno}`
                        ).includes(q))
                  )
                  .map((o) => (
                    <tr key={o.id} className="hover:bg-[var(--paper-0)]/60">
                      <td className="py-1.5 px-2 min-w-[210px]">
                        <DocenteSelectField
                          value={o.docente}
                          onChange={(v) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOptativas: (prev.mapaOptativas || []).map((x) =>
                                x.id === o.id ? { ...x, docente: v } : x
                              ),
                            }))
                          }
                          docentes={state.docentes}
                          compact
                          allowCustom
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={o.nucleo}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOptativas: (prev.mapaOptativas || []).map((x) =>
                                x.id === o.id ? { ...x, nucleo: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-36 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={o.disciplinaOptativa}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOptativas: (prev.mapaOptativas || []).map((x) =>
                                x.id === o.id ? { ...x, disciplinaOptativa: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-64 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          value={
                            o.turno === 'Ambas'
                              ? 'A critério da Comissão de Planejamento'
                              : o.turno
                          }
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOptativas: (prev.mapaOptativas || []).map((x) =>
                                x.id === o.id
                                  ? { ...x, turno: e.target.value as MapaOptativaRegistro['turno'] }
                                  : x
                              ),
                            }))
                          }
                          className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        >
                          <option value="Vespertino">Vespertino</option>
                          <option value="Noturno">Noturno</option>
                          <option value="A critério da Comissão de Planejamento">
                            A critério da Comissão de Planejamento
                          </option>
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          value={o.confirmado}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOptativas: (prev.mapaOptativas || []).map((x) =>
                                x.id === o.id
                                  ? { ...x, confirmado: e.target.value as 'Sim' | 'Não' }
                                  : x
                              ),
                            }))
                          }
                          className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold"
                        >
                          <option value="Sim">Sim</option>
                          <option value="Não">Não</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOptativas: (prev.mapaOptativas || []).filter((x) => x.id !== o.id),
                            }))
                          }
                          className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {tab === 'orientacao' && (
            <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[820px]">
              <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                <tr>
                  <th className="py-2.5 px-3">Docente</th>
                  <th className="py-2.5 px-3">Vagas Próx. Período</th>
                  <th className="py-2.5 px-3">Grad.</th>
                  <th className="py-2.5 px-3">Pós</th>
                  <th className="py-2.5 px-3">Temas / Justificativa</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {(state.mapaOrientacoes || [])
                  .filter(
                    (o) =>
                      o.semestre === semestre &&
                      (!dF || chaveNormalizada(o.docente) === dF) &&
                      (!q ||
                        chaveNormalizada(`${o.docente} ${o.temas} ${o.justificativa}`).includes(q))
                  )
                  .map((o) => (
                    <tr key={o.id} className="hover:bg-[var(--paper-0)]/60">
                      <td className="py-1.5 px-2 min-w-[210px]">
                        <DocenteSelectField
                          value={o.docente}
                          onChange={(v) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOrientacoes: (prev.mapaOrientacoes || []).map((x) =>
                                x.id === o.id ? { ...x, docente: v } : x
                              ),
                            }))
                          }
                          docentes={state.docentes}
                          compact
                          allowCustom
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={o.vagasProximoPeriodo}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOrientacoes: (prev.mapaOrientacoes || []).map((x) =>
                                x.id === o.id ? { ...x, vagasProximoPeriodo: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-24 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={0}
                          value={o.orientandosGraduacao}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOrientacoes: (prev.mapaOrientacoes || []).map((x) =>
                                x.id === o.id
                                  ? { ...x, orientandosGraduacao: Number(e.target.value) || 0 }
                                  : x
                              ),
                            }))
                          }
                          className="w-16 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={0}
                          value={o.orientandosPos}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOrientacoes: (prev.mapaOrientacoes || []).map((x) =>
                                x.id === o.id
                                  ? { ...x, orientandosPos: Number(e.target.value) || 0 }
                                  : x
                              ),
                            }))
                          }
                          className="w-16 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={o.temas || o.justificativa}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOrientacoes: (prev.mapaOrientacoes || []).map((x) =>
                                x.id === o.id
                                  ? o.vagasProximoPeriodo === 'Nenhum'
                                    ? { ...x, justificativa: e.target.value }
                                    : { ...x, temas: e.target.value }
                                  : x
                              ),
                            }))
                          }
                          className="w-80 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaOrientacoes: (prev.mapaOrientacoes || []).filter(
                                (x) => x.id !== o.id
                              ),
                            }))
                          }
                          className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {tab === 'pesquisa' && (
            <table className="w-full border-collapse text-left text-xs min-w-[960px]">
              <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                <tr>
                  <th className="py-2.5 px-3">Modalidade</th>
                  <th className="py-2.5 px-3">Núcleo / Grupo</th>
                  <th className="py-2.5 px-3">Pesquisadoras/es SSN</th>
                  <th className="py-2.5 px-3">Linhas de Pesquisa</th>
                  <th className="py-2.5 px-3">Bolsistas</th>
                  <th className="py-2.5 px-3">Tipo / Qtd Bolsa</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {(state.mapaPesquisas || [])
                  .filter(
                    (p) =>
                      p.semestre === semestre &&
                      (!dF ||
                        p.pesquisadores.some((n) => chaveNormalizada(n) === dF)) &&
                      (!q ||
                        chaveNormalizada(
                          `${p.modalidade || ''} ${p.nucleoGrupo} ${p.pesquisadores.join(' ')} ${p.linhasPesquisa}`
                        ).includes(q))
                  )
                  .sort((a, b) => {
                    const rankA =
                      a.modalidade === 'Projeto Isolado' || /projeto isolado/i.test(a.nucleoGrupo)
                        ? 1
                        : 0;
                    const rankB =
                      b.modalidade === 'Projeto Isolado' || /projeto isolado/i.test(b.nucleoGrupo)
                        ? 1
                        : 0;
                    if (rankA !== rankB) return rankA - rankB;
                    const docA = [...a.pesquisadores].sort((x, y) => x.localeCompare(y, 'pt-BR'))[0] || '';
                    const docB = [...b.pesquisadores].sort((x, y) => x.localeCompare(y, 'pt-BR'))[0] || '';
                    return docA.localeCompare(docB, 'pt-BR');
                  })
                  .map((p) => (
                    <tr key={p.id} className="hover:bg-[var(--paper-0)]/60">
                      <td className="py-1.5 px-2">
                        <select
                          aria-label={`Modalidade pesquisa ${p.id}`}
                          value={
                            p.modalidade === 'Projeto Isolado' ||
                            /projeto isolado/i.test(p.nucleoGrupo)
                              ? 'Projeto Isolado'
                              : 'Grupo / Núcleo'
                          }
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaPesquisas: (prev.mapaPesquisas || []).map((x) =>
                                x.id === p.id
                                  ? {
                                      ...x,
                                      modalidade: e.target.value as
                                        | 'Grupo / Núcleo'
                                        | 'Projeto Isolado',
                                    }
                                  : x
                              ),
                            }))
                          }
                          className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold"
                        >
                          <option value="Grupo / Núcleo">Grupo / Núcleo</option>
                          <option value="Projeto Isolado">Projeto Isolado</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={p.nucleoGrupo}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaPesquisas: (prev.mapaPesquisas || []).map((x) =>
                                x.id === p.id ? { ...x, nucleoGrupo: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-56 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold"
                        />
                        {p.grupoVisualId && (
                          <div className="mt-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                            Agrupado ({p.grupoVisualId})
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={p.pesquisadores.join('; ')}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaPesquisas: (prev.mapaPesquisas || []).map((x) =>
                                x.id === p.id
                                  ? {
                                      ...x,
                                      pesquisadores: e.target.value
                                        .split(/\s*;\s*/)
                                        .filter(Boolean),
                                    }
                                  : x
                              ),
                            }))
                          }
                          className="w-56 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={p.linhasPesquisa}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaPesquisas: (prev.mapaPesquisas || []).map((x) =>
                                x.id === p.id ? { ...x, linhasPesquisa: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-60 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          value={p.possuiBolsistas}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaPesquisas: (prev.mapaPesquisas || []).map((x) =>
                                x.id === p.id
                                  ? { ...x, possuiBolsistas: e.target.value as 'Sim' | 'Não' }
                                  : x
                              ),
                            }))
                          }
                          className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        >
                          <option value="Sim">Sim</option>
                          <option value="Não">Não</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={p.tipoBolsa}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaPesquisas: (prev.mapaPesquisas || []).map((x) =>
                                x.id === p.id ? { ...x, tipoBolsa: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-28 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaPesquisas: (prev.mapaPesquisas || []).filter(
                                (x) => x.id !== p.id
                              ),
                            }))
                          }
                          className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {tab === 'extensao' && (
            <table className="w-full border-collapse text-left text-xs min-w-[900px]">
              <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                <tr>
                  <th className="py-2.5 px-3">Tipo</th>
                  <th className="py-2.5 px-3">Título da Ação</th>
                  <th className="py-2.5 px-3">Coordenação SSN</th>
                  <th className="py-2.5 px-3">Período</th>
                  <th className="py-2.5 px-3">Bolsa</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {(state.mapaExtensoes || [])
                  .filter(
                    (e) =>
                      e.semestre === semestre &&
                      (!dF ||
                        e.coordenacao.some((n) => chaveNormalizada(n) === dF)) &&
                      (!q ||
                        chaveNormalizada(
                          `${e.tipo} ${e.tituloAcao} ${e.coordenacao.join(' ')}`
                        ).includes(q))
                  )
                  .sort((a, b) => {
                    const docA = [...a.coordenacao].sort((x, y) => x.localeCompare(y, 'pt-BR'))[0] || '';
                    const docB = [...b.coordenacao].sort((x, y) => x.localeCompare(y, 'pt-BR'))[0] || '';
                    return docA.localeCompare(docB, 'pt-BR');
                  })
                  .map((e) => (
                    <tr key={e.id} className="hover:bg-[var(--paper-0)]/60">
                      <td className="py-1.5 px-2">
                        <select
                          value={e.tipo}
                          onChange={(ev) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaExtensoes: (prev.mapaExtensoes || []).map((x) =>
                                x.id === e.id
                                  ? { ...x, tipo: ev.target.value as MapaExtensaoAcao['tipo'] }
                                  : x
                              ),
                            }))
                          }
                          className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold"
                        >
                          <option value="Programa">Programa</option>
                          <option value="Projeto">Projeto</option>
                          <option value="Curso">Curso</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={e.tituloAcao}
                          onChange={(ev) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaExtensoes: (prev.mapaExtensoes || []).map((x) =>
                                x.id === e.id ? { ...x, tituloAcao: ev.target.value } : x
                              ),
                            }))
                          }
                          className="w-64 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={e.coordenacao.join('; ')}
                          onChange={(ev) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaExtensoes: (prev.mapaExtensoes || []).map((x) =>
                                x.id === e.id
                                  ? {
                                      ...x,
                                      coordenacao: ev.target.value
                                        .split(/\s*;\s*/)
                                        .filter(Boolean),
                                    }
                                  : x
                              ),
                            }))
                          }
                          className="w-56 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={e.periodoAcao}
                          onChange={(ev) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaExtensoes: (prev.mapaExtensoes || []).map((x) =>
                                x.id === e.id ? { ...x, periodoAcao: ev.target.value } : x
                              ),
                            }))
                          }
                          className="w-36 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={e.tipoBolsa || e.possuiBolsistas}
                          onChange={(ev) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaExtensoes: (prev.mapaExtensoes || []).map((x) =>
                                x.id === e.id ? { ...x, tipoBolsa: ev.target.value } : x
                              ),
                            }))
                          }
                          className="w-28 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaExtensoes: (prev.mapaExtensoes || []).filter(
                                (x) => x.id !== e.id
                              ),
                            }))
                          }
                          className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {tab === 'licencas' && (
            <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[740px]">
              <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                <tr>
                  <th className="py-2.5 px-3">Docente</th>
                  <th className="py-2.5 px-3">Modalidade</th>
                  <th className="py-2.5 px-3">Ano</th>
                  <th className="py-2.5 px-3">Especificação</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {(state.mapaLicencas || [])
                  .filter(
                    (l) =>
                      l.semestre === semestre &&
                      (!dF || chaveNormalizada(l.docente) === dF) &&
                      (!q ||
                        chaveNormalizada(`${l.docente} ${l.modalidade} ${l.especificacao}`).includes(
                          q
                        ))
                  )
                  .map((l) => (
                    <tr key={l.id} className="hover:bg-[var(--paper-0)]/60">
                      <td className="py-1.5 px-2 min-w-[210px]">
                        <DocenteSelectField
                          value={l.docente}
                          onChange={(v) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaLicencas: (prev.mapaLicencas || []).map((x) =>
                                x.id === l.id ? { ...x, docente: v } : x
                              ),
                            }))
                          }
                          docentes={state.docentes}
                          compact
                          allowCustom
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={l.modalidade}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaLicencas: (prev.mapaLicencas || []).map((x) =>
                                x.id === l.id ? { ...x, modalidade: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-48 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={l.ano}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaLicencas: (prev.mapaLicencas || []).map((x) =>
                                x.id === l.id ? { ...x, ano: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-20 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          value={l.especificacao}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaLicencas: (prev.mapaLicencas || []).map((x) =>
                                x.id === l.id ? { ...x, especificacao: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-64 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaLicencas: (prev.mapaLicencas || []).filter((x) => x.id !== l.id),
                            }))
                          }
                          className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {tab === 'sugestoes' && (
            <table className="w-full border-collapse text-left text-xs min-w-[680px]">
              <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
                <tr>
                  <th className="py-2.5 px-3 w-64">Docente</th>
                  <th className="py-2.5 px-3">Sugestão Registrada</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {(state.mapaSugestoes || [])
                  .filter(
                    (s) =>
                      s.semestre === semestre &&
                      (!dF || chaveNormalizada(s.docente) === dF) &&
                      (!q || chaveNormalizada(`${s.docente} ${s.sugestao}`).includes(q))
                  )
                  .map((s) => (
                    <tr key={s.id} className="hover:bg-[var(--paper-0)]/60">
                      <td className="py-2 px-3 font-semibold">{s.docente}</td>
                      <td className="py-2 px-3">
                        <input
                          value={s.sugestao}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaSugestoes: (prev.mapaSugestoes || []).map((x) =>
                                x.id === s.id ? { ...x, sugestao: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-full rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onCommitState((prev) => ({
                              ...prev,
                              mapaSugestoes: (prev.mapaSugestoes || []).filter(
                                (x) => x.id !== s.id
                              ),
                            }))
                          }
                          className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

function semYear(semestre: string): string {
  return String(semestre || '2026.2').split('.')[0] || '2026';
}
