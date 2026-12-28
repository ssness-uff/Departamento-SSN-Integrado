import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCheck,
  Inbox,
  Info,
  LayoutGrid,
  Move,
  Plus,
  Trash2,
  X,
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
  computeResumoCriticoGrade,
  DEFAULT_ENSALAMENTO_PARAMS,
  expandHorarioSlots,
  isDocentePlaceholder,
  isEspacoAvancado,
  isSalaTerceiroAndar,
  sugerirSalasAlivio,
  validarLoteEnsalamento,
} from '../../domain/ensalamento2027';
import { chaveNormalizada, toCodCurto } from '../../domain/normalization';
import { canonicalizarNomeCadastro } from '../../domain/unification';
import { Button, SegmentedControl } from '../shared/Controls';

const FIXED_BLOCKS = ['14-16', '16-18', '14-18', '18-20', '20-22', '18-22'] as const;
type DropTone = 'pref' | 'free' | 'conflict' | 'blocked';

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
  onMoverAlocacao?: (
    id: string,
    isSugestao: boolean,
    salaDestinoId: string,
    diaDestino: DiaSemana,
    horarioDestino?: string
  ) => void;
  onDeleteAlocacao?: (id: string, isSugestao: boolean) => void;
}

const DIAS_GRADE: Array<{ dia: DiaSemana; label: string }> = [
  { dia: 'Seg', label: '2ª FEIRA' },
  { dia: 'Ter', label: '3ª FEIRA' },
  { dia: 'Qua', label: '4ª FEIRA' },
  { dia: 'Qui', label: '5ª FEIRA' },
  { dia: 'Sex', label: '6ª FEIRA' },
];

