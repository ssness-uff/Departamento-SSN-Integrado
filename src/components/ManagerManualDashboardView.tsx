import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Eye,
  Lock,
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
  Square,
  UploadCloud,
  Users,
} from 'lucide-react';
import {
  ChecklistItem,
  ChecklistPrioridade,
  ChecklistSetor,
  ModuloHubId,
  RouteMode,
  UnifiedOperationsState,
} from '../domain/types';
import { computeChecklistDashboardStats } from '../domain/integration';
import { isAuthorizedManagerEmail } from '../services/googleAuth';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConcursosPanel } from './ConcursosPanel';

interface ManagerManualDashboardViewProps {
  state: UnifiedOperationsState;
  userEmail?: string | null;
  userName?: string | null;
  hasToken: boolean;
  isAuthLoading: boolean;
  managerSessionEmail: string | null;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onAuthorizeManagerEmail: (email: string) => boolean;
  onToggleChecklist: (id: string) => void;
  onAddChecklistItem: (item: Omit<ChecklistItem, 'id' | 'concluido'>) => void;
  onRequestSyncChecklistsToSheets: () => void;
  onPrintReport: () => void;
  onBackToHub: (mode: RouteMode) => void;
  onNavigateToModule?: (module: ModuloHubId) => void;
  onCommitState?: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
}

const SECTORS: readonly ChecklistSetor[] = ['Secretaria SSN', 'Chefia Departamental'];

