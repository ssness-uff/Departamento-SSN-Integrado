import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Lock,
  Plus,
  Printer,
  ShieldCheck,
  Square,
  UploadCloud,
} from 'lucide-react';
import {
  ChecklistItem,
  ChecklistPrioridade,
  ChecklistSetor,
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
  onCommitState?: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
}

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
  onCommitState,
}) => {
  const [showConcursos, setShowConcursos] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [setorFilter, setSetorFilter] = useState<string>('TODOS');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'pendentes' | 'concluidos'>('todos');

  const [newTitulo, setNewTitulo] = useState('');
  const [newManualId, setNewManualId] = useState(state.manuaisVivos[0]?.id || 'man-form-docente');
  const [newSetor, setNewSetor] = useState<ChecklistSetor>('Secretaria SSN');
  const [newPrioridade, setNewPrioridade] = useState<ChecklistPrioridade>('alta');
  const [newPrazo, setNewPrazo] = useState('2026-12-15');

  const isManagerAuthorized =
    (hasToken && isAuthorizedManagerEmail(userEmail)) ||
    (managerSessionEmail !== null && isAuthorizedManagerEmail(managerSessionEmail));

  const activeManagerLabel = userEmail || managerSessionEmail || '';

  const stats = useMemo(
    () => computeChecklistDashboardStats(state.checklists, state.manuaisVivos),
    [state.checklists, state.manuaisVivos]
  );

  const filteredChecklists = useMemo(() => {
    return state.checklists.filter((c) => {
      if (setorFilter !== 'TODOS' && c.setor !== setorFilter) return false;
      if (statusFilter === 'pendentes' && c.concluido) return false;
      if (statusFilter === 'concluidos' && !c.concluido) return false;
      return true;
    });
  }, [state.checklists, setorFilter, statusFilter]);

  const handleManagerVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onAuthorizeManagerEmail(emailInput);
    if (!ok) {
      setAuthError(
        'Acesso restrito a gestores institucionais (@id.uff.br, Chefia, Coordenação ou Secretaria SSN).'
      );
      return;
    }
    setAuthError(null);
  };

  const handleCreateChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitulo.trim()) return;
    onAddChecklistItem({
      manualId: newManualId,
      titulo: newTitulo.trim(),
      descricao: 'Item operacional criado no Painel Consolidado de Gestores.',
      setor: newSetor,
      responsavel: activeManagerLabel || newSetor,
      prazo: newPrazo,
      prioridade: newPrioridade,
      moduloDestino: 'workspace',
    });
    setNewTitulo('');
  };

  if (!isManagerAuthorized) {
    return (
      <div className="min-h-screen bg-[var(--paper-0)] flex flex-col justify-center items-center px-4 py-12">
        <div className="w-full max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-7 shadow-lg space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--brand-2)] text-[#D4A017]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#3F7A2E] dark:text-[var(--accent-text)]">
                Rota Exclusiva · Gestores SSN/UFF
              </div>
              <h1 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
                Dashboards do Manual / Checklist
              </h1>
            </div>
          </div>

          <p className="text-xs text-[var(--ink-1)] leading-relaxed">
            Este endereço é restrito à Chefia Departamental, Coordenação de Curso e Secretaria SSN para
            acompanhamento consolidado dos Manuais Vivos e execução de checklists.
          </p>

          <div className="space-y-3 pt-1">
            <div className="text-xs font-semibold text-[var(--ink-0)]">
              1. Autenticação Institucional Google Workspace
            </div>
            <GoogleSignInButton
              userEmail={userEmail}
              userName={userName}
              hasToken={hasToken}
              isLoading={isAuthLoading}
              onSignIn={onGoogleSignIn}
              onSignOut={onGoogleSignOut}
            />
          </div>

          <form
            onSubmit={handleManagerVerifySubmit}
            className="space-y-3 border-t border-[var(--hairline)] pt-4"
          >
            <label htmlFor="gestor-email-input" className="block text-xs font-semibold text-[var(--ink-0)]">
              2. Ou valide seu e-mail institucional de gestor (@id.uff.br)
            </label>
            <input
              id="gestor-email-input"
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="ex.: ssn.ess@id.uff.br"
              className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs text-[var(--ink-0)]"
            />
            {authError && (
              <div role="alert" className="text-xs font-semibold text-red-700 dark:text-red-300">
                {authError}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => onBackToHub('hub')}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] text-[var(--ink-1)] cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
              >
                Validar Acesso Gestor
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--paper-0)] text-[var(--ink-0)]">
      <header className="border-b border-[var(--hairline)] bg-[var(--brand-2)] text-[#ECF3EC] px-4 sm:px-8 py-4">
        <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#D4A017]" />
            <div>
              <div className="text-xs text-[#A9C78B]">
                Acesso de Gestor Verificado · {activeManagerLabel}
              </div>
              <h1 className="font-serif-editorial text-xl font-semibold text-white">
                Dashboards Consolidados · Manual Vivo & Checklist ({state.semestreAtivo})
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasToken && (
              <button
                type="button"
                onClick={onRequestSyncChecklistsToSheets}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Sincronizar no Google Sheets</span>
              </button>
            )}
            <button
              type="button"
              onClick={onPrintReport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Relatório A4</span>
            </button>
            <button
              type="button"
              onClick={() => onBackToHub('hub')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Central Operacional</span>
            </button>
          </div>
        </div>
      </header>

      <main id="ssn-gestor-print" className="mx-auto max-w-6xl px-4 sm:px-8 py-6 space-y-6">
        {/* Executive KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4">
            <div className="text-xs text-[var(--ink-2)]">Conformidade Global</div>
            <div className="mt-1 font-serif-editorial text-2xl font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] tabular-nums">
              {stats.percentualGeral}%
            </div>
            <div className="text-[11px] text-[var(--ink-2)] tabular-nums">
              {stats.concluidos} de {stats.total} itens concluídos
            </div>
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4">
            <div className="text-xs text-[var(--ink-2)]">Pendências Críticas</div>
            <div className="mt-1 font-serif-editorial text-2xl font-semibold text-[#B45309] dark:text-[var(--gold-ink)] tabular-nums">
              {stats.criticosPendentes}
            </div>
            <div className="text-[11px] text-[var(--ink-2)]">Exigem ação prioritária</div>
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4">
            <div className="text-xs text-[var(--ink-2)]">Manuais Vivos Ativos</div>
            <div className="mt-1 font-serif-editorial text-2xl font-semibold text-[var(--ink-0)] tabular-nums">
              {state.manuaisVivos.length}
            </div>
            <div className="text-[11px] text-[var(--ink-2)]">Adaptados ao semestre {state.semestreAtivo}</div>
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4">
            <div className="text-xs text-[var(--ink-2)]">Regras Automatizadas</div>
            <div className="mt-1 font-serif-editorial text-2xl font-semibold text-[var(--ink-0)] tabular-nums">
              {state.automacoes.filter((a) => a.ativa).length}/{state.automacoes.length}
            </div>
            <div className="text-[11px] text-[var(--ink-2)]">Fluxos em execução contínua</div>
          </div>
        </div>

        {/* Consolidated Charts by Sector and by Manual */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
            <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
              Execução por Setor Responsável
            </h2>
            <div className="space-y-3">
              {stats.porSetor.map((sec) => {
                const pct = sec.total > 0 ? Math.round((sec.concluidos / sec.total) * 100) : 0;
                return (
                  <div key={sec.setor} className="space-y-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-semibold text-[var(--ink-0)]">{sec.setor}</span>
                      <span className="text-[var(--ink-2)]">
                        {sec.concluidos}/{sec.total} ({pct}%)
                        {sec.criticos > 0 ? ` · ${sec.criticos} crítico(s)` : ''}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[var(--paper-2)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--brand)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
            <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
              Aderência por Manual Vivo
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {stats.porManual.map((m) => (
                <div
                  key={m.manualId}
                  className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5"
                >
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-mono-code font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                      {m.codigo}
                    </span>
                    <span className="font-semibold text-[var(--ink-0)]">{m.percentual}%</span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-[var(--ink-0)] line-clamp-2">
                    {m.titulo}
                  </div>
                  <div className="mt-2 text-[11px] text-[var(--ink-2)] tabular-nums">
                    {m.concluidos}/{m.total} tarefas concluídas
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Add New Task + Interactive Master Checklist */}
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
              Checklist Consolidado de Gestão
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar checklist por setor"
                value={setorFilter}
                onChange={(e) => setSetorFilter(e.target.value)}
                className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs"
              >
                <option value="TODOS">Todos os Setores</option>
                {stats.porSetor.map((s) => (
                  <option key={s.setor} value={s.setor}>
                    {s.setor}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)]">
                {(['todos', 'pendentes', 'concluidos'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[var(--brand)] text-white'
                        : 'text-[var(--ink-2)]'
                    }`}
                  >
                    {st === 'todos' ? 'Todos' : st === 'pendentes' ? 'Pendentes' : 'Concluídos'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleCreateChecklist}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3"
          >
            <input
              type="text"
              value={newTitulo}
              onChange={(e) => setNewTitulo(e.target.value)}
              placeholder="Adicionar nova tarefa ao Checklist dos Manuais..."
              aria-label="Título da nova tarefa"
              className="sm:col-span-5 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5 text-xs"
            />
            <select
              aria-label="Manual vinculado"
              value={newManualId}
              onChange={(e) => setNewManualId(e.target.value)}
              className="sm:col-span-2 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1.5 text-xs"
            >
              {state.manuaisVivos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.codigo}
                </option>
              ))}
            </select>
            <select
              aria-label="Setor responsável"
              value={newSetor}
              onChange={(e) => setNewSetor(e.target.value as ChecklistSetor)}
              className="sm:col-span-2 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1.5 text-xs"
            >
              <option value="Secretaria SSN">Secretaria SSN</option>
              <option value="Chefia Departamental">Chefia Departamental</option>
              <option value="Coordenação de Curso">Coordenação de Curso</option>
              <option value="Colegiado & Plenárias">Colegiado & Plenárias</option>
              <option value="Comissão de Ementas & Estágio">Comissão de Ementas & Estágio</option>
            </select>
            <select
              aria-label="Prioridade da tarefa"
              value={newPrioridade}
              onChange={(e) => setNewPrioridade(e.target.value as ChecklistPrioridade)}
              className="sm:col-span-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1.5 text-xs"
            >
              <option value="critica">Crítica</option>
              <option value="alta">Alta</option>
              <option value="media">Média</option>
            </select>
            <button
              type="submit"
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </form>

          <div className="divide-y divide-[var(--hairline)]">
            {filteredChecklists.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onToggleChecklist(item.id)}
                className="w-full text-left py-3 px-2 hover:bg-[var(--paper-0)] transition-colors flex items-start gap-3 cursor-pointer"
              >
                {item.concluido ? (
                  <CheckSquare className="w-4 h-4 text-[var(--accent-text)] dark:text-[var(--accent-text)] shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4 h-4 text-[var(--ink-2)] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-xs font-semibold ${
                      item.concluido ? 'line-through text-[var(--ink-2)]' : 'text-[var(--ink-0)]'
                    }`}
                  >
                    {item.titulo}
                  </div>
                  <div className="text-[11px] text-[var(--ink-2)] mt-0.5 tabular-nums">
                    {item.setor} · Responsável: {item.responsavel} · Prazo: {item.prazo} ·{' '}
                    Prioridade: {item.prioridade}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Consolidated Concursos & Seleções Docentes Section */}
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                Certames & Concursos Docentes ({(state.concursosCertames || []).length})
              </h2>
              <div className="text-xs text-[var(--ink-2)]">
                Acompanhamento exclusivo de gestão das 8 fases, notas ponderadas e ocorrências.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowConcursos((v) => !v)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
            >
              {showConcursos ? 'Ocultar Painel de Concursos' : 'Abrir Painel de Concursos (8 Fases)'}
            </button>
          </div>
          {showConcursos && <ConcursosPanel state={state} onCommitState={onCommitState} />}
        </div>
      </main>
    </div>
  );
};
