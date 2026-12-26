import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRightLeft,
  Copy,
  ExternalLink,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  PatrimonioBem,
  PatrimonioCompra,
  SsnCrossModuleDraft,
  UnifiedOperationsState,
} from '../domain/types';
import { executeElementPrint } from '../utils/printSheet';
import {
  PATRIMONIO_MATERIAIS_PADRAO,
  PATRIMONIO_SALAS_OFICIAIS,
  PATRIMONIO_UNIDADES_OFICIAIS,
  buildPatrimonioReplicationBens,
  buildPatrimonioReplicationCompras,
} from '../domain/legacyModules';
import { useUrlTab } from '../hooks/useUrlTab';

interface PatrimonioViewProps {
  state: UnifiedOperationsState;
  hasGoogleToken?: boolean;
  isSyncingSheets?: boolean;
  lastSyncAt?: string | null;
  onGoogleSignIn?: () => void;
  onPullFromSheets?: () => void;
  onRequestPushPatrimonio?: () => void;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onSendCrossDraft?: (draft: SsnCrossModuleDraft) => void;
}

export const PatrimonioView: React.FC<PatrimonioViewProps> = ({
  state,
  hasGoogleToken,
  isSyncingSheets,
  lastSyncAt,
  onGoogleSignIn,
  onPullFromSheets,
  onRequestPushPatrimonio,
  onCommitState,
  onSendCrossDraft,
}) => {
  const [subTab, setSubTab] = useUrlTab<'bens' | 'compras'>(['bens', 'compras'], 'bens');
  const [search, setSearch] = useState('');
  const [localFilter, setLocalFilter] = useState('TODOS');
  const [anoFilter, setAnoFilter] = useState('2026');
  const [showAddModal, setShowAddModal] = useState(false);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [customMaterialRows, setCustomMaterialRows] = useState<Record<string, boolean>>({});
  const [novaCompraCustomItem, setNovaCompraCustomItem] = useState(false);

  const [novoBem, setNovoBem] = useState<Omit<PatrimonioBem, 'id'>>({
    tombamento: '',
    descricao: '',
    local: PATRIMONIO_SALAS_OFICIAIS[0],
    estadoConservacao: 'Normal',
    observacao: '',
  });

  const [novaCompra, setNovaCompra] = useState<Omit<PatrimonioCompra, 'id'>>({
    ano: '2026',
    item: PATRIMONIO_MATERIAIS_PADRAO[0] || '',
    unidade: 'Unidade',
    qtdSolicitada: 1,
    qtdRecebida: 0,
    statusEntrega: 'Pendente',
    observacao: '',
  });

  const bens = useMemo(
    () =>
      (state.patrimonioBens || []).filter((b) =>
        (PATRIMONIO_SALAS_OFICIAIS as readonly string[]).includes(b.local)
      ),
    [state.patrimonioBens]
  );
  const compras = state.patrimonioCompras || [];

  const materiaisOptions = useMemo(() => {
    const set = new Set<string>(PATRIMONIO_MATERIAIS_PADRAO);
    compras.forEach((c) => {
      const clean = c.item.trim();
      if (clean) set.add(clean);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [compras]);

  const locaisDisponiveis = ['TODOS', ...PATRIMONIO_SALAS_OFICIAIS];

  const anosDisponiveis = useMemo(() => {
    const s = new Set<string>(compras.map((c) => c.ano));
    s.add('2026');
    return Array.from(s).sort().reverse();
  }, [compras]);

  const bensFiltrados = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bens.filter((b) => {
      if (localFilter !== 'TODOS' && b.local !== localFilter) return false;
      if (!q) return true;
      return `${b.tombamento} ${b.descricao} ${b.local} ${b.observacao}`.toLowerCase().includes(q);
    });
  }, [bens, localFilter, search]);

  const comprasFiltradas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return compras.filter((c) => {
      if (anoFilter !== 'TODOS' && c.ano !== anoFilter) return false;
      if (!q) return true;
      return `${c.item} ${c.observacao} ${c.statusEntrega}`.toLowerCase().includes(q);
    });
  }, [compras, anoFilter, search]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (subTab === 'bens') {
      if (!novoBem.tombamento.trim() || !novoBem.descricao.trim()) return;
      onCommitState(
        (prev) => ({
          ...prev,
          patrimonioBens: [
            { ...novoBem, id: `PAT-${Date.now()}` },
            ...(prev.patrimonioBens || []),
          ],
        }),
        `Bem ${novoBem.tombamento} cadastrado.`
      );
      setNovoBem({
        tombamento: '',
        descricao: '',
        local: PATRIMONIO_SALAS_OFICIAIS[0],
        estadoConservacao: 'Normal',
        observacao: '',
      });
    } else {
      if (!novaCompra.item.trim()) return;
      onCommitState(
        (prev) => ({
          ...prev,
          patrimonioCompras: [
            { ...novaCompra, id: `CMP-${Date.now()}` },
            ...(prev.patrimonioCompras || []),
          ],
        }),
        `Item de compra "${novaCompra.item}" adicionado.`
      );
      setNovaCompra({
        ano: anoFilter === 'TODOS' ? '2026' : anoFilter,
        item: PATRIMONIO_MATERIAIS_PADRAO[0] || '',
        unidade: 'Unidade',
        qtdSolicitada: 1,
        qtdRecebida: 0,
        statusEntrega: 'Pendente',
        observacao: '',
      });
      setNovaCompraCustomItem(false);
    }
    setShowAddModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)]">
            <button
              type="button"
              onClick={() => setSubTab('bens')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                subTab === 'bens' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
              }`}
            >
              Bens Patrimoniais ({bens.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('compras')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                subTab === 'compras' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
              }`}
            >
              Lista de Compras ({compras.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
              lastSyncAt
                ? 'bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand-soft)] dark:text-[var(--accent-text)]'
                : 'bg-[var(--gold-soft)] text-[var(--gold-ink)] dark:bg-[var(--gold)]/15 dark:text-[var(--gold-ink)]'
            }`}
          >
            {lastSyncAt ? 'Sincronizado Sheets' : 'Base Local'}
          </span>
          {!hasGoogleToken && onGoogleSignIn ? (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>Conectar &amp; Ler Planilha</span>
            </button>
          ) : (
            <>
              {onPullFromSheets && (
                <button
                  type="button"
                  onClick={onPullFromSheets}
                  disabled={isSyncingSheets}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                  <span>{isSyncingSheets ? 'Recebendo...' : 'Receber do Sheets'}</span>
                </button>
              )}
              {onRequestPushPatrimonio && (
                <button
                  type="button"
                  onClick={onRequestPushPatrimonio}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Salvar no Sheets</span>
                </button>
              )}
            </>
          )}
          {state.sheetIds.patrimonioId && (
            <a
              href={`https://docs.google.com/spreadsheets/d/${state.sheetIds.patrimonioId}/edit`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Planilha Patrimônio</span>
            </a>
          )}
          {onSendCrossDraft && (
            <button
              type="button"
              onClick={() => {
                const pendentes = compras.filter((c) => c.statusEntrega !== 'Completo');
                const linhas = pendentes
                  .map(
                    (p) =>
                      `• [${p.ano}] ${p.item} — Solicitado: ${p.qtdSolicitada} / Recebido: ${p.qtdRecebida} (${p.statusEntrega})`
                  )
                  .join('; ');
                onSendCrossDraft({
                  id: `CROSS-PAT-${Date.now()}`,
                  sourceModule: 'patrimonio',
                  targetModule: 'plenarias',
                  operation: 'patrimonio-to-plenaria',
                  createdAt: new Date().toISOString(),
                  summary: `Demandas de Patrimônio & Compras (${pendentes.length} pendente(s))`,
                  payload: {
                    pautaAddendum: pendentes.length
                      ? `Demandas de Infraestrutura & Compras Pendentes (${pendentes.length}): ${linhas}`
                      : 'Informe de Patrimônio & Infraestrutura SSN (todos os itens entregues).',
                    anexoNome: `Relatório Patrimônio & Compras Pendentes (${anoFilter})`,
                  },
                });
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--gold)]/60 bg-[var(--gold-soft)] text-[var(--gold-ink)] hover:bg-[#F5DF95] cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Enviar Pendentes à Plenária</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPrintPreviewOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir A4</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{subTab === 'bens' ? 'Novo Bem' : 'Novo Pedido'}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          aria-label="Buscar patrimônio ou compra"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            subTab === 'bens'
              ? 'Buscar por tombamento, equipamento, sala ou observação...'
              : 'Buscar item de compra ou observação...'
          }
          className="flex-1 min-w-[220px] rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
        />

        {subTab === 'bens' ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--paper-1)] border border-[var(--hairline)]">
              {locaisDisponiveis.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocalFilter(loc)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                    localFilter === loc ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                const targetYear = String(Number(anosDisponiveis[0] || new Date().getFullYear()) + 1);
                const { nextBens, atualizados } = buildPatrimonioReplicationBens(
                  state.patrimonioBens || [],
                  targetYear
                );
                onCommitState(
                  (prev) => ({
                    ...prev,
                    patrimonioBens: nextBens,
                  }),
                  `Inventário de ${atualizados} bem(ns) replicado para o exercício ${targetYear}.`
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--brand)]/40 bg-[#EBF3EA] text-[var(--accent-text)] hover:bg-[#DCEAD9] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Replicar para Próximo Ano</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper-1)] border border-[var(--hairline)]">
              {['TODOS', ...anosDisponiveis].map((ano) => (
                <button
                  key={ano}
                  type="button"
                  onClick={() => setAnoFilter(ano)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer tabular-nums ${
                    anoFilter === ano ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
                  }`}
                >
                  {ano}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                const nextAno = String(Number(anosDisponiveis[0] || '2026') + 1);
                setNovaCompra((c) => ({ ...c, ano: nextAno }));
                setAnoFilter(nextAno);
                setShowAddModal(true);
              }}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] cursor-pointer"
            >
              + Novo Ano
            </button>
            <button
              type="button"
              onClick={() => {
                const sourceYear = anoFilter === 'TODOS' ? (anosDisponiveis[0] || '2026') : anoFilter;
                const targetYear = String(Number(sourceYear) + 1);
                const { nextCompras, adicionadas } = buildPatrimonioReplicationCompras(
                  compras,
                  sourceYear,
                  targetYear
                );
                onCommitState(
                  (prev) => ({
                    ...prev,
                    patrimonioCompras: nextCompras,
                  }),
                  adicionadas > 0
                    ? `${adicionadas} item(ns) de ${sourceYear} replicado(s) para ${targetYear}.`
                    : `Todos os itens de ${sourceYear} já existem em ${targetYear}.`
                );
                setAnoFilter(targetYear);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--brand)]/40 bg-[#EBF3EA] text-[var(--accent-text)] hover:bg-[#DCEAD9] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Replicar para Próximo Ano</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Content Table */}
      <div
        id="ssn-patrimonio-print"
        className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5"
      >
        {subTab === 'bens' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                  <th className="py-2 pr-3 font-semibold">Tombamento</th>
                  <th className="py-2 pr-3 font-semibold">Descrição do Bem</th>
                  <th className="py-2 pr-3 font-semibold">Local / Sala</th>
                  <th className="py-2 pr-3 font-semibold">Conservação</th>
                  <th className="py-2 pr-3 font-semibold">Observações</th>
                  <th className="py-2 text-right font-semibold">Excluir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {bensFiltrados.map((b) => (
                  <tr key={b.id} className="hover:bg-[var(--paper-0)]">
                    <td className="py-2.5 pr-3">
                      <input
                        type="text"
                        aria-label={`Tombamento ${b.tombamento}`}
                        value={b.tombamento}
                        onChange={(e) =>
                          onCommitState((prev) => ({
                            ...prev,
                            patrimonioBens: (prev.patrimonioBens || []).map((x) =>
                              x.id === b.id ? { ...x, tombamento: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-28 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-mono-code font-semibold"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="text"
                        aria-label={`Descrição de ${b.tombamento}`}
                        value={b.descricao}
                        onChange={(e) =>
                          onCommitState((prev) => ({
                            ...prev,
                            patrimonioBens: (prev.patrimonioBens || []).map((x) =>
                              x.id === b.id ? { ...x, descricao: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full min-w-[200px] rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-medium text-[var(--ink-0)]"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <select
                        aria-label={`Sala de ${b.tombamento}`}
                        value={b.local}
                        onChange={(e) =>
                          onCommitState(
                            (prev) => ({
                              ...prev,
                              patrimonioBens: (prev.patrimonioBens || []).map((x) =>
                                x.id === b.id ? { ...x, local: e.target.value } : x
                              ),
                            }),
                            `Sala de ${b.tombamento} atualizada.`
                          )
                        }
                        className="rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-medium"
                      >
                        {PATRIMONIO_SALAS_OFICIAIS.map((sala) => (
                          <option key={sala} value={sala}>
                            {sala}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 pr-3">
                      <select
                        aria-label={`Conservação de ${b.tombamento}`}
                        value={
                          b.estadoConservacao === 'Normal'
                            ? 'Em Uso'
                            : b.estadoConservacao === 'Atenção'
                            ? 'Para Manutenção'
                            : b.estadoConservacao === 'Quebrado'
                            ? 'Inutilizado'
                            : b.estadoConservacao
                        }
                        onChange={(e) =>
                          onCommitState(
                            (prev) => ({
                              ...prev,
                              patrimonioBens: (prev.patrimonioBens || []).map((x) =>
                                x.id === b.id
                                  ? {
                                      ...x,
                                      estadoConservacao: e.target
                                        .value as PatrimonioBem['estadoConservacao'],
                                    }
                                  : x
                              ),
                            }),
                            `Estado de ${b.tombamento} atualizado.`
                          )
                        }
                        className={`rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-semibold ${
                          b.estadoConservacao === 'Quebrado' || b.estadoConservacao === 'Inutilizado'
                            ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                            : b.estadoConservacao === 'Atenção' || b.estadoConservacao === 'Para Manutenção' || b.estadoConservacao === 'Obsoleto'
                            ? 'text-[#B45309] dark:text-[var(--gold-ink)]'
                            : 'text-[var(--accent-text)] dark:text-[var(--accent-text)]'
                        }`}
                      >
                        <option value="Em Uso">Em Uso</option>
                        <option value="Para Manutenção">Para Manutenção</option>
                        <option value="Obsoleto">Obsoleto</option>
                        <option value="Inutilizado">Inutilizado</option>
                      </select>
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="text"
                        aria-label={`Observação de ${b.tombamento}`}
                        value={b.observacao}
                        onChange={(e) =>
                          onCommitState((prev) => ({
                            ...prev,
                            patrimonioBens: (prev.patrimonioBens || []).map((x) =>
                              x.id === b.id ? { ...x, observacao: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full min-w-[200px] rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                      />
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onCommitState(
                            (prev) => ({
                              ...prev,
                              patrimonioBens: (prev.patrimonioBens || []).filter(
                                (x) => x.id !== b.id
                              ),
                            }),
                            `Bem ${b.tombamento} removido.`
                          )
                        }
                        aria-label={`Remover ${b.tombamento}`}
                        className="p-1 text-[#B91C1C] hover:bg-red-500/10 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                  <th className="py-2 pr-3 font-semibold">Ano</th>
                  <th className="py-2 pr-3 font-semibold">Item Solicitado</th>
                  <th className="py-2 pr-3 font-semibold">Solicitado</th>
                  <th className="py-2 pr-3 font-semibold">Recebido</th>
                  <th className="py-2 pr-3 font-semibold">Status Entrega</th>
                  <th className="py-2 pr-3 font-semibold">Observações</th>
                  <th className="py-2 text-right font-semibold">Excluir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {comprasFiltradas.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--paper-0)]">
                    <td className="py-2.5 pr-3 font-semibold">{c.ano}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {customMaterialRows[c.id] ? (
                          <div className="flex items-center gap-1 flex-1 min-w-[200px]">
                            <input
                              type="text"
                              aria-label={`Item de compra ${c.item}`}
                              value={c.item}
                              onChange={(e) =>
                                onCommitState((prev) => ({
                                  ...prev,
                                  patrimonioCompras: (prev.patrimonioCompras || []).map((x) =>
                                    x.id === c.id ? { ...x, item: e.target.value } : x
                                  ),
                                }))
                              }
                              placeholder="Digite o material..."
                              className="w-full min-w-[160px] rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-medium text-[var(--ink-0)]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setCustomMaterialRows((prev) => ({ ...prev, [c.id]: false }))
                              }
                              className="px-2 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-[10px] font-semibold text-[var(--ink-2)] hover:text-[var(--ink-0)] cursor-pointer whitespace-nowrap"
                            >
                              Lista
                            </button>
                          </div>
                        ) : (
                          <select
                            aria-label={`Selecionar material ${c.item}`}
                            value={c.item}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__CUSTOM__') {
                                setCustomMaterialRows((prev) => ({ ...prev, [c.id]: true }));
                                return;
                              }
                              onCommitState((prev) => ({
                                ...prev,
                                patrimonioCompras: (prev.patrimonioCompras || []).map((x) =>
                                  x.id === c.id ? { ...x, item: val } : x
                                ),
                              }));
                            }}
                            className="w-full min-w-[200px] max-w-[260px] rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-medium text-[var(--ink-0)]"
                          >
                            {!c.item && <option value="">Selecione o material...</option>}
                            {materiaisOptions.map((mat) => (
                              <option key={mat} value={mat}>
                                {mat}
                              </option>
                            ))}
                            <option value="__CUSTOM__">+ Outro material (digitar)...</option>
                          </select>
                        )}
                        <select
                          aria-label={`Unidade de ${c.item}`}
                          value={c.unidade}
                          onChange={(e) =>
                            onCommitState((prev) => ({
                              ...prev,
                              patrimonioCompras: (prev.patrimonioCompras || []).map((x) =>
                                x.id === c.id ? { ...x, unidade: e.target.value } : x
                              ),
                            }))
                          }
                          className="rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-medium text-[var(--ink-1)]"
                        >
                          {PATRIMONIO_UNIDADES_OFICIAIS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                          {!(PATRIMONIO_UNIDADES_OFICIAIS as readonly string[]).includes(c.unidade) &&
                            c.unidade && <option value={c.unidade}>{c.unidade}</option>}
                        </select>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        min={1}
                        aria-label={`Quantidade solicitada de ${c.item}`}
                        value={c.qtdSolicitada}
                        onChange={(e) =>
                          onCommitState((prev) => ({
                            ...prev,
                            patrimonioCompras: (prev.patrimonioCompras || []).map((x) =>
                              x.id === c.id
                                ? { ...x, qtdSolicitada: Math.max(1, Number(e.target.value) || 1) }
                                : x
                            ),
                          }))
                        }
                        className="w-16 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-semibold"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Quantidade recebida de ${c.item}`}
                        value={c.qtdRecebida}
                        onChange={(e) =>
                          onCommitState((prev) => ({
                            ...prev,
                            patrimonioCompras: (prev.patrimonioCompras || []).map((x) =>
                              x.id === c.id ? { ...x, qtdRecebida: Number(e.target.value) || 0 } : x
                            ),
                          }))
                        }
                        className="w-16 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <select
                        aria-label={`Status de entrega de ${c.item}`}
                        value={c.statusEntrega}
                        onChange={(e) =>
                          onCommitState(
                            (prev) => ({
                              ...prev,
                              patrimonioCompras: (prev.patrimonioCompras || []).map((x) =>
                                x.id === c.id
                                  ? {
                                      ...x,
                                      statusEntrega: e.target
                                        .value as PatrimonioCompra['statusEntrega'],
                                    }
                                  : x
                              ),
                            }),
                            'Status da compra atualizado.'
                          )
                        }
                        className="rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-semibold"
                      >
                        <option value="Pendente">Pendente</option>
                        <option value="Parcial">Parcial</option>
                        <option value="Completo">Completo</option>
                      </select>
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="text"
                        value={c.observacao}
                        onChange={(e) =>
                          onCommitState((prev) => ({
                            ...prev,
                            patrimonioCompras: (prev.patrimonioCompras || []).map((x) =>
                              x.id === c.id ? { ...x, observacao: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-full min-w-[180px] rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                      />
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onCommitState(
                            (prev) => ({
                              ...prev,
                              patrimonioCompras: (prev.patrimonioCompras || []).filter(
                                (x) => x.id !== c.id
                              ),
                            }),
                            'Item de compra removido.'
                          )
                        }
                        aria-label={`Remover ${c.item}`}
                        className="p-1 text-[#B91C1C] hover:bg-red-500/10 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Add Bem / Compra */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAddItem}
            className="w-full max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold">
                {subTab === 'bens' ? 'Cadastrar Bem Patrimonial' : 'Adicionar Item de Compra'}
              </h4>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {subTab === 'bens' ? (
              <>
                <input
                  type="text"
                  required
                  value={novoBem.tombamento}
                  onChange={(e) => setNovoBem((b) => ({ ...b, tombamento: e.target.value }))}
                  placeholder="Nº Tombamento (ex.: UFF-204110)"
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
                <input
                  type="text"
                  required
                  value={novoBem.descricao}
                  onChange={(e) => setNovoBem((b) => ({ ...b, descricao: e.target.value }))}
                  placeholder="Descrição do equipamento / mobiliário"
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
                <select
                  aria-label="Local / Sala do bem"
                  value={novoBem.local}
                  onChange={(e) => setNovoBem((b) => ({ ...b, local: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                >
                  {PATRIMONIO_SALAS_OFICIAIS.map((sala) => (
                    <option key={sala} value={sala}>
                      {sala}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={novoBem.observacao}
                  onChange={(e) => setNovoBem((b) => ({ ...b, observacao: e.target.value }))}
                  placeholder="Observações de manutenção"
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </>
            ) : (
              <>
                <input
                  type="text"
                  required
                  value={novaCompra.ano}
                  onChange={(e) => setNovaCompra((c) => ({ ...c, ano: e.target.value }))}
                  placeholder="Ano exercício (ex.: 2026)"
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
                {novaCompraCustomItem ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      required
                      value={novaCompra.item}
                      onChange={(e) => setNovaCompra((c) => ({ ...c, item: e.target.value }))}
                      placeholder="Digite a descrição do material / item"
                      className="flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setNovaCompraCustomItem(false);
                        setNovaCompra((c) => ({
                          ...c,
                          item: c.item || PATRIMONIO_MATERIAIS_PADRAO[0] || '',
                        }));
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[11px] font-semibold cursor-pointer"
                    >
                      Catálogo
                    </button>
                  </div>
                ) : (
                  <select
                    aria-label="Selecionar material para compra"
                    required
                    value={novaCompra.item}
                    onChange={(e) => {
                      if (e.target.value === '__CUSTOM__') {
                        setNovaCompraCustomItem(true);
                        setNovaCompra((c) => ({ ...c, item: '' }));
                        return;
                      }
                      setNovaCompra((c) => ({ ...c, item: e.target.value }));
                    }}
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                  >
                    <option value="">Selecione o material...</option>
                    {materiaisOptions.map((mat) => (
                      <option key={mat} value={mat}>
                        {mat}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Outro material (digitar)...</option>
                  </select>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Unidade do material"
                    value={novaCompra.unidade}
                    onChange={(e) => setNovaCompra((c) => ({ ...c, unidade: e.target.value }))}
                    className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                  >
                    {PATRIMONIO_UNIDADES_OFICIAIS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={novaCompra.qtdSolicitada}
                    onChange={(e) =>
                      setNovaCompra((c) => ({ ...c, qtdSolicitada: Number(e.target.value) || 1 }))
                    }
                    placeholder="Qtd Solicitada"
                    className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                  />
                </div>
                <input
                  type="text"
                  value={novaCompra.observacao}
                  onChange={(e) => setNovaCompra((c) => ({ ...c, observacao: e.target.value }))}
                  placeholder="Observações / Pregão"
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--brand)] text-white font-semibold cursor-pointer"
              >
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* A4 Print Preview Modal */}
      {printPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-5xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden my-4">
            <div className="px-5 py-3.5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2 bg-[var(--paper-0)]">
              <div>
                <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Pré-visualização A4 ·{' '}
                  {subTab === 'bens'
                    ? `Inventário Patrimonial (${localFilter})`
                    : `Lista de Compras (${anoFilter})`}
                </h4>
                <p className="text-[11px] text-[var(--ink-2)]">
                  Formato Paisagem (A4) com cabeçalho institucional SSN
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
                      'ssn-patrimonio-a4-sheet',
                      subTab === 'bens'
                        ? 'Inventário Patrimonial SSN/ESS'
                        : `Lista de Compras SSN (${anoFilter})`,
                      'landscape'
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
              <div id="ssn-patrimonio-a4-sheet" className="ssn-pp bg-white p-6 rounded shadow-sm mx-auto">
                <div className="ssn-pp-h">
                  <div>
                    <div className="ssn-pp-t">
                      {subTab === 'bens'
                        ? 'Inventário de Bens Patrimoniais'
                        : `Controle de Compras e Materiais · Exercício ${anoFilter}`}
                    </div>
                    <div className="ssn-pp-s">
                      UFF · Escola de Serviço Social · Departamento de Serviço Social de Niterói (SSN)
                    </div>
                  </div>
                  <div className="ssn-pp-m">
                    <div>
                      <strong>Filtro:</strong> {subTab === 'bens' ? localFilter : anoFilter}
                    </div>
                    <div>
                      <strong>Registros:</strong>{' '}
                      {subTab === 'bens' ? bensFiltrados.length : comprasFiltradas.length}
                    </div>
                  </div>
                </div>

                {subTab === 'bens' ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Tombamento</th>
                        <th>Descrição do Bem</th>
                        <th>Local / Sala</th>
                        <th>Conservação</th>
                        <th>Observações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bensFiltrados.map((b) => (
                        <tr key={b.id}>
                          <td className="font-semibold">{b.tombamento}</td>
                          <td>{b.descricao}</td>
                          <td>{b.local}</td>
                          <td className="font-semibold">{b.estadoConservacao}</td>
                          <td>{b.observacao || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>Ano</th>
                        <th>Item Solicitado</th>
                        <th>Unidade</th>
                        <th className="num">Solicitado</th>
                        <th className="num">Recebido</th>
                        <th>Status</th>
                        <th>Observações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comprasFiltradas.map((c) => (
                        <tr key={c.id}>
                          <td>{c.ano}</td>
                          <td className="font-semibold">{c.item}</td>
                          <td>{c.unidade}</td>
                          <td className="num">{c.qtdSolicitada}</td>
                          <td className="num">{c.qtdRecebida}</td>
                          <td className="font-semibold">{c.statusEntrega}</td>
                          <td>{c.observacao || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                <div className="ssn-pp-f">
                  <div>SSN · Controle de Patrimônio &amp; Compras</div>
                  <div>Emitido via Plataforma Departamento SSN Integrado</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