export const ManagerManualDashboardView: React.FC<ManagerManualDashboardViewProps> = ({
  state,
  userEmail,
  userName,
  hasToken,
  isAuthLoading,
  managerSessionEmail,
  onGoogleSignIn,
  onGoogleSignOut,
  onAuthorizeManagerEmail,
  onToggleChecklist,
  onAddChecklistItem,
  onRequestSyncChecklistsToSheets,
  onPrintReport,
  onBackToHub,
  onNavigateToModule,
  onCommitState,
}) => {
  const [showConcursos, setShowConcursos] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [readOnlyMode, setReadOnlyMode] = useState(false);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [emailInput, setEmailInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [setorFilter, setSetorFilter] = useState<'TODOS' | ChecklistSetor>('TODOS');
  const [periodoFilter, setPeriodoFilter] = useState<'todos' | 'atrasados' | 'semana' | 'proximos'>('todos');

  const [newTitulo, setNewTitulo] = useState('');
  const [newManualId, setNewManualId] = useState(state.manuaisVivos[0]?.id || 'man-form-docente');
  const [newSetor, setNewSetor] = useState<ChecklistSetor>('Secretaria SSN');
  const [newPrioridade, setNewPrioridade] = useState<ChecklistPrioridade>('alta');
  const [newPrazo, setNewPrazo] = useState(new Date().toISOString().slice(0, 10));

  const isManagerAuthorized =
    (hasToken && isAuthorizedManagerEmail(userEmail)) ||
    (managerSessionEmail !== null && isAuthorizedManagerEmail(managerSessionEmail));

  const activeManagerLabel = userEmail || managerSessionEmail || '';

  const todayStr = new Date().toISOString().slice(0, 10);
  const nextWeekDate = new Date();
  nextWeekDate.setDate(nextWeekDate.getDate() + 7);
  const nextWeekStr = nextWeekDate.toISOString().slice(0, 10);

  const stats = useMemo(
    () => computeChecklistDashboardStats(state.checklists, state.manuaisVivos),
    [state.checklists, state.manuaisVivos]
  );

  const lastUpdatedLabel = useMemo(() => {
    const manualDates = state.manuaisVivos.map((m) => m.atualizadoEm).filter(Boolean).sort();
    const latest = manualDates[manualDates.length - 1] || todayStr;
    return latest.includes('-') ? latest.split('-').reverse().join('/') : latest;
  }, [state.manuaisVivos, todayStr]);

  const certamesEmAndamento = useMemo(
    () => (state.concursosCertames || []).filter((c) => c.status !== 'finalizado').length,
    [state.concursosCertames]
  );

  const prazosDaSemana = useMemo(
    () =>
      state.checklists.filter(
        (c) => !c.concluido && c.prazo && c.prazo >= todayStr && c.prazo <= nextWeekStr
      ).length,
    [state.checklists, todayStr, nextWeekStr]
  );

  const pendenciasAbertas = useMemo(
    () => state.checklists.filter((c) => !c.concluido).length,
    [state.checklists]
  );

  const manualPainelGestores = useMemo(
    () =>
      state.manuaisVivos.find((m) => m.id === 'man-painel-gestores') ||
      state.manuaisVivos[state.manuaisVivos.length - 1],
    [state.manuaisVivos]
  );

  const filteredChecklists = useMemo(() => {
    const list = state.checklists.filter((c) => {
      if (setorFilter !== 'TODOS' && c.setor !== setorFilter) return false;
      if (periodoFilter === 'atrasados') return !c.concluido && Boolean(c.prazo) && c.prazo < todayStr;
      if (periodoFilter === 'semana')
        return !c.concluido && Boolean(c.prazo) && c.prazo >= todayStr && c.prazo <= nextWeekStr;
      if (periodoFilter === 'proximos') return !c.concluido && (!c.prazo || c.prazo > nextWeekStr);
      return true;
    });
    // Itens que precisam de ação primeiro (pendentes antes de concluídos, urgentes primeiro)
    const prioWeight: Record<ChecklistPrioridade, number> = { critica: 0, alta: 1, media: 2 };
    return [...list].sort((a, b) => {
      if (a.concluido !== b.concluido) return a.concluido ? 1 : -1;
      const pDiff = prioWeight[a.prioridade] - prioWeight[b.prioridade];
      if (pDiff !== 0) return pDiff;
      return (a.prazo || '9999-99-99').localeCompare(b.prazo || '9999-99-99');
    });
  }, [state.checklists, setorFilter, periodoFilter, todayStr, nextWeekStr]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const getTrafficLight = (c: ChecklistItem): { dot: string; label: string; text: string } => {
    if (c.concluido) {
      return {
        dot: 'bg-[#2E6B4F]',
        label: 'Em dia',
        text: 'text-[#2E6B4F] dark:text-[#7FB896]',
      };
    }
    if (c.prioridade === 'critica' || (c.prazo && c.prazo < todayStr)) {
      return {
        dot: 'bg-[#B91C1C]',
        label: 'Urgente',
        text: 'text-[#B91C1C] dark:text-[#FCA5A5]',
      };
    }
    return {
      dot: 'bg-[#D4A019]',
      label: 'Atenção',
      text: 'text-[#8A6508] dark:text-[#F5DF95]',
    };
  };

  const handleManagerVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onAuthorizeManagerEmail(emailInput);
    if (!ok) {
      setAuthError(
        'E-mail não autorizado para o Painel de Gestores. Use uma conta oficial da Chefia ou Secretaria SSN (@id.uff.br).'
      );
      return;
    }
    setAuthError(null);
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitulo.trim()) return;
    const manualRef = state.manuaisVivos.find((m) => m.id === newManualId);
    onAddChecklistItem({
      manualId: newManualId,
      titulo: newTitulo.trim(),
      descricao: `Tarefa do setor ${newSetor}.`,
      setor: newSetor,
      responsavel: newSetor,
      prazo: newPrazo,
      prioridade: newPrioridade,
      moduloDestino: manualRef?.moduloDestino || 'planejamento',
    });
    setNewTitulo('');
  };

  if (!isManagerAuthorized) {
    return (
      <div className="min-h-screen bg-[var(--paper-0)] text-[var(--ink-0)] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-xl overflow-hidden">
          <div className="bg-[var(--brand-2)] text-white p-6 text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-[var(--gold)]/20 border border-[var(--gold)]/50 mx-auto flex items-center justify-center">
              <Lock className="w-6 h-6 text-[var(--gold)]" />
            </div>
            <h1 className="font-serif-editorial text-xl font-semibold">
              Painel de Gestores
            </h1>
            <p className="text-xs text-[#DCE9DC]">
              Acesso exclusivo para Secretaria SSN e Chefia Departamental
            </p>
          </div>

          <div className="p-6 space-y-4">
            <p className="text-xs text-[var(--ink-1)] leading-relaxed text-center">
              Entre com sua conta institucional autorizada para acompanhar pendências, prazos e concursos do departamento.
            </p>

            <div className="flex justify-center">
              <GoogleSignInButton
                userEmail={userEmail}
                userName={userName}
                hasToken={hasToken}
                isLoading={isAuthLoading}
                onSignIn={onGoogleSignIn}
                onSignOut={onGoogleSignOut}
              />
            </div>

            <div className="relative flex items-center justify-center py-1">
              <div className="border-t border-[var(--hairline)] w-full" />
              <span className="bg-[var(--paper-1)] px-2 text-[11px] text-[var(--ink-2)] shrink-0">
                ou valide seu e-mail autorizado
              </span>
              <div className="border-t border-[var(--hairline)] w-full" />
            </div>

            <form onSubmit={handleManagerVerifySubmit} className="space-y-2.5">
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="ex.: ssn.ess@id.uff.br"
                aria-label="E-mail institucional autorizado"
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-sm"
              />
              {authError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white py-2 text-xs font-semibold cursor-pointer"
              >
                Acessar Painel de Gestores
              </button>
            </form>

            <button
              type="button"
              onClick={() => onBackToHub('hub')}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--ink-0)] pt-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao Sistema SSN</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const goTo = (mod: ModuloHubId) => {
    if (onNavigateToModule) onNavigateToModule(mod);
    else onBackToHub('hub');
  };

  return (
    <div id="ssn-gestor-print" className="min-h-screen bg-[var(--paper-0)] text-[var(--ink-0)] pb-12">
      {/* Cabeçalho compacto */}
      <header className="bg-[var(--brand-2)] text-white border-b-2 border-[var(--gold)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-[11px] text-[#DCE9DC]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--gold)]" />
              <span>Secretaria SSN e Chefia Departamental · Atualizado em {lastUpdatedLabel}</span>
            </div>
            <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold">
              Painel de Gestores
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setReadOnlyMode((r) => !r)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                readOnlyMode
                  ? 'border-[var(--gold)] bg-[var(--gold)] text-[#111D13]'
                  : 'border-white/25 bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              {readOnlyMode ? <Eye className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
              <span>{readOnlyMode ? 'Visão de leitura' : 'Visão completa'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowManual((m) => !m)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{showManual ? 'Fechar Manual' : 'Manual do Painel'}</span>
            </button>

            <button
              type="button"
              onClick={() => onBackToHub('hub')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao Sistema</span>
            </button>

            {!readOnlyMode && (
              <>
                <button
                  type="button"
                  onClick={onPrintReport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={onRequestSyncChecklistsToSheets}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gold)] text-[#111D13] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Salvar no Sheets</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Filtros fixos simples por setor e período + atalhos */}
      <div className="sticky top-0 z-20 border-b border-[var(--hairline)] bg-[var(--paper-1)]/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filtrar por setor"
              value={setorFilter}
              onChange={(e) => setSetorFilter(e.target.value as 'TODOS' | ChecklistSetor)}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 font-semibold"
            >
              <option value="TODOS">Todos os setores (2)</option>
              {SECTORS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por período"
              value={periodoFilter}
              onChange={(e) => setPeriodoFilter(e.target.value as typeof periodoFilter)}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 font-semibold"
            >
              <option value="todos">Todo o período</option>
              <option value="atrasados">Atrasados</option>
              <option value="semana">Esta semana</option>
              <option value="proximos">Próximos prazos</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[var(--ink-2)] font-medium mr-1">Atalhos:</span>
            <button
              type="button"
              onClick={() => goTo('sei-scdp')}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-2.5 py-1 font-semibold cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>Afastamentos</span>
            </button>
            <button
              type="button"
              onClick={() => goTo('mapa-form')}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-2.5 py-1 font-semibold cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>Orientação</span>
            </button>
            <button
              type="button"
              onClick={() => setShowConcursos((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold cursor-pointer ${
                showConcursos
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)]'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
              <span>Concursos</span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Resumo no topo: 3 números grandes */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div
            className={`rounded-xl border p-5 bg-[var(--paper-1)] ${
              pendenciasAbertas > 0 ? 'border-[#B91C1C]/40' : 'border-[#2E6B4F]/40'
            }`}
          >
            <div className="text-xs font-semibold text-[var(--ink-2)]">Pendências abertas</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span
                className={`font-serif-editorial text-4xl font-bold tabular-nums ${
                  pendenciasAbertas > 0 ? 'text-[#B91C1C] dark:text-[#FCA5A5]' : 'text-[#2E6B4F]'
                }`}
              >
                {pendenciasAbertas}
              </span>
              <span className="text-xs text-[var(--ink-2)]">
                de {stats.total} no total
              </span>
            </div>
          </div>

          <div
            className={`rounded-xl border p-5 bg-[var(--paper-1)] ${
              prazosDaSemana > 0 ? 'border-[#D4A019]/50' : 'border-[#2E6B4F]/40'
            }`}
          >
            <div className="text-xs font-semibold text-[var(--ink-2)]">Prazos da semana</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span
                className={`font-serif-editorial text-4xl font-bold tabular-nums ${
                  prazosDaSemana > 0 ? 'text-[#8A6508] dark:text-[#F5DF95]' : 'text-[#2E6B4F]'
                }`}
              >
                {prazosDaSemana}
              </span>
              <span className="text-xs text-[var(--ink-2)]">próximos 7 dias</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#2E6B4F]/35 p-5 bg-[var(--paper-1)]">
            <div className="text-xs font-semibold text-[var(--ink-2)]">Certames em andamento</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-serif-editorial text-4xl font-bold tabular-nums text-[#2E6B4F] dark:text-[#7FB896]">
                {certamesEmAndamento}
              </span>
              <span className="text-xs text-[var(--ink-2)]">
                {(state.concursosCertames || []).length - certamesEmAndamento} finalizado(s)
              </span>
            </div>
          </div>
        </section>

        {/* Legenda de cores sempre visível */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-2)] px-1">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-1)]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2E6B4F]" />
              Verde: em dia / concluído
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-1)]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D4A019]" />
              Amarelo: atenção / prazo próximo
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-1)]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C]" />
              Vermelho: urgente / precisa de ação
            </span>
          </div>
          <span>
            Conectado como <strong className="text-[var(--ink-0)]">{userName || activeManagerLabel}</strong>
            {hasToken && (
              <button
                type="button"
                onClick={onGoogleSignOut}
                className="ml-2 underline hover:text-[var(--ink-0)] cursor-pointer"
              >
                Sair
              </button>
            )}
          </span>
        </div>

        {/* Manual Vivo do Painel de Gestores (7 seções) */}
        {showManual && manualPainelGestores && (
          <section className="rounded-xl border border-[var(--brand)]/35 bg-[var(--paper-1)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
                  {manualPainelGestores.titulo}
                </h2>
                <p className="text-xs text-[var(--ink-2)]">
                  {manualPainelGestores.resumo}
                </p>
              </div>
              <span className="text-xs font-semibold text-[var(--accent-text)]">
                Última revisão: {lastUpdatedLabel}
              </span>
            </div>
            <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              {manualPainelGestores.passos.map((passo, idx) => (
                <div key={idx} className="py-2.5 text-xs text-[var(--ink-1)] leading-relaxed">
                  {passo}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Painel de Concursos sob demanda */}
        {showConcursos && (
          <section className="space-y-2">
            <ConcursosPanel state={state} onCommitState={readOnlyMode ? undefined : onCommitState} />
          </section>
        )}

        {/* Resumo por 2 setores apenas */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SECTORS.map((setor) => {
            const itens = state.checklists.filter((c) => c.setor === setor);
            const abertos = itens.filter((c) => !c.concluido).length;
            const criticos = itens.filter((c) => !c.concluido && (c.prioridade === 'critica' || (c.prazo && c.prazo < todayStr))).length;
            const pct = itens.length ? Math.round(((itens.length - abertos) / itens.length) * 100) : 100;
            const corBarra = criticos > 0 ? 'bg-[#B91C1C]' : abertos > 0 ? 'bg-[#D4A019]' : 'bg-[#2E6B4F]';
            return (
              <button
                key={setor}
                type="button"
                onClick={() => setSetorFilter((cur) => (cur === setor ? 'TODOS' : setor))}
                className={`text-left rounded-xl border p-4 bg-[var(--paper-1)] cursor-pointer transition-colors ${
                  setorFilter === setor
                    ? 'border-[var(--brand)] ring-1 ring-[var(--brand)]/40'
                    : 'border-[var(--hairline)] hover:border-[var(--brand)]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[var(--ink-0)]">{setor}</span>
                  <span className="text-xs font-semibold tabular-nums text-[var(--ink-2)]">
                    {abertos} pendente(s) · {pct}% concluído
                  </span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-[var(--paper-2)] overflow-hidden">
                  <div
                    className={`h-full transition-transform duration-200 origin-left ${corBarra}`}
                    style={{ transform: `scaleX(${Math.max(0.03, pct / 100)})` }}
                  />
                </div>
              </button>
            );
          })}
        </section>

        {/* Lista de ação — itens pendentes primeiro, detalhes atrás de um clique */}
        <section className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                O que precisa de ação ({filteredChecklists.length})
              </h2>
              <p className="text-xs text-[var(--ink-2)]">
                Clique em qualquer item para ver detalhes e abrir a tela correspondente.
              </p>
            </div>
            {readOnlyMode && (
              <span className="text-xs font-semibold text-[var(--gold-ink)]">
                Modo leitura ativo — botões de edição ocultos
              </span>
            )}
          </div>

          <div className="divide-y divide-[var(--hairline)]">
            {filteredChecklists.map((item) => {
              const light = getTrafficLight(item);
              const expanded = expandedIds.includes(item.id);
              return (
                <div key={item.id} className="px-4 py-3 hover:bg-[var(--paper-0)]/60">
                  <div className="flex items-center gap-3">
                    {!readOnlyMode ? (
                      <button
                        type="button"
                        onClick={() => onToggleChecklist(item.id)}
                        aria-label={item.concluido ? `Reabrir ${item.titulo}` : `Concluir ${item.titulo}`}
                        className="text-[var(--accent-text)] shrink-0 cursor-pointer"
                      >
                        {item.concluido ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4 text-[var(--ink-2)]" />
                        )}
                      </button>
                    ) : (
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${light.dot}`} />
                    )}

                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${light.dot}`} />
                        <span
                          className={`text-xs font-semibold truncate ${
                            item.concluido ? 'line-through text-[var(--ink-2)]' : 'text-[var(--ink-0)]'
                          }`}
                        >
                          {item.titulo}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] shrink-0">
                        <span className={`font-semibold ${light.text}`}>{light.label}</span>
                        <span className="text-[var(--ink-2)]">{item.setor}</span>
                        <span className="font-mono-code text-[var(--ink-2)] tabular-nums">
                          {item.prazo ? item.prazo.split('-').reverse().join('/') : '—'}
                        </span>
                        {expanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-[var(--ink-2)]" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-2)]" />
                        )}
                      </div>
                    </button>
                  </div>

                  {expanded && (
                    <div className="mt-2.5 ml-7 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-1 max-w-2xl">
                        <p className="text-[var(--ink-1)]">{item.descricao}</p>
                        <p className="text-[var(--ink-2)]">
                          Responsável: <strong>{item.responsavel}</strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => goTo(item.moduloDestino)}
                        className="rounded-lg bg-[var(--brand)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Abrir tela
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredChecklists.length === 0 && (
              <div className="px-4 py-8 text-center text-xs text-[var(--ink-2)]">
                Nenhum item encontrado para os filtros selecionados.
              </div>
            )}
          </div>
        </section>

        {/* Formulário de nova tarefa (oculto na Visão de leitura) */}
        {!readOnlyMode && (
          <form
            onSubmit={handleCreateTask}
            className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 space-y-3"
          >
            <h3 className="font-serif-editorial text-sm font-semibold text-[var(--ink-0)]">
              Adicionar nova tarefa
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
              <input
                type="text"
                required
                value={newTitulo}
                onChange={(e) => setNewTitulo(e.target.value)}
                placeholder="Descreva a tarefa de forma curta..."
                className="sm:col-span-5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2"
              />
              <select
                aria-label="Setor da nova tarefa"
                value={newSetor}
                onChange={(e) => setNewSetor(e.target.value as ChecklistSetor)}
                className="sm:col-span-3 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-2"
              >
                {SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                aria-label="Prioridade da nova tarefa"
                value={newPrioridade}
                onChange={(e) => setNewPrioridade(e.target.value as ChecklistPrioridade)}
                className="sm:col-span-2 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-2"
              >
                <option value="critica">Urgente</option>
                <option value="alta">Atenção</option>
                <option value="media">Normal</option>
              </select>
              <input
                type="date"
                value={newPrazo}
                onChange={(e) => setNewPrazo(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-2"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                aria-label="Guia relacionado"
                value={newManualId}
                onChange={(e) => setNewManualId(e.target.value)}
                className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs"
              >
                {state.manuaisVivos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.titulo}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar</span>
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};