type PreviewFilterMode = 'todas' | 'sugestoes' | 'aperto' | 'choques' | 'alertas' | 'sem_sala';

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
  onDeleteAlocacao,
}) => {
  const [openAtencaoSalaId, setOpenAtencaoSalaId] = useState<string | null>(null);
  const [previewFilter, setPreviewFilter] = useState<PreviewFilterMode>('todas');
  const [dragItem, setDragItem] = useState<{ id: string; isSugestao: boolean } | null>(null);
  const [hoverCellKey, setHoverCellKey] = useState<string | null>(null);
  const [hoverVirtual, setHoverVirtual] = useState(false);
  const [virtualModalOpen, setVirtualModalOpen] = useState(false);
  const [moveTargetItem, setMoveTargetItem] = useState<AlocacaoGrade | null>(null);
  const [moveSalaId, setMoveSalaId] = useState<string>('');
  const [moveDia, setMoveDia] = useState<DiaSemana>('Ter');
  const [moveHorario, setMoveHorario] = useState<string>('18-22');

  React.useEffect(() => {
    if (!virtualModalOpen && !moveTargetItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVirtualModalOpen(false);
        setMoveTargetItem(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [virtualModalOpen, moveTargetItem]);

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

  const allConflictingIds = useMemo(() => {
    const ids = new Set<string>(conflictingIds);
    for (const c of validacaoLote.roomConflicts) {
      for (const id of c.ids) ids.add(id);
    }
    for (const c of validacaoLote.docConflicts) {
      for (const id of c.ids) ids.add(id);
    }
    return ids;
  }, [conflictingIds, validacaoLote.roomConflicts, validacaoLote.docConflicts]);

  const resumoCritico = useMemo(
    () => computeResumoCriticoGrade(validacaoLote, allConflictingIds),
    [validacaoLote, allConflictingIds]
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
      if (previewFilter === 'aperto') {
        const av = validacaoLote.byIdStatus.get(a.id);
        if (!av || (av.status !== 'aperto' && av.status !== 'bloqueado')) return false;
      }
      if (previewFilter === 'choques' && !allConflictingIds.has(a.id)) return false;
      if (previewFilter === 'alertas') {
        const av = validacaoLote.byIdStatus.get(a.id);
        const hasIssue =
          allConflictingIds.has(a.id) ||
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
    }, [combinedItems, previewFilter, turnoView, searchQuery, state.salas, validacaoLote, allConflictingIds]);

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
          if (previewFilter === 'sugestoes' || previewFilter === 'alertas' || previewFilter === 'aperto' || previewFilter === 'choques') {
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

  const docentePrefMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const r of state.respostasFormulario.filter((x) => x.semestre === semestre)) {
      const docKey = chaveNormalizada(canonicalizarNomeCadastro(r.docenteNome, state.docenteAliasMap));
      if (!docKey) continue;
      for (const d of r.disciplinasSelecionadas) {
        const key = `${docKey}|${toCodCurto(d.codigo)}`;
        const set = map.get(key) || new Set<string>();
        if (d.diaPreferido) set.add(d.diaPreferido);
        map.set(key, set);
      }
    }
    return map;
  }, [state.respostasFormulario, state.docenteAliasMap, semestre]);

  const evaluateDropTarget = (
    item: AlocacaoGrade,
    sala: SalaRegistro,
    dia: DiaSemana,
    horarioOverride?: string
  ): { tone: DropTone; reason: string } => {
    const hor = horarioOverride || item.horario;
    if ((sala.somenteTerca || isSalaTerceiroAndar(sala.codigo)) && dia !== 'Ter') {
      return { tone: 'blocked', reason: `Sala ${sala.codigo} (3º andar) disponível apenas na terça` };
    }
    const base = item.previsaoBase ?? item.alunosPrevistos;
    const isAv = isEspacoAvancado(sala);
    const maxCap = isAv
      ? Math.min(60, sala.modulacaoEspacoAvancado ?? 60)
      : Math.floor(sala.capacidade * (1 + (params.limiteExtrasPercentual ?? 10) / 100));
    if (!item.isEvento && base > maxCap) {
      return { tone: 'blocked', reason: `Não cabe: ${base} alunos > máx. ${maxCap} (${sala.codigo})` };
    }

    const slots = expandHorarioSlots(hor);
    const docKey = isDocentePlaceholder(item.docenteNome)
      ? ''
      : chaveNormalizada(canonicalizarNomeCadastro(item.docenteNome, state.docenteAliasMap));

    const hasRoomConflict = combinedItems.some(
      (other) =>
        other.id !== item.id &&
        other.salaId === sala.id &&
        other.dia === dia &&
        expandHorarioSlots(other.horario).some((sh) => slots.includes(sh))
    );
    const hasDocConflict =
      Boolean(docKey) &&
      !item.isEvento &&
      combinedItems.some((other) => {
        if (other.id === item.id || other.dia !== dia || other.isEvento) return false;
        if (isDocentePlaceholder(other.docenteNome)) return false;
        const ok = chaveNormalizada(canonicalizarNomeCadastro(other.docenteNome, state.docenteAliasMap));
        return ok === docKey && expandHorarioSlots(other.horario).some((sh) => slots.includes(sh));
      });
    if (hasRoomConflict || hasDocConflict) {
      return {
        tone: 'conflict',
        reason: hasRoomConflict
          ? `Conflito de sala em ${sala.codigo} (${dia} ${hor}) — permitido com aviso`
          : `Conflito de horário docente (${dia} ${hor}) — permitido com aviso`,
      };
    }

    const prefDays = docKey
      ? docentePrefMap.get(`${docKey}|${toCodCurto(item.disciplinaCodigo)}`)
      : undefined;
    if (prefDays && prefDays.has(dia)) {
      return { tone: 'pref', reason: `Preferência do docente (${dia})` };
    }
    return { tone: 'free', reason: 'Livre fora da preferência informada' };
  };

  const activeDragObj = useMemo(
    () => (dragItem ? combinedItems.find((x) => x.id === dragItem.id) || null : null),
    [dragItem, combinedItems]
  );

  const findBestFreeRoom = (
    item: AlocacaoGrade,
    excludedSlotKeys?: Set<string>
  ): { sala: SalaRegistro; dia: DiaSemana; horario: string; tone: DropTone } | null => {
    const base = item.previsaoBase ?? item.alunosPrevistos;
    const elegiveis = state.salas
      .filter((s) => !s.foraEnsalamento20271)
      .sort((a, b) => {
        const avA = isEspacoAvancado(a) ? 1 : 0;
        const avB = isEspacoAvancado(b) ? 1 : 0;
        if (avA !== avB) return avA - avB; // evitar AV até o final
        return a.capacidade - b.capacidade; // menor sala que comporte
      });

    const prefDiaOrder: DiaSemana[] = [
      item.dia,
      ...DIAS_GRADE.map((d) => d.dia).filter((d) => d !== item.dia),
    ];

    let bestFallback: { sala: SalaRegistro; dia: DiaSemana; horario: string; tone: DropTone } | null = null;
    for (const dia of prefDiaOrder) {
      for (const sala of elegiveis) {
        const slotKey = `${sala.id}|${dia}|${item.horario}`;
        if (excludedSlotKeys?.has(slotKey)) continue;
        const ev = evaluateDropTarget(item, sala, dia, item.horario);
        if (ev.tone === 'pref') {
          const cap = isEspacoAvancado(sala) ? Math.min(60, sala.modulacaoEspacoAvancado ?? 60) : sala.capacidade;
          if (cap >= base || !bestFallback) {
            return { sala, dia, horario: item.horario, tone: 'pref' };
          }
        }
        if (ev.tone === 'free' && !bestFallback) {
          bestFallback = { sala, dia, horario: item.horario, tone: 'free' };
        }
      }
    }
    return bestFallback;
  };

  const handleAutoDistribuirSalaVirtual = () => {
    if (!onMoverAlocacao) return;
    const usedSlots = new Set<string>();
    for (const it of semSalaItems) {
      const match = findBestFreeRoom(it, usedSlots);
      if (match) {
        usedSlots.add(`${match.sala.id}|${match.dia}|${match.horario}`);
        onMoverAlocacao(it.id, Boolean(it.isSugestao), match.sala.id, match.dia, match.horario);
      }
    }
  };

  const openClickMoveModal = (item: AlocacaoGrade) => {
    setMoveTargetItem(item);
    if (!item.salaId || item.salaId === 'SEM-SALA') {
      const best = findBestFreeRoom(item);
      setMoveSalaId(best?.sala.id || 'SEM-SALA');
      setMoveDia(best?.dia || item.dia);
      setMoveHorario(best?.horario || item.horario);
      return;
    }
    setMoveSalaId(item.salaId);
    setMoveDia(item.dia);
    setMoveHorario(item.horario);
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
                className="ssn-btn-press ssn-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Aceitar todas</span>
              </button>
            )}
            {onDescartarTodasSugestoes && (
              <button
                type="button"
                onClick={onDescartarTodasSugestoes}
                className="ssn-btn-press ssn-btn-danger inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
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
        <div className="min-w-0">
          <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
            Grade Unificada · {semestre}
          </h3>
          <p className="text-xs text-[var(--ink-2)]">
            Arraste ou clique em “Mover” (duração fixa) · verde pref. · amarelo livre · vermelho conflito · cinza bloqueado
          </p>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
          {/* Segmented Turno */}
          <SegmentedControl
            ariaLabel="Filtrar turno da Grade"
            value={turnoView}
            onChange={onTurnoViewChange}
            options={[
              { id: 'Vespertino', label: 'Tarde' },
              { id: 'Noturno', label: 'Noite' },
              { id: 'Todos', label: 'Todos' },
            ]}
          />

          <input
            type="search"
            aria-label="Filtrar disciplina, sala ou docente"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filtrar sala ou docente..."
            className="h-9 rounded-lg border border-[var(--line-2)] bg-[var(--paper-0)] px-3 text-xs text-[var(--ink-0)] w-44 focus-visible:outline-2 focus-visible:outline-[var(--brand)] focus-visible:outline-offset-1"
          />

          {onCarregarSugestoes20271 && sugestoesPreview.length === 0 && (
            <Button
              variant="secondary"
              size="md"
              onClick={onCarregarSugestoes20271}
              leftIcon={<LayoutGrid className="w-3.5 h-3.5 text-[var(--gold-ink)]" />}
            >
              Prévia 2027.1 (73)
            </Button>
          )}

          <Button
            variant={semSalaItems.length > 0 ? 'save' : 'secondary'}
            size="md"
            onClick={() => setVirtualModalOpen(true)}
            leftIcon={<Inbox className="w-3.5 h-3.5" />}
            title="Abrir Sala Virtual de Espera (turmas sem sala definida)"
            className="tabular-nums"
          >
            {`Sala Virtual (${semSalaItems.length})`}
          </Button>

          <Button
            variant="primary"
            size="md"
            onClick={() => onNewAlocacao({ salaId: 'SEM-SALA', turno: defaultTurno, horario: defaultHorario })}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Nova Alocação
          </Button>
        </div>
      </div>

      {/* Legenda de cores ativa durante o arraste */}
      {activeDragObj && (
        <div className="px-4 sm:px-5 py-2 border-b border-[var(--hairline)] bg-[var(--paper-0)] flex flex-wrap items-center gap-3 text-[11px] font-semibold">
          <span className="text-[var(--ink-0)]">
            Movendo: <span className="font-mono-code">{activeDragObj.disciplinaCodigo}</span> ({activeDragObj.horario})
          </span>
          <span className="text-[#2E6B4F]">■ Preferência</span>
          <span className="text-[#9A710B]">■ Livre</span>
          <span className="text-[#DC2626]">■ Conflito (com aviso)</span>
          <span className="text-[#64748B]">■ Não cabe / Bloqueado</span>
        </div>
      )}

      {/* Filtro rápido de prévia, APERTO e conflitos */}
      {(sugestoesPreview.length > 0 || resumoCritico.turmasComAlerta > 0) && (
        <div className="px-4 sm:px-5 py-2 border-b border-[var(--hairline)] bg-[var(--paper-0)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtros rápidos da Grade">
            {([
              { id: 'todas' as const, label: `Todas (${combinedItems.length})`, show: true, tone: 'neutral' as const },
              { id: 'sugestoes' as const, label: `Só sugestões (${sugestoesPreview.length})`, show: sugestoesPreview.length > 0, tone: 'neutral' as const },
              {
                id: 'aperto' as const,
                label: `APERTO / Bloqueio (${resumoCritico.aperto + resumoCritico.bloqueado})`,
                show: resumoCritico.aperto + resumoCritico.bloqueado > 0,
                tone: 'warning' as const,
              },
              {
                id: 'choques' as const,
                label: `Choques (${resumoCritico.choquesSala + resumoCritico.choquesDocente})`,
                show: resumoCritico.choquesSala + resumoCritico.choquesDocente > 0,
                tone: 'danger' as const,
              },
              {
                id: 'alertas' as const,
                label: `Todos os alertas (${resumoCritico.turmasComAlerta})`,
                show: resumoCritico.turmasComAlerta > 0,
                tone: 'neutral' as const,
              },
              { id: 'sem_sala' as const, label: `Sem sala (${semSalaItems.length})`, show: semSalaItems.length > 0, tone: 'warning' as const },
            ]).filter((f) => f.show).map((f) => {
              const isActive = previewFilter === f.id;
              const activeCls =
                f.tone === 'danger'
                  ? 'border-red-700 bg-red-700 text-white dark:bg-red-800 dark:border-red-600'
                  : f.tone === 'warning'
                  ? 'border-amber-700 bg-amber-700 text-white dark:bg-amber-600 dark:border-amber-500'
                  : 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-2)] dark:text-[#A9D9C0]';
              const idleCls =
                f.tone === 'danger'
                  ? 'border-[var(--line-1)] bg-[var(--paper-1)] text-red-700 dark:text-red-300 hover:bg-[var(--paper-2)] hover:border-red-400/60'
                  : f.tone === 'warning'
                  ? 'border-[var(--line-1)] bg-[var(--paper-1)] text-amber-800 dark:text-amber-300 hover:bg-[var(--paper-2)] hover:border-amber-500/60'
                  : 'border-[var(--line-1)] bg-[var(--paper-1)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] hover:border-[var(--line-2)]';
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setPreviewFilter(f.id)}
                  className={`ssn-btn-press rounded-md px-2.5 py-1 text-[11px] font-semibold border cursor-pointer whitespace-nowrap tabular-nums ${
                    isActive ? activeCls : idleCls
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          {resumoCritico.maiorDeficitFolga > 0 && (
            <span className="text-[11px] text-amber-900 dark:text-amber-200 font-medium tabular-nums">
              Maior déficit de folga: {resumoCritico.maiorDeficitFolga} lug.
            </span>
          )}
        </div>
      )}

      {/* Sala Virtual de Espera (Drop target + Mini Painel) */}
      {(semSalaItems.length > 0 || Boolean(activeDragObj)) && (
        <div
          onDragOver={(e) => {
            if (!dragItem || !onMoverAlocacao) return;
            e.preventDefault();
            setHoverVirtual(true);
          }}
          onDragLeave={() => setHoverVirtual(false)}
          onDrop={(e) => {
            e.preventDefault();
            setHoverVirtual(false);
            if (!dragItem || !onMoverAlocacao) return;
            onMoverAlocacao(
              dragItem.id,
              dragItem.isSugestao,
              'SEM-SALA',
              activeDragObj?.dia || 'Seg',
              activeDragObj?.horario
            );
            setDragItem(null);
          }}
          className={`px-4 sm:px-5 py-3 border-b transition-colors space-y-2 ${
            hoverVirtual
              ? 'border-[var(--gold)] bg-[var(--gold-soft)]/90'
              : semSalaItems.length > 0
              ? 'border-[var(--gold)]/60 bg-[var(--gold-soft)]/45 dark:bg-[var(--gold)]/10'
              : 'border-dashed border-[var(--hairline-strong)] bg-[var(--paper-0)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#111D13] dark:text-[#FBF0CC] flex items-center gap-1.5">
              <Inbox className="w-4 h-4 text-[var(--gold-ink)]" />
              <span>
                Sala Virtual · Em espera ({semSalaItems.length})
              </span>
              <span className="font-normal text-[var(--ink-2)] hidden sm:inline">
                — {activeDragObj ? 'solte aqui para retirar da sala e eliminar choque' : 'arraste para a grade ou resolva pelo popup'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {semSalaItems.length > 0 && onMoverAlocacao && (
                <button
                  type="button"
                  onClick={handleAutoDistribuirSalaVirtual}
                  className="ssn-btn-press ssn-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span>Distribuir livres</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setVirtualModalOpen(true)}
                className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              >
                <span>Resolver em Popup</span>
              </button>
            </div>
          </div>

          {semSalaItems.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {semSalaItems.slice(0, 8).map((it) => {
                const best = findBestFreeRoom(it);
                return (
                  <div
                    key={it.id}
                    draggable={Boolean(onMoverAlocacao)}
                    onDragStart={() =>
                      setDragItem({ id: it.id, isSugestao: Boolean(it.isSugestao) })
                    }
                    onDragEnd={() => {
                      setDragItem(null);
                      setHoverCellKey(null);
                    }}
                    className="min-w-[230px] max-w-[260px] shrink-0 rounded-lg border border-dashed border-[var(--gold)] bg-[var(--paper-1)] px-2.5 py-2 text-xs space-y-1 cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono-code font-bold text-[11px] text-[var(--ink-0)] truncate">
                        {it.disciplinaCodigo}{it.turma ? ` ${it.turma}` : ''}
                      </span>
                      <span className="text-[10.5px] font-semibold text-[var(--ink-2)] shrink-0">
                        {it.dia} {it.horario}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--ink-1)] truncate">
                      {it.docenteNome || 'A definir'} · {it.previsaoBase ?? it.alunosPrevistos} al.
                    </div>
                    <div className="flex items-center gap-1.5 pt-1 border-t border-[var(--hairline)]">
                      {best && onMoverAlocacao && (
                        <button
                          type="button"
                          onClick={() =>
                            onMoverAlocacao(
                              it.id,
                              Boolean(it.isSugestao),
                              best.sala.id,
                              best.dia,
                              best.horario
                            )
                          }
                          className="ssn-btn-press ssn-btn-primary rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                          title={`Alocar na sala livre ${best.sala.codigo} (${best.dia} ${best.horario})`}
                        >
                          → {best.sala.codigo}
                        </button>
                      )}
                      {onMoverAlocacao && (
                        <button
                          type="button"
                          onClick={() => openClickMoveModal(it)}
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--ink-2)] hover:text-[var(--brand)] cursor-pointer"
                        >
                          <Move className="w-2.5 h-2.5" />
                          <span>Alocar</span>
                        </button>
                      )}
                      {(onDeleteAlocacao || (onDescartarSugestao && it.isSugestao)) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onDeleteAlocacao) onDeleteAlocacao(it.id, Boolean(it.isSugestao));
                            else if (onDescartarSugestao && it.isSugestao) onDescartarSugestao(it.id);
                          }}
                          aria-label={`Excluir ${it.disciplinaCodigo} da Sala Virtual`}
                          title="Excluir turma (Ctrl+Z desfaz)"
                          className="ml-auto rounded p-0.5 text-[var(--ink-2)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {semSalaItems.length > 8 && (
                <button
                  type="button"
                  onClick={() => setVirtualModalOpen(true)}
                  className="min-w-[110px] shrink-0 rounded-lg border border-dashed border-[var(--gold)] bg-[var(--paper-1)]/80 hover:bg-[var(--paper-1)] px-3 py-2 text-xs font-semibold text-[var(--ink-1)] cursor-pointer"
                >
                  +{semSalaItems.length - 8} em espera
                  <div className="text-[10px] font-normal text-[var(--ink-2)]">Ver todas</div>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Unified Matrix Table — quadro de horários impresso */}
      <div className="max-h-[68vh] overflow-auto">
        <table className="w-full table-fixed border-collapse text-left text-xs tabular-nums min-w-[920px]">
          <thead className="sticky top-0 z-20">
            <tr className="bg-[var(--brand-2)] text-white border-b-2 border-[var(--gold)]">
              <th className="py-3 px-2.5 font-extrabold uppercase tracking-wider text-[11px] w-[11%] border-r border-white/20">
                Sala / Cap.
              </th>
              {DIAS_GRADE.map((d) => (
                <th
                  key={d.dia}
                  className="py-3 px-2.5 font-extrabold uppercase tracking-wider text-[11px] w-[17.8%] border-r border-white/20 last:border-r-0"
                >
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--line-2)]">
            {salasRows.map((sala) => {
              const isAV = sala.codigo.toUpperCase() === 'AV';
              const capEfetiva = isAV ? 60 : sala.capacidade;
              const maxExtras = isAV ? 60 : Math.floor(capEfetiva * (1 + (params.limiteExtrasPercentual ?? 10) / 100));
              const salaAlocs = filteredAlocs.filter((a) => a.salaId === sala.id);
              const isTerceiro = Boolean(sala.somenteTerca || isSalaTerceiroAndar(sala.codigo));
              const isOpen = openAtencaoSalaId === sala.id;

              return (
                <tr key={sala.id} className="align-top hover:bg-[var(--paper-0)]/50">
                  <td className="p-3 ssn-timetable-cell bg-[var(--paper-2)]/40">
                    <div className="font-mono-code font-bold text-sm text-[var(--ink-0)]">{sala.codigo}</div>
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
                    const dropEval = activeDragObj ? evaluateDropTarget(activeDragObj, sala, dia) : null;
                    const dropOk = dropEval ? dropEval.tone !== 'blocked' : true;
                    const isHover = hoverCellKey === cellKey;
                    const bloqueada3xx = isTerceiro && dia !== 'Ter';
                    const dropClass =
                      dropEval && isHover
                        ? dropEval.tone === 'pref'
                          ? 'ssn-drop-pref'
                          : dropEval.tone === 'free'
                          ? 'ssn-drop-free'
                          : dropEval.tone === 'conflict'
                          ? 'ssn-drop-conflict'
                          : 'ssn-drop-blocked'
                        : dropEval && dropEval.tone === 'pref'
                        ? 'ssn-drop-pref opacity-90'
                        : '';

                    return (
                      <td
                        key={cellKey}
                        title={dropEval && isHover ? dropEval.reason : undefined}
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
                        className={`p-1.5 ssn-timetable-cell transition-colors ${
                          bloqueada3xx ? 'bg-[var(--paper-2)]/40' : ''
                        } ${dropClass}`}
                      >
                        <div className="space-y-1.5">
                          {items.map((item) => {
                            const isEv = item.isEvento || item.periodoCodigo === 'EV';
                            const isSug = Boolean(item.isSugestao);
                            const isConf = allConflictingIds.has(item.id);
                            const avalLeg = avaliarCapacidadeAlocacao(item, state.salas);
                            const aval27 = validacaoLote.byIdStatus.get(item.id) || null;
                            const isAperto = !isEv && aval27?.status === 'aperto';
                            const isBloq = !isEv && aval27?.status === 'bloqueado';
                            const isExtras = !isEv && aval27?.status === 'extras';
                            const alivioAoVivo =
                              !item.alivioSugerido && !isEv && (isAperto || isBloq || isConf)
                                ? sugerirSalasAlivio(item, combinedItems, state.salas, params, 1)[0] || null
                                : null;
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
                              ? 'border-red-600 bg-red-50/90 dark:bg-red-950/45'
                              : isAperto
                              ? 'border-amber-600 bg-amber-50/95 dark:bg-amber-950/40 ring-1 ring-amber-500/35'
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
                                    <span className="font-mono-code font-bold text-[10.5px] text-[var(--ink-0)] tabular-nums shrink-0">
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
                                    <span className="rounded bg-red-700 text-white px-1.5 py-0.5 tabular-nums">
                                      BLOQUEAR{aval27 && aval27.deficitFolga > 0 ? ` · -${aval27.deficitFolga} lug.` : ''}
                                    </span>
                                  )}
                                  {isAperto && (
                                    <span className="rounded bg-amber-700 text-white px-1.5 py-0.5 tabular-nums">
                                      APERTO{aval27 && aval27.deficitFolga > 0 ? ` · faltam ${aval27.deficitFolga}` : ''}
                                    </span>
                                  )}
                                  {isExtras && aval27 && (
                                    <span className="rounded bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 px-1.5 py-0.5 tabular-nums">
                                      +{aval27.cadeirasExtrasNecessarias} cad.
                                    </span>
                                  )}
                                  {!isSug && !isAperto && !isBloq && !isExtras && avalLeg.excesso > 0 && (
                                    <span className="rounded bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 px-1.5 py-0.5 tabular-nums">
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

                                {/* Ações diretas: Mover por clique + aceitar/alívio/descartar em sugestões */}
                                <div className="mt-1.5 pt-1.5 border-t border-[var(--hairline)] flex flex-wrap items-center gap-1.5">
                                  {isSug && onAceitarSugestao && (
                                    <button
                                      type="button"
                                      onClick={() => onAceitarSugestao(item.id)}
                                      className="ssn-btn-press ssn-btn-primary inline-flex items-center gap-0.5 rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                                    >
                                      <Check className="w-2.5 h-2.5" />
                                      Aceitar
                                    </button>
                                  )}
                                  {isSug && item.alivioSugerido && onAplicarAlivio && (
                                    <button
                                      type="button"
                                      onClick={() => onAplicarAlivio(item)}
                                      title={item.alivioSugerido.descricao}
                                      className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                                    >
                                      <ArrowLeftRight className="w-2.5 h-2.5" />
                                      Alívio → {item.alivioSugerido.salaDestinoCodigo}
                                    </button>
                                  )}
                                  {!item.alivioSugerido && alivioAoVivo && onMoverAlocacao && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onMoverAlocacao(
                                          item.id,
                                          isSug,
                                          alivioAoVivo.salaId,
                                          item.dia,
                                          item.horario
                                        )
                                      }
                                      title={`${alivioAoVivo.motivo} (reversível com Ctrl+Z)`}
                                      className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                                    >
                                      <ArrowLeftRight className="w-2.5 h-2.5" />
                                      Alívio → {alivioAoVivo.salaCodigo}
                                    </button>
                                  )}
                                  {onMoverAlocacao && (
                                    <button
                                      type="button"
                                      onClick={() => openClickMoveModal(item)}
                                      className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--ink-2)] hover:text-[var(--brand)] cursor-pointer"
                                      title="Mover esta turma por clique (sem arrastar)"
                                    >
                                      <Move className="w-2.5 h-2.5" />
                                      Mover
                                    </button>
                                  )}
                                  {(onDeleteAlocacao || (isSug && onDescartarSugestao)) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (onDeleteAlocacao) {
                                          onDeleteAlocacao(item.id, isSug);
                                        } else if (isSug && onDescartarSugestao) {
                                          onDescartarSugestao(item.id);
                                        }
                                      }}
                                      aria-label={`Excluir ${item.disciplinaCodigo}${item.turma ? ` ${item.turma}` : ''}`}
                                      title={isSug ? 'Descartar sugestão' : 'Excluir da grade (Desfazer Ctrl+Z)'}
                                      className="ml-auto inline-flex items-center justify-center rounded p-1 text-[var(--ink-2)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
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

      {/* Modal acessível para mover turma por clique (alternativa ao arrastar) */}
      {moveTargetItem && onMoverAlocacao && (() => {
        const isDestVirtual = !moveSalaId || moveSalaId === 'SEM-SALA';
        const destSala = isDestVirtual
          ? null
          : state.salas.find((s) => s.id === moveSalaId) || null;
        const previewEval = isDestVirtual
          ? {
              tone: 'free' as DropTone,
              reason: 'Enviar para a Sala Virtual (remove conflito de sala até definir alocação)',
            }
          : destSala
          ? evaluateDropTarget(moveTargetItem, destSala, moveDia, moveHorario)
          : { tone: 'blocked' as DropTone, reason: 'Selecione uma sala válida' };
        const toneBadge =
          previewEval.tone === 'pref'
            ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
            : previewEval.tone === 'free'
            ? 'bg-amber-100 text-amber-900 border-amber-400'
            : previewEval.tone === 'conflict'
            ? 'bg-red-100 text-red-900 border-red-400'
            : 'bg-slate-200 text-slate-800 border-slate-400';

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mover turma na Grade Unificada"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setMoveTargetItem(null)}
          >
            <div
              className="ssn-menu-pop w-full max-w-md rounded-2xl border border-[var(--line-2)] bg-[var(--layer-raised)] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 bg-[var(--brand-2)] text-white flex items-center justify-between">
                <span className="font-serif-editorial text-sm font-bold">
                  Mover {moveTargetItem.disciplinaCodigo} · {moveTargetItem.docenteNome}
                </span>
                <button
                  type="button"
                  onClick={() => setMoveTargetItem(null)}
                  aria-label="Fechar"
                  className="p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-[var(--ink-1)] mb-1">Sala de destino</label>
                  <select
                    value={moveSalaId}
                    onChange={(e) => setMoveSalaId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line-2)] bg-[var(--paper-0)] px-3 py-2 text-xs"
                  >
                    <option value="SEM-SALA">
                      Sala Virtual (Em espera — sem sala definida)
                    </option>
                    {state.salas
                      .filter((s) => !s.foraEnsalamento20271)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.codigo} — {s.nome} ({isEspacoAvancado(s) ? Math.min(60, s.modulacaoEspacoAvancado ?? 60) : s.capacidade} lug.{s.somenteTerca || isSalaTerceiroAndar(s.codigo) ? ' · só terça' : ''})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--ink-1)] mb-1">Dia</label>
                  <div className="ssn-segmented w-full justify-between">
                    {DIAS_GRADE.map(({ dia }) => (
                      <button
                        key={dia}
                        type="button"
                        onClick={() => setMoveDia(dia)}
                        className={`ssn-segmented-btn flex-1 py-1.5 text-xs font-semibold cursor-pointer ${
                          moveDia === dia ? 'is-active' : 'text-[var(--ink-2)]'
                        }`}
                      >
                        {dia}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--ink-1)] mb-1">Bloco fixo</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {FIXED_BLOCKS.map((blk) => (
                      <button
                        key={blk}
                        type="button"
                        onClick={() => setMoveHorario(blk)}
                        className={`ssn-btn-press rounded-lg border py-1.5 font-mono-code text-xs font-semibold cursor-pointer ${
                          moveHorario === blk
                            ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                            : 'border-[var(--line-1)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)]'
                        }`}
                      >
                        {blk}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={`rounded-lg border px-3 py-2 font-semibold ${toneBadge}`}>
                  {previewEval.reason}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hairline)]">
                  <button
                    type="button"
                    onClick={() => setMoveTargetItem(null)}
                    className="ssn-btn-secondary ssn-btn-press rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={previewEval.tone === 'blocked'}
                    onClick={() => {
                      onMoverAlocacao(
                        moveTargetItem.id,
                        Boolean(moveTargetItem.isSugestao),
                        moveSalaId,
                        moveDia,
                        moveHorario
                      );
                      setMoveTargetItem(null);
                    }}
                    className="ssn-btn-primary ssn-btn-press rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    {previewEval.tone === 'conflict' ? 'Mover mesmo assim' : 'Confirmar movimento'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Popup da Sala Virtual de Espera (alocação em lote sem cair na Sala 201) */}
      {virtualModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sala Virtual de Espera"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setVirtualModalOpen(false)}
        >
          <div
            className="ssn-menu-pop w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl border border-[var(--line-2)] bg-[var(--layer-raised)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[var(--brand-2)] text-white flex items-center justify-between gap-2">
              <div>
                <h3 className="font-serif-editorial text-base font-bold flex items-center gap-2">
                  <Inbox className="w-4 h-4 text-[var(--gold)]" />
                  <span>Sala Virtual de Espera ({semSalaItems.length}) · {semestre}</span>
                </h3>
                <p className="text-[11px] text-[#C2DBC9]">
                  Turmas sem sala ficam aqui — nunca mais caem automaticamente na Sala 201.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVirtualModalOpen(false)}
                aria-label="Fechar Sala Virtual"
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-2.5 border-b border-[var(--hairline)] bg-[var(--paper-0)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-[var(--ink-2)]">
                Aloque uma a uma com verificação de choque ou clique em <strong>Distribuir livres</strong>.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVirtualModalOpen(false);
                    onNewAlocacao({ salaId: 'SEM-SALA', turno: defaultTurno, horario: defaultHorario });
                  }}
                  className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova na Sala Virtual</span>
                </button>
                {semSalaItems.length > 0 && onMoverAlocacao && (
                  <button
                    type="button"
                    onClick={handleAutoDistribuirSalaVirtual}
                    className="ssn-btn-press ssn-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Distribuir livres</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5 text-xs">
              {semSalaItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--hairline-strong)] bg-[var(--paper-0)] p-8 text-center space-y-2">
                  <div className="font-semibold text-[var(--ink-0)]">
                    Nenhuma turma aguardando sala em {semestre}
                  </div>
                  <p className="text-[var(--ink-2)]">
                    Sempre que uma demanda do formulário ou planilha vier sem sala, ou quando você retirar uma turma com choque de uma sala física, ela aparecerá aqui para alocação segura.
                  </p>
                </div>
              ) : (
                semSalaItems.map((it) => {
                  const best = findBestFreeRoom(it);
                  return (
                    <div
                      key={it.id}
                      className="rounded-xl border border-[var(--hairline-strong)] bg-[var(--paper-0)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink-0)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono-code">
                            {it.disciplinaCodigo}{it.turma ? ` ${it.turma}` : ''}
                          </span>
                          <span className="text-[11px] font-semibold text-[var(--ink-2)]">
                            {it.dia} · {it.horario} ({it.previsaoBase ?? it.alunosPrevistos} al.)
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--ink-1)] truncate">
                          {it.disciplinaNome}
                        </div>
                        <div className="text-[11px] text-[var(--ink-2)]">
                          {it.docenteNome || 'A definir'}
                          {best ? (
                            <span className="ml-2 text-emerald-700 dark:text-emerald-300 font-semibold">
                              · Sugestão livre: Sala {best.sala.codigo} ({best.dia} {best.horario})
                            </span>
                          ) : (
                            <span className="ml-2 text-amber-700 dark:text-amber-300 font-semibold">
                              · Sem sala livre no horário — escolha manualmente
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {best && onMoverAlocacao && (
                          <button
                            type="button"
                            onClick={() =>
                              onMoverAlocacao(
                                it.id,
                                Boolean(it.isSugestao),
                                best.sala.id,
                                best.dia,
                                best.horario
                              )
                            }
                            className="ssn-btn-press ssn-btn-primary rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                          >
                            Aplicar Sala {best.sala.codigo}
                          </button>
                        )}
                        {onMoverAlocacao && (
                          <button
                            type="button"
                            onClick={() => {
                              setVirtualModalOpen(false);
                              openClickMoveModal(it);
                            }}
                            className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                          >
                            <Move className="w-3 h-3" />
                            <span>Escolher...</span>
                          </button>
                        )}
                        {(onDeleteAlocacao || (onDescartarSugestao && it.isSugestao)) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (onDeleteAlocacao) onDeleteAlocacao(it.id, Boolean(it.isSugestao));
                              else if (onDescartarSugestao && it.isSugestao) onDescartarSugestao(it.id);
                            }}
                            aria-label={`Excluir ${it.disciplinaCodigo}`}
                            title="Excluir turma (Ctrl+Z desfaz)"
                            className="ssn-btn-press rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 dark:bg-red-950/40 dark:border-red-800 dark:text-red-300 p-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
