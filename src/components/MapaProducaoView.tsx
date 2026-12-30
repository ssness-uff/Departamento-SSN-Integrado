import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  FlaskConical,
  GitMerge,
  Globe,
  History,
  Layers,
  ListChecks,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  Share2,
  UploadCloud,
  Users,
} from 'lucide-react';
import { RoleCapabilities, RouteMode, UnifiedOperationsState } from '../domain/types';
import { computeMapaMetricas, detectMapaAlertas } from '../domain/integration';
import { chaveNormalizada } from '../domain/normalization';
import { canonicalizarNomeCadastro, detectarDuplicidadesDocentes } from '../domain/unification';
import { MapaAbasEditaveis, MapaDisciplinasTable } from './mapa/MapaProducaoTables';
import { MapaMonitoramentoTabs } from './mapa/MapaMonitoramentoTabs';
import { MapaRelatorioId, MapaRelatorios6Section } from './mapa/MapaRelatorios6Section';
import {
  BaseDocentesMapaModal,
  buildImportedMapaRows,
  ColarLinhasMapaModal,
  MapaPrintPreviewModal,
} from './mapa/MapaModals';
import { UnificacaoNomesModal } from './shared/UnificacaoNomesModal';
import { useUrlTab } from '../hooks/useUrlTab';

interface MapaProducaoViewProps {
  state: UnifiedOperationsState;
  docenteFilter: string;
  roleCapabilities?: RoleCapabilities;
  hasGoogleToken?: boolean;
  isSyncingSheets?: boolean;
  lastSyncAt?: string | null;
  onGoogleSignIn?: () => void;
  onSyncMapaReal?: () => void;
  onRequestPushMapa?: () => void;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onSwitchRouteMode: (mode: RouteMode) => void;
  onCopyFormLink: () => void;
  onNotify: (msg: string) => void;
}

export type MapaSectionId =
  | 'disciplinas'
  | 'optativas'
  | 'orientacao'
  | 'pesquisa'
  | 'extensao'
  | 'licencas'
  | 'sugestoes'
  | 'pendencias'
  | 'entregas'
  | 'alertas'
  | 'relatorios'
  | 'historico';

const MAPA_SECTIONS: readonly MapaSectionId[] = [
  'disciplinas',
  'optativas',
  'orientacao',
  'pesquisa',
  'extensao',
  'licencas',
  'sugestoes',
  'pendencias',
  'entregas',
  'alertas',
  'relatorios',
  'historico',
];

