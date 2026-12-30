import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Copy,
  FileCheck2,
  FileText,
  Filter,
  FolderOpen,
  Gauge,
  Layers,
  ListChecks,
  Monitor,
  PenTool,
  Plus,
  Printer,
  Scale,
  ShieldCheck,
  Sliders,
  Square,
  Trash2,
  Users,
  UsersRound,
} from 'lucide-react';
import {
  ConcursoCandidato,
  ConcursoCertame,
  ConcursoPapel,
  UnifiedOperationsState,
} from '../domain/types';
import {
  CONCURSO_DOCS_MATRIX_ROWS,
  calcularMediaCandidato,
  createConcursoFasesTemplate,
  createDefaultConcursoCertame,
  interpolateCertameText,
  parseCandidatosEmLista,
  validarBaremaCandidato,
} from '../domain/legacyModules';
import { executeElementPrint } from '../utils/printSheet';

interface ConcursosPanelProps {
  state: UnifiedOperationsState;
  onCommitState?: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  selectedCertameId?: string;
  onSelectedCertameIdChange?: (id: string) => void;
}

type ConcursoSectionId =
  | 'dashboard'
  | 'papeis'
  | 'precertame'
  | 'dia0'
  | 'dia1'
  | 'recursos'
  | 'titulos'
  | 'didatica'
  | 'resultado'
  | 'encerramento'
  | 'cpdsei'
  | 'documentos'
  | 'candidatos'
  | 'ocorrencias'
  | 'consolidados';

// Matriz documental padrão importada de legacyModules (27 itens oficiais)

type DocMatrixStage =
  | 'produzido'
  | 'conferido'
  | 'assinado'
  | 'digitalizado'
  | 'sei'
  | 'arquivo';

const DOC_STAGES: { key: DocMatrixStage; label: string }[] = [
  { key: 'produzido', label: 'Produzido' },
  { key: 'conferido', label: 'Conferido' },
  { key: 'assinado', label: 'Assinado' },
  { key: 'digitalizado', label: 'Digitalizado' },
  { key: 'sei', label: 'SEI' },
  { key: 'arquivo', label: 'Caixa-Arquivo' },
];

