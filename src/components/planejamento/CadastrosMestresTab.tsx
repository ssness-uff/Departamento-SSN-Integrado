import React, { useState } from 'react';
import { GitMerge, Plus, Trash2 } from 'lucide-react';
import {
  DisciplinaCatalogo,
  DocenteRegraCH,
  DocenteRegistro,
  SalaRegistro,
  UnifiedOperationsState,
} from '../../domain/types';
import { chaveNormalizada, isDisciplinaOcultaTcc, toCodCompleto } from '../../domain/normalization';

interface CadastrosMestresTabProps {
  state: UnifiedOperationsState;
  searchQuery: string;
  onUpdateDocente: (id: string, patch: Partial<DocenteRegistro>) => void;
  onAddDocente: () => void;
  onDeleteDocente: (id: string) => void;
  onUpdateSala: (id: string, patch: Partial<SalaRegistro>) => void;
  onAddSala: () => void;
  onDeleteSala?: (id: string) => void;
  onUpdateDisciplina: (codigo: string, patch: Partial<DisciplinaCatalogo>) => void;
  onAddDisciplina: () => void;
  onDeleteDisciplina?: (codigo: string) => void;
  onUpdateRegraCH: (id: string, patch: Partial<DocenteRegraCH>) => void;
  onAddRegraCH: () => void;
  onOpenUnificacaoModal: () => void;
}

