import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCheck,
  Info,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AlocacaoGrade,
  DiaSemana,
  EnsalamentoParams,
  SalaRegistro,
  TurnoType,
  UnifiedOperationsState,
} from '../../domain/types';
import { avaliarCapacidadeAlocacao } from '../../domain/integration';
import {
  avaliarCapacidadeEnsalamento2027,
  DEFAULT_ENSALAMENTO_PARAMS,
  isSalaTerceiroAndar,
  validarLoteEnsalamento,
} from '../../domain/ensalamento2027';
import { chaveNormalizada, toCodCurto } from '../../domain/normalization';

interface GradeUnificadaTabProps {
  state: UnifiedOperationsState;
  semestre: string;
  alocacoesSemestre: AlocacaoGrade[];
  sugestoesPreview?: AlocacaoGrade[];
  ensalamentoParams?: EnsalamentoParams;
  conflictingIds: Set<string>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  turnoView: 'Vespertino' | 'Noturno' | 'Todos';
  onTurnoViewChange: (t: 'Vespertino' | 'Noturno' | 'Todos') => void;
  onEditAlocacao: (alocacao: AlocacaoGrade) => void;
  onNewAlocacao: (preset?: { salaId?: string; dia?: DiaSemana; turno?: TurnoType; horario?: string }) => void;
  onCarregarSugestoes20271?: () => void;
  onAceitarSugestao?: (id: string) => void;
  onAceitarTodasSugestoes?: () => void;
  onDescartarSugestao?: (id: string) => void;
  onDescartarTodasSugestoes?: () => void;
  onAplicarAlivio?: (alocacao: AlocacaoGrade) => void;
  onMoverAlocacao?: (id: string, isSugestao: boolean, salaDestinoId: string, diaDestino: DiaSemana) => void;
}

const DIAS_GRADE: Array<{ dia: DiaSemana; label: string }> = [
  { dia: 'Seg', label: '2ª FEIRA' },
  { dia: 'Ter', label: '3ª FEIRA' },
  { dia: 'Qua', label: '4ª FEIRA' },
  { dia: 'Qui', label: '5ª FEIRA' },
  { dia: 'Sex', label: '6ª FEIRA' },
];

type PreviewFilterMode = 'todas' | 'sugestoes' | 'alertas' | 'sem_sala';

