import React, { useMemo, useState } from 'react';
import { Info, Mic, Plus } from 'lucide-react';
import {
  AlocacaoGrade,
  EnsalamentoParams,
  SalaRegistro,
  UnifiedOperationsState,
} from '../../domain/types';
import {
  DEFAULT_ENSALAMENTO_PARAMS,
  isEspacoAvancado,
  isSalaTerceiroAndar,
} from '../../domain/ensalamento2027';
import { chaveNormalizada } from '../../domain/normalization';
import { Previsao2027Panel } from './Previsao2027Panel';

interface EnsalamentoInfraTabProps {
  state: UnifiedOperationsState;
  semestre: string;
  alocacoesSemestre: AlocacaoGrade[];
  ensalamentoParams?: EnsalamentoParams;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onUpdateEspacoAvancado: (modulacao: 20 | 60 | 80) => void;
  onUpdateEnsalamentoParams?: (patch: Partial<EnsalamentoParams>) => void;
  onUpdateSalaMicrofone?: (salaId: string, status: SalaRegistro['microfone']) => void;
  onCarregarSugestoes73?: () => void;
  onGerarDistribuicaoAuto?: () => void;
  onEditAlocacao: (alocacao: AlocacaoGrade) => void;
  onNewAlocacao: (preset?: { salaId?: string }) => void;
}

const DIA_NUM_LABEL: Record<string, string> = {
  Seg: '2ª',
  Ter: '3ª',
  Qua: '4ª',
  Qui: '5ª',
  Sex: '6ª',
  Sáb: 'Sáb',
};

const DIA_ORDER: Record<string, number> = {
  Seg: 1,
  Ter: 2,
  Qua: 3,
  Qui: 4,
  Sex: 5,
  Sáb: 6,
};

