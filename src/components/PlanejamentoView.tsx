import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Calendar,
  CalendarCheck2,
  ChevronDown,
  ChevronUp,
  Columns,
  Database,
  GitMerge,
  Grid,
  ListOrdered,
  MoreHorizontal,
  Printer,
  RefreshCw,
  Table,
  UploadCloud,
  Users,
} from 'lucide-react';
import {
  AfastamentoRegistro,
  AlocacaoGrade,
  DiaSemana,
  DisciplinaCatalogo,
  DocenteRegraCH,
  DocenteRegistro,
  EnsalamentoParams,
  FilaOptativaItem,
  OptativaCriterio,
  PredictiveGradeSuggestion,
  ProjecaoTurma,
  RoleCapabilities,
  SalaRegistro,
  TurnoType,
  UnifiedOperationsState,
} from '../domain/types';
import {
  avaliarCapacidadeEnsalamento2027,
  buildSugestoes20271,
  calcComFolga,
  computeDocenteHistoricoHighlights,
  DEFAULT_ENSALAMENTO_PARAMS,
  DemandaDistribuicao,
  distribuirTurmasAutomaticamente,
  isCodigoExcluidoEnsalamento,
  isSalaTerceiroAndar,
  PREVISAO_2027_1_REFERENCE,
  SUGESTOES_2027_1_RAW,
} from '../domain/ensalamento2027';
import {
  aggregateSemestreLacunas,
  analisarGradeNormalizacao,
  computeGradeConflicts,
  computeSugestoesAlocacaoGrade,
  gerarCodigoTurmaOptativa,
  isAfastamentoAtivoInSemestre,
  moveFilaOptativa,
  replicateSemestreGrade,
  validarEGirarFilaOptativas,
} from '../domain/integration';
import {
  chaveNormalizada,
  normalizarCodigoDisciplina,
  normalizarNomeDisciplina,
  toCodCompleto,
} from '../domain/normalization';
import {
  allocateUniqueDocenteId,
  canonicalizarNomeCadastro,
  detectarDuplicidadesDocentes,
  normalizeSalaCode,
} from '../domain/unification';
import { GradeUnificadaTab } from './planejamento/GradeUnificadaTab';
import { EnsalamentoInfraTab } from './planejamento/EnsalamentoInfraTab';
import {
  AfastamentosTab,
  DocentesCargaTab,
  FilaOptativasTab,
  ListaEditavelTab,
  ProjecaoPendenciasTab,
} from './planejamento/PlanejamentoOperationalTabs';
import { CadastrosMestresTab } from './planejamento/CadastrosMestresTab';
import {
  AlocacaoEditModal,
  CriteriosFilaModal,
  PlanejamentoPrintModal,
} from './planejamento/PlanejamentoModals';
import { UnificacaoNomesModal } from './shared/UnificacaoNomesModal';
import { useUrlTab } from '../hooks/useUrlTab';

interface PlanejamentoViewProps {
  state: UnifiedOperationsState;
  docenteFilter: string;
  turnoFilter: string;
  roleCapabilities?: RoleCapabilities;
  hasGoogleToken?: boolean;
  isSyncingSheets?: boolean;
  lastSyncAt?: string | null;
  onGoogleSignIn?: () => void;
  onPullFromSheets?: () => void;
  onRequestPushPlanejamento?: () => void;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onUpdateEspacoAvancado: (modulacao: 20 | 60 | 80) => void;
  onOpenUnificacaoModal?: () => void;
}

type PlanTabId =
  | 'grade'
  | 'ensalamento'
  | 'docentes'
  | 'lista'
  | 'afastamentos'
  | 'fila'
  | 'projecao'
  | 'cadastros';

const PLAN_TABS: readonly PlanTabId[] = [
  'grade',
  'ensalamento',
  'docentes',
  'lista',
  'afastamentos',
  'fila',
  'projecao',
  'cadastros',
];