export const GradeUnificadaTab: React.FC<GradeUnificadaTabProps> = ({
  state,
  semestre,
  alocacoesSemestre,
  sugestoesPreview = [],
  ensalamentoParams,
  conflictingIds,
  searchQuery,
  onSearchChange,
  turnoView,
  onTurnoViewChange,
  onEditAlocacao,
  onNewAlocacao,
  onCarregarSugestoes20271,
  onAceitarSugestao,
  onAceitarTodasSugestoes,
  onDescartarSugestao,
  onDescartarTodasSugestoes,
  onAplicarAlivio,
  onMoverAlocacao,
}) => {
  const [openAtencaoSalaId, setOpenAtencaoSalaId] = useState<string | null>(null);
  const [previewFilter, setPreviewFilter] = useState<PreviewFilterMode>('todas');
  const [dragItem, setDragItem] = useState<{ id: string; isSugestao: boolean } | null>(null);
  const [hoverCellKey, setHoverCellKey] = useState<string | null>(null);

  const params = ensalamentoParams || state.ensalamentoParams || DEFAULT_ENSALAMENTO_PARAMS;

  const combinedItems = useMemo(() => {
    const manual = alocacoesSemestre.map((a) => ({ ...a, isSugestao: Boolean(a.isSugestao) }));
    const prevList = sugestoesPreview.map((s) => ({ ...s, isSugestao: true }));
    return [...manual, ...prevList];
  }, [alocacoesSemestre, sugestoesPreview]);

  const validacaoLote = useMemo(
    () => validarLoteEnsalamento(combinedItems, state, params),
    [combinedItems, state, params]
  );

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
    return combinedItems.filter((a) => {
      if (previewFilter === 'sugestoes' && !a.isSugestao) return false;
      if (previewFilter === 'sem_sala' && a.salaId && a.salaId !== 'SEM-SALA') return false;
      if (previewFilter === 'alertas') {
        const av = validacaoLote.byIdStatus.get(a.id);
        const hasIssue =
          conflictingIds.has(a.id) ||
          (av && av.status !== 'ok') ||
          (a.alertasValidacao && a.alertasValidacao.some((m) => /APERTO|BLOQUEAR|inativo|cadeira|Divergência/i.test(m)));
        if (!hasIssue) return false;
      }

      if (turnoView === 'Vespertino' && a.turno !== 'Tarde' && !/^1[46]/.test(a.horario)) {
        return false;
      }
      if (turnoView === 'Noturno' && a.turno !== 'Noite' && !/^18|^20/.test(a.horario)) {
        return false;
      }
      if (q) {
        const salaObj = state.salas.find((s) => s.id === a.salaId);
        const hay = chaveNormalizada(
          `${a.disciplinaCodigo} ${a.disciplinaNome} ${a.turma} ${a.docenteNome} ${a.salaId} ${salaObj?.codigo || ''} ${a.periodoCodigo || ''} ${a.enfase || ''} ${(a.alertasValidacao || []).join(' ')}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedItems, previewFilter, turnoView, searchQuery, state.salas, validacaoLote, conflictingIds]);

  const semSalaItems = useMemo(
    () => combinedItems.filter((a) => !a.salaId || a.salaId === 'SEM-SALA'),
    [combinedItems]
  );

  const salasRows = useMemo<SalaRegistro[]>(() => {
    const q = chaveNormalizada(searchQuery);
    const activeIds = new Set(filteredAlocs.map((a) => a.salaId));
    return [...state.salas]
      .filter((s) => {
        if (!q) {
          if (previewFilter === 'sugestoes' || previewFilter === 'alertas') {
            return activeIds.has(s.id);
          }
          return (
            !s.foraEnsalamento20271 ||
            activeIds.has(s.id)
          );
        }
        return activeIds.has(s.id) || chaveNormalizada(`${s.codigo} ${s.nome}`).includes(q);
      })
      .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
  }, [state.salas, filteredAlocs, searchQuery, previewFilter]);

  const defaultTurno: TurnoType = turnoView === 'Noturno' ? 'Noite' : 'Tarde';
  const defaultHorario = turnoView === 'Noturno' ? '18-22' : '14-18';

  const isDropValid = (sala: SalaRegistro, dia: DiaSemana) => {
    if ((sala.somenteTerca || isSalaTerceiroAndar(sala.codigo)) && dia !== 'Ter') return false;
    return true;
  };

  return (
    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] ssn-casarao-arch-top overflow-hidden">
      {/* Banner da Prévia Tracejada 2027.1 */}
      {sugestoesPreview.length > 0 && (
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--gold)]/60 bg-[var(--gold-soft)]/70 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="text-xs text-[#111D13] dark:text-[#FBF0CC] space-y-0.5">
            <div className="font-bold flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                Prévia revisável ({sugestoesPreview.length} sugestões tracejadas — NÃO salvas)
              </span>
              <span className="font-normal">
                · Folga {params.folgaPercentual}% · +{params.limiteExtrasPercentual}% extras
              </span>
            </div>
            <div className="tabular-nums text-[11px] opacity-90">
              {validacaoLote.aperto} APERTO · {validacaoLote.extras} com +cadeiras ·{' '}
              {validacaoLote.docentesInativos} docente(s) inativo(s) ·{' '}
              {validacaoLote.roomConflicts.length + validacaoLote.docConflicts.length} choque(s) ·{' '}
              {semSalaItems.length} sem sala
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onAceitarTodasSugestoes && (
              <button
                type="button"
                onClick={onAceitarTodasSugestoes}
                className="ssn-btn-press inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Aceitar todas</span>
              </button>
            )}
            {onDescartarTodasSugestoes && (
              <button
                type="button"
                onClick={onDescartarTodasSugestoes}
                className="ssn-btn-press inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white dark:bg-red-950/50 text-red-700 dark:text-red-200 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Descartar prévia</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Header Bar */}
      <div className="p-4 sm:px-5 border-b border-[var(--hairline)] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
            Grade Unificada · {semestre}
          </h3>
          <p className="text-xs text-[var(--ink-2)]">
            Arraste cartões para mover de sala/dia · 3xx apenas terça · AV teto rígido 60 · +10% cadeiras extras
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented Turno */}
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-0.5">
            {([
              { id: 'Vespertino', label: 'Tarde' },
              { id: 'Noturno', label: 'Noite' },
              { id: 'Todos', label: 'Todos' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onTurnoViewChange(t.id)}
                className={`ssn-btn-press px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  turnoView === t.id
                    ? 'bg-[var(--brand)] text-white'
                    : 'text-[var(--ink-1)] hover:bg-[var(--paper-2)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            aria-label="Filtrar disciplina, sala ou docente"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filtrar disciplina, sala ou docente..."
            className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs text-[var(--ink-0)] w-48 sm:w-56"
          />

          {onCarregarSugestoes20271 && sugestoesPreview.length === 0 && (
            <button
              type="button"
              onClick={onCarregarSugestoes20271}
              className="ssn-btn-press inline-flex items-center gap-1.5 rounded-lg border border-[var(--gold)] bg-[var(--gold-soft)] text-[#111D13] dark:text-[#FBF0CC] px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Prévia 2027.1 (73)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNewAlocacao({ turno: defaultTurno, horario: defaultHorario })}
            className="ssn-btn-press inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Alocação</span>
          </button>
        </div>
      </div>

      {/* Filtro rápido de prévia/alertas */}
      {sugestoesPreview.length > 0 && (
        <div className="px-4 sm:px-5 py-2 border-b border-[var(--hairline)] bg-[var(--paper-0)] flex flex-wrap items-center gap-1.5 text-xs">
          {([
            { id: 'todas', label: `Todas (${combinedItems.length})` },
            { id: 'sugestoes', label: `Só sugestões (${sugestoesPreview.length})` },
            {
              id: 'alertas',
              label: `Alertas / APERTO (${validacaoLote.aperto + validacaoLote.extras + validacaoLote.bloqueado})`,
            },
            { id: 'sem_sala', label: `Sem sala (${semSalaItems.length})` },
          ] as const).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setPreviewFilter(f.id)}
              className={`ssn-btn-press rounded-md px-2.5 py-1 text-[11px] font-semibold border cursor-pointer tabular-nums ${
                previewFilter === f.id
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                  : 'border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-1)] hover:bg-[var(--paper-2)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Pendências Sem Sala */}
      {semSalaItems.length > 0 && (
        <div className="px-4 sm:px-5 py-3 border-b border-red-200 bg-red-50/70 dark:bg-red-950/30 dark:border-red-800 space-y-1.5">
          <div className="text-xs font-bold text-red-800 dark:text-red-200">
            Turmas “Sem sala” ({semSalaItems.length}) — revise manualmente
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {semSalaItems.map((it) => (
              <div
                key={it.id}
                className="rounded-lg border border-red-300 dark:border-red-700 bg-[var(--paper-1)] px-3 py-2 text-xs flex items-start justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-[var(--ink-0)]">
                    {it.disciplinaCodigo} · {it.dia} {it.horario} · {it.docenteNome}
                  </div>
                  <div className="text-[11px] text-red-700 dark:text-red-300">
                    {it.motivoSemSala || 'Nenhuma sala comporta esta turma no horário'}
                  </div>
                </div>
                {onDescartarSugestao && it.isSugestao && (
                  <button
                    type="button"
                    onClick={() => onDescartarSugestao(it.id)}
                    className="text-[11px] underline text-[var(--ink-2)] cursor-pointer shrink-0"
                  >
                    Remover
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Matrix Table */}
      <div className="max-h-[68vh] overflow-auto">
        <table className="w-full table-fixed border-collapse text-left text-xs tabular-nums min-w-[920px]">
          <thead className="sticky top-0 z-20">
            <tr className="bg-[var(--brand-2)] text-white">
              <th className="py-3 px-2.5 font-semibold uppercase tracking-wide text-[11px] w-[11%] border-r border-white/15">
                Sala / Cap.
              </th>
              {DIAS_GRADE.map((d) => (
                <th
                  key={d.dia}
                  className="py-3 px-2.5 font-semibold uppercase tracking-wide text-[11px] w-[17.8%] border-r border-white/15 last:border-r-0"
                >
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--hairline)]">
            {salasRows.map((sala) => {
              const isAV = sala.codigo.toUpperCase() === 'AV';
              const capEfetiva = isAV ? 60 : sala.capacidade;
              const maxExtras = isAV ? 60 : Math.floor(capEfetiva * (1 + (params.limiteExtrasPercentual ?? 10) / 100));
              const salaAlocs = filteredAlocs.filter((a) => a.salaId === sala.id);
              const isTerceiro = Boolean(sala.somenteTerca || isSalaTerceiroAndar(sala.codigo));
              const isOpen = openAtencaoSalaId === sala.id;

              return (
                <tr key={sala.id} className="align-top hover:bg-[var(--paper-0)]/50">
                  <td className="p-3 border-r border-[var(--hairline)] bg-[var(--paper-1)]">
                    <div className="font-bold text-sm text-[var(--ink-0)]">{sala.codigo}</div>
                    <div className="text-[11px] text-[var(--ink-2)]">
                      {capEfetiva} lug.{!isAV ? ` (máx. ${maxExtras})` : ' rígido'}
                    </div>
                    {isTerceiro && (
                      <div className="text-[10px] font-semibold text-[var(--brand)] mt-0.5">
                        Só terça
                      </div>
                    )}

                    <div className="mt-1.5 relative">
                      <button
                        type="button"
                        onClick={() => setOpenAtencaoSalaId(isOpen ? null : sala.id)}
                        aria-expanded={isOpen}
                        className="ssn-btn-press inline-flex items-center gap-1 rounded border border-[var(--hairline-strong)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] text-[var(--ink-1)] px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
                      >
                        <Info className="w-3 h-3" />
                        <span>Info</span>
                      </button>

                      {isOpen && (
                        <div className="mt-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--paper-1)] shadow-md p-2 text-[11px] text-[var(--ink-0)] w-48 z-30 relative">
                          <div className="font-semibold text-[var(--brand-2)] dark:text-[var(--tea-green)] mb-0.5">
                            {sala.nome} · {capEfetiva} {isAV ? '(sem extras)' : `(+10% = ${maxExtras})`}
                          </div>
                          <div className="text-[var(--ink-1)]">
                            {sala.infraResumo || 'Consulte a aba Ensalamento'}
                          </div>
                          <div className="mt-1 text-[10px] text-[var(--ink-2)]">
                            Microfone: {sala.microfone === 'sim' ? 'Sim' : sala.microfone === 'nao' ? 'Não' : 'A confirmar'}
                          </div>
                        </div>
                      )}
                    </div>
                  </td>

                  {DIAS_GRADE.map(({ dia }) => {
                    const cellKey = `${sala.id}-${dia}`;
                    const items = salaAlocs
                      .filter((a) => a.dia === dia)
                      .sort((a, b) => a.horario.localeCompare(b.horario));
                    const dropOk = isDropValid(sala, dia);
                    const isHover = hoverCellKey === cellKey;
                    const bloqueada3xx = isTerceiro && dia !== 'Ter';

                    return (
                      <td
                        key={cellKey}
                        onDragOver={(e) => {
                          if (!dragItem) return;
                          e.preventDefault();
                          setHoverCellKey(cellKey);
                        }}
                        onDragLeave={() => {
                          if (hoverCellKey === cellKey) setHoverCellKey(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setHoverCellKey(null);
                          if (!dragItem || !onMoverAlocacao) return;
                          if (!dropOk) {
                            setDragItem(null);
                            return;
                          }
                          onMoverAlocacao(dragItem.id, dragItem.isSugestao, sala.id, dia);
                          setDragItem(null);
                        }}
                        className={`p-1.5 border-r border-[var(--hairline)] last:border-r-0 transition-colors ${
                          bloqueada3xx ? 'bg-[var(--paper-2)]/40' : ''
                        } ${
                          dragItem && isHover
                            ? dropOk
                              ? 'ssn-drop-target-valid'
                              : 'ssn-drop-target-invalid'
                            : ''
                        }`}
                      >
                        <div className="space-y-1.5">
                          {items.map((item) => {
                            const isEv = item.isEvento || item.periodoCodigo === 'EV';
                            const isSug = Boolean(item.isSugestao);
                            const isConf = conflictingIds.has(item.id);
                            const avalLeg = avaliarCapacidadeAlocacao(item, state.salas);
                            const aval27 = isSug
                              ? avaliarCapacidadeEnsalamento2027(item, state.salas, params)
                              : null;
                            const isAperto = aval27?.status === 'aperto';
                            const isBloq = aval27?.status === 'bloqueado';
                            const isExtras = aval27?.status === 'extras';
                            const isInativo = (item.alertasValidacao || []).some((m) =>
                              /Docente inativo/i.test(m)
                            );
                            const isEstFraca =
                              item.isOptativa ||
                              (item.observacaoEnsalamento || '').toLowerCase().includes('estimativa fraca');
                            const isSemFolga =
                              aval27?.semFolga ||
                              (item.observacaoEnsalamento || '').toLowerCase().includes('sem folga');
                            const hasDiv = (item.alertasValidacao || []).some((m) =>
                              /Divergência/i.test(m)
                            );
                            const demList =
                              demandaMapaPorCodigo.get(toCodCurto(item.disciplinaCodigo)) || [];

                            const cardTone = isConf || isBloq || isInativo
                              ? 'border-red-500 bg-red-50/85 dark:bg-red-950/40'
                              : isAperto
                              ? 'border-amber-600 bg-amber-50/90 dark:bg-amber-950/35'
                              : isEv
                              ? 'border-[var(--gold)] bg-[var(--gold-soft)]/80 dark:bg-[var(--gold)]/15'
                              : isSug
                              ? 'border-[var(--brand)] bg-[var(--brand-soft)]/45 hover:bg-[var(--brand-soft)]/75'
                              : 'border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)]';

                            return (
                              <div
                                key={item.id}
                                draggable={Boolean(onMoverAlocacao)}
                                onDragStart={() =>
                                  setDragItem({ id: item.id, isSugestao: isSug })
                                }
                                onDragEnd={() => {
                                  setDragItem(null);
                                  setHoverCellKey(null);
                                }}
                                className={`w-full text-left rounded-lg border px-2.5 py-2 block ${
                                  isSug ? 'ssn-suggestion-card' : ''
                                } ${cardTone}`}
                              >
                                <button
                                  type="button"
                                  onClick={() => onEditAlocacao(item)}
                                  className="w-full text-left cursor-pointer"
                                >
                                  <div className="font-bold text-[11px] text-[var(--ink-0)] leading-snug flex items-center justify-between gap-1">
                                    <span className="truncate font-mono-code">
                                      {item.disciplinaCodigo}
                                      {item.turma ? ` ${item.turma}` : ''}
                                    </span>
                                    <span className="font-semibold text-[10.5px] text-[var(--ink-2)] shrink-0">
                                      {item.horario}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[var(--ink-1)] font-medium leading-snug mt-0.5 line-clamp-2">
                                    {item.disciplinaNome}
                                  </div>
                                  <div className="text-[11px] text-[var(--ink-2)] mt-0.5 truncate">
                                    {item.docenteNome || 'Sem docente'}
                                  </div>

                                  {/* Linha numérica cheia: prev | com folga | teto 65 */}
                                  {!isEv && (
                                    <div className="mt-1 text-[10.5px] text-[var(--ink-2)] tabular-nums font-medium">
                                      Prev: <strong className="text-[var(--ink-0)]">{item.previsaoBase ?? item.alunosPrevistos}</strong>
                                      {' · '}Folga: <strong className="text-[var(--ink-0)]">{item.previsaoComFolga ?? aval27?.previsaoComFolga ?? item.alunosPrevistos}</strong>
                                      {' · '}Lim: 65
                                    </div>
                                  )}
                                </button>

                                {/* Badges sempre texto + cor */}
                                <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] font-semibold">
                                  {isSug && (
                                    <span className="text-[var(--brand)]">Sugestão</span>
                                  )}
                                  {isInativo && (
                                    <span className="rounded bg-red-600 text-white px-1.5 py-0.5 inline-flex items-center gap-0.5">
                                      <AlertTriangle className="w-2.5 h-2.5" />
                                      Inativo
                                    </span>
                                  )}
                                  {isConf && (
                                    <span className="rounded bg-red-600 text-white px-1.5 py-0.5">
                                      Choque
                                    </span>
                                  )}
                                  {isBloq && (
                                    <span className="rounded bg-red-700 text-white px-1.5 py-0.5">
                                      BLOQUEAR
                                    </span>
                                  )}
                                  {isAperto && (
                                    <span className="rounded bg-amber-600 text-white px-1.5 py-0.5">
                                      APERTO
                                    </span>
                                  )}
                                  {isExtras && aval27 && (
                                    <span className="rounded bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 px-1.5 py-0.5">
                                      +{aval27.cadeirasExtrasNecessarias} cad.
                                    </span>
                                  )}
                                  {!isSug && avalLeg.excesso > 0 && (
                                    <span className="rounded bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 px-1.5 py-0.5">
                                      +{avalLeg.excesso} lug.
                                    </span>
                                  )}
                                  {isSemFolga && (
                                    <span className="text-[var(--ink-2)]">· sem folga</span>
                                  )}
                                  {isEstFraca && (
                                    <span className="text-amber-700 dark:text-amber-300">· est. fraca</span>
                                  )}
                                  {hasDiv && (
                                    <span className="text-amber-800 dark:text-amber-300">· divergência</span>
                                  )}
                                  {demList.length > 0 && !isEv && !isSug && (
                                    <span className="text-[var(--brand)]">· {demList.length} no Mapa</span>
                                  )}
                                </div>

                                {/* Ações diretas nos cartões de sugestão tracejada */}
                                {isSug && (
                                  <div className="mt-1.5 pt-1.5 border-t border-[var(--hairline)] flex flex-wrap items-center gap-1.5">
                                    {onAceitarSugestao && (
                                      <button
                                        type="button"
                                        onClick={() => onAceitarSugestao(item.id)}
                                        className="ssn-btn-press inline-flex items-center gap-0.5 rounded bg-[var(--brand)] text-white px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                                      >
                                        <Check className="w-2.5 h-2.5" />
                                        Aceitar
                                      </button>
                                    )}
                                    {item.alivioSugerido && onAplicarAlivio && (
                                      <button
                                        type="button"
                                        onClick={() => onAplicarAlivio(item)}
                                        title={item.alivioSugerido.descricao}
                                        className="ssn-btn-press inline-flex items-center gap-0.5 rounded border border-[var(--gold)] bg-[var(--gold-soft)] text-[#111D13] px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                                      >
                                        <ArrowLeftRight className="w-2.5 h-2.5" />
                                        Alívio → {item.alivioSugerido.salaDestinoCodigo}
                                      </button>
                                    )}
                                    {onDescartarSugestao && (
                                      <button
                                        type="button"
                                        onClick={() => onDescartarSugestao(item.id)}
                                        className="text-[10px] text-[var(--ink-2)] hover:text-red-600 underline cursor-pointer ml-auto"
                                      >
                                        Descartar
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {!bloqueada3xx && (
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
                          )}
                          {bloqueada3xx && items.length === 0 && (
                            <div className="py-2 text-center text-[10px] text-[var(--ink-3)]">
                              só terça
                            </div>
                          )}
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
                Total exibido ({turnoView} · {semestre}) · {sugestoesPreview.length > 0 ? `${sugestoesPreview.length} sugestão(ões) em revisão` : 'grade confirmada'}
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