export const CadastrosMestresTab: React.FC<CadastrosMestresTabProps> = ({
  state,
  searchQuery,
  onUpdateDocente,
  onAddDocente,
  onDeleteDocente,
  onUpdateSala,
  onAddSala,
  onDeleteSala,
  onUpdateDisciplina,
  onAddDisciplina,
  onDeleteDisciplina,
  onUpdateRegraCH,
  onAddRegraCH,
  onOpenUnificacaoModal,
}) => {
  const [sub, setSub] = useState<'docentes' | 'salas' | 'disciplinas' | 'regras'>('docentes');
  const q = chaveNormalizada(searchQuery);

  const docentesFiltered = state.docentes.filter(
    (d) => !q || chaveNormalizada(`${d.nome} ${d.vinculo} ${d.cargoDescricao || ''}`).includes(q)
  );
  const salasFiltered = state.salas.filter(
    (s) => !q || chaveNormalizada(`${s.codigo} ${s.nome} ${s.bloco} ${s.infraResumo || ''}`).includes(q)
  );
  const discFiltered = state.disciplinasCatalogo.filter(
    (d) => !q || chaveNormalizada(`${d.codigo} ${d.nome} ${d.tipo}`).includes(q)
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'docentes', label: `Docentes (${state.docentes.length})` },
            { id: 'salas', label: `Salas (${state.salas.length})` },
            { id: 'disciplinas', label: `Disciplinas (${state.disciplinasCatalogo.length})` },
            { id: 'regras', label: `Regras de CH (${(state.regrasCH || []).length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSub(t.id as typeof sub)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                sub === t.id
                  ? 'bg-[var(--brand)] text-white border-[var(--brand)]'
                  : 'bg-[var(--paper-0)] text-[var(--ink-1)] border-[var(--hairline)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenUnificacaoModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--gold)] bg-[var(--gold-soft)] text-[#111D13] hover:bg-[#EFE0AE] px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <GitMerge className="w-3.5 h-3.5" />
            <span>Unificar Cadastros (Drive/Sheets/Docs)</span>
          </button>

          {sub === 'docentes' && (
            <button
              type="button"
              onClick={onAddDocente}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Novo Docente
            </button>
          )}
          {sub === 'salas' && (
            <button
              type="button"
              onClick={onAddSala}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Nova Sala
            </button>
          )}
          {sub === 'disciplinas' && (
            <button
              type="button"
              onClick={onAddDisciplina}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Nova Disciplina
            </button>
          )}
          {sub === 'regras' && (
            <button
              type="button"
              onClick={onAddRegraCH}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Nova Regra CH
            </button>
          )}
        </div>
      </div>

      {/* DOCENTES CRUD */}
      {sub === 'docentes' && (
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
          <div className="max-h-[62vh] overflow-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[820px]">
              <thead className="sticky top-0 bg-[var(--brand)] text-white">
                <tr>
                  <th className="py-2.5 px-3 font-semibold uppercase text-[11px]">Nome Institucional (Sem SIAPE/CPF)</th>
                  <th className="py-2.5 px-3 font-semibold uppercase text-[11px]">Vínculo</th>
                  <th className="py-2.5 px-3 font-semibold uppercase text-[11px]">Cargo / Função</th>
                  <th className="py-2.5 px-3 font-semibold uppercase text-[11px]">Regra Gestão</th>
                  <th className="py-2.5 px-3 font-semibold uppercase text-[11px]">CH Máx. Custom</th>
                  <th className="py-2.5 px-3 font-semibold uppercase text-[11px]">Ativo</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {docentesFiltered.map((d) => (
                  <tr key={d.id} className="hover:bg-[var(--paper-0)]/60">
                    <td className="py-1.5 px-2">
                      <input
                        aria-label={`Nome docente ${d.id}`}
                        value={d.nome}
                        onChange={(e) => onUpdateDocente(d.id, { nome: e.target.value })}
                        className="w-60 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-medium"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <select
                        aria-label={`Vínculo de ${d.nome}`}
                        value={d.vinculo}
                        onChange={(e) =>
                          onUpdateDocente(d.id, {
                            vinculo: e.target.value as 'efetivo' | 'substituto',
                          })
                        }
                        className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                      >
                        <option value="efetivo">Efetivo</option>
                        <option value="substituto">Substituto</option>
                      </select>
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        aria-label={`Cargo descrição de ${d.nome}`}
                        value={d.cargoDescricao || ''}
                        onChange={(e) => onUpdateDocente(d.id, { cargoDescricao: e.target.value })}
                        placeholder="Sem cargo"
                        className="w-44 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <select
                        aria-label={`Regra de gestão de ${d.nome}`}
                        value={d.cargoGestao || 'nenhum'}
                        onChange={(e) =>
                          onUpdateDocente(d.id, {
                            cargoGestao: e.target.value as DocenteRegistro['cargoGestao'],
                          })
                        }
                        className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                      >
                        <option value="nenhum">Padrão (12h)</option>
                        <option value="chefia">Chefia (4h)</option>
                        <option value="direcao">Direção (4h)</option>
                        <option value="coordenacao">Coordenação (8h)</option>
                      </select>
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        min={0}
                        max={20}
                        aria-label={`CH custom de ${d.nome}`}
                        value={d.chMaximaCustom ?? ''}
                        onChange={(e) =>
                          onUpdateDocente(d.id, {
                            chMaximaCustom:
                              e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                        placeholder="Auto"
                        className="w-16 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="checkbox"
                        aria-label={`Ativo ${d.nome}`}
                        checked={d.ativo}
                        onChange={(e) => onUpdateDocente(d.id, { ativo: e.target.checked })}
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteDocente(d.id)}
                        aria-label={`Remover docente ${d.nome}`}
                        className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SALAS CRUD */}
      {sub === 'salas' && (
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
          <div className="max-h-[62vh] overflow-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[880px]">
              <thead className="sticky top-0 bg-[var(--brand)] text-white">
                <tr>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Código</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Nome / Bloco</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Capacidade</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">AC</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Ventilador</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Datashow</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Caixa Som</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Observação / Infraestrutura</th>
                  {onDeleteSala && <th className="py-2.5 px-3 text-right uppercase text-[11px]">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {salasFiltered.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--paper-0)]/60">
                    <td className="py-1.5 px-2 font-bold">{s.codigo}</td>
                    <td className="py-1.5 px-2">
                      <input
                        aria-label={`Nome sala ${s.codigo}`}
                        value={s.nome}
                        onChange={(e) => onUpdateSala(s.id, { nome: e.target.value })}
                        className="w-32 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs mr-1"
                      />
                      <input
                        aria-label={`Bloco sala ${s.codigo}`}
                        value={s.bloco}
                        onChange={(e) => onUpdateSala(s.id, { bloco: e.target.value })}
                        className="w-36 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="number"
                        min={5}
                        max={200}
                        aria-label={`Capacidade sala ${s.codigo}`}
                        value={s.capacidade}
                        onChange={(e) =>
                          onUpdateSala(s.id, { capacidade: Number(e.target.value) || 40 })
                        }
                        className="w-16 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs font-semibold"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Ar condicionado sala ${s.codigo}`}
                        checked={s.arCondicionado}
                        onChange={(e) => onUpdateSala(s.id, { arCondicionado: e.target.checked })}
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Ventilador sala ${s.codigo}`}
                        checked={Boolean(s.ventilador)}
                        onChange={(e) => onUpdateSala(s.id, { ventilador: e.target.checked })}
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Datashow sala ${s.codigo}`}
                        checked={s.datashowSom}
                        onChange={(e) => onUpdateSala(s.id, { datashowSom: e.target.checked })}
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Caixa de som sala ${s.codigo}`}
                        checked={Boolean(s.caixaSom)}
                        onChange={(e) => onUpdateSala(s.id, { caixaSom: e.target.checked })}
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        aria-label={`Infraestrutura sala ${s.codigo}`}
                        value={s.infraResumo || s.observacao || ''}
                        onChange={(e) => onUpdateSala(s.id, { infraResumo: e.target.value })}
                        className="w-60 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                      />
                    </td>
                    {onDeleteSala && (
                      <td className="py-1.5 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteSala(s.id)}
                          aria-label={`Remover sala ${s.codigo}`}
                          className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DISCIPLINAS CRUD */}
      {sub === 'disciplinas' && (
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
          <div className="max-h-[62vh] overflow-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[780px]">
              <thead className="sticky top-0 bg-[var(--brand)] text-white">
                <tr>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Código</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Nome da Disciplina</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Tipo</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">CH</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Período</th>
                  <th className="py-2.5 px-3 uppercase text-[11px]">Regra Formulário</th>
                  {onDeleteDisciplina && <th className="py-2.5 px-3 text-right uppercase text-[11px]">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {discFiltered.map((d) => {
                  const ocultaTcc = isDisciplinaOcultaTcc(toCodCompleto(d.codigo));
                  return (
                    <tr key={d.codigo} className="hover:bg-[var(--paper-0)]/60">
                      <td className="py-1.5 px-2 font-mono-code font-semibold">{d.codigo}</td>
                      <td className="py-1.5 px-2">
                        <input
                          aria-label={`Nome disciplina ${d.codigo}`}
                          value={d.nome}
                          onChange={(e) => onUpdateDisciplina(d.codigo, { nome: e.target.value })}
                          className="w-80 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          aria-label={`Tipo disciplina ${d.codigo}`}
                          value={d.tipo}
                          onChange={(e) =>
                            onUpdateDisciplina(d.codigo, {
                              tipo: e.target.value as DisciplinaCatalogo['tipo'],
                            })
                          }
                          className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        >
                          <option value="obrigatoria">Obrigatória</option>
                          <option value="optativa">Optativa</option>
                          <option value="estagio">Estágio/SAE</option>
                          <option value="tcc">TCC</option>
                          <option value="externa">Externa</option>
                          <option value="evento">Evento</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          aria-label={`CH disciplina ${d.codigo}`}
                          value={d.chSemanal}
                          onChange={(e) =>
                            onUpdateDisciplina(d.codigo, {
                              chSemanal: Number(e.target.value) === 2 ? 2 : 4,
                            })
                          }
                          className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        >
                          <option value={2}>2h</option>
                          <option value={4}>4h</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={1}
                          max={10}
                          aria-label={`Período sugerido ${d.codigo}`}
                          value={d.periodoSugerido ?? ''}
                          onChange={(e) =>
                            onUpdateDisciplina(d.codigo, {
                              periodoSugerido: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                          className="w-14 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-xs">
                        {ocultaTcc ? (
                          <span className="rounded bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-semibold">
                            Oculta no Formulário
                          </span>
                        ) : (
                          <span className="text-[var(--ink-2)]">Visível</span>
                        )}
                      </td>
                      {onDeleteDisciplina && (
                        <td className="py-1.5 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteDisciplina(d.codigo)}
                            aria-label={`Remover disciplina ${d.codigo}`}
                            className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REGRAS CH */}
      {sub === 'regras' && (
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 space-y-3">
          {(state.regrasCH || []).map((r) => (
            <div
              key={r.id}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3"
            >
              <input
                aria-label={`Cargo da regra ${r.id}`}
                value={r.cargo}
                onChange={(e) => onUpdateRegraCH(r.id, { cargo: e.target.value })}
                className="sm:col-span-4 rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs font-semibold"
              />
              <input
                type="number"
                min={0}
                max={20}
                aria-label={`CH máxima regra ${r.id}`}
                value={r.chMaxima}
                onChange={(e) =>
                  onUpdateRegraCH(r.id, { chMaxima: Number(e.target.value) || 0 })
                }
                className="sm:col-span-2 rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs font-bold"
              />
              <input
                aria-label={`Descrição regra ${r.id}`}
                value={r.descricao}
                onChange={(e) => onUpdateRegraCH(r.id, { descricao: e.target.value })}
                className="sm:col-span-6 rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