export const PlanejamentoView: React.FC<PlanejamentoViewProps> = ({
  state,
  docenteFilter,
  turnoFilter,
  roleCapabilities,
  hasGoogleToken,
  isSyncingSheets,
  lastSyncAt,
  onGoogleSignIn,
  onPullFromSheets,
  onRequestPushPlanejamento,
  onCommitState,
  onUpdateEspacoAvancado,
  onOpenUnificacaoModal,
}) => {
  const canEditAfastamentos = roleCapabilities?.canEditAfastamentos ?? true;
  const canRotateOptativas = roleCapabilities?.canRotateOptativas ?? true;
  const canEditCadastrosMestres = roleCapabilities?.canEditCadastrosMestres ?? true;
  const [subTab, setSubTab] = useUrlTab<PlanTabId>(PLAN_TABS, 'grade');
  const [sugestoesExpanded, setSugestoesExpanded] = useState(false);
  const [dismissedSugestaoIds, setDismissedSugestaoIds] = useState<string[]>([]);
  const [turmaRuleOpen, setTurmaRuleOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [historicoOpen, setHistoricoOpen] = useState(false);
  const [previewBaseCount, setPreviewBaseCount] = useState<number | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [turnoView, setTurnoView] = useState<'Vespertino' | 'Noturno' | 'Todos'>(() =>
    turnoFilter === 'Noite' ? 'Noturno' : turnoFilter === 'Tarde' ? 'Vespertino' : 'Vespertino'
  );

  useEffect(() => {
    if (!canEditCadastrosMestres && subTab === 'cadastros') {
      setSubTab('grade');
    }
  }, [canEditCadastrosMestres, subTab]);

  useEffect(() => {
    if (turnoFilter === 'Noite') setTurnoView('Noturno');
    else if (turnoFilter === 'Tarde') setTurnoView('Vespertino');
  }, [turnoFilter]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onEsc);
    };
  }, [moreMenuOpen]);

  // Sort state for Lista Editável (also respected in Print Preview)
  const [listaSortCol, setListaSortCol] = useState<
    'codigo' | 'turma' | 'sala' | 'dia' | 'horario' | 'docente' | 'periodo'
  >('codigo');
  const [listaSortDir, setListaSortDir] = useState<'asc' | 'desc'>('asc');

  // Modals
  const [alocModalState, setAlocModalState] = useState<{
    open: boolean;
    alocacao: AlocacaoGrade | null;
    preset?: { salaId?: string; dia?: DiaSemana; turno?: TurnoType; horario?: string } | null;
  }>({ open: false, alocacao: null, preset: null });
  const [criteriosModalOpen, setCriteriosModalOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [unifNomesOpen, setUnifNomesOpen] = useState(false);

  const duplicidadesDocentes = useMemo(() => detectarDuplicidadesDocentes(state), [state]);

  const sem = state.semestreAtivo;
  const semStatus = state.semestreStatus?.[sem] || 'confirmado';

  // Prévia não-destrutiva das 73 sugestões 2027.1 / distribuição automática
  const [sugestoesPreview, setSugestoesPreview] = useState<AlocacaoGrade[]>([]);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);

  const ensalamentoParams: EnsalamentoParams = useMemo(
    () => ({
      ...DEFAULT_ENSALAMENTO_PARAMS,
      ...(state.ensalamentoParams || {}),
    }),
    [state.ensalamentoParams]
  );

  const recomputeCardStatus = (card: AlocacaoGrade, nextSalaId: string): AlocacaoGrade => {
    const candidate: AlocacaoGrade = { ...card, salaId: nextSalaId };
    const aval = avaliarCapacidadeEnsalamento2027(candidate, state.salas, ensalamentoParams);
    return {
      ...candidate,
      sugestaoStatus: aval.status,
      previsaoBase: aval.previsaoBase,
      previsaoComFolga: aval.previsaoComFolga,
      cadeirasExtrasNecessarias: aval.cadeirasExtrasNecessarias,
      alertasValidacao: aval.avisos,
      alivioSugerido: undefined,
    };
  };

  const handleCarregarSugestoes20271 = () => {
    const built = buildSugestoes20271(state, ensalamentoParams);
    setSugestoesPreview(built);
    setPreviewBaseCount(state.alocacoesGrade.filter((a) => a.semestre === sem).length);
    setPreviewNotice(
      `Prévia carregada com ${built.length} sugestões tracejadas de 2027.1 (nenhuma alocação manual foi sobrescrita).`
    );
    setSubTab('grade');
  };

  const handleGerarDistribuicaoAuto = () => {
    const respostasSem = state.respostasFormulario.filter((r) => r.semestre === sem);
    const refByCod = new Map(PREVISAO_2027_1_REFERENCE.map((r) => [r.codigo, r]));
    const demandas: DemandaDistribuicao[] = [];

    if (respostasSem.length > 0 && sem !== '2027.1') {
      respostasSem.forEach((resp) => {
        (resp.disciplinasSelecionadas || []).forEach((d) => {
          if (isCodigoExcluidoEnsalamento(d.codigo)) return;
          const ref = refByCod.get(d.codigo);
          const base = ref
            ? ensalamentoParams.overridesPrevisao?.[d.codigo] ?? ref.porTurmaTabela
            : 30;
          demandas.push({
            disciplinaCodigo: d.codigo,
            disciplinaNome: d.nome || d.codigo,
            docenteNome: resp.docenteNome || 'A definir',
            dia: d.diaPreferido || 'Ter',
            horario: d.horarioPreferido || (d.turno === 'Noite' ? '18-22' : '14-18'),
            alunosPrevistos: base,
            isOptativa: ['SSN00280', 'SSN00281', 'SSN00282'].includes(d.codigo),
          });
        });
      });
    }

    if (demandas.length === 0) {
      // Base determinística de 2027.1 com os overrides da tabela de previsão
      SUGESTOES_2027_1_RAW.forEach((row) => {
        if (isCodigoExcluidoEnsalamento(row.codigo)) return;
        const overrideBase = ensalamentoParams.overridesPrevisao?.[row.codigo];
        const base =
          typeof overrideBase === 'number' && overrideBase > 0 ? overrideBase : row.previsao;
        demandas.push({
          disciplinaCodigo: row.codigo,
          disciplinaNome: row.disciplina,
          docenteNome: row.docente,
          dia: row.dia,
          horario: row.horario,
          alunosPrevistos: base,
          isOptativa: ['SSN00280', 'SSN00281', 'SSN00282'].includes(row.codigo),
        });
      });
    }

    const fixas = state.alocacoesGrade.filter((a) => a.semestre === sem && !a.isSugestao);
    const geradas = distribuirTurmasAutomaticamente(
      demandas,
      fixas,
      state,
      sem,
      ensalamentoParams
    );
    setSugestoesPreview(geradas);
    setPreviewBaseCount(state.alocacoesGrade.filter((a) => a.semestre === sem).length);
    const semSalaCount = geradas.filter((g) => g.sugestaoStatus === 'sem_sala').length;
    setPreviewNotice(
      `Distribuição automática gerada: ${geradas.length} turma(s) em prévia (${semSalaCount} sem sala). Revise antes de aceitar.`
    );
    setSubTab('grade');
  };

  const handleAceitarSugestao = (id: string) => {
    const target = sugestoesPreview.find((s) => s.id === id);
    if (!target) return;
    if (target.sugestaoStatus === 'sem_sala') {
      setPreviewNotice('Atribua uma sala válida antes de aceitar esta sugestão.');
      return;
    }
    const accepted: AlocacaoGrade = { ...target, isSugestao: false };
    onCommitState((prev) => {
      if (prev.alocacoesGrade.some((a) => a.id === accepted.id)) return prev;
      return {
        ...prev,
        alocacoesGrade: [...prev.alocacoesGrade, accepted],
      };
    }, `Sugestão ${accepted.disciplinaCodigo} aceita e adicionada à Grade.`);
    setSugestoesPreview((prev) => prev.filter((s) => s.id !== id));
  };

  const handleAceitarTodasSugestoes = () => {
    const currentSemCount = state.alocacoesGrade.filter((a) => a.semestre === sem).length;
    if (previewBaseCount !== null && currentSemCount !== previewBaseCount) {
      setPreviewNotice(
        'Aviso de edição simultânea: a grade foi alterada enquanto a prévia estava aberta. Revise os conflitos antes de salvar no Sheets.'
      );
    }
    const aceitaveis = sugestoesPreview.filter(
      (s) => s.sugestaoStatus !== 'sem_sala' && s.sugestaoStatus !== 'bloqueado' && s.salaId !== 'SEM-SALA'
    );
    if (aceitaveis.length === 0) return;
    onCommitState((prev) => {
      const existingIds = new Set(prev.alocacoesGrade.map((a) => a.id));
      const novas = aceitaveis
        .filter((s) => !existingIds.has(s.id))
        .map((s) => ({ ...s, isSugestao: false }));
      if (novas.length === 0) return prev;
      return {
        ...prev,
        alocacoesGrade: [...prev.alocacoesGrade, ...novas],
      };
    }, `${aceitaveis.length} sugestão(ões) confirmada(s) na Grade (use Ctrl+Z para desfazer).`);
    const acceptedIds = new Set(aceitaveis.map((a) => a.id));
    setSugestoesPreview((prev) => prev.filter((s) => !acceptedIds.has(s.id)));
    setPreviewBaseCount(null);
  };

  const handleDescartarSugestao = (id: string) => {
    setSugestoesPreview((prev) => prev.filter((s) => s.id !== id));
  };

  const handleDescartarTodasSugestoes = () => {
    setSugestoesPreview([]);
    setPreviewNotice(null);
  };

  const handleAplicarAlivio = (alocacao: AlocacaoGrade) => {
    const alivio = alocacao.alivioSugerido;
    if (!alivio) return;
    setSugestoesPreview((prev) => {
      if (alivio.tipo === 'mover') {
        return prev.map((card) =>
          card.id === alocacao.id ? recomputeCardStatus(card, alivio.salaDestinoId) : card
        );
      }
      // tipo === 'trocar' (ex.: Ter 18-22 201 ↔ 303)
      const parceiro = prev.find(
        (c) =>
          c.id !== alocacao.id &&
          c.dia === alocacao.dia &&
          c.horario === alocacao.horario &&
          c.salaId === alivio.salaDestinoId
      );
      if (!parceiro) {
        return prev.map((card) =>
          card.id === alocacao.id ? recomputeCardStatus(card, alivio.salaDestinoId) : card
        );
      }
      return prev.map((card) => {
        if (card.id === alocacao.id) return recomputeCardStatus(card, parceiro.salaId);
        if (card.id === parceiro.id) return recomputeCardStatus(card, alocacao.salaId);
        return card;
      });
    });
    setPreviewNotice(
      alivio.tipo === 'trocar'
        ? `Troca aplicada na prévia: ${alocacao.disciplinaCodigo} ↔ Sala ${alivio.salaDestinoCodigo}.`
        : `Alívio aplicado na prévia: ${alocacao.disciplinaCodigo} movida para Sala ${alivio.salaDestinoCodigo}.`
    );
  };

  const handleMoverAlocacao = (
    id: string,
    isSugestao: boolean,
    salaDestinoId: string,
    diaDestino: DiaSemana,
    horarioDestino?: string
  ) => {
    const isVirtual = !salaDestinoId || salaDestinoId === 'SEM-SALA';
    const salaDestino = isVirtual
      ? null
      : state.salas.find(
          (s) => s.id === salaDestinoId || s.codigo === salaDestinoId
        );
    if (!isVirtual && !salaDestino) return;
    if (
      salaDestino &&
      (salaDestino.somenteTerca || isSalaTerceiroAndar(salaDestino.codigo)) &&
      diaDestino !== 'Ter'
    ) {
      setPreviewNotice(
        `Bloqueado: Sala ${salaDestino.codigo} (3º andar) está autorizada somente às terças-feiras.`
      );
      return;
    }
    const targetSalaId = isVirtual ? 'SEM-SALA' : salaDestino!.id;
    const nextTurno: TurnoType | undefined = horarioDestino
      ? /^1[89]|^2[0-3]/.test(horarioDestino)
        ? 'Noite'
        : 'Tarde'
      : undefined;
    if (isSugestao) {
      setSugestoesPreview((prev) =>
        prev.map((card) =>
          card.id === id
            ? recomputeCardStatus(
                {
                  ...card,
                  dia: diaDestino,
                  ...(horarioDestino ? { horario: horarioDestino, turno: nextTurno || card.turno } : {}),
                },
                targetSalaId
              )
            : card
        )
      );
      if (isVirtual) {
        setPreviewNotice('Sugestão enviada para a Sala Virtual (em espera) para evitar choques.');
      }
      return;
    }
    onCommitState(
      (prev) => ({
        ...prev,
        alocacoesGrade: prev.alocacoesGrade.map((a) =>
          a.id === id
            ? {
                ...a,
                salaId: targetSalaId,
                dia: diaDestino,
                ...(horarioDestino ? { horario: horarioDestino, turno: nextTurno || a.turno } : {}),
              }
            : a
        ),
      }),
      isVirtual
        ? `Turma enviada para a Sala Virtual (${diaDestino}${horarioDestino ? ` ${horarioDestino}` : ''}).`
        : `Turma movida para Sala ${salaDestino!.codigo} (${diaDestino}${horarioDestino ? ` ${horarioDestino}` : ''}).`
    );
  };

  const handleDeleteAlocacaoGrade = (id: string, isSugestao: boolean) => {
    if (isSugestao) {
      handleDescartarSugestao(id);
      return;
    }
    onCommitState(
      (prev) => ({
        ...prev,
        alocacoesGrade: prev.alocacoesGrade.filter((a) => a.id !== id),
      }),
      'Turma excluída da Grade Unificada. Use Desfazer (Ctrl+Z) se precisar restaurar.'
    );
  };

  const handleUpdateEnsalamentoParams = (patch: Partial<EnsalamentoParams>) => {
    const nextParams: EnsalamentoParams = {
      ...ensalamentoParams,
      ...patch,
    };
    onCommitState(
      (prev) => ({
        ...prev,
        ensalamentoParams: nextParams,
      }),
      'Parâmetros de previsão 2027.1 atualizados.'
    );
    // Recalcula status da prévia aberta com nova folga/overrides
    if (sugestoesPreview.length > 0) {
      setSugestoesPreview((prev) =>
        prev.map((card) => {
          const overrideBase = nextParams.overridesPrevisao?.[card.disciplinaCodigo];
          const base =
            typeof overrideBase === 'number' && overrideBase > 0
              ? overrideBase
              : card.previsaoBase ?? card.alunosPrevistos;
          const folgaCalc = calcComFolga(
            base,
            card.disciplinaCodigo,
            nextParams,
            card.alunosInscritosReais
          );
          const updated: AlocacaoGrade = {
            ...card,
            previsaoBase: folgaCalc.base,
            previsaoComFolga: folgaCalc.comFolga,
            alunosPrevistos: folgaCalc.base,
          };
          const aval = avaliarCapacidadeEnsalamento2027(updated, state.salas, nextParams);
          return {
            ...updated,
            sugestaoStatus: aval.status,
            previsaoBase: aval.previsaoBase,
            previsaoComFolga: aval.previsaoComFolga,
            cadeirasExtrasNecessarias: aval.cadeirasExtrasNecessarias,
            alertasValidacao: aval.avisos,
          };
        })
      );
    }
  };

  const handleUpdateSalaMicrofone = (salaId: string, status: SalaRegistro['microfone']) => {
    onCommitState(
      (prev) => ({
        ...prev,
        salas: prev.salas.map((s) => (s.id === salaId ? { ...s, microfone: status } : s)),
      }),
      'Status de microfone atualizado.'
    );
  };

  const alocacoesSemestre = useMemo(() => {
    return state.alocacoesGrade.filter((a) => {
      if (a.semestre !== sem) return false;
      if (docenteFilter && !a.docenteNome.toLowerCase().includes(docenteFilter.toLowerCase())) {
        return false;
      }
      if (turnoFilter && a.turno !== turnoFilter) return false;
      return true;
    });
  }, [state.alocacoesGrade, sem, docenteFilter, turnoFilter]);

  const conflicts = useMemo(
    () =>
      computeGradeConflicts(
        state.alocacoesGrade.filter((a) => a.semestre === sem),
        state.docenteAliasMap
      ),
    [state.alocacoesGrade, sem, state.docenteAliasMap]
  );
  const conflictingIdSet = useMemo(
    () => new Set(conflicts.conflictingIds),
    [conflicts.conflictingIds]
  );
  const historicoHighlights = useMemo(
    () => computeDocenteHistoricoHighlights(state, sem),
    [state, sem]
  );

  const demandasMapaCount = useMemo(
    () => state.respostasFormulario.filter((r) => r.semestre === sem).length,
    [state.respostasFormulario, sem]
  );
  const licencasAtivasCount = useMemo(
    () =>
      state.afastamentos.filter((a) => isAfastamentoAtivoInSemestre(a, sem)).length +
      (state.mapaLicencas || []).filter((l) => l.semestre === sem).length,
    [state.afastamentos, state.mapaLicencas, sem]
  );

  const sugestoesGradeAll = useMemo(
    () => computeSugestoesAlocacaoGrade(state, sem),
    [state, sem]
  );
  const sugestoesGrade = useMemo(
    () => sugestoesGradeAll.filter((s) => !dismissedSugestaoIds.includes(s.id)),
    [sugestoesGradeAll, dismissedSugestaoIds]
  );
  const dispensadasCount = sugestoesGradeAll.length - sugestoesGrade.length;

  const handleAplicarSugestoes = (items: PredictiveGradeSuggestion[]) => {
    if (items.length === 0) return;
    onCommitState((prev) => {
      const existentes = prev.alocacoesGrade.filter((a) => a.semestre === sem);
      const novas: AlocacaoGrade[] = [];
      items.forEach((s, idx) => {
        const jaExiste = existentes.some(
          (e) =>
            e.disciplinaCodigo === s.disciplinaCodigo &&
            e.docenteNome.toLowerCase() === s.docenteNome.toLowerCase()
        );
        if (jaExiste) return;
        const docMatch = prev.docentes.find(
          (d) => d.nome.toLowerCase() === s.docenteNome.toLowerCase()
        );
        novas.push({
          id: `AL-SUG-${Date.now()}-${idx}`,
          semestre: sem,
          docenteId: docMatch?.id || `DOC-SUG-${idx}`,
          docenteNome: s.docenteNome,
          disciplinaCodigo: s.disciplinaCodigo,
          disciplinaNome: s.disciplinaNome,
          turma: s.turmaSugerida,
          dia: s.dia,
          horario: s.horario,
          turno: s.turno,
          chSemanal: s.chSemanal,
          salaId: s.salaId,
          alunosPrevistos: s.alunosPrevistos,
          isOptativa: ['SSN00280', 'SSN00281', 'SSN00282'].includes(s.disciplinaCodigo),
        });
      });
      if (novas.length === 0) return prev;
      return {
        ...prev,
        alocacoesGrade: [...prev.alocacoesGrade, ...novas],
      };
    }, `${items.length === 1 ? `Sugestão ${items[0].disciplinaCodigo} aplicada` : `${items.length} sugestões aplicadas`} sem sobrescrever a Grade.`);
  };

  // Ordered allocations for Lista Editável & Print preview
  const alocacoesOrdenadasPrint = useMemo(() => {
    const mult = listaSortDir === 'asc' ? 1 : -1;
    return [...alocacoesSemestre].sort((a, b) => {
      const getVal = (x: AlocacaoGrade) => {
        if (listaSortCol === 'turma') return x.turma;
        if (listaSortCol === 'sala') return x.salaId;
        if (listaSortCol === 'dia') return x.dia;
        if (listaSortCol === 'horario') return x.horario;
        if (listaSortCol === 'docente') return x.docenteNome;
        if (listaSortCol === 'periodo') return x.periodoCodigo || '';
        return x.disciplinaCodigo;
      };
      return getVal(a).localeCompare(getVal(b), 'pt-BR', { numeric: true }) * mult;
    });
  }, [alocacoesSemestre, listaSortCol, listaSortDir]);

  const allTabs: Array<{ id: PlanTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'grade', label: 'Grade Unificada', icon: Grid },
    { id: 'ensalamento', label: `Ensalamento (${state.salas.length})`, icon: Columns },
    { id: 'docentes', label: 'Docentes & CH', icon: Users },
    { id: 'lista', label: 'Lista Editável', icon: Table },
    { id: 'afastamentos', label: 'Afastamentos', icon: Calendar },
    { id: 'fila', label: 'Fila de Optativas', icon: ListOrdered },
    { id: 'projecao', label: 'Projeção & Pendências', icon: AlertTriangle },
    { id: 'cadastros', label: 'Cadastros Mestres', icon: Database },
  ];
  const tabs = canEditCadastrosMestres
    ? allTabs
    : allTabs.filter((t) => t.id !== 'cadastros');

  const auditoriaGrade = useMemo(
    () => analisarGradeNormalizacao(state.alocacoesGrade, sem),
    [state.alocacoesGrade, sem]
  );

  const handleNormalizarDisciplinasGrade = () => {
    onCommitState((prev) => ({
      ...prev,
      disciplinasCatalogo: prev.disciplinasCatalogo.map((d) => ({
        ...d,
        codigo: normalizarCodigoDisciplina(d.codigo),
        nome: normalizarNomeDisciplina(d.nome),
      })),
      alocacoesGrade: prev.alocacoesGrade.map((a) =>
        a.semestre === sem
          ? {
              ...a,
              disciplinaCodigo: normalizarCodigoDisciplina(a.disciplinaCodigo),
              disciplinaNome: normalizarNomeDisciplina(a.disciplinaNome),
            }
          : a
      ),
    }), `Códigos (MAIÚSCULAS) e nomes de disciplinas de ${sem} padronizados com sucesso.`);
  };

  const totalChoques = conflicts.uniquePairsCount;

  return (
    <div className="space-y-4">
      {/* KPI Header Strip matching PL_a spec */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--ink-2)]">
            Alocações ({sem})
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-serif-editorial text-2xl font-bold text-[var(--ink-0)] tabular-nums">
              {alocacoesSemestre.length}
            </span>
            <span className="text-[11px] font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
              {semStatus === 'rascunho' ? 'Rascunho' : 'Confirmado'}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--ink-2)]">
            Choques Sala / Docente / Período
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span
              className={`font-serif-editorial text-2xl font-bold tabular-nums ${
                totalChoques > 0 ? 'text-red-700 dark:text-red-400' : 'text-[var(--ink-0)]'
              }`}
            >
              {totalChoques}
            </span>
            <span className="text-[11px] text-[var(--ink-2)] tabular-nums text-right">
              {conflictingIdSet.size} card(s)
              {totalChoques > 0 && (
                <span className="block text-[10px]">
                  S {conflicts.byTipoCounts.sala} · D {conflicts.byTipoCounts.docente} · P {conflicts.byTipoCounts.periodo}
                </span>
              )}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--ink-2)]">
            Demandas do Mapa ({sem})
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-serif-editorial text-2xl font-bold text-[var(--ink-0)] tabular-nums">
              {demandasMapaCount}
            </span>
            <span className="text-[11px] text-[var(--ink-2)]">
              {state.filaOptativas.length} na fila opt.
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--ink-2)]">
            Afastamentos / Licenças ({sem})
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-serif-editorial text-2xl font-bold text-[var(--ink-0)] tabular-nums">
              {licencasAtivasCount}
            </span>
            <span className="text-[11px] text-[var(--ink-2)]">
              {state.salas.length} salas oficiais
            </span>
          </div>
        </div>
      </div>

      {/* Sub-navigation: todas as abas sempre visíveis (sem botão Mais) */}
      <div className="flex flex-col gap-2.5">
        <div
          role="tablist"
          aria-label="Abas de Planejamento e Salas"
          className="ssn-segmented flex flex-wrap w-full"
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(t.id)}
                className={`ssn-segmented-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'is-active'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center justify-end gap-1.5 min-w-0">
          <span
            className={`hidden 2xl:inline text-[11px] font-semibold px-1 whitespace-nowrap shrink-0 ${
              lastSyncAt ? 'text-[var(--accent-text)]' : 'text-[var(--gold-ink)]'
            }`}
          >
            {lastSyncAt ? 'Sincronizado Sheets' : 'Base Local'}
          </span>

          {!hasGoogleToken && onGoogleSignIn ? (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowDownToLine className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>Conectar &amp; Receber Planejamento</span>
            </button>
          ) : (
            <>
              {onPullFromSheets && (
                <button
                  type="button"
                  onClick={onPullFromSheets}
                  disabled={isSyncingSheets}
                  className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                  <span>{isSyncingSheets ? 'Recebendo...' : 'Receber Planilhas'}</span>
                </button>
              )}
              {onRequestPushPlanejamento && (
                <button
                  type="button"
                  onClick={onRequestPushPlanejamento}
                  className="ssn-btn-press ssn-btn-save inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Salvar Grade &amp; Fila no Sheets</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setUnifNomesOpen(true)}
            className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
          >
            <GitMerge className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            <span>
              Unificar Nomes{duplicidadesDocentes.length > 0 ? ` (${duplicidadesDocentes.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPrintModalOpen(true)}
            className="ssn-btn-press ssn-btn-secondary inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Grade / A4</span>
          </button>
        </div>
      </div>

      {duplicidadesDocentes.length > 0 && (
        <div
          role="region"
          aria-label="Alerta de duplicidade de nomes de docentes"
          className="rounded-xl border border-[var(--gold)]/60 bg-[var(--gold-soft)] dark:bg-[var(--gold)]/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5 text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Possível duplicidade de nomes detectada ({duplicidadesDocentes.length} grupo(s)):</strong>{' '}
              ex.: {duplicidadesDocentes.slice(0, 2).map((g) => g.sugestaoCanonica).join(', ')}. Revise e edite a grafia final antes de unificar.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setUnifNomesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 font-semibold cursor-pointer shrink-0"
          >
            <GitMerge className="w-3.5 h-3.5" />
            <span>Revisar &amp; Unificar Nomes</span>
          </button>
        </div>
      )}

      {/* Faixa de Hierarquia dos Dados & Auditoria de Normalização */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--ink-1)]">
          <span>
            <strong className="text-[var(--ink-0)]">Hierarquia:</strong> Formulário → Mapa → Planejamento (Grade Unificada prevalece)
          </span>
          <span className="text-[var(--ink-2)]">
            Regra: máx. 4 turmas/docente · código MAIÚSCULO
          </span>
          {auditoriaGrade.docentesAcimaLimite.length > 0 && (
            <span className="font-semibold text-red-700 dark:text-red-400">
              {auditoriaGrade.docentesAcimaLimite.length} docente(s) acima de 4 turmas:{' '}
              {auditoriaGrade.docentesAcimaLimite.map((d) => `${d.docenteNome} (${d.totalTurmas})`).join(', ')}
            </span>
          )}
          {auditoriaGrade.duplicatasNomes.length > 0 && (
            <span className="font-semibold text-[var(--gold-ink)]">
              {auditoriaGrade.duplicatasNomes.length} disciplina(s) com grafia divergente
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleNormalizarDisciplinasGrade}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)] hover:opacity-90 text-[var(--accent-text)] px-2.5 py-1 text-[11px] font-semibold cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Normalizar nomes e códigos</span>
        </button>
      </div>

      {/* Active Tab Content com transição suave 180-200ms ease-out (respeita prefers-reduced-motion) */}
      <div key={subTab} className="animate-view-enter">
      {subTab === 'grade' && (
        <div className="space-y-4">
          {/* Referência compacta da regra oficial de Códigos de Turma SSN */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
            <button
              type="button"
              onClick={() => setTurmaRuleOpen((o) => !o)}
              className="w-full px-4 py-2 flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--paper-0)] cursor-pointer"
            >
              <span className="font-semibold text-[var(--ink-0)]">
                Regra Oficial de Códigos de Turma SSN ·{' '}
                <span className="font-mono-code text-[var(--accent-text)]">A1, A0/B5, M2</span> ·{' '}
                Substitutos:{' '}
                <span className="font-mono-code text-[var(--gold-ink)]">S / X (ex.: S3, S4)</span>
              </span>
              {turmaRuleOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-[var(--ink-2)] shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-2)] shrink-0" />
              )}
            </button>
            {turmaRuleOpen && (
              <div className="border-t border-[var(--hairline)] bg-[var(--paper-0)]/70 px-4 py-3 text-xs text-[var(--ink-1)] space-y-1">
                <p>
                  <strong>Padrão adotado no Departamento (ref. 13/07/2026):</strong> cada docente efetivo recebe a{' '}
                  <strong>inicial do primeiro nome + numeração sequencial</strong> (ex.: Adriana Ramos →{' '}
                  <span className="font-mono-code font-semibold">A1</span>, Adriana Soares Dutra →{' '}
                  <span className="font-mono-code font-semibold">A0/B5</span>, Mônica Senna →{' '}
                  <span className="font-mono-code font-semibold">M2</span>, Robson Roberto →{' '}
                  <span className="font-mono-code font-semibold">R2</span>, Valéria Rosa →{' '}
                  <span className="font-mono-code font-semibold">V1</span>).
                </p>
                <p>
                  <strong>Docentes substitutos:</strong> recebem prefixo{' '}
                  <span className="font-mono-code font-semibold">S</span> ou{' '}
                  <span className="font-mono-code font-semibold">X</span> (ex.: Carol Vazquez →{' '}
                  <span className="font-mono-code font-semibold">S3</span>, Ethiene Santos →{' '}
                  <span className="font-mono-code font-semibold">S4</span>) para separação rápida na Grade e nas listas de chamada.
                </p>
              </div>
            )}
          </div>

          {(sugestoesGrade.length > 0 || dispensadasCount > 0) && (
            <div className="rounded-xl border border-[var(--gold)]/50 bg-[var(--gold-soft)]/70 dark:bg-[var(--gold)]/10 overflow-hidden">
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSugestoesExpanded((e) => !e)}
                  className="inline-flex items-center gap-2 text-left cursor-pointer"
                >
                  <CalendarCheck2 className="w-4 h-4 text-[var(--gold-ink)] shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-[#111D13] dark:text-[#F7ECC8]">
                      Sugestões Preditivas da Grade ({sugestoesGrade.length} demanda(s) ativa(s) em {sem})
                    </div>
                    <div className="text-[11px] text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
                      Modo assistivo não destrutivo: aplique, edite ou dispense sugestões conflitantes para manter a grade limpa.
                      {dispensadasCount > 0 ? ` (${dispensadasCount} dispensada(s))` : ''}
                    </div>
                  </div>
                  {sugestoesExpanded ? (
                    <ChevronUp className="w-4 h-4 text-[var(--gold-ink)] dark:text-[var(--gold-ink)] ml-1" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--gold-ink)] dark:text-[var(--gold-ink)] ml-1" />
                  )}
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {dispensadasCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setDismissedSugestaoIds([])}
                      className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-1)] hover:bg-[var(--paper-2)] cursor-pointer"
                    >
                      Restaurar ({dispensadasCount})
                    </button>
                  )}
                  {sugestoesGrade.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSugestoesExpanded((e) => !e)}
                        className="rounded-lg border border-[var(--gold)]/50 bg-[var(--paper-1)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                      >
                        {sugestoesExpanded ? 'Recolher' : 'Visualizar Sugestões'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDismissedSugestaoIds((prev) => [
                            ...new Set([...prev, ...sugestoesGrade.map((s) => s.id)]),
                          ])
                        }
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-2)] hover:text-red-700 hover:border-red-300 cursor-pointer"
                      >
                        Dispensar Todas
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAplicarSugestoes(sugestoesGrade)}
                        className="rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1 text-[11px] font-semibold cursor-pointer"
                      >
                        Aplicar Todas ({sugestoesGrade.length})
                      </button>
                    </>
                  )}
                </div>
              </div>

              {sugestoesExpanded && sugestoesGrade.length > 0 && (
                <div className="border-t border-[var(--gold)]/40 bg-[var(--paper-1)]/80 p-3 space-y-2 max-h-64 overflow-y-auto">
                  {sugestoesGrade.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold text-[var(--ink-0)]">
                          <span className="font-mono-code text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                            {s.disciplinaCodigo}
                          </span>{' '}
                          ({s.turmaSugerida}) · {s.disciplinaNome}
                        </div>
                        <div className="text-[11px] text-[var(--ink-2)]">
                          <strong>{s.docenteNome}</strong> · {s.dia} ({s.horario}) · Sala {s.salaLabel} ·{' '}
                          <span>{s.motivo}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setDismissedSugestaoIds((prev) => [...prev, s.id])
                          }
                          className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] hover:border-red-300 hover:text-red-700 text-[var(--ink-2)] px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          Dispensar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAplicarSugestoes([s])}
                          className="rounded-lg border border-[var(--brand)] bg-[var(--brand-soft)] hover:bg-[var(--brand-soft)] text-[var(--accent-text)] px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          Aplicar Sugestão
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {historicoHighlights.length > 0 && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
              <button
                type="button"
                onClick={() => setHistoricoOpen((o) => !o)}
                className="w-full px-4 py-2 flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--paper-0)] cursor-pointer"
              >
                <span className="font-semibold text-[var(--ink-0)]">
                  Destaques Históricos (apenas informativo — sem troca automática) ·{' '}
                  <span className="text-[var(--ink-2)] font-normal tabular-nums">
                    {historicoHighlights.filter((h) => h.tipo === 'repeticao').length} repetição(ões) ·{' '}
                    {historicoHighlights.filter((h) => h.tipo === 'novo_pedido').length} novo(s) pedido(s)
                  </span>
                </span>
                {historicoOpen ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[var(--ink-2)] shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-2)] shrink-0" />
                )}
              </button>
              {historicoOpen && (
                <div className="border-t border-[var(--hairline)] px-4 py-2.5 space-y-1.5 text-xs max-h-48 overflow-y-auto">
                  {historicoHighlights.map((h, i) => (
                    <div key={`${h.docenteNome}-${h.tipo}-${i}`} className="flex items-start justify-between gap-3">
                      <div>
                        <strong className="text-[var(--ink-0)]">{h.docenteNome}</strong>{' '}
                        <span className="text-[var(--ink-2)]">· {h.detalhe}</span>
                      </div>
                      <span className={`text-[10.5px] font-semibold shrink-0 ${h.tipo === 'novo_pedido' ? 'text-[var(--brand)]' : 'text-[var(--gold-ink)]'}`}>
                        {h.tipo === 'novo_pedido' ? 'Novo pedido' : 'Repetição'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {previewNotice && (
            <div
              role="status"
              className="rounded-xl border border-[var(--gold)]/60 bg-[var(--gold-soft)]/70 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-[var(--ink-0)]"
            >
              <span>{previewNotice}</span>
              <button
                type="button"
                onClick={() => setPreviewNotice(null)}
                className="text-[11px] font-semibold text-[var(--ink-2)] hover:text-[var(--ink-0)] cursor-pointer shrink-0"
              >
                Dispensar aviso
              </button>
            </div>
          )}

          <GradeUnificadaTab
            state={state}
            semestre={sem}
            alocacoesSemestre={alocacoesSemestre}
            sugestoesPreview={sugestoesPreview}
            ensalamentoParams={ensalamentoParams}
            conflictingIds={conflictingIdSet}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            turnoView={turnoView}
            onTurnoViewChange={setTurnoView}
            onEditAlocacao={(alocacao) =>
              setAlocModalState({ open: true, alocacao, preset: null })
            }
            onNewAlocacao={(preset) =>
              setAlocModalState({ open: true, alocacao: null, preset: preset || null })
            }
            onCarregarSugestoes20271={handleCarregarSugestoes20271}
            onAceitarSugestao={handleAceitarSugestao}
            onAceitarTodasSugestoes={handleAceitarTodasSugestoes}
            onDescartarSugestao={handleDescartarSugestao}
            onDescartarTodasSugestoes={handleDescartarTodasSugestoes}
            onAplicarAlivio={handleAplicarAlivio}
            onMoverAlocacao={handleMoverAlocacao}
            onDeleteAlocacao={handleDeleteAlocacaoGrade}
          />
        </div>
      )}

      {subTab === 'ensalamento' && (
        <EnsalamentoInfraTab
          state={state}
          semestre={sem}
          alocacoesSemestre={alocacoesSemestre}
          ensalamentoParams={ensalamentoParams}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onUpdateEspacoAvancado={onUpdateEspacoAvancado}
          onUpdateEnsalamentoParams={handleUpdateEnsalamentoParams}
          onUpdateSalaMicrofone={handleUpdateSalaMicrofone}
          onCarregarSugestoes73={handleCarregarSugestoes20271}
          onGerarDistribuicaoAuto={handleGerarDistribuicaoAuto}
          onEditAlocacao={(alocacao) =>
            setAlocModalState({ open: true, alocacao, preset: null })
          }
          onNewAlocacao={(preset) =>
            setAlocModalState({ open: true, alocacao: null, preset: preset || null })
          }
        />
      )}

      {subTab === 'docentes' && (
        <DocentesCargaTab
          state={state}
          semestre={sem}
          searchQuery={searchQuery}
          onEditAlocacao={(alocacao) =>
            setAlocModalState({ open: true, alocacao, preset: null })
          }
          onUpdateQtdDisciplinas={(docId, qtd) =>
            onCommitState(
              (prev) => ({
                ...prev,
                docentes: prev.docentes.map((d) =>
                  d.id === docId ? { ...d, qtdDisciplinas: Math.min(5, Math.max(0, qtd)) } : d
                ),
              }),
              'Quantidade de disciplinas atualizada.'
            )
          }
          onToggleOcultoSemestre={(docNome) =>
            onCommitState((prev) => {
              const curList = prev.docentesOcultosSemestre?.[sem] || [];
              const exists = curList.includes(docNome);
              const nextList = exists
                ? curList.filter((n) => n !== docNome)
                : [...curList, docNome];
              return {
                ...prev,
                docentesOcultosSemestre: {
                  ...(prev.docentesOcultosSemestre || {}),
                  [sem]: nextList,
                },
              };
            }, `Disponibilidade de ${docNome} em ${sem} atualizada.`)
          }
        />
      )}

      {subTab === 'lista' && (
        <ListaEditavelTab
          state={state}
          semestre={sem}
          alocacoesSemestre={alocacoesSemestre}
          searchQuery={searchQuery}
          sortCol={listaSortCol}
          sortDir={listaSortDir}
          onSortChange={(col) => {
            if (listaSortCol === col) setListaSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
            else {
              setListaSortCol(col);
              setListaSortDir('asc');
            }
          }}
          onUpdateField={(id, patch) =>
            onCommitState((prev) => ({
              ...prev,
              alocacoesGrade: prev.alocacoesGrade.map((a) =>
                a.id === id ? { ...a, ...patch } : a
              ),
            }))
          }
          onDuplicate={(aloc) =>
            onCommitState(
              (prev) => ({
                ...prev,
                alocacoesGrade: [
                  ...prev.alocacoesGrade,
                  { ...aloc, id: `AL-DUP-${Date.now()}` },
                ],
              }),
              `Linha ${aloc.disciplinaCodigo} duplicada.`
            )
          }
          onDelete={(id) =>
            onCommitState(
              (prev) => ({
                ...prev,
                alocacoesGrade: prev.alocacoesGrade.filter((a) => a.id !== id),
              }),
              'Alocação removida da grade.'
            )
          }
          onNewAlocacao={() =>
            setAlocModalState({ open: true, alocacao: null, preset: null })
          }
        />
      )}

      {subTab === 'afastamentos' && (
        <AfastamentosTab
          state={state}
          semestre={sem}
          searchQuery={searchQuery}
          canEdit={canEditAfastamentos}
          onAddAfastamento={() =>
            onCommitState(
              (prev) => ({
                ...prev,
                afastamentos: [
                  {
                    id: `AF-${Date.now()}`,
                    docenteNome: prev.docentes[0]?.nome || 'Adriana Ramos',
                    ano: Number(sem.split('.')[0]) || 2026,
                    tipo: 'Licença Capacitação',
                    inicio: `${sem.split('.')[0]}-03-01`,
                    termino: `${sem.split('.')[0]}-06-30`,
                    instituicao: 'UFF',
                    status: 'Programado',
                  },
                  ...prev.afastamentos,
                ],
              }),
              'Nova linha adicionada em Afastamentos & Licenças.'
            )
          }
          onUpdateAfastamento={(id, patch: Partial<AfastamentoRegistro>) =>
            onCommitState((prev) => ({
              ...prev,
              afastamentos: prev.afastamentos.map((af) =>
                af.id === id ? { ...af, ...patch } : af
              ),
            }))
          }
          onDeleteAfastamento={(id) =>
            onCommitState(
              (prev) => ({
                ...prev,
                afastamentos: prev.afastamentos.filter((af) => af.id !== id),
              }),
              'Afastamento removido.'
            )
          }
        />
      )}

      {subTab === 'fila' && (
        <FilaOptativasTab
          state={state}
          semestre={sem}
          searchQuery={searchQuery}
          canRotate={canRotateOptativas}
          onMoveFila={(id, dir) =>
            onCommitState(
              (prev) => ({
                ...prev,
                filaOptativas: moveFilaOptativa(prev.filaOptativas, id, dir),
              }),
              'Ordem da Fila de Optativas atualizada.'
            )
          }
          onUpdateFilaItem={(id, patch: Partial<FilaOptativaItem>) =>
            onCommitState((prev) => ({
              ...prev,
              filaOptativas: prev.filaOptativas.map((f) =>
                f.id === id ? { ...f, ...patch } : f
              ),
            }))
          }
          onRemoveFilaItem={(id) =>
            onCommitState(
              (prev) => ({
                ...prev,
                filaOptativas: prev.filaOptativas
                  .filter((f) => f.id !== id)
                  .map((f, idx) => ({ ...f, ordem: idx + 1 })),
              }),
              'Docente removido da Fila de Optativas.'
            )
          }
          onAddFilaItem={(docenteNome) =>
            onCommitState((prev) => {
              const doc = prev.docentes.find((d) => d.nome === docenteNome);
              const usedCodes = [
                ...prev.alocacoesGrade.filter((a) => a.semestre === sem).map((a) => a.turma),
                ...prev.filaOptativas.filter((f) => f.turmaCodigo).map((f) => f.turmaCodigo as string),
              ];
              const fallbackDoc: DocenteRegistro = doc || {
                id: `DOC-${Date.now()}`,
                nome: docenteNome,
                vinculo: 'efetivo',
                depto: 'SSN',
                ativo: true,
              };
              return {
                ...prev,
                filaOptativas: [
                  ...prev.filaOptativas,
                  {
                    id: `FIL-${Date.now()}`,
                    ordem: prev.filaOptativas.length + 1,
                    docenteId: fallbackDoc.id,
                    docenteNome,
                    disciplinaCodigo: 'SSN00281',
                    disciplinaNome: 'Tópicos Variáveis em Fundamentos do Serviço Social',
                    turnoPreferencial: 'Tarde',
                    semestreAlvo: sem,
                    turmaCodigo: gerarCodigoTurmaOptativa(fallbackDoc, usedCodes),
                    historicoPrioridade: 'Inclusão manual no departamento',
                    observacao: '',
                    status: 'na_fila',
                  },
                ],
              };
            }, `${docenteNome} incluído(a) na Fila de Optativas.`)
          }
          onSetQtdOptativas={(qtd) =>
            onCommitState(
              (prev) => ({
                ...prev,
                qtdOptativasPlanejada: Math.min(15, Math.max(5, qtd)),
              }),
              `Previsão de disciplinas optativas ajustada para ${qtd}.`
            )
          }
          onValidarGirarFila={(itemId) =>
            onCommitState((prev) => {
              const res = validarEGirarFilaOptativas(prev, sem, itemId);
              return res.nextState;
            }, itemId ? 'Docente validado na Grade e movido para o final da fila.' : 'Docentes validados na Grade movidos para o final da fila.')
          }
          onOpenCriteriosModal={() => setCriteriosModalOpen(true)}
        />
      )}

      {subTab === 'projecao' && (
        <ProjecaoPendenciasTab
          state={state}
          semestre={sem}
          conflicts={conflicts}
          onRemoveAlocacao={(id) =>
            onCommitState(
              (prev) => ({
                ...prev,
                alocacoesGrade: prev.alocacoesGrade.filter((a) => a.id !== id),
              }),
              'Alocação conflitante removida da Grade (use Ctrl+Z para desfazer).'
            )
          }
          onUpdateProjecao={(id, patch: Partial<ProjecaoTurma>) =>
            onCommitState((prev) => ({
              ...prev,
              projecoes: prev.projecoes.map((p) => (p.id === id ? { ...p, ...patch } : p)),
            }))
          }
          onAddProjecao={() =>
            onCommitState(
              (prev) => ({
                ...prev,
                projecoes: [
                  ...prev.projecoes,
                  {
                    id: `PRJ-${Date.now()}`,
                    semestre: sem,
                    disciplinaCodigo: 'SSN00291',
                    disciplinaNome:
                      'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A',
                    turno: 'Noite',
                    alunosEstimados: 58,
                    turmasPlanejadas: 1,
                  },
                ],
              }),
              'Nova linha de projeção adicionada.'
            )
          }
          onReplicateSemestre={(origem, destino) =>
            onCommitState((prev) => replicateSemestreGrade(prev, origem, destino).nextState, `Grade replicada de ${origem} para ${destino}.`)
          }
          onAggregateLacunas={(origem, destino) =>
            onCommitState((prev) => aggregateSemestreLacunas(prev, origem, destino).nextState, `Lacunas de ${origem} agregadas em ${destino}.`)
          }
          onToggleSemestreConfirmado={() =>
            onCommitState(
              (prev) => ({
                ...prev,
                semestreStatus: {
                  ...(prev.semestreStatus || {}),
                  [sem]: semStatus === 'rascunho' ? 'confirmado' : 'rascunho',
                },
              }),
              `Status do semestre ${sem} alterado.`
            )
          }
        />
      )}

      {subTab === 'cadastros' && canEditCadastrosMestres && (
        <CadastrosMestresTab
          state={state}
          searchQuery={searchQuery}
          onUpdateDocente={(id, patch: Partial<DocenteRegistro>) =>
            onCommitState((prev) => {
              const target = prev.docentes.find((d) => d.id === id);
              const nextDocentes = prev.docentes.map((d) => {
                if (d.id !== id) return d;
                const nextAtivo = patch.ativo !== undefined ? patch.ativo : d.ativo;
                return {
                  ...d,
                  ...patch,
                  ...(patch.ativo === false
                    ? {
                        inativoEm: d.inativoEm || new Date().toLocaleDateString('pt-BR'),
                        motivoInativacao:
                          patch.motivoInativacao ||
                          d.motivoInativacao ||
                          'Desativado no Cadastro Mestre',
                      }
                    : {}),
                  ...(patch.ativo === true
                    ? { inativoEm: undefined, motivoInativacao: undefined }
                    : {}),
                  ativo: nextAtivo,
                };
              });
              const targetKeys = target
                ? new Set([
                    chaveNormalizada(target.nome),
                    chaveNormalizada(canonicalizarNomeCadastro(target.nome, prev.docenteAliasMap)),
                  ])
                : null;
              return {
                ...prev,
                docentes: nextDocentes,
                ...(patch.ativo === true && targetKeys
                  ? {
                      docentesExcluidos: (prev.docentesExcluidos || []).filter(
                        (k) => !targetKeys.has(chaveNormalizada(k))
                      ),
                    }
                  : {}),
              };
            })
          }
          onAddDocente={() =>
            onCommitState(
              (prev) => ({
                ...prev,
                docentes: [
                  {
                    id: allocateUniqueDocenteId(
                      'DOC-MAN',
                      new Set(prev.docentes.map((d) => d.id).filter(Boolean))
                    ),
                    nome: 'Novo Docente SSN',
                    vinculo: 'efetivo',
                    depto: 'Serviço Social - SSN',
                    cargoGestao: 'nenhum',
                    ativo: true,
                  },
                  ...prev.docentes,
                ],
              }),
              'Novo docente adicionado ao Cadastro Mestre.'
            )
          }
          onDeleteDocente={(id) =>
            onCommitState(
              (prev) => {
                const target = prev.docentes.find((d) => d.id === id);
                const excl = new Set(prev.docentesExcluidos || []);
                if (target) {
                  const kRaw = chaveNormalizada(target.nome);
                  const kCanon = chaveNormalizada(
                    canonicalizarNomeCadastro(target.nome, prev.docenteAliasMap)
                  );
                  if (kRaw) excl.add(kRaw);
                  if (kCanon) excl.add(kCanon);
                }
                return {
                  ...prev,
                  docentes: prev.docentes.filter((d) => d.id !== id),
                  docentesExcluidos: Array.from(excl),
                };
              },
              'Docente removido permanentemente do Cadastro Mestre.'
            )
          }
          onUpdateSala={(id, patch: Partial<SalaRegistro>) =>
            onCommitState((prev) => ({
              ...prev,
              salas: prev.salas.map((s) => (s.id === id ? { ...s, ...patch } : s)),
            }))
          }
          onAddSala={() =>
            onCommitState(
              (prev) => {
                const newCode = String(220 + prev.salas.length);
                const newNorm = normalizeSalaCode(newCode);
                return {
                  ...prev,
                  salasExcluidas: (prev.salasExcluidas || []).filter(
                    (c) => normalizeSalaCode(c) !== newNorm
                  ),
                  salas: [
                    ...prev.salas,
                    {
                      id: `SALA-N-${Date.now()}`,
                      codigo: newCode,
                      nome: `Sala ${newCode}`,
                      bloco: 'Bloco E — ESS',
                      capacidade: 45,
                      arCondicionado: true,
                      ventilador: true,
                      datashowSom: true,
                      caixaSom: true,
                      infraResumo: 'Ventilador + Ar · Datashow · Caixa de Som',
                    },
                  ],
                };
              },
              'Nova sala cadastrada.'
            )
          }
          onDeleteSala={(id) =>
            onCommitState((prev) => {
              const target = prev.salas.find((s) => s.id === id);
              const excl = new Set(prev.salasExcluidas || []);
              if (target) {
                const codNorm = normalizeSalaCode(target.codigo);
                if (codNorm) excl.add(codNorm);
              }
              return {
                ...prev,
                salas: prev.salas.filter((s) => s.id !== id),
                salasExcluidas: Array.from(excl),
              };
            }, 'Sala removida do Cadastro Mestre.')
          }
          onUpdateDisciplina={(codigo, patch: Partial<DisciplinaCatalogo>) =>
            onCommitState((prev) => ({
              ...prev,
              disciplinasCatalogo: prev.disciplinasCatalogo.map((c) =>
                c.codigo === codigo ? { ...c, ...patch } : c
              ),
            }))
          }
          onAddDisciplina={() =>
            onCommitState(
              (prev) => {
                const newCode = `SSN00${330 + prev.disciplinasCatalogo.length}`;
                const fullCode = toCodCompleto(newCode);
                return {
                  ...prev,
                  disciplinasExcluidas: (prev.disciplinasExcluidas || []).filter(
                    (c) => toCodCompleto(c) !== fullCode
                  ),
                  disciplinasCatalogo: [
                    ...prev.disciplinasCatalogo,
                    {
                      codigo: newCode,
                      nome: 'Nova Disciplina SSN',
                      chSemanal: 4,
                      tipo: 'obrigatoria',
                    },
                  ],
                };
              },
              'Nova disciplina adicionada ao catálogo.'
            )
          }
          onDeleteDisciplina={(codigo) =>
            onCommitState((prev) => {
              const excl = new Set(prev.disciplinasExcluidas || []);
              const full = toCodCompleto(codigo);
              if (full) excl.add(full);
              return {
                ...prev,
                disciplinasCatalogo: prev.disciplinasCatalogo.filter((c) => c.codigo !== codigo),
                disciplinasExcluidas: Array.from(excl),
              };
            }, `Disciplina ${codigo} removida do catálogo.`)
          }
          onUpdateRegraCH={(id, patch: Partial<DocenteRegraCH>) =>
            onCommitState((prev) => ({
              ...prev,
              regrasCH: (prev.regrasCH || []).map((r) => (r.id === id ? { ...r, ...patch } : r)),
            }))
          }
          onAddRegraCH={() =>
            onCommitState(
              (prev) => ({
                ...prev,
                regrasCH: [
                  ...(prev.regrasCH || []),
                  {
                    id: `REG-${Date.now()}`,
                    cargo: 'Comissão Especial',
                    chMaxima: 8,
                    descricao: 'Nova regra personalizada de CH docente',
                  },
                ],
              }),
              'Nova regra de CH adicionada.'
            )
          }
          onOpenUnificacaoModal={() => {
            setUnifNomesOpen(true);
            if (onOpenUnificacaoModal) onOpenUnificacaoModal();
          }}
        />
      )}
      </div>

      {/* Modals */}
      <AlocacaoEditModal
        open={alocModalState.open}
        state={state}
        semestre={sem}
        initialAlocacao={alocModalState.alocacao}
        preset={alocModalState.preset}
        onClose={() => setAlocModalState({ open: false, alocacao: null, preset: null })}
        onSave={(aloc, isNew) =>
          onCommitState(
            (prev) => ({
              ...prev,
              alocacoesGrade: isNew
                ? [...prev.alocacoesGrade, aloc]
                : prev.alocacoesGrade.map((x) => (x.id === aloc.id ? aloc : x)),
            }),
            isNew ? `Alocação ${aloc.disciplinaCodigo} adicionada.` : `Alocação ${aloc.disciplinaCodigo} atualizada.`
          )
        }
        onDelete={(id) =>
          onCommitState(
            (prev) => ({
              ...prev,
              alocacoesGrade: prev.alocacoesGrade.filter((a) => a.id !== id),
            }),
            'Alocação removida da grade.'
          )
        }
        onDuplicate={(aloc) =>
          onCommitState(
            (prev) => ({
              ...prev,
              alocacoesGrade: [
                ...prev.alocacoesGrade,
                { ...aloc, id: `AL-DUP-${Date.now()}` },
              ],
            }),
            `Alocação ${aloc.disciplinaCodigo} duplicada.`
          )
        }
      />

      <CriteriosFilaModal
        open={criteriosModalOpen}
        criterios={state.criteriosOptativas || []}
        onClose={() => setCriteriosModalOpen(false)}
        onSaveAll={(nextCrit: OptativaCriterio[]) =>
          onCommitState(
            (prev) => ({ ...prev, criteriosOptativas: nextCrit }),
            'Critérios da Fila de Optativas salvos.'
          )
        }
      />

      <PlanejamentoPrintModal
        open={printModalOpen}
        semestre={sem}
        alocacoesOrdenadas={alocacoesOrdenadasPrint}
        salas={state.salas}
        turnoView={turnoView}
        defaultLayout={
          subTab === 'grade' ? 'matriz' : subTab === 'ensalamento' ? 'ensalamento' : 'lista'
        }
        onClose={() => setPrintModalOpen(false)}
      />

      <UnificacaoNomesModal
        open={unifNomesOpen}
        state={state}
        duplicidades={duplicidadesDocentes}
        origemModulo="Planejamento & Salas"
        onClose={() => setUnifNomesOpen(false)}
        onCommitState={onCommitState}
      />
    </div>
  );
};