export const MapaProducaoView: React.FC<MapaProducaoViewProps> = ({
  state,
  docenteFilter,
  roleCapabilities,
  hasGoogleToken,
  isSyncingSheets,
  lastSyncAt,
  onGoogleSignIn,
  onSyncMapaReal,
  onRequestPushMapa,
  onCommitState,
  onSwitchRouteMode,
  onCopyFormLink,
  onNotify,
}) => {
  const canEditBaseDocentes = roleCapabilities?.canEditBaseDocentes ?? true;
  const [activeSection, setActiveSection] = useUrlTab<MapaSectionId>(MAPA_SECTIONS, 'disciplinas');
  const [searchQuery, setSearchQuery] = useState('');
  const [compareSemestre, setCompareSemestre] = useState(
    state.semestreAtivo === '2026.2' ? '2027.1' : '2026.2'
  );
  const [newSemOpen, setNewSemOpen] = useState(false);
  const [newSemInput, setNewSemInput] = useState('2027.2');

  const [colarModalOpen, setColarModalOpen] = useState(false);
  const [baseDocModalOpen, setBaseDocModalOpen] = useState(false);
  const [unifNomesOpen, setUnifNomesOpen] = useState(false);
  const [printState, setPrintState] = useState<{
    open: boolean;
    mode: 'aba-atual' | 'docente' | 'mapa' | 'manual' | 'relatorio' | 'todos-relatorios';
    reportId: MapaRelatorioId;
    orientacaoFilter?: 'todos' | 'com_vagas' | 'sem_vagas';
    dossieFilter?: 'todos' | 'pesquisa' | 'extensao';
  }>({
    open: false,
    mode: 'aba-atual',
    reportId: 'alocacao',
    orientacaoFilter: 'todos',
    dossieFilter: 'todos',
  });

  const sem = state.semestreAtivo;
  const effectiveDocFilter = docenteFilter;

  const availableSemestres = useMemo(() => {
    const set = new Set<string>(['2026.2', '2027.1', sem]);
    Object.keys(state.semestreStatus || {}).forEach((s) => set.add(s));
    state.respostasFormulario.forEach((r) => set.add(r.semestre));
    state.alocacoesGrade.forEach((a) => set.add(a.semestre));
    return Array.from(set).sort();
  }, [state.semestreStatus, state.respostasFormulario, state.alocacoesGrade, sem]);

  const metricas = useMemo(() => computeMapaMetricas(state, sem), [state, sem]);
  const alertas = useMemo(() => detectMapaAlertas(state, sem), [state, sem]);
  const duplicidadesDocentes = useMemo(() => detectarDuplicidadesDocentes(state), [state]);

  const handleCreateSemestre = () => {
    const clean = newSemInput.trim();
    if (!/^\d{4}\.[12]$/.test(clean)) {
      onNotify('Informe o semestre no padrão AAAA.1 ou AAAA.2 (ex.: 2027.2).');
      return;
    }
    onCommitState(
      (prev) => ({
        ...prev,
        semestreAtivo: clean,
        semestreStatus: {
          ...(prev.semestreStatus || {}),
          [clean]: 'rascunho',
        },
      }),
      `Semestre ${clean} criado em rascunho e selecionado no Mapa.`
    );
    setNewSemOpen(false);
  };

  const handleLinhaParaTodos = () => {
    const aliases = state.docenteAliasMap;
    const alreadyIds = new Set(
      state.respostasFormulario
        .filter((r) => r.semestre === sem)
        .map((r) => chaveNormalizada(canonicalizarNomeCadastro(r.docenteNome, aliases)))
    );
    const missingEfetivos = state.docentes.filter(
      (d) =>
        d.ativo &&
        d.vinculo === 'efetivo' &&
        !alreadyIds.has(chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)))
    );
    if (missingEfetivos.length === 0) {
      onNotify(`Todos os docentes efetivos ativos já possuem linha em ${sem}.`);
      return;
    }
    onCommitState(
      (prev) => ({
        ...prev,
        respostasFormulario: [
          ...prev.respostasFormulario,
          ...missingEfetivos.map((d, i) => ({
            id: `RESP-ALL-${Date.now()}-${i}`,
            semestre: sem,
            docenteId: d.id,
            docenteNome: d.nome,
            isSubstituto: false,
            disciplinasSelecionadas: [
              {
                codigo: 'SSN00291',
                nome: 'A DEFINIR / PREENCHIMENTO DIRETO',
                turno: 'Tarde' as const,
                diaPreferido: 'Seg' as const,
                horarioPreferido: '14:00–18:00',
              },
            ],
            interesseOptativa: false,
            observacoes: 'Linha criada via ação em lote',
            enviadoEm: new Date().toISOString(),
            origem: 'simulador-interno' as const,
          })),
        ],
      }),
      `${missingEfetivos.length} linha(s) criada(s) para docentes efetivos sem registro em ${sem}.`
    );
  };

  const handleTrazerOutroSemestre = () => {
    const aliases = state.docenteAliasMap;
    const sourceSem = availableSemestres.find((s) => s !== sem) || '2026.2';
    const sourceResps = state.respostasFormulario.filter((r) => r.semestre === sourceSem);
    if (sourceResps.length === 0) {
      onNotify(`Nenhum registro encontrado em ${sourceSem} para copiar.`);
      return;
    }
    const inactiveKeys = new Set(
      state.docentes
        .filter((d) => !d.ativo)
        .map((d) => chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)))
    );
    const existingKeys = new Set(
      state.respostasFormulario
        .filter((r) => r.semestre === sem)
        .map((r) => chaveNormalizada(canonicalizarNomeCadastro(r.docenteNome, aliases)))
    );
    const toImport = sourceResps.filter((r) => {
      const k = chaveNormalizada(canonicalizarNomeCadastro(r.docenteNome, aliases));
      return k && !existingKeys.has(k) && !inactiveKeys.has(k);
    });
    if (toImport.length === 0) {
      onNotify(`Todos os docentes ativos de ${sourceSem} já constam em ${sem}.`);
      return;
    }
    onCommitState(
      (prev) => ({
        ...prev,
        respostasFormulario: [
          ...prev.respostasFormulario,
          ...toImport.map((r, i) => ({
            ...r,
            docenteNome: canonicalizarNomeCadastro(r.docenteNome, aliases) || r.docenteNome,
            id: `RESP-CPY-${Date.now()}-${i}`,
            semestre: sem,
            enviadoEm: new Date().toISOString(),
          })),
        ],
      }),
      `${toImport.length} registro(s) trazido(s) de ${sourceSem} para ${sem}.`
    );
  };

  const navGroups: Array<{
    group: string;
    items: Array<{
      id: MapaSectionId;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      badgeTone?: 'gold' | 'green' | 'danger' | 'neutral';
    }>;
  }> = [
    {
      group: 'PRODUÇÃO & DESENVOLVIMENTO',
      items: [
        { id: 'disciplinas', label: 'Disciplinas da Graduação', icon: BookOpen },
        { id: 'optativas', label: 'Optativas', icon: ListChecks },
        { id: 'orientacao', label: 'Orientação', icon: Users },
        { id: 'pesquisa', label: 'Pesquisa', icon: FlaskConical },
        { id: 'extensao', label: 'Extensão', icon: Globe },
        { id: 'licencas', label: 'Programação de Licenças', icon: Calendar },
      ],
    },
    {
      group: 'FEEDBACK',
      items: [{ id: 'sugestoes', label: 'Sugestões', icon: MessageSquare }],
    },
    {
      group: 'MONITORAMENTO',
      items: [
        {
          id: 'pendencias',
          label: 'Pendências',
          icon: Clock,
          badge: metricas.pendentesLista.length,
          badgeTone: metricas.pendentesLista.length > 0 ? 'gold' : 'green',
        },
        {
          id: 'entregas',
          label: 'Entregas',
          icon: CheckCircle2,
          badge: metricas.entregasTotais,
          badgeTone: 'green',
        },
        {
          id: 'alertas',
          label: 'Alertas',
          icon: AlertTriangle,
          badge: alertas.length,
          badgeTone: alertas.length > 0 ? 'danger' : 'neutral',
        },
        {
          id: 'relatorios',
          label: 'Relatórios & Análises',
          icon: BarChart3,
        },
        { id: 'historico', label: 'Histórico', icon: History },
      ],
    },
  ];

  const colarTarget: 'disciplinas' | 'optativas' | 'pesquisa' | 'extensao' =
    activeSection === 'optativas' ||
    activeSection === 'pesquisa' ||
    activeSection === 'extensao'
      ? activeSection
      : 'disciplinas';

  return (
    <div className="space-y-4">
      {/* Top Botanical Banner & Live Adesão Bar matching screenshot 4 */}
      <div className="rounded-xl overflow-hidden border border-[var(--hairline)] bg-[var(--paper-1)]">
        <div className="bg-[var(--brand-2)] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-semibold tracking-wider text-[#A9C78B] uppercase">
              UFF · Escola de Serviço Social · SSN
            </div>
            <h2 className="font-serif-editorial text-lg font-semibold leading-tight">
              Mapa de Produção Docente
            </h2>
            <div className="text-[11px] text-[#DCE9DC]">
              Departamento de Serviço Social de Niterói · Planejamento {sem}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNewSemOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo semestre</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setPrintState({
                  open: true,
                  mode: activeSection === 'relatorios' ? 'todos-relatorios' : 'aba-atual',
                  reportId: 'alocacao',
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--gold-soft)] hover:bg-[#EFE0A8] text-[#111D13] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Aba</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintState({ open: true, mode: 'manual', reportId: 'alocacao' })}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Manual (PDF)</span>
            </button>
            {canEditBaseDocentes && (
              <button
                type="button"
                onClick={() => setBaseDocModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Base de Docentes</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setUnifNomesOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <GitMerge className="w-3.5 h-3.5" />
              <span>
                Unificar Nomes{duplicidadesDocentes.length > 0 ? ` (${duplicidadesDocentes.length})` : ''}
              </span>
            </button>
            {!hasGoogleToken && onGoogleSignIn ? (
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>Conectar &amp; Ler Planilha Real</span>
              </button>
            ) : (
              onSyncMapaReal && (
                <button
                  type="button"
                  onClick={onSyncMapaReal}
                  disabled={isSyncingSheets}
                  title="Ler e importar todas as abas da planilha real do Mapa (Google Sheets)"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                  <span>{isSyncingSheets ? 'Lendo Planilha...' : 'Receber do Sheets'}</span>
                </button>
              )
            )}
            {hasGoogleToken && onRequestPushMapa && (
              <button
                type="button"
                onClick={onRequestPushMapa}
                title="Gravar validações manuais na aba Validações do Google Sheets"
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Salvar no Sheets</span>
              </button>
            )}
            <a
              href="?mode=form&perfil=respondente"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--gold)] hover:opacity-90 text-[#111D13] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Abrir Formulário</span>
            </a>
            <button
              type="button"
              onClick={onCopyFormLink}
              aria-label="Copiar link do formulário"
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Novo Semestre Inline Pop-bar */}
        {newSemOpen && (
          <div className="px-5 py-2.5 bg-[var(--gold-soft)] border-b border-[var(--gold)]/50 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#111D13] dark:text-[#F7ECC8]">
              Criar novo semestre no Mapa:
            </span>
            <input
              aria-label="Código do novo semestre"
              value={newSemInput}
              onChange={(e) => setNewSemInput(e.target.value)}
              placeholder="2027.2"
              className="w-24 rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1 text-xs font-mono-code"
            />
            <button
              type="button"
              onClick={handleCreateSemestre}
              className="rounded bg-[var(--brand)] text-white px-3 py-1 font-semibold cursor-pointer"
            >
              Criar e selecionar
            </button>
            <button
              type="button"
              onClick={() => setNewSemOpen(false)}
              className="underline text-[var(--ink-2)] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        )}

        {/* Metrics & Progress Strip matching screenshot 4 */}
        <div className="px-5 py-2.5 bg-[var(--paper-0)] flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--ink-2)]">Semestre:</span>
              <select
                aria-label="Semestre do Mapa"
                value={sem}
                onChange={(e) =>
                  onCommitState(
                    (prev) => ({ ...prev, semestreAtivo: e.target.value }),
                    `Semestre ${e.target.value} selecionado.`
                  )
                }
                className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1 text-xs font-semibold"
              >
                {availableSemestres.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>
                Entregas <strong>{metricas.entregasTotais}</strong> / {metricas.efetivosAtivos}
              </span>
            </div>

            <span className="rounded bg-[var(--gold-soft)] text-[#111D13] px-2.5 py-0.5 font-semibold">
              {metricas.pendentesLista.length} pendentes
            </span>

            {alertas.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveSection('alertas')}
                className="rounded bg-red-100 text-red-800 px-2.5 py-0.5 font-semibold cursor-pointer"
              >
                {alertas.length} alerta(s)
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 min-w-[180px]">
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                lastSyncAt
                  ? 'bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand-soft)] dark:text-[var(--accent-text)]'
                  : 'bg-[var(--gold-soft)] text-[var(--gold-ink)] dark:bg-[var(--gold)]/15 dark:text-[var(--gold-ink)]'
              }`}
              title={
                lastSyncAt
                  ? `Última leitura real em ${new Date(lastSyncAt).toLocaleString('pt-BR')}`
                  : 'Conecte o Google Workspace para ler os 46 formulários reais da planilha do Mapa'
              }
            >
              {lastSyncAt
                ? `Planilha Real (${new Date(lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})`
                : 'Base Local (conecte para ler planilha real)'}
            </span>
            <div className="w-28 h-2 rounded-full bg-[var(--paper-2)] overflow-hidden">
              <div
                className="h-full bg-[var(--brand)]"
                style={{ width: `${Math.min(100, metricas.percentualAdesao)}%` }}
              />
            </div>
            <span className="font-bold text-[var(--ink-0)]">{metricas.percentualAdesao}%</span>
          </div>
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

      {/* Main Split Layout: Sidebar (screenshot 4) + Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside className="lg:col-span-3 space-y-3">
          {/* Sidebar Menu */}
          <nav
            aria-label="Navegação do Mapa de Produção"
            className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3 space-y-4"
          >
            {navGroups.map((grp) => (
              <div key={grp.group} className="space-y-1">
                <div className="px-2 text-[10px] font-bold tracking-wider text-[var(--ink-2)]">
                  {grp.group}
                </div>
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const on = activeSection === item.id;
                  const badgeCls =
                    item.badgeTone === 'gold'
                      ? 'bg-[var(--gold-soft)] text-[#111D13]'
                      : item.badgeTone === 'green'
                      ? 'bg-[var(--brand-soft)] text-[var(--accent-text)]'
                      : item.badgeTone === 'danger'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-[var(--paper-0)] text-[var(--ink-2)]';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveSection(item.id)}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        on
                          ? 'bg-[var(--brand-soft)] text-[var(--accent-text)] font-semibold border border-[#A9C78B]/60'
                          : 'text-[var(--ink-1)] hover:bg-[var(--paper-0)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${badgeCls}`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Sidebar Filters Card matching screenshot 4 bottom-left */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5 space-y-2.5 text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                Semestre
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Semestre lateral do Mapa"
                  value={sem}
                  onChange={(e) =>
                    onCommitState(
                      (prev) => ({ ...prev, semestreAtivo: e.target.value }),
                      `Semestre alterado para ${e.target.value}.`
                    )
                  }
                  className="flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs font-semibold"
                >
                  {availableSemestres.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setNewSemOpen(true)}
                  aria-label="Adicionar novo semestre"
                  className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1.5 font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                Comparar com
              </label>
              <select
                value={compareSemestre}
                onChange={(e) => setCompareSemestre(e.target.value)}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs"
              >
                <option value="">— Nenhum —</option>
                {availableSemestres
                  .filter((s) => s !== sem)
                  .map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <div className="rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs text-[var(--ink-2)] truncate">
                Filtro docente: <strong className="text-[var(--ink-0)]">{docenteFilter || 'Todos (barra superior)'}</strong>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--ink-2)] mb-1">
                Busca rápida no Mapa
              </label>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Código, tema, núcleo..."
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
        </aside>

        {/* Active Right Panel */}
        <div className="lg:col-span-9 min-w-0">
          {activeSection === 'disciplinas' && (
            <MapaDisciplinasTable
              state={state}
              semestre={sem}
              docenteFilter={effectiveDocFilter}
              searchQuery={searchQuery}
              onUpdateDiscCell={(respId, discIdx, patch) =>
                onCommitState((prev) => ({
                  ...prev,
                  respostasFormulario: prev.respostasFormulario.map((r) =>
                    r.id === respId
                      ? {
                          ...r,
                          disciplinasSelecionadas: r.disciplinasSelecionadas.map((d, i) =>
                            i === discIdx ? { ...d, ...patch } : d
                          ),
                        }
                      : r
                  ),
                }))
              }
              onAddDiscRowForDocente={(respId, docenteNome) =>
                onCommitState(
                  (prev) => ({
                    ...prev,
                    respostasFormulario: prev.respostasFormulario.map((r) =>
                      r.id === respId
                        ? {
                            ...r,
                            disciplinasSelecionadas: [
                              ...r.disciplinasSelecionadas,
                              {
                                codigo: 'SSN00291',
                                nome: 'Nova Disciplina da Graduação',
                                turno: 'Tarde',
                                diaPreferido: 'Seg',
                                horarioPreferido: '14:00–18:00',
                              },
                            ],
                          }
                        : r
                    ),
                  }),
                  `Nova linha adicionada para ${docenteNome}.`
                )
              }
              onAddDiscLineForDocente={({
                docenteNome,
                codigo,
                nome,
                turno,
                diaPreferido,
              }) =>
                onCommitState((prev) => {
                  const horarioPreferido = turno === 'Noite' ? '18:00–22:00' : '14:00–18:00';
                  const existingIdx = prev.respostasFormulario.findIndex(
                    (r) =>
                      r.semestre === sem &&
                      r.docenteNome.toLowerCase() === docenteNome.toLowerCase()
                  );
                  if (existingIdx >= 0) {
                    return {
                      ...prev,
                      respostasFormulario: prev.respostasFormulario.map((r, i) =>
                        i === existingIdx
                          ? {
                              ...r,
                              disciplinasSelecionadas: [
                                ...r.disciplinasSelecionadas,
                                { codigo, nome, turno, diaPreferido, horarioPreferido },
                              ],
                            }
                          : r
                      ),
                    };
                  }
                  const doc = prev.docentes.find(
                    (d) => d.nome.toLowerCase() === docenteNome.toLowerCase()
                  );
                  return {
                    ...prev,
                    respostasFormulario: [
                      {
                        id: `RESP-LINE-${Date.now()}`,
                        semestre: sem,
                        docenteId: doc?.id || 'DOC-MAPA',
                        docenteNome,
                        isSubstituto: doc?.vinculo === 'substituto',
                        disciplinasSelecionadas: [
                          { codigo, nome, turno, diaPreferido, horarioPreferido },
                        ],
                        interesseOptativa: false,
                        observacoes: 'Adicionado diretamente no Mapa de Produção Docente',
                        enviadoEm: new Date().toISOString(),
                        origem: 'simulador-interno',
                      },
                      ...prev.respostasFormulario,
                    ],
                  };
                }, `Disciplina ${codigo} adicionada para ${docenteNome}.`)
              }
              onDeleteDiscRows={(targets) =>
                onCommitState((prev) => {
                  const byResp = new Map<string, Set<number>>();
                  targets.forEach((t) => {
                    const s = byResp.get(t.respId) || new Set<number>();
                    s.add(t.discIdx);
                    byResp.set(t.respId, s);
                  });
                  return {
                    ...prev,
                    respostasFormulario: prev.respostasFormulario
                      .map((r) => {
                        const delSet = byResp.get(r.id);
                        if (!delSet) return r;
                        return {
                          ...r,
                          disciplinasSelecionadas: r.disciplinasSelecionadas.filter(
                            (_, idx) => !delSet.has(idx)
                          ),
                        };
                      })
                      .filter((r) => r.disciplinasSelecionadas.length > 0),
                  };
                }, `${targets.length} linha(s) removida(s).`)
              }
              onDuplicateDiscRows={(targets) =>
                onCommitState((prev) => {
                  const byResp = new Map<string, Set<number>>();
                  targets.forEach((t) => {
                    const s = byResp.get(t.respId) || new Set<number>();
                    s.add(t.discIdx);
                    byResp.set(t.respId, s);
                  });
                  return {
                    ...prev,
                    respostasFormulario: prev.respostasFormulario.map((r) => {
                      const dupSet = byResp.get(r.id);
                      if (!dupSet) return r;
                      const clones = r.disciplinasSelecionadas.filter((_, idx) => dupSet.has(idx));
                      return {
                        ...r,
                        disciplinasSelecionadas: [...r.disciplinasSelecionadas, ...clones],
                      };
                    }),
                  };
                }, `${targets.length} linha(s) duplicada(s).`)
              }
              onLinhaParaTodos={handleLinhaParaTodos}
              onTrazerOutroSemestre={handleTrazerOutroSemestre}
              onOpenColarModal={() => setColarModalOpen(true)}
              onOpenPrint={() => setPrintState({ open: true, mode: 'aba-atual', reportId: 'alocacao' })}
            />
          )}

          {(activeSection === 'optativas' ||
            activeSection === 'orientacao' ||
            activeSection === 'pesquisa' ||
            activeSection === 'extensao' ||
            activeSection === 'licencas' ||
            activeSection === 'sugestoes') && (
            <MapaAbasEditaveis
              tab={activeSection}
              state={state}
              semestre={sem}
              docenteFilter={effectiveDocFilter}
              searchQuery={searchQuery}
              onCommitState={onCommitState}
              onOpenColarModal={() => setColarModalOpen(true)}
              onOpenPrint={(orientacaoScope) =>
                setPrintState({
                  open: true,
                  mode: 'aba-atual',
                  reportId: activeSection === 'orientacao' ? 'orientacao' : 'alocacao',
                  orientacaoFilter: orientacaoScope || 'com_vagas',
                })
              }
            />
          )}

          {(activeSection === 'pendencias' ||
            activeSection === 'entregas' ||
            activeSection === 'alertas' ||
            activeSection === 'historico') && (
            <MapaMonitoramentoTabs
              tab={activeSection}
              state={state}
              semestre={sem}
              searchQuery={searchQuery}
              onCommitState={onCommitState}
              onNotify={onNotify}
            />
          )}

          {activeSection === 'relatorios' && (
            <MapaRelatorios6Section
              state={state}
              semestre={sem}
              compareSemestre={compareSemestre}
              onCompareSemestreChange={setCompareSemestre}
              availableSemestres={availableSemestres}
              docenteFilter={effectiveDocFilter}
              searchQuery={searchQuery}
              onPrintRelatorio={(modeOrId, orientacaoScope, dossieScope) =>
                setPrintState({
                  open: true,
                  mode: modeOrId === 'all' ? 'todos-relatorios' : 'relatorio',
                  reportId: modeOrId === 'all' ? 'alocacao' : modeOrId,
                  orientacaoFilter: orientacaoScope || 'todos',
                  dossieFilter: dossieScope || 'todos',
                })
              }
            />
          )}
        </div>
      </div>

      {/* Modals */}
      <ColarLinhasMapaModal
        open={colarModalOpen}
        semestre={sem}
        defaultTarget={colarTarget}
        onClose={() => setColarModalOpen(false)}
        onImport={(target, rows) =>
          onCommitState(
            (prev) => buildImportedMapaRows(prev, sem, target, rows),
            `${rows.length} linha(s) importada(s) em ${target}.`
          )
        }
      />

      {canEditBaseDocentes && (
        <BaseDocentesMapaModal
          open={baseDocModalOpen}
          state={state}
          onClose={() => setBaseDocModalOpen(false)}
          onToggleAtivo={(docId) =>
            onCommitState(
              (prev) => ({
                ...prev,
                docentes: prev.docentes.map((d) => {
                  if (d.id !== docId) return d;
                  const nextAtivo = !d.ativo;
                  return {
                    ...d,
                    ativo: nextAtivo,
                    inativoEm: nextAtivo ? undefined : d.inativoEm || new Date().toLocaleDateString('pt-BR'),
                    motivoInativacao: nextAtivo
                      ? undefined
                      : d.motivoInativacao || 'Desativado na Base Oficial',
                  };
                }),
              }),
              'Status do docente atualizado.'
            )
          }
        />
      )}

      <MapaPrintPreviewModal
        open={printState.open}
        mode={printState.mode}
        reportId={printState.reportId}
        activeSection={activeSection}
        docenteFilter={effectiveDocFilter}
        initialOrientacaoFilter={printState.orientacaoFilter || 'todos'}
        initialDossieFilter={printState.dossieFilter || 'todos'}
        state={state}
        semestre={sem}
        compareSemestre={compareSemestre}
        onClose={() => setPrintState((p) => ({ ...p, open: false }))}
      />

      <UnificacaoNomesModal
        open={unifNomesOpen}
        state={state}
        duplicidades={duplicidadesDocentes}
        origemModulo="Mapa & Formulário"
        onClose={() => setUnifNomesOpen(false)}
        onCommitState={onCommitState}
      />
    </div>
  );
};