export const ConcursosPanel: React.FC<ConcursosPanelProps> = ({
  state,
  onCommitState,
  selectedCertameId,
  onSelectedCertameIdChange,
}) => {
  const certames =
    state.concursosCertames !== undefined
      ? state.concursosCertames
      : [createDefaultConcursoCertame()];

  const [internalSelectedId, setInternalSelectedId] = useState<string>(certames[0]?.id || '');
  const effectiveSelectedId = selectedCertameId || internalSelectedId;
  const setSelectedId = (id: string) => {
    setInternalSelectedId(id);
    onSelectedCertameIdChange?.(id);
  };
  const certame = certames.find((c) => c.id === effectiveSelectedId) || certames[0] || null;

  const [activeSection, setActiveSection] = useState<ConcursoSectionId>('dashboard');
  const [papelFilter, setPapelFilter] = useState<'Todos' | ConcursoPapel>('Todos');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [confirmDeleteCertameId, setConfirmDeleteCertameId] = useState<string | null>(null);
  const [certameStatusFilter, setCertameStatusFilter] = useState<'todos' | 'em_andamento' | 'finalizado'>('todos');
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [driveUrlInput, setDriveUrlInput] = useState('');

  const [novoCandNome, setNovoCandNome] = useState('');
  const [novoCandInsc, setNovoCandInsc] = useState('');
  const [batchCandOpen, setBatchCandOpen] = useState(false);
  const [batchCandText, setBatchCandText] = useState('');
  const [novaOcorrenciaDesc, setNovaOcorrenciaDesc] = useState('');
  const [novaOcorrenciaFase, setNovaOcorrenciaFase] = useState('Prova Escrita');
  const [novaOcorrenciaResp, setNovaOcorrenciaResp] = useState('Secretaria / Banca SSN');

  const docMatrixChecks = useMemo(
    () => certame?.docMatrixChecks || {},
    [certame?.docMatrixChecks]
  );

  const toggleDocMatrixCheck = (key: string, checked: boolean) => {
    if (!certame) return;
    if (!onCommitState) return;
    updateCertame((c) => ({
      ...c,
      docMatrixChecks: {
        ...(c.docMatrixChecks || {}),
        [key]: checked,
      },
    }));
  };

  const handleCreateNewCertame = () => {
    if (!onCommitState) return;
    const base = createDefaultConcursoCertame();
    const num = certames.length + 87;
    const created: ConcursoCertame = {
      ...base,
      id: `CERT-${Date.now()}`,
      edital: `Edital nº ${num}/2026`,
      candidatos: [],
      barema: [],
    };
    onCommitState(
      (prev) => ({
        ...prev,
        concursosCertames: [
          created,
          ...(prev.concursosCertames !== undefined ? prev.concursosCertames : certames),
        ],
      }),
      `Novo certame ${created.edital} criado.`
    );
    setSelectedId(created.id);
    setConfirmDeleteCertameId(null);
  };

  const handleDeleteCertame = (idToDelete: string) => {
    if (!onCommitState) return;
    const target = certames.find((c) => c.id === idToDelete);
    const remaining = certames.filter((c) => c.id !== idToDelete);
    onCommitState(
      (prev) => ({
        ...prev,
        concursosCertames: (
          prev.concursosCertames !== undefined ? prev.concursosCertames : certames
        ).filter((c) => c.id !== idToDelete),
      }),
      `Certame "${target?.edital || idToDelete}" excluído.`
    );
    setConfirmDeleteCertameId(null);
    setSelectedId(remaining[0]?.id || '');
  };

  const updateCertame = (updater: (c: ConcursoCertame) => ConcursoCertame, msg?: string) => {
    if (!onCommitState || !certame) return;
    onCommitState(
      (prev) => ({
        ...prev,
        concursosCertames: (
          prev.concursosCertames !== undefined ? prev.concursosCertames : certames
        ).map((c) =>
          c.id === certame.id
            ? { ...updater(c), atualizadoEm: new Date().toISOString().slice(0, 10) }
            : c
        ),
      }),
      msg
    );
  };

  const statsCertame = useMemo(() => {
    if (!certame) return { totalItens: 0, concluidos: 0, pct: 0 };
    let totalItens = 0;
    let concluidos = 0;
    for (const f of certame.fases) {
      for (const it of f.itens) {
        totalItens += 1;
        if (it.concluido || f.waived) concluidos += 1;
      }
    }
    const pct = totalItens ? Math.round((concluidos / totalItens) * 100) : 0;
    return { totalItens, concluidos, pct };
  }, [certame]);

  const docsMatrixStats = useMemo(() => {
    const totalDocs = CONCURSO_DOCS_MATRIX_ROWS.length;
    if (!certame) return { totalDocs, completedDocs: 0 };
    let completedDocs = 0;
    CONCURSO_DOCS_MATRIX_ROWS.forEach((_docTitle, idx) => {
      const doneStages = DOC_STAGES.filter(
        (st) => docMatrixChecks[`${certame.id}::${idx}::${st.key}`]
      ).length;
      if (doneStages === DOC_STAGES.length) completedDocs += 1;
    });
    return { totalDocs, completedDocs };
  }, [certame, docMatrixChecks]);

  const classificacao = useMemo(() => {
    if (!certame) return [];
    return certame.candidatos
      .map((cand) => ({
        cand,
        ...calcularMediaCandidato(cand, certame),
      }))
      .sort((a, b) => (b.media ?? -1) - (a.media ?? -1));
  }, [certame]);

  const batchCandParsed = useMemo(
    () => parseCandidatosEmLista(batchCandText, certame?.candidatos.length || 0),
    [batchCandText, certame?.candidatos.length]
  );

  const phaseIcons: Record<string, React.ReactNode> = {
    precertame: <FolderOpen className="w-3.5 h-3.5 shrink-0" />,
    dia0: <Layers className="w-3.5 h-3.5 shrink-0" />,
    dia1: <PenTool className="w-3.5 h-3.5 shrink-0" />,
    recursos: <Scale className="w-3.5 h-3.5 shrink-0" />,
    titulos: <Award className="w-3.5 h-3.5 shrink-0" />,
    didatica: <BookOpen className="w-3.5 h-3.5 shrink-0" />,
    resultado: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    encerramento: <Archive className="w-3.5 h-3.5 shrink-0" />,
  };

  if (!certame) {
    return (
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-8 text-center space-y-3">
        <div className="mx-auto w-11 h-11 rounded-xl bg-[var(--brand-soft)] text-[var(--accent-text)] flex items-center justify-center">
          <Award className="w-5 h-5" />
        </div>
        <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
          Nenhum certame ativo no painel
        </h3>
        <p className="text-xs text-[var(--ink-2)] max-w-md mx-auto">
          Todos os certames anteriores foram excluídos. Crie um novo certame para iniciar o acompanhamento das 8 fases cronológicas ou restaure o modelo padrão do SSN.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {onCommitState && (
            <>
              <button
                type="button"
                onClick={handleCreateNewCertame}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Novo Certame</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const def = createDefaultConcursoCertame();
                  onCommitState(
                    (prev) => ({ ...prev, concursosCertames: [def] }),
                    `Certame modelo ${def.edital} restaurado.`
                  );
                  setSelectedId(def.id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <span>Restaurar Certame Modelo</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const activePhaseIdx = certame.fases.findIndex((f) => f.id === activeSection);
  const activePhase = activePhaseIdx >= 0 ? certame.fases[activePhaseIdx] : null;

  return (
    <div id="ssn-concursos-print" className="space-y-4">
      {/* SUBBAR (Estrutura original adaptada à paleta botânica SSN) */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <div className="flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5 text-[#3F7A2E] dark:text-[var(--accent-text)]" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
              SEI
            </span>
            <span className="font-mono-code font-semibold text-[var(--ink-0)]">
              {certame.processoSei || '—'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-[#D4A017]" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
              Área
            </span>
            <span className="font-semibold text-[var(--ink-0)] max-w-[260px] truncate">
              {certame.area || '—'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5 text-[#3F7A2E] dark:text-[var(--accent-text)]" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
              Período
            </span>
            <span className="font-mono-code font-semibold text-[var(--ink-0)]">
              {certame.datasPeriodo || 'A definir'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#3F7A2E] dark:text-[var(--accent-text)]" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
              Certame
            </span>
            <span className="font-mono-code font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
              {certame.edital}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-[11px] font-semibold text-[var(--ink-2)]">Progresso Geral</span>
          <div
            role="progressbar"
            aria-label="Progresso geral do certame"
            aria-valuenow={statsCertame.pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-28 h-2 rounded-full bg-[var(--paper-2)] overflow-hidden"
          >
            <div
              className="h-full w-full origin-left bg-[var(--brand)] transition-transform duration-200 ease-[var(--ease-out)]"
              style={{ transform: `scaleX(${Math.max(0, Math.min(100, statsCertame.pct)) / 100})` }}
            />
          </div>
          <span className="font-semibold tabular-nums text-[var(--accent-text)] dark:text-[var(--accent-text)]">
            {statsCertame.pct}% ({statsCertame.concluidos}/{statsCertame.totalItens})
          </span>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
              certame.status === 'finalizado'
                ? 'bg-[var(--brand-soft)] text-[var(--accent-text)]'
                : 'bg-[var(--gold-soft)] text-[#111D13]'
            }`}
          >
            {certame.status === 'finalizado' ? 'Finalizado' : 'Em andamento'}
          </span>
          {certame.driveFolderUrl ? (
            <a
              href={certame.driveFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--accent-text)] font-semibold"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Abrir Pasta Drive</span>
            </a>
          ) : onCommitState ? (
            <button
              type="button"
              onClick={() => {
                setDriveUrlInput(certame.driveFolderUrl || '');
                setDriveModalOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--accent-text)] font-semibold cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Criar Pasta no Drive</span>
            </button>
          ) : null}
          {onCommitState && (
            <button
              type="button"
              onClick={() => {
                const nextStatus = certame.status === 'finalizado' ? 'em_andamento' : 'finalizado';
                updateCertame(
                  (c) => ({
                    ...c,
                    status: nextStatus,
                    finalizadoEm:
                      nextStatus === 'finalizado' ? new Date().toISOString().slice(0, 10) : undefined,
                  }),
                  nextStatus === 'finalizado'
                    ? `Certame ${certame.edital} marcado como finalizado.`
                    : `Certame ${certame.edital} reaberto.`
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] font-semibold cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{certame.status === 'finalizado' ? 'Reabrir' : 'Finalizar Certame'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPrintPreviewOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir A4</span>
          </button>
        </div>
      </div>

      {driveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/50 p-4 pt-8 sm:pt-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl text-xs">
            <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
              Pasta do Certame no Google Drive
            </h4>
            <p className="text-[var(--ink-2)]">
              Crie uma pasta chamada <strong>{certame.edital} — SSN/UFF</strong> no Google Drive e cole o link abaixo para que toda a equipe acesse direto por aqui.
            </p>
            <a
              href="https://drive.google.com/drive/my-drive"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--accent-text)] px-3 py-1.5 font-semibold"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Abrir Google Drive em nova aba</span>
            </a>
            <input
              type="url"
              value={driveUrlInput}
              onChange={(e) => setDriveUrlInput(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/..."
              className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDriveModalOpen(false)}
                className="rounded-lg border border-[var(--hairline)] px-3 py-1.5 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!driveUrlInput.trim()}
                onClick={() => {
                  const clean = driveUrlInput.trim();
                  updateCertame(
                    (c) => ({ ...c, driveFolderUrl: clean }),
                    `Pasta do Google Drive vinculada ao ${certame.edital}.`
                  );
                  setDriveModalOpen(false);
                }}
                className="rounded-lg bg-[var(--brand)] text-white px-4 py-1.5 font-semibold disabled:opacity-50 cursor-pointer"
              >
                Salvar link da pasta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GRID PRINCIPAL: Sidebar esquerda (260px) + Painel Central */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4 items-start">
        {/* SIDEBAR ESQUERDA */}
        <aside className="space-y-4" aria-label="Navegação e filtros do certame">
          {/* Card 1: Filtrar por Responsável */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
              <Filter className="w-3.5 h-3.5 text-[#3F7A2E] dark:text-[var(--accent-text)]" />
              <span>Filtrar por Responsável</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Filtro por responsável">
              {(
                [
                  { id: 'Todos', label: 'Todos', full: true },
                  { id: 'Chefia', label: 'Chefia', full: false },
                  { id: 'Secretaria', label: 'Secretaria', full: false },
                  { id: 'Banca', label: 'Banca', full: false },
                  { id: 'Fiscal', label: 'Fiscal', full: false },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPapelFilter(p.id)}
                  className={`${
                    p.full ? 'col-span-2' : ''
                  } px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    papelFilter === p.id
                      ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                      : 'bg-[var(--paper-0)] border-[var(--hairline)] text-[var(--ink-1)] hover:border-[var(--brand)]/50'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Card 2: Módulos do Concurso (15 seções originais) */}
          <nav
            aria-label="Módulos do concurso"
            className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3 space-y-2"
          >
            <div className="flex items-center gap-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
              <ListChecks className="w-3.5 h-3.5 text-[#3F7A2E] dark:text-[var(--accent-text)]" />
              <span>Módulos do Concurso</span>
            </div>
            <ul className="space-y-1 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => setActiveSection('dashboard')}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg font-medium cursor-pointer ${
                    activeSection === 'dashboard'
                      ? 'bg-[var(--brand)] text-white font-semibold'
                      : 'text-[var(--ink-1)] hover:bg-[var(--paper-0)]'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Gauge className="w-3.5 h-3.5 shrink-0" />
                    <span>Painel &amp; Parâmetros</span>
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveSection('papeis')}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg font-medium cursor-pointer ${
                    activeSection === 'papeis'
                      ? 'bg-[var(--brand)] text-white font-semibold'
                      : 'text-[var(--ink-1)] hover:bg-[var(--paper-0)]'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <UsersRound className="w-3.5 h-3.5 shrink-0" />
                    <span>Papéis &amp; Atribuições</span>
                  </span>
                </button>
              </li>

              <li className="pt-1 pb-0.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                8 Fases Cronológicas
              </li>
              {certame.fases.map((f) => {
                const done = f.itens.filter((i) => i.concluido || f.waived).length;
                const active = activeSection === f.id;
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => setActiveSection(f.id as ConcursoSectionId)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left font-medium cursor-pointer ${
                        active
                          ? 'bg-[var(--brand)] text-white font-semibold'
                          : 'text-[var(--ink-1)] hover:bg-[var(--paper-0)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {phaseIcons[f.id] || <ClipboardList className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{f.titulo}</span>
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono-code tabular-nums shrink-0 ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--paper-0)] border border-[var(--hairline)] text-[var(--ink-2)]'
                        }`}
                      >
                        {done}/{f.itens.length}
                      </span>
                    </button>
                  </li>
                );
              })}

              <li className="pt-1 pb-0.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                Operação &amp; Consolidação
              </li>
              {(
                [
                  {
                    id: 'cpdsei',
                    label: 'Rotinas CPD & SEI',
                    icon: <Monitor className="w-3.5 h-3.5 shrink-0" />,
                  },
                  {
                    id: 'documentos',
                    label: 'Matriz de Documentos',
                    icon: <FileCheck2 className="w-3.5 h-3.5 shrink-0" />,
                  },
                  {
                    id: 'candidatos',
                    label: `Calculadora & Candidatos (${certame.candidatos.length})`,
                    icon: <Users className="w-3.5 h-3.5 shrink-0" />,
                  },
                  {
                    id: 'ocorrencias',
                    label: `Ficha de Ocorrências (${certame.ocorrencias.length})`,
                    icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
                  },
                  {
                    id: 'consolidados',
                    label: 'Checklists Unificados',
                    icon: <ListChecks className="w-3.5 h-3.5 shrink-0" />,
                  },
                ] as const
              ).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left font-medium cursor-pointer ${
                      activeSection === item.id
                        ? 'bg-[var(--brand)] text-white font-semibold'
                        : 'text-[var(--ink-1)] hover:bg-[var(--paper-0)]'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* PAINEL CENTRAL */}
        <main className="space-y-4 min-w-0">
          {/* 1. DASHBOARD & PARÂMETROS */}
          {activeSection === 'dashboard' && (
            <div className="space-y-4">
              {/* Hero Botânico */}
              <div className="rounded-xl bg-gradient-to-br from-[#0F2E12] via-[#245A1F] to-[#3F7A2E] text-white p-5 relative overflow-hidden shadow-sm">
                <div className="relative z-10 space-y-2 max-w-3xl">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-[var(--gold)] text-[#111D13]">
                    Guia Operacional Normativo
                  </span>
                  <h3 className="font-serif-editorial text-xl font-semibold">
                    Painel de Gestão do Processo Seletivo Docente SSN/UFF
                  </h3>
                  <p className="text-xs text-[#DCE9DC] leading-relaxed">
                    Plataforma padronizada para coordenação, instrução documental no SEI e acompanhamento
                    do certame. Suporta múltiplos certames simultâneos com sincronização automática de
                    textos e pesos.
                  </p>
                  <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-mono-code font-semibold text-[#F7ECC8]">
                    <span>PREPARAR</span>
                    <span className="text-[#D4A017]">→</span>
                    <span>CONFERIR</span>
                    <span className="text-[#D4A017]">→</span>
                    <span>EXECUTAR</span>
                    <span className="text-[#D4A017]">→</span>
                    <span>REGISTRAR</span>
                    <span className="text-[#D4A017]">→</span>
                    <span>PUBLICAR</span>
                    <span className="text-[#D4A017]">→</span>
                    <span>ARQUIVAR</span>
                  </div>
                </div>
              </div>

              {/* 4 KPIs */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
                  <div className="text-[11px] font-semibold text-[var(--ink-2)]">
                    Tarefas Concluídas
                  </div>
                  <div className="mt-1 font-serif-editorial text-2xl font-bold text-[var(--accent-text)] dark:text-[var(--accent-text)] tabular-nums">
                    {statsCertame.concluidos} / {statsCertame.totalItens}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
                  <div className="text-[11px] font-semibold text-[var(--ink-2)]">
                    Candidatos Inscritos
                  </div>
                  <div className="mt-1 font-serif-editorial text-2xl font-bold text-[var(--gold-ink)] dark:text-[var(--gold-ink)] tabular-nums">
                    {certame.candidatos.length}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
                  <div className="text-[11px] font-semibold text-[var(--ink-2)]">
                    Status Documental
                  </div>
                  <div className="mt-1 font-serif-editorial text-2xl font-bold text-[var(--ink-0)] tabular-nums">
                    {docsMatrixStats.completedDocs} / {docsMatrixStats.totalDocs}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
                  <div className="text-[11px] font-semibold text-[var(--ink-2)]">Ocorrências</div>
                  <div className="mt-1 font-serif-editorial text-2xl font-bold text-[#B91C1C] dark:text-[#FCA5A5] tabular-nums">
                    {certame.ocorrencias.length}
                  </div>
                </div>
              </div>

              {/* Multi-certame */}
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-serif-editorial text-sm font-semibold text-[var(--ink-0)]">
                      Certames em Andamento (multi-certame)
                    </div>
                    <div className="text-[11px] text-[var(--ink-2)]">
                      Crie, alterne e gerencie certames independentes — cada um com seus próprios dados
                    </div>
                  </div>
                  {onCommitState && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleCreateNewCertame}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Novo Certame</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const dup: ConcursoCertame = {
                            ...certame,
                            id: `CERT-${Date.now()}`,
                            edital: `${certame.edital} (Cópia)`,
                          };
                          onCommitState(
                            (prev) => ({
                              ...prev,
                              concursosCertames: [
                                dup,
                                ...(prev.concursosCertames !== undefined
                                  ? prev.concursosCertames
                                  : certames),
                              ],
                            }),
                            'Certame duplicado.'
                          );
                          setSelectedId(dup.id);
                          setConfirmDeleteCertameId(null);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Duplicar Atual</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteCertameId(
                            confirmDeleteCertameId === certame.id ? null : certame.id
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir Certame</span>
                      </button>
                    </div>
                  )}
                </div>

                {confirmDeleteCertameId === certame.id && onCommitState && (
                  <div className="rounded-lg border border-red-300 bg-red-50/90 dark:border-red-800/60 dark:bg-red-950/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-red-800 dark:text-red-200">
                      Excluir permanentemente &ldquo;{certame.edital}&rdquo; (testes ou cadastro incorreto)?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDeleteCertame(certame.id)}
                        className="px-3 py-1 rounded-md bg-red-700 text-white font-semibold hover:bg-red-800 cursor-pointer"
                      >
                        Confirmar Exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCertameId(null)}
                        className="px-3 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {([
                    ['todos', `Todos (${certames.length})`],
                    ['em_andamento', `Em andamento (${certames.filter((c) => c.status !== 'finalizado').length})`],
                    ['finalizado', `Finalizados (${certames.filter((c) => c.status === 'finalizado').length})`],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCertameStatusFilter(key)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                        certameStatusFilter === key
                          ? 'bg-[var(--brand-soft)] border-[var(--brand)]/50 text-[var(--accent-text)]'
                          : 'bg-[var(--paper-0)] border-[var(--hairline)] text-[var(--ink-2)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {certames
                    .filter((c) => {
                      if (certameStatusFilter === 'em_andamento') return c.status !== 'finalizado';
                      if (certameStatusFilter === 'finalizado') return c.status === 'finalizado';
                      return true;
                    })
                    .map((c) => {
                    const selected = c.id === certame.id;
                    const finalizado = c.status === 'finalizado';
                    return (
                      <div key={c.id} className="inline-flex items-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(c.id);
                            setConfirmDeleteCertameId(null);
                          }}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                            selected
                              ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                              : 'bg-[var(--paper-0)] border-[var(--hairline)] text-[var(--ink-1)] hover:border-[var(--brand)]/50'
                          }`}
                        >
                          <span>{c.edital} · {c.modalidade === 'substituto' ? 'Substituto' : 'Efetivo'}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                              selected
                                ? 'bg-white/20 text-white'
                                : finalizado
                                ? 'bg-[var(--brand-soft)] text-[var(--accent-text)]'
                                : 'bg-[var(--gold-soft)] text-[#111D13]'
                            }`}
                          >
                            {finalizado ? 'Finalizado' : 'Ativo'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Parâmetros do Certame Vigente */}
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[var(--accent-text)] dark:text-[var(--accent-text)]" />
                    <div>
                      <div className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                        Parâmetros do Certame Vigente
                      </div>
                      <div className="text-[11px] text-[var(--ink-2)]">
                        Alterações propagam automaticamente para o manual, textos das fases e checklists
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateCertame(
                        (c) => ({ ...c, parametersConfirmed: !c.parametersConfirmed }),
                        certame.parametersConfirmed
                          ? 'Parâmetros reabertos para edição.'
                          : 'Parâmetros do certame confirmados.'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      certame.parametersConfirmed
                        ? 'bg-[var(--brand)] text-white'
                        : 'bg-[var(--gold)] text-[#111D13]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {certame.parametersConfirmed
                        ? 'Parâmetros Confirmados'
                        : 'Confirmar Parâmetros'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Unidade / Departamento
                    </label>
                    <input
                      type="text"
                      value={certame.unidade ?? 'Departamento de Serviço Social de Niterói (SSN)'}
                      onChange={(e) => updateCertame((c) => ({ ...c, unidade: e.target.value }))}
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Área de Conhecimento
                    </label>
                    <input
                      type="text"
                      value={certame.area}
                      onChange={(e) => updateCertame((c) => ({ ...c, area: e.target.value }))}
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Número do Edital
                    </label>
                    <input
                      type="text"
                      value={certame.edital}
                      onChange={(e) => updateCertame((c) => ({ ...c, edital: e.target.value }))}
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Processo SEI nº
                    </label>
                    <input
                      type="text"
                      value={certame.processoSei}
                      onChange={(e) => updateCertame((c) => ({ ...c, processoSei: e.target.value }))}
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Período de Realização (texto)
                    </label>
                    <input
                      type="text"
                      value={certame.datasPeriodo ?? ''}
                      onChange={(e) =>
                        updateCertame((c) => ({ ...c, datasPeriodo: e.target.value }))
                      }
                      placeholder="Ex.: 06/05/2026 a 08/05/2026"
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Data Início do Certame (Janela Banca)
                    </label>
                    <input
                      type="date"
                      aria-label="Data Início do Certame"
                      value={certame.dataInicio ?? ''}
                      onChange={(e) =>
                        updateCertame((c) => ({ ...c, dataInicio: e.target.value }))
                      }
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Data Término do Certame (Janela Banca)
                    </label>
                    <input
                      type="date"
                      aria-label="Data Término do Certame"
                      value={certame.dataFim ?? ''}
                      onChange={(e) =>
                        updateCertame((c) => ({ ...c, dataFim: e.target.value }))
                      }
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Local Geral das Provas
                    </label>
                    <input
                      type="text"
                      value={certame.localGeral ?? 'Campus do Gragoatá, Niterói/RJ'}
                      onChange={(e) => updateCertame((c) => ({ ...c, localGeral: e.target.value }))}
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Tipo de Certame
                    </label>
                    <select
                      value={certame.modalidade}
                      onChange={(e) =>
                        updateCertame((c) => ({
                          ...c,
                          modalidade: e.target.value as 'substituto' | 'efetivo',
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                    >
                      <option value="substituto">
                        Seleção Simplificada — Substituto (Banca: 3 membros)
                      </option>
                      <option value="efetivo">
                        Concurso Público — Efetivo (Banca: 5 membros)
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Sala — Prova Escrita
                    </label>
                    <input
                      type="text"
                      value={certame.salaEscrita ?? 'Sala 207, Bloco E'}
                      onChange={(e) => updateCertame((c) => ({ ...c, salaEscrita: e.target.value }))}
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Sala — Prova Didática
                    </label>
                    <input
                      type="text"
                      value={certame.salaDidatica ?? 'Sala 208, Bloco E'}
                      onChange={(e) =>
                        updateCertame((c) => ({ ...c, salaDidatica: e.target.value }))
                      }
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Sala Reservada para a Banca
                    </label>
                    <input
                      type="text"
                      value={certame.salaBanca ?? 'Sala 209, Bloco E'}
                      onChange={(e) => updateCertame((c) => ({ ...c, salaBanca: e.target.value }))}
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      E-mail do SSN
                    </label>
                    <input
                      type="email"
                      value={certame.emailSsn ?? 'ssn.ess@id.uff.br'}
                      onChange={(e) => updateCertame((c) => ({ ...c, emailSsn: e.target.value }))}
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      E-mail DGLD / CPD
                    </label>
                    <input
                      type="email"
                      value={certame.emailCpd ?? 'professorsubstituto.dgld.cpd@id.uff.br'}
                      onChange={(e) => updateCertame((c) => ({ ...c, emailCpd: e.target.value }))}
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Vagas
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={certame.vagas}
                      onChange={(e) =>
                        updateCertame((c) => ({ ...c, vagas: Number(e.target.value) || 1 }))
                      }
                      className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-[var(--ink-2)] mb-1">
                      Pesos das Etapas (Escrita / Didática / Títulos)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        aria-label="Peso Prova Escrita"
                        value={certame.pesoPe}
                        onChange={(e) =>
                          updateCertame((c) => ({ ...c, pesoPe: Number(e.target.value) || 1 }))
                        }
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1.5 text-center font-semibold"
                      />
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        aria-label="Peso Prova Didática"
                        value={certame.pesoDi}
                        onChange={(e) =>
                          updateCertame((c) => ({ ...c, pesoDi: Number(e.target.value) || 1 }))
                        }
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1.5 text-center font-semibold"
                      />
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        aria-label="Peso Prova de Títulos"
                        value={certame.pesoTi}
                        onChange={(e) =>
                          updateCertame((c) => ({ ...c, pesoTi: Number(e.target.value) || 1 }))
                        }
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1.5 text-center font-semibold"
                      />
                    </div>
                  </div>
                </div>

                {/* Pesos Internos Barema G1-G4 */}
                <div className="pt-3 border-t border-dashed border-[var(--hairline)] space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
                    Pesos Internos da Prova de Títulos (Grupos do Barema)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {(
                      [
                        { key: 'pesoTiG1', label: 'Grupo I (Formação)', def: 4 },
                        { key: 'pesoTiG2', label: 'Grupo II (Produção)', def: 3 },
                        { key: 'pesoTiG3', label: 'Grupo III (Docência)', def: 2 },
                        { key: 'pesoTiG4', label: 'Grupo IV (Outros)', def: 1 },
                      ] as const
                    ).map((g) => (
                      <div key={g.key}>
                        <label className="block text-[11px] text-[var(--ink-2)] mb-1">
                          {g.label}
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={certame[g.key] ?? g.def}
                          onChange={(e) =>
                            updateCertame((c) => ({
                              ...c,
                              [g.key]: Number(e.target.value) || 0,
                            }))
                          }
                          className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1.5 text-center font-semibold"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Readiness Banner */}
                <div
                  role="status"
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                    certame.parametersConfirmed
                      ? 'border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand)]/25 dark:text-[var(--accent-text)]'
                      : 'border-[var(--gold)]/50 bg-[var(--gold-soft)]/70 text-[var(--gold-ink)] dark:bg-[var(--gold)]/15 dark:text-[var(--gold-ink)]'
                  }`}
                >
                  {certame.parametersConfirmed
                    ? 'Parâmetros conferidos e validados para este certame.'
                    : 'Antes de avançar, confira edital, processo SEI, datas, salas, e-mails e pesos acima e clique em "Confirmar Parâmetros".'}
                </div>
              </div>

              {/* Atalhos Rápidos por Fase */}
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 space-y-3">
                <div>
                  <div className="font-serif-editorial text-sm font-semibold text-[var(--ink-0)]">
                    Atalhos Rápidos por Fase Cronológica
                  </div>
                  <div className="text-[11px] text-[var(--ink-2)]">
                    Navegação direta para as oito etapas do certame
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {certame.fases.map((f) => {
                    const done = f.itens.filter((i) => i.concluido || f.waived).length;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setActiveSection(f.id as ConcursoSectionId)}
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:border-[var(--brand)] p-3 text-left space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                          {phaseIcons[f.id]}
                          <span className="font-mono-code text-[11px] font-semibold">
                            {done}/{f.itens.length}
                          </span>
                        </div>
                        <div className="font-semibold text-[var(--ink-0)] leading-snug">
                          {f.titulo}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 2. PAPÉIS & ATRIBUIÇÕES */}
          {activeSection === 'papeis' && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Matriz de Papéis e Responsabilidades Normativas
                </h3>
                <p className="text-xs text-[var(--ink-2)]">
                  Atribuições individuais conforme regramento da UFF
                </p>
              </div>
              <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)]/55 dark:bg-[var(--brand-soft)] p-3 text-xs space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  Manual da Seção · Papéis &amp; Atribuições
                </div>
                <div className="text-[var(--ink-0)]">
                  <strong>Objetivo:</strong> Delimitar com clareza as competências da Chefia, Secretaria, Fiscais e Banca Examinadora.{' '}
                  <strong>Como opera:</strong> Use o filtro de papel no topo para destacar apenas os itens do seu perfil nas etapas e checklists consolidados.
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-[var(--radius-card)] border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-2">
                  <div className="font-semibold text-sm text-[var(--accent-text)]">
                    Chefia do Departamento (SSN)
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--ink-1)]">
                    <li>Emissão de Portarias/DTS de designação da Banca Examinadora.</li>
                    <li>Aprovação do cronograma, abertura do Processo SEI e conferência no PASUFF.</li>
                    <li>Análise preliminar de impedimentos ou suspeições dos membros.</li>
                    <li>Organização final da árvore do Processo SEI e Despacho à DGLD/PROGEPE.</li>
                  </ul>
                </div>

                <div className="rounded-[var(--radius-card)] border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-2">
                  <div className="font-semibold text-sm text-[var(--accent-text)]">
                    Secretaria do Certame
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--ink-1)]">
                    <li>Preparação da logística do Dia 0 (impressos, caixas-arquivo, sinalização).</li>
                    <li>Operação do sistema CPD (lançamento e conferência de notas).</li>
                    <li>Digitalização integral do acervo em PDF para o SEI e Google Drive.</li>
                    <li>Intermediação de vistas de prova, publicação e organização da Caixa-Arquivo.</li>
                  </ul>
                </div>

                <div className="rounded-[var(--radius-card)] border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-2">
                  <div className="font-semibold text-sm text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
                    Fiscal de Prova
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--ink-1)]">
                    <li>Controle rígido de horários, acessos à sala de prova e uso de sanitários.</li>
                    <li>Identificação presencial dos candidatos mediante documento original com foto.</li>
                    <li>Apoio e fiscalização do procedimento de desidentificação das provas escritas.</li>
                    <li>Lavratura e assinatura da Ficha de Ocorrências em caso de incidentes.</li>
                  </ul>
                </div>

                <div className="rounded-[var(--radius-card)] border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-2">
                  <div className="font-semibold text-sm text-[var(--ink-0)]">
                    Banca Examinadora
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--ink-1)]">
                    <li>
                      <strong>3 membros</strong> — Seleção Simplificada (Docente Substituto).
                    </li>
                    <li>
                      <strong>5 membros</strong> — Concurso Público (Professor Efetivo).
                    </li>
                    <li>Elaboração das questões, correção cega e aplicação do Barema.</li>
                    <li>Condução da Prova Didática e julgamento técnico de recursos.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* 3..10. FASES DO CERTAME (Cabeçalho + Barra Âmbar + Explicador no Topo + Checklist) */}
          {activePhase &&
            (() => {
              const priorIncomplete = certame.fases
                .slice(0, activePhaseIdx)
                .filter((pf) => !pf.waived && pf.itens.some((it) => !it.concluido));
              const currentPendingCount = activePhase.waived
                ? 0
                : activePhase.itens.filter((it) => !it.concluido).length;
              const guidanceParts: string[] = [];
              if (!certame.parametersConfirmed) {
                guidanceParts.push('confirme os parâmetros do certame');
              }
              if (priorIncomplete.length > 0) {
                guidanceParts.push(
                  `revise etapas anteriores pendentes: ${priorIncomplete
                    .map((pf) => pf.titulo)
                    .join('; ')}`
                );
              }
              guidanceParts.push(`${currentPendingCount} tarefa(s) desta etapa pendente(s)`);

              return (
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
                  {/* Cabeçalho da Etapa conforme layout original com paleta botânica SSN */}
                  <div className="px-5 py-3.5 bg-[var(--brand-soft)]/75 dark:bg-[var(--brand-soft)] border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[var(--brand)] text-white flex items-center justify-center shrink-0 shadow-xs">
                        {phaseIcons[activePhase.id] || <ClipboardList className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-serif-editorial text-base font-bold text-[var(--ink-0)] leading-tight">
                          {activePhase.titulo}
                        </h3>
                        <p className="text-xs text-[var(--ink-2)] mt-0.5 truncate">
                          {activePhase.subtitulo
                            ? interpolateCertameText(activePhase.subtitulo, certame)
                            : interpolateCertameText(activePhase.descricao, certame)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-semibold tabular-nums px-2.5 py-1 rounded-lg bg-[var(--paper-1)] border border-[var(--hairline)] text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                        {activePhase.itens.filter((i) => i.concluido || activePhase.waived).length} /{' '}
                        {activePhase.itens.length} itens
                      </span>
                      <button
                        type="button"
                        onClick={() => setPrintPreviewOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] hover:bg-[var(--paper-0)] text-xs font-semibold text-[var(--ink-0)] cursor-pointer shadow-2xs"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Imprimir módulo</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-5 space-y-4">
                    {/* Barra Âmbar Orientadora no topo */}
                    <div className="rounded-lg border border-[var(--gold)]/55 bg-[var(--gold-soft)] dark:bg-[var(--gold)]/15 px-4 py-2.5 text-xs text-[var(--gold-ink)] dark:text-[var(--gold-ink)] flex flex-wrap items-center justify-between gap-2">
                      <span className="leading-relaxed">
                        <strong>Antes de avançar, confira:</strong> {guidanceParts.join(' · ')}. O aviso orienta a sequência, mas não bloqueia o registro.
                      </span>
                      {activePhase.id === 'recursos' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateCertame(
                              (c) => ({
                                ...c,
                                fases: c.fases.map((f) =>
                                  f.id === 'recursos' ? { ...f, waived: !f.waived } : f
                                ),
                              }),
                              activePhase.waived
                                ? 'Fase 4 reaberta para registro de vistas/recursos.'
                                : 'Registrado que não houve pedidos de vista/recurso.'
                            )
                          }
                          className={`px-3 py-1 rounded-md border font-semibold cursor-pointer transition-colors ${
                            activePhase.waived
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                              : 'border-[#D4A017] bg-white text-[#111D13] hover:bg-[#F5DF95]'
                          }`}
                        >
                          {activePhase.waived
                            ? 'Sem pedidos registrado (Desfazer)'
                            : 'Registrar que não houve pedidos'}
                        </button>
                      )}
                    </div>

                    {/* Card Explicador da Etapa com fallback automático 1:1 do template oficial */}
                    {(() => {
                      const tplExplainer = createConcursoFasesTemplate()[activePhaseIdx]?.explainer;
                      const rawExp = activePhase.explainer;
                      const exp = {
                        objetivo: rawExp?.objetivo?.trim() || tplExplainer?.objetivo || '',
                        responsavel: rawExp?.responsavel?.trim() || tplExplainer?.responsavel || '',
                        cronograma: rawExp?.cronograma?.trim() || tplExplainer?.cronograma || '',
                        comoFunciona: rawExp?.comoFunciona?.trim() || tplExplainer?.comoFunciona || '',
                        documentos: rawExp?.documentos?.trim() || tplExplainer?.documentos || '',
                        alerta: rawExp?.alerta?.trim() || tplExplainer?.alerta || '',
                      };
                      if (!exp.objetivo && !exp.comoFunciona && !exp.alerta) return null;
                      return (
                        <div className="rounded-xl border border-[var(--brand)]/25 bg-[#F2F6F0] dark:bg-[var(--brand-soft)] p-4 space-y-3 text-xs">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--gold-ink)] dark:text-[#DFC67A]">
                                OBJETIVO
                              </div>
                              <div className="mt-1 text-[var(--ink-0)] leading-relaxed">
                                {interpolateCertameText(exp.objetivo, certame)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--gold-ink)] dark:text-[#DFC67A]">
                                RESPONSÁVEIS
                              </div>
                              <div className="mt-1 font-medium text-[var(--ink-0)] leading-relaxed">
                                {interpolateCertameText(exp.responsavel, certame)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--gold-ink)] dark:text-[#DFC67A]">
                                PRAZOS / CRONOGRAMA
                              </div>
                              <div className="mt-1 text-[var(--ink-0)] leading-relaxed">
                                {interpolateCertameText(exp.cronograma, certame)}
                              </div>
                            </div>
                          </div>

                          <div className="border-t border-dashed border-[var(--brand)]/25 pt-3 space-y-1.5">
                            <div className="text-[var(--ink-0)] leading-relaxed">
                              <strong>Como funciona a etapa:</strong>{' '}
                              {interpolateCertameText(exp.comoFunciona, certame)}
                            </div>
                            <div className="text-[var(--ink-0)] leading-relaxed">
                              <strong>Documentos produzidos:</strong>{' '}
                              {interpolateCertameText(exp.documentos, certame)}
                            </div>
                          </div>

                          <div className="border-l-[3px] border-l-[#9A6E00] bg-[var(--gold-soft)] dark:bg-[var(--gold)]/15 rounded-r-md px-3 py-2 text-[11px] text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
                            <strong>Ponto de atenção normativo:</strong>{' '}
                            {interpolateCertameText(exp.alerta, certame)}
                          </div>
                        </div>
                      );
                    })()}

              <div className="space-y-2">
                {activePhase.itens
                  .filter((it) => (papelFilter === 'Todos' ? true : it.papel === papelFilter))
                  .map((it) => (
                    <div
                      key={it.id}
                      className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 space-y-2"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          updateCertame((c) => ({
                            ...c,
                            fases: c.fases.map((f, i) =>
                              i === activePhaseIdx
                                ? {
                                    ...f,
                                    itens: f.itens.map((x) =>
                                      x.id === it.id ? { ...x, concluido: !x.concluido } : x
                                    ),
                                  }
                                : f
                            ),
                          }))
                        }
                        className="w-full text-left flex items-start gap-2.5 cursor-pointer"
                      >
                        {it.concluido || activePhase.waived ? (
                          <CheckSquare className="w-4 h-4 text-[var(--accent-text)] dark:text-[var(--accent-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--ink-2)] shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div
                            className={`text-xs font-semibold ${
                              it.concluido || activePhase.waived
                                ? 'line-through text-[var(--ink-2)]'
                                : 'text-[var(--ink-0)]'
                            }`}
                          >
                            {interpolateCertameText(it.titulo, certame)}
                          </div>
                          <div className="text-[11px] text-[var(--ink-2)] mt-0.5">
                            <span className="font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                              {it.papel}
                            </span>{' '}
                            · {interpolateCertameText(it.detalhe, certame)}
                          </div>
                        </div>
                      </button>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pl-6 text-[11px]">
                        <input
                          type="text"
                          value={it.prazo ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateCertame((c) => ({
                              ...c,
                              fases: c.fases.map((f, i) =>
                                i === activePhaseIdx
                                  ? {
                                      ...f,
                                      itens: f.itens.map((x) =>
                                        x.id === it.id ? { ...x, prazo: val } : x
                                      ),
                                    }
                                  : f
                              ),
                            }));
                          }}
                          placeholder="Prazo / Data conclusão"
                          className="rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1"
                        />
                        <input
                          type="text"
                          value={it.obs ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateCertame((c) => ({
                              ...c,
                              fases: c.fases.map((f, i) =>
                                i === activePhaseIdx
                                  ? {
                                      ...f,
                                      itens: f.itens.map((x) =>
                                        x.id === it.id ? { ...x, obs: val } : x
                                      ),
                                    }
                                  : f
                              ),
                            }));
                          }}
                          placeholder="Observação / protocolo..."
                          className="sm:col-span-2 rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1"
                        />
                      </div>
                    </div>
                  ))}
                  </div>
                </div>
              </div>
              );
            })()}

          {/* 11. ROTINAS CPD & SEI */}
          {activeSection === 'cpdsei' && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 text-xs">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Rotinas do Sistema CPD &amp; Instrução do Processo SEI
                </h3>
                <p className="text-[var(--ink-2)]">
                  Procedimentos operacionais padronizados por etapa · {certame.edital}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)]/55 dark:bg-[var(--brand-soft)] p-3 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  Manual da Seção · Rotinas CPD &amp; SEI
                </div>
                <div className="text-[var(--ink-0)]">
                  <strong>Objetivo:</strong> Sincronizar lançamentos no sistema de concursos (CPD/PASUFF) com a cronologia documental do SEI.{' '}
                  <strong>Como opera:</strong> Siga a sequência de instrução antes do despacho final à DGLD/PROGEPE para evitar devolução por diligência.
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                      <th className="py-2 pr-3 font-semibold">Sistema</th>
                      <th className="py-2 pr-3 font-semibold">Etapa / Ação</th>
                      <th className="py-2 pr-3 font-semibold">Procedimento Operacional</th>
                      <th className="py-2 font-semibold">Responsável</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    <tr>
                      <td className="py-2.5 pr-3 font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                        CPD
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">Inscrições &amp; Deferimento</td>
                      <td className="py-2.5 pr-3 text-[var(--ink-1)]">
                        Conferir pagamentos e isenções no PASUFF e homologar inscritos.
                      </td>
                      <td className="py-2.5">Chefia do Departamento</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                        CPD
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">Lançamento de Notas</td>
                      <td className="py-2.5 pr-3 text-[var(--ink-1)]">
                        Digitar notas da Prova Escrita, Didática e Currículo gerando o Mapa Final.
                      </td>
                      <td className="py-2.5">Secretaria do Certame</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-semibold text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
                        SEI
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">Abertura e Estrutura</td>
                      <td className="py-2.5 pr-3 text-[var(--ink-1)]">
                        Autuar processo SEI {certame.processoSei} anexando Edital e portarias.
                      </td>
                      <td className="py-2.5">Chefia do Departamento</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-semibold text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
                        SEI
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">Cronologia e Despacho</td>
                      <td className="py-2.5 pr-3 text-[var(--ink-1)]">
                        Anexar atas, portarias e mapas em ordem estrita e despachar para a DGLD.
                      </td>
                      <td className="py-2.5">Chefia do Departamento</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 12. MATRIZ DE DOCUMENTOS */}
          {activeSection === 'documentos' && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 text-xs">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Matriz de Controle e Rastreabilidade Documental
                </h3>
                <p className="text-[var(--ink-2)]">
                  Acompanhamento do ciclo de vida de cada documento institucional · SEI{' '}
                  {certame.processoSei}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)]/55 dark:bg-[var(--brand-soft)] p-3 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  Manual da Seção · Matriz de Documentos (27 peças)
                </div>
                <div className="text-[var(--ink-0)]">
                  <strong>Objetivo:</strong> Rastrear os 27 formulários e atas oficiais desde a emissão até o arquivamento físico e digital.{' '}
                  <strong>Como opera:</strong> Marque cada coluna (Impresso, Assinado, Digitalizado, SEI, Drive e Caixa-Arquivo) conforme a evolução do certame.
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                      <th className="py-2 pr-3 font-semibold">Documento / Formulário</th>
                      {DOC_STAGES.map((st) => (
                        <th key={st.key} className="py-2 px-2 text-center font-semibold">
                          {st.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {CONCURSO_DOCS_MATRIX_ROWS.map((docLabel, idx) => (
                      <tr key={docLabel} className="hover:bg-[var(--paper-0)]">
                        <td className="py-2.5 pr-3 font-medium text-[var(--ink-0)]">{docLabel}</td>
                        {DOC_STAGES.map((st) => {
                          const key = `${certame.id}::${idx}::${st.key}`;
                          return (
                            <td key={st.key} className="py-2.5 px-2 text-center">
                              <input
                                type="checkbox"
                                aria-label={`${docLabel} - ${st.label}`}
                                checked={Boolean(docMatrixChecks[key])}
                                onChange={(e) => toggleDocMatrixCheck(key, e.target.checked)}
                                className="cursor-pointer"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 13. CALCULADORA, CANDIDATOS & BAREMA */}
          {activeSection === 'candidatos' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
                <div>
                  <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Mapa de Candidatos e Calculadora Média Final
                  </h3>
                  <p className="text-xs text-[var(--ink-2)]">
                    Média ponderada — Escrita ({certame.pesoPe}) · Didática ({certame.pesoDi}) ·
                    Títulos ({certame.pesoTi})
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)]/55 dark:bg-[var(--brand-soft)] p-3 text-xs space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                    Manual da Seção · Candidatos, Média Ponderada &amp; Barema
                  </div>
                  <div className="text-[var(--ink-0)]">
                    <strong>Objetivo:</strong> Calcular automaticamente a média ponderada e validar a pontuação dos grupos G1–G4 da Prova de Títulos.{' '}
                    <strong>Como opera:</strong> Insira os candidatos e suas notas (0 a 10); a tabela ordena a classificação e destaca habilitação (&ge; 7,0).
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <input
                      type="text"
                      value={novoCandNome}
                      onChange={(e) => setNovoCandNome(e.target.value)}
                      placeholder="Nome do(a) candidato(a)..."
                      className="flex-1 min-w-[200px] rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                    <input
                      type="text"
                      value={novoCandInsc}
                      onChange={(e) => setNovoCandInsc(e.target.value)}
                      placeholder="Inscrição (ex.: 86-004)"
                      className="w-40 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!novoCandNome.trim()) return;
                        const candId = `CAND-${Date.now()}`;
                        updateCertame(
                          (c) => ({
                            ...c,
                            candidatos: [
                              ...c.candidatos,
                              {
                                id: candId,
                                nome: novoCandNome.trim(),
                                inscricao: novoCandInsc.trim() || `INSC-${c.candidatos.length + 1}`,
                                situacao: 'Inscrito',
                              },
                            ],
                            barema: [
                              ...c.barema,
                              { candidatoId: candId, g1: 0, g2: 0, g3: 0, g4: 0 },
                            ],
                          }),
                          'Candidato adicionado.'
                        );
                        setNovoCandNome('');
                        setNovoCandInsc('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[var(--brand)] text-white font-semibold cursor-pointer"
                    >
                      + Adicionar Candidato
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchCandOpen((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        batchCandOpen
                          ? 'bg-[var(--brand-soft)] border-[var(--brand)] text-[var(--accent-text)] dark:bg-[var(--brand-soft)] dark:text-[var(--accent-text)]'
                          : 'border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)]'
                      }`}
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      <span>Adicionar candidato em lista</span>
                    </button>
                  </div>

                  {batchCandOpen && (
                    <div className="rounded-xl border border-[var(--brand)]/40 bg-[var(--paper-0)] p-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[var(--ink-0)]">
                            Importar Listagem de Candidatos em Lote
                          </div>
                          <div className="text-[11px] text-[var(--ink-2)]">
                            Cole 1 candidato por linha: apenas o nome, ou &ldquo;Inscrição ; Nome&rdquo;, &ldquo;Nome ; Inscrição&rdquo; ou colunas copiadas da planilha/PASUFF (TAB).
                          </div>
                        </div>
                        <span className="font-mono-code text-[11px] font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                          {batchCandParsed.length} identificado(s)
                        </span>
                      </div>
                      <textarea
                        rows={5}
                        aria-label="Listagem de candidatos em lote"
                        value={batchCandText}
                        onChange={(e) => setBatchCandText(e.target.value)}
                        placeholder={
                          '86-004 ; Ana Paula Souza\n86-005 ; Carlos Henrique Lima\nMariana Costa Ferreira'
                        }
                        className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] p-2.5 font-mono-code text-xs"
                      />
                      {batchCandParsed.length > 0 && (
                        <div className="max-h-28 overflow-y-auto rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 space-y-1 text-[11px]">
                          {batchCandParsed.slice(0, 8).map((item, i) => (
                            <div key={`${item.inscricao}-${i}`} className="flex items-center gap-2">
                              <span className="font-mono-code font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                                {item.inscricao}
                              </span>
                              <span className="text-[var(--ink-0)] truncate">{item.nome}</span>
                            </div>
                          ))}
                          {batchCandParsed.length > 8 && (
                            <div className="text-[var(--ink-2)]">
                              + {batchCandParsed.length - 8} candidato(s) adicional(is)...
                            </div>
                          )}
                        </div>
                      )}
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setBatchCandOpen(false);
                            setBatchCandText('');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] font-semibold cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={batchCandParsed.length === 0}
                          onClick={() => {
                            if (batchCandParsed.length === 0) return;
                            const baseTs = Date.now();
                            updateCertame(
                              (c) => {
                                const novosCands: ConcursoCandidato[] = batchCandParsed.map(
                                  (item, idx) => ({
                                    id: `CAND-${baseTs}-${idx}`,
                                    nome: item.nome,
                                    inscricao: item.inscricao,
                                    situacao: 'Inscrito',
                                  })
                                );
                                const novosBarema = novosCands.map((nc) => ({
                                  candidatoId: nc.id,
                                  g1: 0,
                                  g2: 0,
                                  g3: 0,
                                  g4: 0,
                                }));
                                return {
                                  ...c,
                                  candidatos: [...c.candidatos, ...novosCands],
                                  barema: [...c.barema, ...novosBarema],
                                };
                              },
                              `${batchCandParsed.length} candidato(s) adicionado(s) em lista.`
                            );
                            setBatchCandText('');
                            setBatchCandOpen(false);
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-[var(--brand)] text-white font-semibold hover:bg-[var(--brand-2)] disabled:opacity-50 cursor-pointer"
                        >
                          Importar Lista ({batchCandParsed.length})
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                        <th className="py-2 pr-3 font-semibold">Class.</th>
                        <th className="py-2 pr-3 font-semibold">Candidato(a) &amp; Inscrição</th>
                        <th className="py-2 pr-3 font-semibold">Situação</th>
                        <th className="py-2 pr-3 font-semibold">PE ({certame.pesoPe})</th>
                        <th className="py-2 pr-3 font-semibold">DI ({certame.pesoDi})</th>
                        <th className="py-2 pr-3 font-semibold">TI ({certame.pesoTi})</th>
                        <th className="py-2 pr-3 font-semibold">Média</th>
                        <th className="py-2 pr-3 font-semibold">Habilitação (&ge;7,0)</th>
                        <th className="py-2 text-right font-semibold">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hairline)]">
                      {classificacao.map(({ cand, media, habilitado }, idx) => (
                        <tr key={cand.id} className="hover:bg-[var(--paper-0)]">
                          <td className="py-2 pr-3 font-semibold">{idx + 1}º</td>
                          <td className="py-2 pr-3">
                            <div className="font-semibold text-[var(--ink-0)]">{cand.nome}</div>
                            <div className="mt-1 flex items-center gap-1.5">
                              <span className="text-[10px] font-semibold text-[var(--ink-2)]">
                                Inscr.:
                              </span>
                              <input
                                type="text"
                                aria-label={`Número de inscrição de ${cand.nome}`}
                                value={cand.inscricao}
                                onChange={(e) => {
                                  const nextInsc = e.target.value;
                                  updateCertame((c) => ({
                                    ...c,
                                    candidatos: c.candidatos.map((x) =>
                                      x.id === cand.id ? { ...x, inscricao: nextInsc } : x
                                    ),
                                  }));
                                }}
                                placeholder="Nº inscrição"
                                className="w-32 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-0.5 text-[11px] font-mono-code text-[var(--ink-0)]"
                              />
                            </div>
                          </td>
                          <td className="py-2 pr-3">
                            <select
                              aria-label={`Situação de ${cand.nome}`}
                              value={cand.situacao}
                              onChange={(e) => {
                                const sit = e.target.value as ConcursoCandidato['situacao'];
                                updateCertame((c) => ({
                                  ...c,
                                  candidatos: c.candidatos.map((x) =>
                                    x.id === cand.id ? { ...x, situacao: sit } : x
                                  ),
                                }));
                              }}
                              className="rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                            >
                              <option value="Inscrito">Inscrito</option>
                              <option value="Presente">Presente</option>
                              <option value="Ausente">Ausente</option>
                              <option value="Habilitado">Habilitado</option>
                              <option value="Não habilitado">Não habilitado</option>
                            </select>
                          </td>
                          {(['nPe', 'nDi', 'nTi'] as const).map((field) => (
                            <td key={field} className="py-2 pr-3">
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                max={10}
                                aria-label={`${field} de ${cand.nome}`}
                                value={cand[field] ?? ''}
                                onChange={(e) => {
                                  const val =
                                    e.target.value === '' ? undefined : Number(e.target.value);
                                  updateCertame((c) => ({
                                    ...c,
                                    candidatos: c.candidatos.map((x: ConcursoCandidato) =>
                                      x.id === cand.id ? { ...x, [field]: val } : x
                                    ),
                                  }));
                                }}
                                className="w-16 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1"
                              />
                            </td>
                          ))}
                          <td className="py-2 pr-3 font-semibold">
                            {media !== null ? media.toFixed(2) : '—'}
                          </td>
                          <td className="py-2 pr-3">
                            <span
                              className={`font-semibold ${
                                media === null
                                  ? 'text-[var(--ink-2)]'
                                  : habilitado
                                  ? 'text-[var(--accent-text)] dark:text-[var(--accent-text)]'
                                  : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                              }`}
                            >
                              {media === null
                                ? 'Aguardando'
                                : habilitado
                                ? 'Habilitado'
                                : 'Não habilitado'}
                            </span>
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                updateCertame((c) => ({
                                  ...c,
                                  candidatos: c.candidatos.filter((x) => x.id !== cand.id),
                                  barema: c.barema.filter((b) => b.candidatoId !== cand.id),
                                }))
                              }
                              aria-label={`Remover ${cand.nome}`}
                              className="p-1 text-[#B91C1C] cursor-pointer"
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

              {/* Validação Cruzada do Barema */}
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Award className="w-4 h-4 text-[#D4A017]" />
                  <span>
                    Validação Cruzada do Barema · G1 Formação ({certame.pesoTiG1 ?? 4}) · G2
                    Produção ({certame.pesoTiG2 ?? 3}) · G3 Docência ({certame.pesoTiG3 ?? 2}) · G4
                    Outros ({certame.pesoTiG4 ?? 1})
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                        <th className="py-2 pr-3 font-semibold">Candidato(a)</th>
                        <th className="py-2 pr-3 font-semibold">G1 (máx 4)</th>
                        <th className="py-2 pr-3 font-semibold">G2 (máx 3)</th>
                        <th className="py-2 pr-3 font-semibold">G3 (máx 2)</th>
                        <th className="py-2 pr-3 font-semibold">G4 (máx 1)</th>
                        <th className="py-2 pr-3 font-semibold">Total Barema</th>
                        <th className="py-2 font-semibold">Validação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hairline)]">
                      {certame.barema.map((row) => {
                        const cand = certame.candidatos.find((c) => c.id === row.candidatoId);
                        const val = validarBaremaCandidato(row);
                        return (
                          <tr key={row.candidatoId}>
                            <td className="py-2 pr-3 font-semibold">
                              {cand?.nome || row.candidatoId}
                            </td>
                            {(['g1', 'g2', 'g3', 'g4'] as const).map((g) => (
                              <td key={g} className="py-2 pr-3">
                                <input
                                  type="number"
                                  step="0.1"
                                  min={0}
                                  max={g === 'g1' ? 4 : g === 'g2' ? 3 : g === 'g3' ? 2 : 1}
                                  value={row[g]}
                                  onChange={(e) => {
                                    const num = Number(e.target.value) || 0;
                                    updateCertame((c) => ({
                                      ...c,
                                      barema: c.barema.map((b) =>
                                        b.candidatoId === row.candidatoId ? { ...b, [g]: num } : b
                                      ),
                                    }));
                                  }}
                                  className="w-16 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1"
                                />
                              </td>
                            ))}
                            <td className="py-2 pr-3 font-semibold">{val.total.toFixed(2)}</td>
                            <td className="py-2 text-[11px]">
                              {val.erros.length === 0 ? (
                                <span className="text-[var(--accent-text)] dark:text-[var(--accent-text)] font-semibold">
                                  Conforme
                                </span>
                              ) : (
                                <span className="text-[#B91C1C] font-semibold">{val.erros[0]}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 14. FICHA DE OCORRÊNCIAS */}
          {activeSection === 'ocorrencias' && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4 text-xs">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Ficha e Registro de Ocorrências
                </h3>
                <p className="text-[var(--ink-2)]">
                  Registro cronológico de incidentes e providências adotadas
                </p>
              </div>
              <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)]/55 dark:bg-[var(--brand-soft)] p-3 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  Manual da Seção · Ocorrências
                </div>
                <div className="text-[var(--ink-0)]">
                  <strong>Objetivo:</strong> Formalizar intercorrências presenciais ou atestar a inexistência de incidentes em ata oficial.{' '}
                  <strong>Como opera:</strong> Marque a declaração negativa caso o certame transcorra sem incidentes, ou registre cada ocorrência por etapa com horário.
                </div>
              </div>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer rounded-lg border border-[var(--gold)]/40 bg-[var(--gold-soft)] px-3 py-2">
                <input
                  type="checkbox"
                  checked={certame.noOccurrences}
                  onChange={(e) =>
                    updateCertame((c) => ({ ...c, noOccurrences: e.target.checked }))
                  }
                />
                <span>
                  Declarar expressamente: &ldquo;Não houve qualquer ocorrência registrada neste
                  certame&rdquo;.
                </span>
              </label>

              {!certame.noOccurrences && (
                <div className="space-y-2 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      aria-label="Etapa da ocorrência"
                      value={novaOcorrenciaFase}
                      onChange={(e) => setNovaOcorrenciaFase(e.target.value)}
                      className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5"
                    >
                      <option value="Prova Escrita">Prova Escrita</option>
                      <option value="Prova Didática">Prova Didática</option>
                      <option value="Prova de Títulos">Prova de Títulos</option>
                      <option value="Geral / Outra">Geral / Outra</option>
                    </select>
                    <input
                      type="text"
                      value={novaOcorrenciaResp}
                      onChange={(e) => setNovaOcorrenciaResp(e.target.value)}
                      placeholder="Responsável pelo registro"
                      className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={novaOcorrenciaDesc}
                      onChange={(e) => setNovaOcorrenciaDesc(e.target.value)}
                      placeholder="Descrever ocorrência registrada em ata..."
                      className="flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!novaOcorrenciaDesc.trim()) return;
                        updateCertame(
                          (c) => ({
                            ...c,
                            ocorrencias: [
                              {
                                id: `OC-${Date.now()}`,
                                fase: novaOcorrenciaFase,
                                dataHora: new Date().toLocaleString('pt-BR'),
                                descricao: novaOcorrenciaDesc.trim(),
                                responsavel: novaOcorrenciaResp.trim() || 'Secretaria / Banca SSN',
                              },
                              ...c.ocorrencias,
                            ],
                          }),
                          'Ocorrência registrada.'
                        );
                        setNovaOcorrenciaDesc('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[var(--brand)] text-white font-semibold cursor-pointer"
                    >
                      Registrar Ocorrência na Ata
                    </button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-[var(--hairline)]">
                {certame.ocorrencias.map((oc) => (
                  <div key={oc.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[var(--ink-0)]">
                        {oc.fase} · {oc.responsavel}
                      </div>
                      <div className="text-[var(--ink-1)]">{oc.descricao}</div>
                    </div>
                    <div className="text-[11px] text-[var(--ink-2)] whitespace-nowrap font-mono-code">
                      {oc.dataHora}
                    </div>
                  </div>
                ))}
                {certame.ocorrencias.length === 0 && (
                  <div className="py-4 text-center text-[var(--ink-2)] flex items-center justify-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Nenhuma ocorrência registrada até o momento.</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 15. CHECKLISTS UNIFICADOS */}
          {activeSection === 'consolidados' && (
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Visão Global de Checklists Consolidados
                  </h3>
                  <p className="text-xs text-[var(--ink-2)]">
                    Todas as etapas do certame em uma única leitura ({statsCertame.concluidos}/
                    {statsCertame.totalItens} concluídos)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--brand)] text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Dossiê Consolidado</span>
                </button>
              </div>

              <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)]/55 dark:bg-[var(--brand-soft)] p-3 text-xs space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  Manual da Seção · Checklists Consolidados
                </div>
                <div className="text-[var(--ink-0)]">
                  <strong>Objetivo:</strong> Auditar de ponta a ponta os 55 itens das 8 fases em uma única tela de conferência.{' '}
                  <strong>Como opera:</strong> Marque ou desmarque tarefas diretamente e gere o dossiê consolidado A4 ao concluir o certame.
                </div>
              </div>

              <div className="space-y-4">
                {certame.fases.map((f, fIdx) => {
                  const done = f.itens.filter((i) => i.concluido || f.waived).length;
                  const visibleItems = f.itens.filter((it) =>
                    papelFilter === 'Todos' ? true : it.papel === papelFilter
                  );
                  return (
                    <div
                      key={f.id}
                      className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-xs text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                          {f.titulo}
                        </div>
                        <div className="text-[11px] font-mono-code font-semibold tabular-nums">
                          {done}/{f.itens.length}
                        </div>
                      </div>
                      <div className="space-y-1">
                        {visibleItems.map((it) => (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() =>
                              updateCertame((c) => ({
                                ...c,
                                fases: c.fases.map((phase, i) =>
                                  i === fIdx
                                    ? {
                                        ...phase,
                                        itens: phase.itens.map((x) =>
                                          x.id === it.id ? { ...x, concluido: !x.concluido } : x
                                        ),
                                      }
                                    : phase
                                ),
                              }))
                            }
                            className="w-full text-left flex items-center gap-2 py-1 text-xs cursor-pointer"
                          >
                            {it.concluido || f.waived ? (
                              <CheckSquare className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-[var(--ink-2)] shrink-0" />
                            )}
                            <span
                              className={
                                it.concluido || f.waived
                                  ? 'line-through text-[var(--ink-2)]'
                                  : 'text-[var(--ink-0)]'
                              }
                            >
                              {interpolateCertameText(it.titulo, certame)}
                            </span>
                            <span className="ml-auto text-[10px] text-[var(--ink-2)]">
                              {it.papel}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* A4 Print Preview Modal */}
      {printPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden my-4">
            <div className="px-5 py-3.5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2 bg-[var(--paper-0)]">
              <div>
                <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Pré-visualização A4 · Dossiê {certame.edital}
                </h4>
                <p className="text-[11px] text-[var(--ink-2)]">
                  Consolidação completa: parâmetros, classificação ponderada, barema e fases do certame
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] text-xs font-semibold cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    executeElementPrint(
                      'ssn-concursos-a4-sheet',
                      `Dossiê ${certame.edital} · SSN/UFF`,
                      'portrait'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[var(--brand)] text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir documento</span>
                </button>
              </div>
            </div>

            <div className="p-5 bg-[var(--paper-2)] overflow-auto max-h-[75vh]">
              <div
                id="ssn-concursos-a4-sheet"
                className="ssn-pp bg-white p-6 rounded shadow-sm mx-auto max-w-[820px]"
              >
                <div className="ssn-pp-h">
                  <div>
                    <div className="ssn-pp-t">
                      Dossiê de Concurso &amp; Seleção · {certame.edital}
                    </div>
                    <div className="ssn-pp-s">
                      {certame.unidade || 'SSN/ESS/UFF'} · Processo SEI {certame.processoSei}
                    </div>
                  </div>
                  <div className="ssn-pp-m">
                    <div>
                      <strong>Modalidade:</strong>{' '}
                      {certame.modalidade === 'substituto'
                        ? 'Professor Substituto'
                        : 'Professor Efetivo'}{' '}
                      · <strong>Vagas:</strong> {certame.vagas}
                    </div>
                    <div>
                      <strong>Pesos:</strong> PE {certame.pesoPe} · DI {certame.pesoDi} · TI{' '}
                      {certame.pesoTi} · <strong>Progresso:</strong> {statsCertame.pct}% (
                      {statsCertame.concluidos}/{statsCertame.totalItens})
                    </div>
                  </div>
                </div>

                <div className="ssn-pp-sec-title">1. Área, Período &amp; Classificação Ponderada</div>
                <div className="text-[11px] mb-2">
                  <strong>Área do Certame:</strong> {certame.area} ·{' '}
                  <strong>Período:</strong> {certame.datasPeriodo || 'A definir'}
                </div>
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: '48px' }}>Class.</th>
                      <th>Candidato(a)</th>
                      <th>Inscrição</th>
                      <th className="num">PE</th>
                      <th className="num">DI</th>
                      <th className="num">TI</th>
                      <th className="num">Média</th>
                      <th>Habilitação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classificacao.map(({ cand, media, habilitado }, idx) => (
                      <tr key={cand.id}>
                        <td>{idx + 1}º</td>
                        <td className="font-semibold">{cand.nome}</td>
                        <td>{cand.inscricao}</td>
                        <td className="num">{cand.nPe ?? '—'}</td>
                        <td className="num">{cand.nDi ?? '—'}</td>
                        <td className="num">{cand.nTi ?? '—'}</td>
                        <td className="num font-semibold">
                          {media !== null ? media.toFixed(2) : '—'}
                        </td>
                        <td>
                          {media === null
                            ? 'Aguardando'
                            : habilitado
                            ? 'Habilitado'
                            : 'Não habilitado'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="ssn-pp-sec-title">2. Fases &amp; Checklist do Certame</div>
                <table>
                  <thead>
                    <tr>
                      <th>Fase</th>
                      <th className="num">Concluídos</th>
                      <th>Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {certame.fases.map((f) => {
                      const done = f.itens.filter((i) => i.concluido || f.waived).length;
                      return (
                        <tr key={f.id}>
                          <td className="font-semibold">{f.titulo}</td>
                          <td className="num">
                            {done} / {f.itens.length}
                          </td>
                          <td>
                            {f.waived
                              ? 'Dispensada em ata'
                              : done === f.itens.length
                              ? 'Concluída'
                              : 'Em acompanhamento'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="ssn-pp-f">
                  <div>SSN · Controle Operacional de Concursos e Seleções</div>
                  <div>{certame.ocorrencias.length} ocorrência(s) registrada(s)</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