export const EnsalamentoInfraTab: React.FC<EnsalamentoInfraTabProps> = ({
  state,
  semestre,
  alocacoesSemestre,
  ensalamentoParams,
  searchQuery,
  onSearchChange,
  onUpdateEspacoAvancado,
  onUpdateEnsalamentoParams,
  onUpdateSalaMicrofone,
  onCarregarSugestoes73,
  onGerarDistribuicaoAuto,
  onEditAlocacao,
  onNewAlocacao,
}) => {
  const [selectedSalaId, setSelectedSalaId] = useState<string>('ALL');
  const [expandedInfoSala, setExpandedInfoSala] = useState<string | null>(null);

  const espacoAvancado = state.salas.find((s) => s.codigo === 'AV');
  const effectiveParams: EnsalamentoParams = ensalamentoParams || {
    ...DEFAULT_ENSALAMENTO_PARAMS,
    ...(state.ensalamentoParams || {}),
  };

  const visibleSalas = useMemo(() => {
    const q = chaveNormalizada(searchQuery);
    return [...state.salas]
      .filter((s) => {
        if (selectedSalaId !== 'ALL' && s.id !== selectedSalaId) return false;
        if (q) {
          const alocs = alocacoesSemestre.filter((a) => a.salaId === s.id);
          const hay = chaveNormalizada(
            `${s.codigo} ${s.nome} ${s.bloco} ${s.infraResumo || ''} ${alocs
              .map((a) => `${a.disciplinaCodigo} ${a.disciplinaNome} ${a.docenteNome}`)
              .join(' ')}`
          );
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
  }, [state.salas, selectedSalaId, searchQuery, alocacoesSemestre]);

  return (
    <div className="space-y-4">
      {onUpdateEnsalamentoParams &&
        onUpdateSalaMicrofone &&
        onCarregarSugestoes73 &&
        onGerarDistribuicaoAuto && (
          <Previsao2027Panel
            state={state}
            params={effectiveParams}
            onUpdateParams={onUpdateEnsalamentoParams}
            onUpdateSalaMicrofone={onUpdateSalaMicrofone}
            onCarregarSugestoes73={onCarregarSugestoes73}
            onGerarDistribuicaoAuto={onGerarDistribuicaoAuto}
          />
        )}

      {/* Modulação Espaço Avançado: 20 com mesas / 60 sem mesas (cadeiras pretas) */}
      {espacoAvancado && (
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--ink-0)]">
              Modulação do Espaço Avançado (Anexo ESS · Código AV)
            </div>
            <div className="text-xs text-[var(--ink-2)]">
              20 lugares com mesas · 60 lugares sem mesas (apenas cadeiras pretas). Evitar uso · sem cadeiras extras.
            </div>
          </div>
          <div className="ssn-segmented" role="radiogroup" aria-label="Modulação do Espaço Avançado">
            {([
              { mod: 20 as const, label: '20 com mesas' },
              { mod: 60 as const, label: '60 sem mesas (cadeiras pretas)' },
            ]).map(({ mod, label }) => (
              <button
                key={mod}
                type="button"
                role="radio"
                aria-checked={Math.min(60, espacoAvancado.modulacaoEspacoAvancado ?? 60) === mod}
                onClick={() => onUpdateEspacoAvancado(mod)}
                className={`ssn-segmented-btn px-3 py-1.5 text-xs font-semibold cursor-pointer tabular-nums whitespace-nowrap ${
                  Math.min(60, espacoAvancado.modulacaoEspacoAvancado ?? 60) === mod
                    ? 'is-active'
                    : 'text-[var(--ink-1)] hover:text-[var(--ink-0)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[var(--hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
              Ensalamento & Infraestrutura {semestre}
            </h3>
            <p className="text-xs text-[var(--ink-2)]">
              {state.salas.length} salas oficiais (inclui 312 Pós contingencial, 313 Sem AC, Sala 303 preservada e Espaço Avançado modulável)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Selecionar sala no ensalamento"
              value={selectedSalaId}
              onChange={(e) => setSelectedSalaId(e.target.value)}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs font-semibold text-[var(--ink-0)]"
            >
              <option value="ALL">Todas as salas ({state.salas.length})</option>
              {state.salas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.codigo} — {s.nome} ({s.modulacaoEspacoAvancado ?? s.capacidade} lug.)
                </option>
              ))}
            </select>

            <input
              type="search"
              aria-label="Filtrar ensalamento por disciplina, sala ou docente"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filtrar disciplina, sala ou docente..."
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs text-[var(--ink-0)] w-52 sm:w-64"
            />

            <button
              type="button"
              onClick={() => onNewAlocacao()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Alocação</span>
            </button>
          </div>
        </div>

        <div className="max-h-[68vh] overflow-auto">
          <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[880px]">
            <thead className="sticky top-0 z-20">
              <tr className="bg-[var(--brand)] text-white">
                <th className="py-3 px-3 font-semibold uppercase text-[11px] w-36 border-r border-white/15">
                  Sala / Local
                </th>
                <th className="py-3 px-3 font-semibold uppercase text-[11px] w-28 border-r border-white/15">
                  Cap. & Atenção
                </th>
                <th className="py-3 px-3 font-semibold uppercase text-[11px] w-60 border-r border-white/15">
                  Infraestrutura {semestre}
                </th>
                <th className="py-3 px-3 font-semibold uppercase text-[11px] w-24 border-r border-white/15">
                  Ocupação
                </th>
                <th className="py-3 px-3 font-semibold uppercase text-[11px]">
                  Disciplinas na Sala (Clique para Editar)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {visibleSalas.map((sala) => {
                const capEfetiva = sala.modulacaoEspacoAvancado ?? sala.capacidade;
                const roomAlocs = alocacoesSemestre
                  .filter((a) => a.salaId === sala.id)
                  .sort(
                    (a, b) =>
                      (DIA_ORDER[a.dia] ?? 9) - (DIA_ORDER[b.dia] ?? 9) ||
                      a.horario.localeCompare(b.horario)
                  );

                const infraLabel =
                  sala.infraResumo ||
                  [
                    sala.ventilador ? 'Ventilador' : null,
                    sala.arCondicionado ? 'Ar' : 'Sem AC',
                    sala.datashowSemHdmi
                      ? 'Datashow s/ HDMI'
                      : sala.datashowSom
                      ? 'Datashow'
                      : 'Sem Datashow',
                    sala.caixaSom ? 'Caixa de Som' : 'Sem Som',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                const isOpen = expandedInfoSala === sala.id;
                const isAv = isEspacoAvancado(sala);
                const capTolerancia = isAv ? 60 : Math.floor(capEfetiva * 1.1);
                const onlyTue = Boolean(sala.somenteTerca || isSalaTerceiroAndar(sala.codigo));
                const micLabel =
                  sala.microfone === 'sim'
                    ? 'Microfone: Sim'
                    : sala.microfone === 'nao'
                    ? 'Microfone: Não'
                    : 'Microfone: A confirmar';

                return (
                  <tr key={sala.id} className="align-top hover:bg-[var(--paper-0)]/60">
                    <td className="p-3 border-r border-[var(--hairline)]">
                      <div className="font-bold text-sm text-[var(--ink-0)]">{sala.codigo}</div>
                      <div className="text-[11px] text-[var(--ink-2)]">{sala.bloco}</div>
                      {onlyTue && (
                        <span className="mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--gold-soft)] text-[var(--gold-ink)]">
                          Só terça
                        </span>
                      )}
                      {isAv && (
                        <span className="mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                          Evitar · s/ extras
                        </span>
                      )}
                    </td>

                    <td className="p-3 border-r border-[var(--hairline)]">
                      <div className="font-bold text-[var(--ink-0)]">
                        {isAv ? Math.min(60, capEfetiva) : capEfetiva} lug.
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedInfoSala(isOpen ? null : sala.id)}
                        className="mt-1 inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-200 px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                      >
                        <Info className="w-3 h-3" />
                        <span>Atenção</span>
                      </button>
                      {isOpen && (
                        <div className="mt-1 text-[10px] text-[var(--ink-2)]">
                          {isAv
                            ? 'Máximo rígido: 60 lugares (AV sem cadeiras extras).'
                            : `Máx. com tolerância +10%: ${capTolerancia} lugares.`}
                        </div>
                      )}
                    </td>

                    <td className="p-3 border-r border-[var(--hairline)] text-[var(--ink-1)]">
                      <div>{infraLabel}</div>
                      <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--ink-2)]">
                        <Mic className="w-3 h-3" />
                        <span>{micLabel}</span>
                      </div>
                      {sala.observacao && (
                        <div className="mt-1 text-[11px] text-[var(--ink-2)]">{sala.observacao}</div>
                      )}
                    </td>

                    <td className="p-3 border-r border-[var(--hairline)] font-semibold text-[var(--ink-0)] whitespace-nowrap">
                      {roomAlocs.length} de 10
                    </td>

                    <td className="p-3">
                      {roomAlocs.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => onNewAlocacao({ salaId: sala.id })}
                          className="text-xs text-[var(--ink-2)] hover:text-[var(--accent-text)] underline cursor-pointer"
                        >
                          Sala livre · + Alocar atividade
                        </button>
                      ) : (
                        <div className="space-y-1">
                          {roomAlocs.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => onEditAlocacao(a)}
                              className="block w-full text-left rounded px-2 py-0.5 hover:bg-[var(--paper-2)] text-xs text-[var(--ink-0)] cursor-pointer transition-colors"
                            >
                              <span className="text-[var(--ink-2)]">
                                {DIA_NUM_LABEL[a.dia] || a.dia} {a.horario}h
                              </span>{' '}
                              · <strong>{a.disciplinaCodigo}</strong>{' '}
                              <span className="text-[var(--ink-2)]">
                                ({a.periodoCodigo || (a.isOptativa ? 'OP' : a.turma || '—')})
                              </span>{' '}
                              · {a.docenteNome || a.enfase || a.disciplinaNome}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-[var(--gold-soft)] text-[#111D13] font-semibold border-t-2 border-[var(--gold)]">
                <td colSpan={3} className="py-2.5 px-3 text-xs">
                  Totais do Ensalamento ({semestre})
                </td>
                <td className="py-2.5 px-3 text-xs">
                  {alocacoesSemestre.length} aloc.
                </td>
                <td className="py-2.5 px-3 text-xs">
                  {visibleSalas.length} sala(s) exibida(s) · capacidade total modulada:{' '}
                  {visibleSalas.reduce(
                    (s, r) => s + (r.modulacaoEspacoAvancado ?? r.capacidade),
                    0
                  )}{' '}
                  lugares
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
