import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowRightCircle,
  Check,
  ClipboardCheck,
  Copy,
  Edit3,
  FilePlus2,
  GitCompare,
  History,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  AfastamentoRegistro,
  ScdpRegistro,
  SeiProcesso,
  UnifiedOperationsState,
} from '../domain/types';
import { sortAfastamentosDesc } from '../domain/normalization';
import { resolverNomeDocenteCompleto } from '../domain/unification';
import {
  SEI_PENDENCIAS,
  UNIDADES_UFF,
  calcularDiasRestantesScdp,
  classificarUrgenciaSei,
  compararCaixaSei,
  consolidarSituacaoSei,
  diasDesdeEntradaSei,
  formatarMascaraSei,
  gerarRascunhoSemanalSei,
  ordenarScdpPorPcdpDesc,
  parseBlocoSeiImport,
} from '../domain/legacyModules';
import { executeElementPrint } from '../utils/printSheet';
import { useUrlTab } from '../hooks/useUrlTab';
import { DocenteSelectField } from './shared/EntityPickers';
import { EmptyState } from './shared/EmptyState';

interface SeiScdpViewProps {
  state: UnifiedOperationsState;
  docenteFilter: string;
  canEditAfastamentos?: boolean;
  hasGoogleToken?: boolean;
  isSyncingSheets?: boolean;
  onGoogleSignIn?: () => void;
  onPullFromSheets?: () => void;
  onRequestPushSei?: () => void;
  onRequestPushScdp?: () => void;
  onRequestPushAfastamentos?: () => void;
  onAdvanceSei: (
    processoId: number,
    field: 'vistoSSN' | 'cienciaChefia' | 'cienciaInteressado' | 'encaminhado'
  ) => void;
  onCommitState?: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onNotify?: (msg: string) => void;
}

type SeiSubView =
  | 'ativos'
  | 'encaminhados'
  | 'arquivados'
  | 'interessado'
  | 'movimentacoes'
  | 'historico';

export const SeiScdpView: React.FC<SeiScdpViewProps> = ({
  state,
  docenteFilter,
  canEditAfastamentos = true,
  hasGoogleToken,
  isSyncingSheets,
  onGoogleSignIn,
  onPullFromSheets,
  onRequestPushSei,
  onRequestPushScdp,
  onRequestPushAfastamentos,
  onAdvanceSei,
  onCommitState,
  onNotify,
}) => {
  const [tab, setTab] = useUrlTab<'sei' | 'scdp' | 'afastamentos'>(
    ['sei', 'scdp', 'afastamentos'],
    'sei'
  );

  // SEI states
  const [seiSubView, setSeiSubView] = useState<SeiSubView>('ativos');
  const [seiSearch, setSeiSearch] = useState('');
  const [pendenciaFilter, setPendenciaFilter] = useState<string>('TODAS');
  const [selectedSeiIds, setSelectedSeiIds] = useState<number[]>([]);
  const [bulkPendencia, setBulkPendencia] = useState<string>(SEI_PENDENCIAS[1]);
  const [detailSeiId, setDetailSeiId] = useState<number | null>(null);
  const [showNewSeiModal, setShowNewSeiModal] = useState(false);
  const [showLoteSeiModal, setShowLoteSeiModal] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [showRascunhoModal, setShowRascunhoModal] = useState(false);

  const [newSeiNum, setNewSeiNum] = useState('');
  const [newSeiAssunto, setNewSeiAssunto] = useState('');
  const [newSeiInteressado, setNewSeiInteressado] = useState('');
  const [newSeiDestino, setNewSeiDestino] = useState(UNIDADES_UFF[0]);
  const [newSeiPendencia, setNewSeiPendencia] = useState<string>('Nenhuma');
  const [loteRawText, setLoteRawText] = useState('');
  const [caixaRawText, setCaixaRawText] = useState('');

  // SCDP states
  const [scdpFilter, setScdpFilter] = useState<
    'todos' | 'afastamento' | 'prorrogacao' | 'ferias' | 'pendencias'
  >('todos');
  const [scdpModalMode, setScdpModalMode] = useState<'create' | 'edit' | 'prorrogar' | null>(null);
  const [editingScdp, setEditingScdp] = useState<ScdpRegistro | null>(null);
  const [afastAnoInicial, setAfastAnoInicial] = useState<number>(2020);
  const [afastModalMode, setAfastModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingAfast, setEditingAfast] = useState<AfastamentoRegistro | null>(null);
  const [afastForm, setAfastForm] = useState<Omit<AfastamentoRegistro, 'id'>>({
    ano: new Date().getFullYear(),
    docenteNome: state.docentes[0]?.nome || '',
    tipo: 'Licença Capacitação',
    inicio: `${new Date().getFullYear()}-03-01`,
    termino: `${new Date().getFullYear()}-06-30`,
    instituicao: 'UFF',
    status: 'Programado',
  });
  const [scdpForm, setScdpForm] = useState<Omit<ScdpRegistro, 'id'>>({
    docenteNome: state.docentes[0]?.nome || '',
    tipo: 'afastamento',
    inicio: '2026-12-01',
    termino: '2026-12-10',
    pcdp: '',
    numeroSei: '',
    local: '',
    instituicao: '',
    pendencia: 'Em acompanhamento',
    status: 'Em análise',
    enviarDoc: false,
    usufruida: false,
    observacoes: '',
    prazo: '2026-12-20',
    prazoProrrogacao: '',
    docForaPadrao: false,
    docForaPadraoMotivo: '',
  });

  // SEI Derived Data
  const seiBaseFiltrado = useMemo(() => {
    const q = seiSearch.trim().toLowerCase();
    return state.sei.filter((p) => {
      if (docenteFilter && p.interessado.toLowerCase() !== docenteFilter.toLowerCase()) return false;
      if (pendenciaFilter !== 'TODAS') {
        const atual = p.pendencia || 'Nenhuma';
        if (atual !== pendenciaFilter) return false;
      }
      if (!q) return true;
      return `${p.numero} ${p.interessado} ${p.assunto} ${p.unidadeEncaminhar} ${p.pendencia}`
        .toLowerCase()
        .includes(q);
    });
  }, [state.sei, docenteFilter, pendenciaFilter, seiSearch]);

  const seiAtivos = useMemo(
    () =>
      seiBaseFiltrado.filter(
        (p) => !p.arquivado && p.situacao !== 'Concluído' && !p.encaminhado
      ),
    [seiBaseFiltrado]
  );

  const seiEncaminhados = useMemo(
    () =>
      seiBaseFiltrado.filter(
        (p) => !p.arquivado && (p.situacao === 'Concluído' || p.encaminhado)
      ),
    [seiBaseFiltrado]
  );

  const seiArquivados = useMemo(
    () => seiBaseFiltrado.filter((p) => Boolean(p.arquivado)),
    [seiBaseFiltrado]
  );

  const seiKpis = useMemo(() => {
    const naoArquivados = state.sei.filter((p) => !p.arquivado);
    const ativos = naoArquivados.filter((p) => p.situacao !== 'Concluído' && !p.encaminhado);
    const criticos = ativos.filter((p) => classificarUrgenciaSei(p) === 'critico').length;
    const urgentes = ativos.filter((p) => classificarUrgenciaSei(p) === 'urgente').length;
    const prontos = ativos.filter((p) => p.situacao === 'Para encaminhar').length;
    const concluidos = naoArquivados.length - ativos.length;
    return { ativos: ativos.length, criticos, urgentes, prontos, concluidos };
  }, [state.sei]);

  const seiPorInteressado = useMemo(() => {
    const map = new Map<string, SeiProcesso[]>();
    for (const p of seiAtivos) {
      const key = p.interessado && p.interessado !== '—' ? p.interessado : 'Sem Interessado Nominal';
      const arr = map.get(key) || [];
      arr.push(p);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [seiAtivos]);

  const seiHistoricoConsolidado = useMemo(() => {
    const rows: { numero: string; assunto: string; data: string; desc: string; autor: string }[] = [];
    for (const p of state.sei) {
      for (const h of p.historico || []) {
        rows.push({ numero: p.numero, assunto: p.assunto, ...h });
      }
    }
    return rows.sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 40);
  }, [state.sei]);

  const seiMovimentacoesSemanas = useMemo(() => {
    const buckets: { label: string; count: number }[] = [];
    const now = new Date();
    for (let i = 7; i >= 0; i--) {
      const start = new Date(now);
      start.setDate(now.getDate() - i * 7 - 6);
      const end = new Date(now);
      end.setDate(now.getDate() - i * 7);
      const count = state.sei.filter((p) => {
        const dt = p.dataEncaminhamento || p.dataEntrada;
        const d = new Date(dt.slice(0, 10) + 'T12:00:00');
        return !Number.isNaN(d.getTime()) && d >= start && d <= end;
      }).length;
      buckets.push({
        label: `${String(end.getDate()).padStart(2, '0')}/${String(end.getMonth() + 1).padStart(2, '0')}`,
        count,
      });
    }
    return buckets;
  }, [state.sei]);

  const lotePreview = useMemo(
    () => parseBlocoSeiImport(loteRawText, state.sei),
    [loteRawText, state.sei]
  );

  const caixaDiff = useMemo(
    () => compararCaixaSei(caixaRawText, state.sei),
    [caixaRawText, state.sei]
  );

  const rascunhoSemanal = useMemo(() => gerarRascunhoSemanalSei(state.sei), [state.sei]);

  const detailProc = useMemo(
    () => state.sei.find((p) => p.id === detailSeiId) || null,
    [state.sei, detailSeiId]
  );

  // SCDP Derived Data
  const scdpOrdenados = useMemo(() => {
    const base = ordenarScdpPorPcdpDesc(state.scdp);
    return base.filter((s) => {
      if (docenteFilter && s.docenteNome.toLowerCase() !== docenteFilter.toLowerCase()) return false;
      if (scdpFilter === 'afastamento') return s.tipo === 'afastamento';
      if (scdpFilter === 'prorrogacao') return s.tipo === 'prorrogacao';
      if (scdpFilter === 'ferias') return s.tipo === 'ferias';
      if (scdpFilter === 'pendencias') {
        return s.status === 'Pendente' || s.docForaPadrao || (s.pendencia && s.pendencia !== 'Nenhuma');
      }
      return true;
    });
  }, [state.scdp, docenteFilter, scdpFilter]);

  const scdpCriticosCount = useMemo(
    () =>
      state.scdp.filter((s) => {
        if (s.status === 'Concluído' || s.status === 'Cancelado') return false;
        const info = calcularDiasRestantesScdp(s.prazoProrrogacao || s.prazo);
        return s.docForaPadrao || s.status === 'Pendente' || info.nivel === 'critico';
      }).length,
    [state.scdp]
  );

  const afastamentosCanonicalStats = useMemo(() => {
    let pendingCount = 0;
    const mapped = (state.afastamentos || []).map((a) => {
      const full = resolverNomeDocenteCompleto(a.docenteNome, state.docentes, state.docenteAliasMap);
      if (full && full !== a.docenteNome) pendingCount += 1;
      return { ...a, docenteNome: full || a.docenteNome };
    });
    return { mapped, pendingCount };
  }, [state.afastamentos, state.docentes, state.docenteAliasMap]);

  const afastamentosOrdenados = useMemo(() => {
    const list = sortAfastamentosDesc(afastamentosCanonicalStats.mapped);
    return docenteFilter
      ? list.filter((a) => a.docenteNome.toLowerCase() === docenteFilter.toLowerCase())
      : list;
  }, [afastamentosCanonicalStats, docenteFilter]);

  const handleEqualizarAfastamentos = () => {
    if (!onCommitState || afastamentosCanonicalStats.pendingCount === 0) return;
    const n = afastamentosCanonicalStats.pendingCount;
    onCommitState(
      (prev) => ({
        ...prev,
        afastamentos: prev.afastamentos.map((a) => {
          const full = resolverNomeDocenteCompleto(a.docenteNome, prev.docentes, prev.docenteAliasMap);
          return full && full !== a.docenteNome ? { ...a, docenteNome: full } : a;
        }),
      }),
      `${n} nome(s) equalizado(s) para o nome completo canônico em Afastamentos & Licenças.`
    );
  };

  const handleSaveAfastamento = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCommitState || !afastForm.docenteNome.trim()) return;
    if (afastModalMode === 'edit' && editingAfast) {
      onCommitState(
        (prev) => ({
          ...prev,
          afastamentos: prev.afastamentos.map((a) =>
            a.id === editingAfast.id ? { ...a, ...afastForm } : a
          ),
        }),
        `Afastamento de ${afastForm.docenteNome} atualizado.`
      );
    } else {
      const created: AfastamentoRegistro = {
        id: `AF-${Date.now()}`,
        ...afastForm,
      };
      onCommitState(
        (prev) => ({
          ...prev,
          afastamentos: [created, ...prev.afastamentos],
        }),
        `Afastamento de ${afastForm.docenteNome} adicionado.`
      );
    }
    setAfastModalMode(null);
    setEditingAfast(null);
  };

  const afastamentosFiltradosAno = useMemo(
    () => afastamentosOrdenados.filter((a) => (Number(a.ano) || 0) >= afastAnoInicial),
    [afastamentosOrdenados, afastAnoInicial]
  );

  // Handlers
  const updateSeiField = (id: number, patch: Partial<SeiProcesso>, histDesc?: string) => {
    if (!onCommitState) return;
    onCommitState(
      (prev) => ({
        ...prev,
        sei: prev.sei.map((p) => {
          if (p.id !== id) return p;
          const merged = { ...p, ...patch };
          merged.situacao = consolidarSituacaoSei(merged);
          if (histDesc) {
            merged.historico = [
              {
                data: new Date().toISOString().slice(0, 10),
                desc: histDesc,
                autor: 'Secretaria SSN',
              },
              ...(merged.historico || []),
            ];
          }
          return merged;
        }),
      }),
      histDesc || 'Processo SEI atualizado.'
    );
  };

  const handleBulkAction = (
    action:
      | 'pendencia'
      | 'vistoSSN'
      | 'cienciaChefia'
      | 'cienciaInteressado'
      | 'encaminhar'
      | 'arquivar'
      | 'desarquivar'
  ) => {
    if (!onCommitState || selectedSeiIds.length === 0) return;
    onCommitState((prev) => {
      const today = new Date().toISOString().slice(0, 10);
      return {
        ...prev,
        sei: prev.sei.map((p) => {
          if (!selectedSeiIds.includes(p.id)) return p;
          const next = { ...p };
          let desc = '';
          if (action === 'pendencia') {
            next.pendencia = bulkPendencia === 'Nenhuma' ? '' : bulkPendencia;
            desc = `Pendência em lote definida: ${bulkPendencia}`;
          } else if (action === 'vistoSSN') {
            next.vistoSSN = true;
            desc = 'Visto SSN aplicado em lote';
          } else if (action === 'cienciaChefia') {
            next.cienciaChefia = true;
            desc = 'Ciência da Chefia aplicada em lote';
          } else if (action === 'cienciaInteressado') {
            next.cienciaInteressado = true;
            desc = 'Ciência do Interessado aplicada em lote';
          } else if (action === 'encaminhar') {
            next.encaminhado = true;
            next.dataEncaminhamento = today;
            desc = 'Encaminhado em lote';
          } else if (action === 'arquivar') {
            next.arquivado = true;
            next.dataArquivamento = today;
            desc = 'Processo arquivado em lote';
          } else if (action === 'desarquivar') {
            next.arquivado = false;
            next.dataArquivamento = undefined;
            desc = 'Processo desarquivado/reativado em lote';
          }
          next.situacao = consolidarSituacaoSei(next);
          next.historico = [{ data: today, desc, autor: 'Ação em Lote' }, ...(next.historico || [])];
          return next;
        }),
      };
    }, `Ação em lote aplicada a ${selectedSeiIds.length} processo(s) SEI.`);
    setSelectedSeiIds([]);
  };

  const handleArchiveIds = (ids: number[], reason: string) => {
    if (!onCommitState || ids.length === 0) return;
    const idSet = new Set(ids);
    const today = new Date().toISOString().slice(0, 10);
    onCommitState(
      (prev) => ({
        ...prev,
        sei: prev.sei.map((p) =>
          idSet.has(p.id)
            ? {
                ...p,
                arquivado: true,
                dataArquivamento: today,
                historico: [
                  { data: today, desc: reason, autor: 'Secretaria SSN' },
                  ...(p.historico || []),
                ],
              }
            : p
        ),
      }),
      `${ids.length} processo(s) arquivado(s).`
    );
    setSelectedSeiIds((prev) => prev.filter((id) => !idSet.has(id)));
  };

  const handleCreateSei = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCommitState || !newSeiNum.trim() || !newSeiAssunto.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    onCommitState((prev) => {
      const nextId = prev.sei.reduce((m, p) => Math.max(m, p.id), 0) + 1;
      const novo: SeiProcesso = {
        id: nextId,
        numero: newSeiNum.trim(),
        assunto: newSeiAssunto.trim(),
        interessado: newSeiInteressado.trim() || '—',
        dataEntrada: today,
        unidade: 'SSN - Departamento de Serviço Social de Niterói',
        descricao: newSeiAssunto.trim(),
        situacao: 'Em andamento',
        pendencia: newSeiPendencia === 'Nenhuma' ? '' : newSeiPendencia,
        unidadeEncaminhar: newSeiDestino,
        unidadeOrigem: 'ESS - Escola de Serviço Social',
        vistoSSN: false,
        cienciaChefia: false,
        cienciaInteressado: false,
        encaminhado: false,
        dataEncaminhamento: '',
        observacoes: '',
        historico: [{ data: today, desc: 'Processo cadastrado no Controle SEI', autor: 'Secretaria SSN' }],
      };
      return { ...prev, sei: [novo, ...prev.sei] };
    }, `Processo SEI ${newSeiNum} adicionado.`);
    setNewSeiNum('');
    setNewSeiAssunto('');
    setNewSeiInteressado('');
    setShowNewSeiModal(false);
  };

  const handleConfirmLoteImport = () => {
    if (!onCommitState) return;
    const novos = lotePreview.filter((r) => !r.jaExiste);
    if (novos.length === 0) return;
    onCommitState((prev) => {
      let maxId = prev.sei.reduce((m, p) => Math.max(m, p.id), 0);
      const created: SeiProcesso[] = novos.map((r) => {
        maxId += 1;
        return {
          id: maxId,
          numero: r.numero,
          assunto: r.assunto,
          interessado: r.interessado,
          dataEntrada: r.dataEntrada,
          unidade: r.unidade,
          descricao: r.assunto,
          situacao: 'Em andamento',
          pendencia: '',
          unidadeEncaminhar: r.unidade,
          unidadeOrigem: 'Caixa SEI',
          vistoSSN: false,
          cienciaChefia: false,
          cienciaInteressado: false,
          encaminhado: false,
          dataEncaminhamento: '',
          observacoes: 'Importado via bloco do Controle SEI.',
          historico: [{ data: r.dataEntrada, desc: 'Inserido em lote via Controle SEI', autor: 'Secretaria SSN' }],
        };
      });
      return { ...prev, sei: [...created, ...prev.sei] };
    }, `${novos.length} processo(s) importado(s) do bloco SEI.`);
    setLoteRawText('');
    setShowLoteSeiModal(false);
  };

  const openScdpModal = (mode: 'create' | 'edit' | 'prorrogar', item?: ScdpRegistro) => {
    setScdpModalMode(mode);
    setEditingScdp(item || null);
    if (item && (mode === 'edit' || mode === 'prorrogar')) {
      setScdpForm({
        docenteNome: item.docenteNome,
        tipo: mode === 'prorrogar' ? 'prorrogacao' : item.tipo,
        inicio: item.inicio,
        termino: item.termino,
        pcdp: item.pcdp,
        numeroSei: item.numeroSei,
        local: item.local,
        instituicao: item.instituicao,
        pendencia: mode === 'prorrogar' ? 'Aguardando homologação de prorrogação' : item.pendencia,
        status: mode === 'prorrogar' ? 'Em análise' : item.status,
        enviarDoc: item.enviarDoc,
        usufruida: item.usufruida,
        observacoes: item.observacoes,
        prazo: item.prazo,
        prazoProrrogacao: item.prazoProrrogacao || item.prazo,
        docForaPadrao: item.docForaPadrao,
        docForaPadraoMotivo: item.docForaPadraoMotivo || '',
      });
    } else {
      setScdpForm({
        docenteNome: state.docentes[0]?.nome || '',
        tipo: 'afastamento',
        inicio: new Date().toISOString().slice(0, 10),
        termino: new Date().toISOString().slice(0, 10),
        pcdp: '000001/26',
        numeroSei: '',
        local: '',
        instituicao: '',
        pendencia: 'Nenhuma',
        status: 'Em análise',
        enviarDoc: false,
        usufruida: false,
        observacoes: '',
        prazo: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        prazoProrrogacao: '',
        docForaPadrao: false,
        docForaPadraoMotivo: '',
      });
    }
  };

  const handleSaveScdp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCommitState || !scdpForm.docenteNome.trim() || !scdpForm.pcdp.trim()) return;
    if (scdpModalMode === 'edit' && editingScdp) {
      onCommitState(
        (prev) => ({
          ...prev,
          scdp: prev.scdp.map((s) => (s.id === editingScdp.id ? { ...scdpForm, id: s.id } : s)),
        }),
        `Registro SCDP ${scdpForm.pcdp} atualizado.`
      );
    } else if (scdpModalMode === 'prorrogar' && editingScdp) {
      onCommitState(
        (prev) => ({
          ...prev,
          scdp: prev.scdp.map((s) =>
            s.id === editingScdp.id
              ? {
                  ...scdpForm,
                  id: s.id,
                  tipo: 'prorrogacao',
                  observacoes: `${scdpForm.observacoes ? `${scdpForm.observacoes} · ` : ''}Prorrogado até ${scdpForm.prazoProrrogacao || scdpForm.prazo}`,
                }
              : s
          ),
        }),
        `Prorrogação registrada na PCDP ${scdpForm.pcdp}.`
      );
    } else {
      onCommitState(
        (prev) => ({
          ...prev,
          scdp: [{ ...scdpForm, id: `SCDP-${Date.now()}` }, ...prev.scdp],
        }),
        `Novo processo SCDP (${scdpForm.pcdp}) cadastrado.`
      );
    }
    setScdpModalMode(null);
  };

  const toggleAllVisibleSei = () => {
    const list =
      seiSubView === 'arquivados'
        ? seiArquivados
        : seiSubView === 'encaminhados'
        ? seiEncaminhados
        : seiAtivos;
    const visibleIds = list.map((p) => p.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSeiIds.includes(id));
    setSelectedSeiIds(allSelected ? [] : visibleIds);
  };

  return (
    <div className="space-y-5">
      {/* Module Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--paper-1)] border border-[var(--hairline)]">
          {[
            { id: 'sei', label: `Processos SEI (${state.sei.length})` },
            { id: 'scdp', label: `SCDP / PCDP (${state.scdp.length})` },
            { id: 'afastamentos', label: `Afastamentos & Licenças (${state.afastamentos.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[var(--brand)] text-white'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasGoogleToken && onGoogleSignIn ? (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>Conectar &amp; Ler SEI</span>
            </button>
          ) : (
            <>
              {onPullFromSheets && (
                <button
                  type="button"
                  onClick={onPullFromSheets}
                  disabled={isSyncingSheets}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                  <span>{isSyncingSheets ? 'Recebendo...' : 'Receber SEI/SCDP'}</span>
                </button>
              )}
              {tab === 'sei' && onRequestPushSei && (
                <button
                  type="button"
                  onClick={onRequestPushSei}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Salvar SEI no Sheets</span>
                </button>
              )}
              {tab === 'scdp' && onRequestPushScdp && (
                <button
                  type="button"
                  onClick={onRequestPushScdp}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Salvar SCDP no Sheets</span>
                </button>
              )}
              {tab === 'afastamentos' && onRequestPushAfastamentos && (
                <button
                  type="button"
                  onClick={onRequestPushAfastamentos}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Salvar Afastamentos no Sheets</span>
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() =>
              executeElementPrint(
                'ssn-sei-scdp-print',
                tab === 'sei'
                  ? 'Controle de Processos SEI · SSN/UFF'
                  : tab === 'scdp'
                  ? 'Controle SCDP / PCDP · SSN/UFF'
                  : 'Afastamentos e Licenças · SSN/UFF',
                'landscape'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Aba</span>
          </button>
        </div>
      </div>

      {/* TAB 1: PROCESSOS SEI */}
      {tab === 'sei' && (
        <div id="ssn-sei-scdp-print" className="space-y-4">
          {/* SEI KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] text-[var(--ink-2)]">Em Curso (Ativos)</div>
              <div className="font-serif-editorial text-xl font-semibold text-[var(--ink-0)] tabular-nums">
                {seiKpis.ativos}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] text-[var(--ink-2)]">Críticos (&gt;45 dias)</div>
              <div className="font-serif-editorial text-xl font-semibold text-[#B91C1C] dark:text-[#FCA5A5] tabular-nums">
                {seiKpis.criticos}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] text-[var(--ink-2)]">Urgentes / Sem Ciência</div>
              <div className="font-serif-editorial text-xl font-semibold text-[#B45309] dark:text-[var(--gold-ink)] tabular-nums">
                {seiKpis.urgentes}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] text-[var(--ink-2)]">Prontos p/ Encaminhar</div>
              <div className="font-serif-editorial text-xl font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] tabular-nums">
                {seiKpis.prontos}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] text-[var(--ink-2)]">Encaminhados / Concluídos</div>
              <div className="font-serif-editorial text-xl font-semibold text-[var(--ink-0)] tabular-nums">
                {seiKpis.concluidos}
              </div>
            </div>
          </div>

          {/* SEI Toolbar: Subviews + Actions */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)]">
                {[
                  { id: 'ativos', label: `Ativos (${seiAtivos.length})` },
                  { id: 'encaminhados', label: `Encaminhados (${seiEncaminhados.length})` },
                  { id: 'arquivados', label: `Arquivados (${seiArquivados.length})` },
                  { id: 'interessado', label: 'Por Interessado' },
                  { id: 'movimentacoes', label: 'Movimentações (8 sem.)' },
                  { id: 'historico', label: 'Histórico' },
                ].map((sv) => (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => {
                      setSeiSubView(sv.id as SeiSubView);
                      setSelectedSeiIds([]);
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                      seiSubView === sv.id
                        ? 'bg-[var(--brand)] text-white'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                    }`}
                  >
                    {sv.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewSeiModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo SEI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowLoteSeiModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Inserir do Controle</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCompareModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>Comparar Caixa SEI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRascunhoModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Rascunho Semanal</span>
                </button>
              </div>
            </div>

            {/* Search & 7-Pendencia Filter */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                aria-label="Buscar processo SEI"
                value={seiSearch}
                onChange={(e) => setSeiSearch(e.target.value)}
                placeholder="Buscar por nº SEI, interessado, assunto ou destino..."
                className="flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 text-xs text-[var(--ink-0)]"
              />
              <select
                aria-label="Filtrar por pendência SEI"
                value={pendenciaFilter}
                onChange={(e) => setPendenciaFilter(e.target.value)}
                className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs text-[var(--ink-0)]"
              >
                <option value="TODAS">Todas as pendências</option>
                {SEI_PENDENCIAS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {/* Bulk Selection Bar */}
            {selectedSeiIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--gold)]/50 bg-[var(--gold-soft)] px-3 py-2 text-xs">
                <span className="font-semibold text-[var(--ink-0)] tabular-nums">
                  {selectedSeiIds.length} processo(s) selecionado(s)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {seiSubView === 'arquivados' ? (
                    <button
                      type="button"
                      onClick={() => handleBulkAction('desarquivar')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--brand)] text-white font-semibold cursor-pointer"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      <span>Desarquivar / Reativar</span>
                    </button>
                  ) : (
                    <>
                      <select
                        aria-label="Pendência em lote"
                        value={bulkPendencia}
                        onChange={(e) => setBulkPendencia(e.target.value)}
                        className="rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1 text-xs"
                      >
                        {SEI_PENDENCIAS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleBulkAction('pendencia')}
                        className="px-2.5 py-1 rounded-md bg-[var(--paper-1)] border border-[var(--hairline)] font-semibold cursor-pointer"
                      >
                        Aplicar Pendência
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkAction('vistoSSN')}
                        className="px-2.5 py-1 rounded-md bg-[var(--brand)] text-white font-semibold cursor-pointer"
                      >
                        Visto SSN
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkAction('cienciaChefia')}
                        className="px-2.5 py-1 rounded-md bg-[var(--brand)] text-white font-semibold cursor-pointer"
                      >
                        Ciência Chefia
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkAction('encaminhar')}
                        className="px-2.5 py-1 rounded-md bg-[var(--gold)] text-[#111D13] font-semibold cursor-pointer"
                      >
                        Encaminhar Lote
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkAction('arquivar')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-0)] font-semibold cursor-pointer"
                      >
                        <Archive className="w-3 h-3" />
                        <span>Arquivar</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedSeiIds([])}
                    className="px-2 py-1 text-[var(--ink-2)] hover:text-[var(--ink-0)] cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </div>
            )}

            {/* Subview: Ativos */}
            {seiSubView === 'ativos' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                      <th className="py-2 pr-2">
                        <input
                          type="checkbox"
                          aria-label="Selecionar todos os processos ativos"
                          checked={
                            seiAtivos.length > 0 &&
                            seiAtivos.every((p) => selectedSeiIds.includes(p.id))
                          }
                          onChange={toggleAllVisibleSei}
                        />
                      </th>
                      <th className="py-2 pr-3 font-semibold">Processo SEI</th>
                      <th className="py-2 pr-3 font-semibold">Interessado & Assunto</th>
                      <th className="py-2 pr-3 font-semibold">Destino</th>
                      <th className="py-2 pr-3 font-semibold">Pendência</th>
                      <th className="py-2 text-right font-semibold">Etapas do Fluxo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {seiAtivos.map((proc) => {
                      const urg = classificarUrgenciaSei(proc);
                      const dias = diasDesdeEntradaSei(proc.dataEntrada);
                      const isChecked = selectedSeiIds.includes(proc.id);
                      return (
                        <tr
                          key={proc.id}
                          className={`hover:bg-[var(--paper-0)] ${
                            urg === 'critico'
                              ? 'bg-red-500/5'
                              : urg === 'urgente'
                              ? 'bg-amber-500/5'
                              : ''
                          }`}
                        >
                          <td className="py-3 pr-2 align-top">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar SEI ${proc.numero}`}
                              checked={isChecked}
                              onChange={() =>
                                setSelectedSeiIds((prev) =>
                                  isChecked ? prev.filter((i) => i !== proc.id) : [...prev, proc.id]
                                )
                              }
                            />
                          </td>
                          <td className="py-3 pr-3 font-mono-code font-medium text-[var(--ink-0)] whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setDetailSeiId(proc.id)}
                              className="hover:underline text-left cursor-pointer"
                            >
                              {proc.numero}
                            </button>
                            <div className="text-[11px] font-sans text-[var(--ink-2)]">
                              Entrada {proc.dataEntrada} · {dias}d
                              {urg === 'critico' ? ' (Crítico)' : urg === 'urgente' ? ' (Urgente)' : ''}
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <div className="font-semibold text-[var(--ink-0)]">{proc.interessado}</div>
                            <div className="text-[11px] text-[var(--ink-2)]">{proc.assunto}</div>
                            <div className="text-[11px] text-[var(--accent-text)] dark:text-[var(--accent-text)] font-medium">
                              {proc.situacao}
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <select
                              aria-label={`Destino do SEI ${proc.numero}`}
                              value={proc.unidadeEncaminhar}
                              onChange={(e) =>
                                updateSeiField(
                                  proc.id,
                                  { unidadeEncaminhar: e.target.value },
                                  `Unidade destino alterada para ${e.target.value}`
                                )
                              }
                              className="rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] max-w-[190px]"
                            >
                              <option value="">A definir</option>
                              {!UNIDADES_UFF.includes(proc.unidadeEncaminhar) &&
                                proc.unidadeEncaminhar && (
                                  <option value={proc.unidadeEncaminhar}>
                                    {proc.unidadeEncaminhar}
                                  </option>
                                )}
                              {UNIDADES_UFF.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 pr-3">
                            <select
                              aria-label={`Pendência do SEI ${proc.numero}`}
                              value={proc.pendencia || 'Nenhuma'}
                              onChange={(e) =>
                                updateSeiField(
                                  proc.id,
                                  { pendencia: e.target.value === 'Nenhuma' ? '' : e.target.value },
                                  `Pendência definida: ${e.target.value}`
                                )
                              }
                              className="rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] max-w-[190px]"
                            >
                              {SEI_PENDENCIAS.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => onAdvanceSei(proc.id, 'vistoSSN')}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                  proc.vistoSSN
                                    ? 'bg-[var(--brand)] text-white border-[var(--brand)]'
                                    : 'bg-[var(--paper-0)] text-[var(--ink-2)] border-[var(--hairline)]'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                Visto
                              </button>
                              <button
                                type="button"
                                onClick={() => onAdvanceSei(proc.id, 'cienciaChefia')}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                  proc.cienciaChefia
                                    ? 'bg-[var(--brand)] text-white border-[var(--brand)]'
                                    : 'bg-[var(--paper-0)] text-[var(--ink-2)] border-[var(--hairline)]'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                Chefia
                              </button>
                              <button
                                type="button"
                                onClick={() => onAdvanceSei(proc.id, 'cienciaInteressado')}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                  proc.cienciaInteressado
                                    ? 'bg-[var(--brand)] text-white border-[var(--brand)]'
                                    : 'bg-[var(--paper-0)] text-[var(--ink-2)] border-[var(--hairline)]'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                Interessado
                              </button>
                              <button
                                type="button"
                                onClick={() => onAdvanceSei(proc.id, 'encaminhado')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--gold)] hover:text-[#111D13] text-[11px] font-semibold cursor-pointer"
                              >
                                <ArrowRightCircle className="w-3 h-3" />
                                Encaminhar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleArchiveIds(
                                    [proc.id],
                                    'Processo arquivado manualmente na aba Ativos'
                                  )
                                }
                                aria-label={`Arquivar SEI ${proc.numero}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-2)] hover:text-[var(--ink-0)] hover:bg-[var(--paper-2)] text-[11px] font-semibold cursor-pointer"
                              >
                                <Archive className="w-3 h-3" />
                                Arquivar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {seiAtivos.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-4">
                          <EmptyState
                            compact
                            title="Nenhum processo SEI ativo encontrado"
                            description="Ajuste a busca ou o filtro de pendência para visualizar outros registros."
                          />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Subview: Encaminhados */}
            {seiSubView === 'encaminhados' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                      <th className="py-2 pr-3 font-semibold">Processo SEI</th>
                      <th className="py-2 pr-3 font-semibold">Interessado & Assunto</th>
                      <th className="py-2 pr-3 font-semibold">Encaminhado para</th>
                      <th className="py-2 pr-3 font-semibold">Data</th>
                      <th className="py-2 text-right font-semibold">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {seiEncaminhados.map((p) => (
                      <tr key={p.id} className="hover:bg-[var(--paper-0)]">
                        <td className="py-2.5 pr-3 font-mono-code font-medium">{p.numero}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold">{p.interessado}</div>
                          <div className="text-[11px] text-[var(--ink-2)]">{p.assunto}</div>
                        </td>
                        <td className="py-2.5 pr-3">{p.unidadeEncaminhar || '—'}</td>
                        <td className="py-2.5 pr-3">{p.dataEncaminhamento || p.dataEntrada}</td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateSeiField(
                                  p.id,
                                  { encaminhado: false, dataEncaminhamento: '' },
                                  'Processo reativado na caixa de ativos'
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] text-xs font-semibold hover:bg-[var(--paper-2)] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reativar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleArchiveIds(
                                  [p.id],
                                  'Processo arquivado a partir de Encaminhados'
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] text-xs font-semibold hover:bg-[var(--paper-2)] cursor-pointer"
                            >
                              <Archive className="w-3 h-3" />
                              <span>Arquivar</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Subview: Arquivados */}
            {seiSubView === 'arquivados' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                      <th className="py-2 pr-2">
                        <input
                          type="checkbox"
                          aria-label="Selecionar todos os processos arquivados"
                          checked={
                            seiArquivados.length > 0 &&
                            seiArquivados.every((p) => selectedSeiIds.includes(p.id))
                          }
                          onChange={toggleAllVisibleSei}
                        />
                      </th>
                      <th className="py-2 pr-3 font-semibold">Processo SEI</th>
                      <th className="py-2 pr-3 font-semibold">Interessado & Assunto</th>
                      <th className="py-2 pr-3 font-semibold">Arquivado em</th>
                      <th className="py-2 text-right font-semibold">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {seiArquivados.map((p) => {
                      const isChecked = selectedSeiIds.includes(p.id);
                      return (
                        <tr key={p.id} className="hover:bg-[var(--paper-0)]">
                          <td className="py-2.5 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar arquivado SEI ${p.numero}`}
                              checked={isChecked}
                              onChange={() =>
                                setSelectedSeiIds((prev) =>
                                  isChecked ? prev.filter((i) => i !== p.id) : [...prev, p.id]
                                )
                              }
                            />
                          </td>
                          <td className="py-2.5 pr-3 font-mono-code font-medium">
                            <button
                              type="button"
                              onClick={() => setDetailSeiId(p.id)}
                              className="hover:underline text-left cursor-pointer"
                            >
                              {p.numero}
                            </button>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold">{p.interessado}</div>
                            <div className="text-[11px] text-[var(--ink-2)]">{p.assunto}</div>
                          </td>
                          <td className="py-2.5 pr-3">{p.dataArquivamento || '—'}</td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                updateSeiField(
                                  p.id,
                                  { arquivado: false, dataArquivamento: undefined },
                                  'Processo desarquivado e reativado'
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--brand)] text-white text-xs font-semibold hover:bg-[var(--brand-2)] cursor-pointer"
                            >
                              <ArchiveRestore className="w-3 h-3" />
                              <span>Desarquivar / Reativar</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {seiArquivados.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-4">
                          <EmptyState
                            compact
                            title="Nenhum processo SEI arquivado"
                            description="Use o botão Arquivar ou a comparação com a Caixa SEI para mover processos concluídos."
                          />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Subview: Por Interessado */}
            {seiSubView === 'interessado' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {seiPorInteressado.map(([interessado, list]) => (
                  <div
                    key={interessado}
                    className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-[var(--ink-0)]">{interessado}</span>
                      <span className="text-[11px] font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] tabular-nums">
                        {list.length} processo(s)
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--hairline)]">
                      {list.map((p) => (
                        <div key={p.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setDetailSeiId(p.id)}
                            className="font-mono-code text-[var(--ink-0)] hover:underline cursor-pointer"
                          >
                            {p.numero}
                          </button>
                          <span className="text-[var(--ink-2)] truncate flex-1">{p.assunto}</span>
                          <span className="font-medium text-[var(--ink-1)] shrink-0">{p.situacao}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Subview: Movimentações (8 Semanas) */}
            {seiSubView === 'movimentacoes' && (
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-4">
                <div className="text-xs font-semibold text-[var(--ink-0)] mb-3">
                  Volume de Tramitações SEI · Últimas 8 Semanas
                </div>
                <div className="grid grid-cols-8 gap-2 items-end h-36 pt-4 border-b border-[var(--hairline)] pb-2">
                  {seiMovimentacoesSemanas.map((b) => {
                    const max = Math.max(...seiMovimentacoesSemanas.map((x) => x.count), 1);
                    const h = Math.max(8, Math.round((b.count / max) * 88));
                    return (
                      <div key={b.label} className="flex flex-col items-center gap-1">
                        <span className="text-[11px] font-semibold tabular-nums">{b.count}</span>
                        <div
                          className="w-6 rounded-t bg-[var(--brand)]"
                          style={{ height: `${h}px` }}
                          title={`${b.label}: ${b.count}`}
                        />
                        <span className="text-[10px] text-[var(--ink-2)] tabular-nums">{b.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Subview: Histórico */}
            {seiSubView === 'historico' && (
              <div className="divide-y divide-[var(--hairline)] max-h-80 overflow-y-auto">
                {seiHistoricoConsolidado.map((ev, i) => (
                  <div key={`${ev.numero}-${i}`} className="py-2 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <span className="font-mono-code font-semibold text-[var(--ink-0)]">{ev.numero}</span>{' '}
                      <span className="text-[var(--ink-1)]">— {ev.desc}</span>
                      <div className="text-[11px] text-[var(--ink-2)]">{ev.assunto}</div>
                    </div>
                    <div className="text-[11px] text-[var(--ink-2)] whitespace-nowrap tabular-nums">
                      {ev.data} · {ev.autor}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SCDP / PCDP */}
      {tab === 'scdp' && (
        <div id="ssn-sei-scdp-print" className="space-y-4">
          {scdpCriticosCount > 0 && (
            <div className="rounded-xl border border-red-600/40 bg-red-500/10 p-3.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-red-800 dark:text-red-300 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {scdpCriticosCount} PCDP(s) com prazo vencido/crítico (&le; 5 dias), pendência aberta ou documento fora do padrão.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setScdpFilter('pendencias')}
                className="px-2.5 py-1 rounded-md bg-red-700 text-white font-semibold cursor-pointer shrink-0"
              >
                Ver Pendências
              </button>
            </div>
          )}

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Controle SCDP · Afastamentos, Prorrogações & Férias
                </h3>
                <div className="text-xs text-[var(--ink-2)]">
                  Ordenação automática decrescente por número de PCDP e contagem regressiva de prestação de contas.
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)]">
                  {[
                    { id: 'todos', label: 'Todos' },
                    { id: 'afastamento', label: 'Afastamentos' },
                    { id: 'prorrogacao', label: 'Prorrogações' },
                    { id: 'ferias', label: 'Férias' },
                    { id: 'pendencias', label: 'Pendências' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setScdpFilter(f.id as typeof scdpFilter)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                        scdpFilter === f.id
                          ? 'bg-[var(--brand)] text-white'
                          : 'text-[var(--ink-2)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => openScdpModal('create')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo SCDP</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                    <th className="py-2 pr-3 font-semibold">PCDP / Tipo</th>
                    <th className="py-2 pr-3 font-semibold">Docente</th>
                    <th className="py-2 pr-3 font-semibold">Período & Destino</th>
                    <th className="py-2 pr-3 font-semibold">Processo SEI</th>
                    <th className="py-2 pr-3 font-semibold">Prazo Prestação</th>
                    <th className="py-2 pr-3 font-semibold">Status & Conformidade</th>
                    <th className="py-2 text-right font-semibold">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {scdpOrdenados.map((s) => {
                    const countdown = calcularDiasRestantesScdp(s.prazoProrrogacao || s.prazo);
                    return (
                      <tr key={s.id} className="hover:bg-[var(--paper-0)]">
                        <td className="py-2.5 pr-3">
                          <div className="font-mono-code font-semibold text-[var(--ink-0)]">
                            {s.pcdp}
                          </div>
                          <div className="text-[11px] uppercase text-[var(--ink-2)]">{s.tipo}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-[var(--ink-0)]">
                          {s.docenteNome}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--ink-1)]">
                          <div>
                            {s.inicio} → {s.termino}
                          </div>
                          <div className="text-[11px] text-[var(--ink-2)]">
                            {s.local} {s.instituicao ? `(${s.instituicao})` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono-code">{s.numeroSei || '—'}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium">{s.prazoProrrogacao || s.prazo || '—'}</div>
                          <div
                            className={`text-[11px] font-semibold ${
                              countdown.nivel === 'critico'
                                ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                                : countdown.nivel === 'atencao'
                                ? 'text-[#B45309] dark:text-[var(--gold-ink)]'
                                : 'text-[var(--accent-text)] dark:text-[var(--accent-text)]'
                            }`}
                          >
                            {countdown.label}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-[var(--ink-0)]">
                            {s.status} · {s.pendencia || 'Sem pendência'}
                          </div>
                          {s.docForaPadrao && (
                            <div className="text-[11px] text-[#B91C1C] dark:text-[#FCA5A5]">
                              Fora do padrão: {s.docForaPadraoMotivo}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openScdpModal('edit', s)}
                              aria-label={`Editar PCDP ${s.pcdp}`}
                              className="p-1.5 rounded-md border border-[var(--hairline)] hover:bg-[var(--paper-2)] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openScdpModal('prorrogar', s)}
                              className="px-2 py-1 text-[11px] font-semibold rounded-md border border-[var(--hairline)] hover:bg-[var(--paper-2)] cursor-pointer"
                            >
                              Prorrogar
                            </button>
                            {onCommitState && (
                              <button
                                type="button"
                                onClick={() =>
                                  onCommitState(
                                    (prev) => ({
                                      ...prev,
                                      scdp: prev.scdp.filter((item) => item.id !== s.id),
                                    }),
                                    `PCDP ${s.pcdp} removida.`
                                  )
                                }
                                aria-label={`Excluir PCDP ${s.pcdp}`}
                                className="p-1.5 rounded-md border border-[var(--hairline)] text-[#B91C1C] hover:bg-red-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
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

      {/* TAB 3: AFASTAMENTOS & LICENÇAS */}
      {tab === 'afastamentos' && (
        <div
          id="ssn-sei-scdp-print"
          className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3"
        >
          {!canEditAfastamentos && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Modo Somente Leitura: consulta de afastamentos liberada para planejamento; edição reservada à Chefia / Secretaria.
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)] mb-1">
                Afastamentos & Licenças (Ordem Decrescente por Ano)
              </h3>
              <p className="text-xs text-[var(--ink-2)]">
                Exibição priorizada do ano mais recente/futuro para o mais antigo, com nomes equalizados ao cadastro completo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canEditAfastamentos && onCommitState && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAfast(null);
                    setAfastForm({
                      ano: new Date().getFullYear(),
                      docenteNome: state.docentes[0]?.nome || '',
                      tipo: 'Licença Capacitação',
                      inicio: `${new Date().getFullYear()}-03-01`,
                      termino: `${new Date().getFullYear()}-06-30`,
                      instituicao: 'UFF',
                      status: 'Programado',
                    });
                    setAfastModalMode('create');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar afastamento</span>
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs font-semibold">
                <span className="text-[var(--ink-2)]">A partir de:</span>
                <input
                  type="number"
                  aria-label="Ano inicial para filtro e impressão de afastamentos"
                  value={afastAnoInicial}
                  onChange={(e) => setAfastAnoInicial(Number(e.target.value) || 2000)}
                  min={2000}
                  max={2100}
                  className="w-16 bg-transparent font-bold text-[var(--ink-0)] outline-none tabular-nums"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  executeElementPrint(
                    'ssn-sei-scdp-print',
                    `Afastamentos e Licenças SSN (a partir de ${afastAnoInicial})`,
                    'landscape'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir por ano ({afastamentosFiltradosAno.length})</span>
              </button>
              {canEditAfastamentos && onCommitState && afastamentosCanonicalStats.pendingCount > 0 && (
                <button
                  type="button"
                  onClick={handleEqualizarAfastamentos}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Equalizar {afastamentosCanonicalStats.pendingCount} nome(s)</span>
                </button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                  <th className="py-2 pr-3 font-semibold">Ano</th>
                  <th className="py-2 pr-3 font-semibold">Docente</th>
                  <th className="py-2 pr-3 font-semibold">Modalidade</th>
                  <th className="py-2 pr-3 font-semibold">Vigência</th>
                  <th className="py-2 pr-3 font-semibold">Instituição</th>
                  <th className="py-2 pr-3 font-semibold">Situação</th>
                  {canEditAfastamentos && onCommitState && (
                    <th className="py-2 text-right font-semibold">Ações</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {afastamentosFiltradosAno.map((a) => (
                  <tr key={a.id} className="hover:bg-[var(--paper-0)]">
                    <td className="py-2.5 pr-3 font-semibold">{a.ano}</td>
                    <td className="py-2.5 pr-3 font-medium text-[var(--ink-0)]">{a.docenteNome}</td>
                    <td className="py-2.5 pr-3">{a.tipo}</td>
                    <td className="py-2.5 pr-3">
                      {a.inicio} → {a.termino}
                    </td>
                    <td className="py-2.5 pr-3">{a.instituicao}</td>
                    <td className="py-2.5 pr-3 font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                      {a.status}
                    </td>
                    {canEditAfastamentos && onCommitState && (
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAfast(a);
                            setAfastForm({
                              ano: a.ano,
                              docenteNome: a.docenteNome,
                              tipo: a.tipo,
                              inicio: a.inicio,
                              termino: a.termino,
                              instituicao: a.instituicao,
                              status: a.status,
                              plenaria: a.plenaria,
                            });
                            setAfastModalMode('edit');
                          }}
                          aria-label={`Editar afastamento de ${a.docenteNome}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-2 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Editar</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {afastamentosFiltradosAno.length === 0 && (
                  <tr>
                    <td
                      colSpan={canEditAfastamentos && onCommitState ? 7 : 6}
                      className="py-6 text-center text-xs text-[var(--ink-2)]"
                    >
                      Nenhum afastamento registrado a partir de {afastAnoInicial}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Adicionar / Editar Afastamento */}
      {afastModalMode && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/50 p-4 pt-8 sm:pt-4 overflow-y-auto">
          <form
            onSubmit={handleSaveAfastamento}
            className="w-full max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold">
                {afastModalMode === 'edit' ? 'Editar afastamento' : 'Novo afastamento'}
              </h4>
              <button
                type="button"
                onClick={() => setAfastModalMode(null)}
                aria-label="Fechar modal"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="font-semibold block mb-1">Ano</span>
                <input
                  type="number"
                  required
                  value={afastForm.ano}
                  onChange={(e) => setAfastForm((f) => ({ ...f, ano: Number(e.target.value) || 2026 }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                />
              </label>
              <label className="block">
                <span className="font-semibold block mb-1">Situação</span>
                <select
                  value={afastForm.status}
                  onChange={(e) =>
                    setAfastForm((f) => ({ ...f, status: e.target.value as AfastamentoRegistro['status'] }))
                  }
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                >
                  {['Programado', 'Ativo', 'Concluído', 'Cancelado'].map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="text-xs">
              <span className="font-semibold block mb-1">Docente</span>
              <DocenteSelectField
                value={afastForm.docenteNome}
                onChange={(nome) => setAfastForm((f) => ({ ...f, docenteNome: nome }))}
                docentes={state.docentes}
                compact
                allowCustom
              />
            </div>
            <div className="text-xs">
              <span className="font-semibold block mb-1">Modalidade</span>
              <select
                value={afastForm.tipo}
                onChange={(e) =>
                  setAfastForm((f) => ({ ...f, tipo: e.target.value as AfastamentoRegistro['tipo'] }))
                }
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
              >
                {[
                  'Pós-Doutorado',
                  'Doutorado',
                  'Capacitação',
                  'Licença Capacitação',
                  'Licença Prêmio',
                  'Licença Saúde',
                  'Licença Médica',
                  'Licença Cônjuge',
                  'Aposentadoria',
                  'Missão / Evento',
                ].map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="font-semibold block mb-1">Início</span>
                <input
                  type="date"
                  required
                  value={afastForm.inicio}
                  onChange={(e) => setAfastForm((f) => ({ ...f, inicio: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                />
              </label>
              <label className="block">
                <span className="font-semibold block mb-1">Término</span>
                <input
                  type="date"
                  required
                  value={afastForm.termino}
                  onChange={(e) => setAfastForm((f) => ({ ...f, termino: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                />
              </label>
            </div>
            <label className="block text-xs">
              <span className="font-semibold block mb-1">Instituição</span>
              <input
                type="text"
                value={afastForm.instituicao}
                onChange={(e) => setAfastForm((f) => ({ ...f, instituicao: e.target.value }))}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAfastModalMode(null)}
                className="rounded-lg border border-[var(--hairline)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--brand)] text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                {afastModalMode === 'edit' ? 'Salvar alterações' : 'Adicionar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Detalhe Processo SEI */}
      {detailProc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono-code text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  SEI {detailProc.numero}
                </div>
                <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  {detailProc.assunto}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setDetailSeiId(null)}
                aria-label="Fechar detalhes do SEI"
                className="p-1.5 rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[var(--ink-2)]">Interessado: </span>
                <span className="font-semibold">{detailProc.interessado}</span>
              </div>
              <div>
                <span className="text-[var(--ink-2)]">Entrada: </span>
                <span className="font-semibold">{detailProc.dataEntrada}</span>
              </div>
              <div>
                <span className="text-[var(--ink-2)]">Destino: </span>
                <span className="font-semibold">{detailProc.unidadeEncaminhar || '—'}</span>
              </div>
              <div>
                <span className="text-[var(--ink-2)]">Situação: </span>
                <span className="font-semibold">{detailProc.situacao}</span>
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold mb-1.5 flex items-center gap-1">
                <History className="w-3.5 h-3.5" />
                <span>Linha do Tempo de Movimentações</span>
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-[var(--hairline)] rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3">
                {(detailProc.historico || []).map((h, i) => (
                  <div key={i} className="py-2 text-xs flex justify-between gap-2">
                    <span>{h.desc}</span>
                    <span className="text-[var(--ink-2)] whitespace-nowrap tabular-nums">
                      {h.data} · {h.autor}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Novo Processo SEI */}
      {showNewSeiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateSei}
            className="w-full max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold">Novo Processo SEI</h4>
              <button
                type="button"
                onClick={() => setShowNewSeiModal(false)}
                aria-label="Fechar modal"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Número SEI</label>
              <input
                type="text"
                required
                value={newSeiNum}
                onChange={(e) => setNewSeiNum(formatarMascaraSei(e.target.value))}
                placeholder="23069.000000/2026-00"
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 text-xs font-mono-code"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Assunto</label>
              <input
                type="text"
                required
                value={newSeiAssunto}
                onChange={(e) => setNewSeiAssunto(e.target.value)}
                placeholder="Ex.: Solicitação de Progressão Funcional"
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Interessado</label>
              <DocenteSelectField
                value={newSeiInteressado}
                onChange={setNewSeiInteressado}
                docentes={state.docentes}
                compact
                allowCustom
                extraOptions={[
                  'Departamento de Serviço Social de Niterói (SSN)',
                  'Colegiado SSN',
                  'Direção ESS',
                ]}
                placeholder="— Selecionar docente ou unidade —"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unidade de Destino</label>
              <select
                value={newSeiDestino}
                onChange={(e) => setNewSeiDestino(e.target.value)}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs"
              >
                {UNIDADES_UFF.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Pendência Inicial</label>
              <select
                value={newSeiPendencia}
                onChange={(e) => setNewSeiPendencia(e.target.value)}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs"
              >
                {SEI_PENDENCIAS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewSeiModal(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white cursor-pointer"
              >
                Salvar Processo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Inserir do Controle (Bloco em Lote) */}
      {showLoteSeiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold">
                Inserir do Controle SEI (Importação em Lote)
              </h4>
              <button
                type="button"
                onClick={() => setShowLoteSeiModal(false)}
                aria-label="Fechar importação em lote"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--ink-2)]">
              Cole linhas copiadas da caixa do SEI ou da planilha (separadas por TAB ou 2+ espaços).
            </p>
            <textarea
              rows={5}
              value={loteRawText}
              onChange={(e) => setLoteRawText(e.target.value)}
              placeholder={'23069.188123/2026-10\tAfastamento para Congresso\tAdriana Ramos\tPROGEPE'}
              className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 text-xs font-mono-code"
            />
            {lotePreview.length > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2.5 text-xs space-y-1">
                {lotePreview.map((r, i) => (
                  <div key={i} className="flex items-center justify-between gap-2">
                    <span className="font-mono-code">{r.numero}</span>
                    <span className="truncate flex-1">{r.assunto} · {r.interessado}</span>
                    <span className={r.jaExiste ? 'text-[#B45309]' : 'text-[var(--accent-text)] font-semibold'}>
                      {r.jaExiste ? 'Já cadastrado' : 'Novo'}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLoteSeiModal(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={lotePreview.filter((r) => !r.jaExiste).length === 0}
                onClick={handleConfirmLoteImport}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white disabled:opacity-50 cursor-pointer"
              >
                Importar ({lotePreview.filter((r) => !r.jaExiste).length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Comparar Caixa SEI */}
      {showCompareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold">
                Comparar Caixa SEI (Diferencial Automático)
              </h4>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                aria-label="Fechar comparador SEI"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={4}
              value={caixaRawText}
              onChange={(e) => setCaixaRawText(e.target.value)}
              placeholder="Cole aqui qualquer texto ou listagem da sua caixa aberta no SEI (o sistema extrai os números 23069.xxxxxx/xxxx-xx automaticamente)..."
              className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 text-xs font-mono-code"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3">
                <div className="font-semibold text-[#B45309] mb-1">
                  Apenas na Caixa SEI ({caixaDiff.apenasNaCaixa.length})
                </div>
                <div className="max-h-32 overflow-y-auto font-mono-code space-y-0.5 text-[11px]">
                  {caixaDiff.apenasNaCaixa.map((n) => (
                    <div key={n}>{n}</div>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 flex flex-col justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#B91C1C] mb-1">
                    Apenas no Sistema ({caixaDiff.apenasNoSistema.length})
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-0.5 text-[11px]">
                    {caixaDiff.apenasNoSistema.map((p) => (
                      <div key={p.id} className="font-mono-code">{p.numero}</div>
                    ))}
                  </div>
                </div>
                {caixaDiff.apenasNoSistema.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleArchiveIds(
                        caixaDiff.apenasNoSistema.map((p) => p.id),
                        'Arquivado após comparação com a Caixa SEI'
                      )
                    }
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md bg-[#B91C1C] text-white text-[11px] font-semibold hover:bg-[#991B1B] cursor-pointer"
                  >
                    <Archive className="w-3 h-3" />
                    <span>Arquivar não localizados ({caixaDiff.apenasNoSistema.length})</span>
                  </button>
                )}
              </div>
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3">
                <div className="font-semibold text-[var(--accent-text)] mb-1">
                  Em Ambos ({caixaDiff.emAmbos.length})
                </div>
                <div className="max-h-32 overflow-y-auto font-mono-code space-y-0.5 text-[11px]">
                  {caixaDiff.emAmbos.map((p) => (
                    <div key={p.id}>{p.numero}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Rascunho Semanal SEI */}
      {showRascunhoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold">
                Rascunho Semanal de Despachos SEI
              </h4>
              <button
                type="button"
                onClick={() => setShowRascunhoModal(false)}
                aria-label="Fechar rascunho semanal"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="max-h-72 overflow-auto rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 text-xs whitespace-pre-wrap leading-relaxed">
              {rascunhoSemanal}
            </pre>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(rascunhoSemanal);
                    onNotify?.('Rascunho semanal SEI copiado.');
                  } catch {
                    onNotify?.('Selecione o texto para copiar.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Rascunho</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: SCDP Create / Edit / Prorrogar (Zero-PII: Sem CPF) */}
      {scdpModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveScdp}
            className="w-full max-w-lg rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold">
                {scdpModalMode === 'create'
                  ? 'Novo Registro SCDP'
                  : scdpModalMode === 'prorrogar'
                  ? `Prorrogar PCDP ${scdpForm.pcdp}`
                  : `Editar PCDP ${scdpForm.pcdp}`}
              </h4>
              <button
                type="button"
                onClick={() => setScdpModalMode(null)}
                aria-label="Fechar modal SCDP"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Docente</label>
                <DocenteSelectField
                  value={scdpForm.docenteNome}
                  onChange={(v) => setScdpForm((f) => ({ ...f, docenteNome: v }))}
                  docentes={state.docentes}
                  compact
                  required
                  allowCustom
                  placeholder="— Selecionar docente —"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Modalidade</label>
                <select
                  value={scdpForm.tipo}
                  onChange={(e) =>
                    setScdpForm((f) => ({ ...f, tipo: e.target.value as ScdpRegistro['tipo'] }))
                  }
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                >
                  <option value="afastamento">Afastamento</option>
                  <option value="prorrogacao">Prorrogação</option>
                  <option value="ferias">Férias</option>
                  <option value="diaria">Diária / Passagem</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">PCDP</label>
                <input
                  type="text"
                  required
                  value={scdpForm.pcdp}
                  onChange={(e) => setScdpForm((f) => ({ ...f, pcdp: e.target.value }))}
                  placeholder="000263/26"
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Processo SEI</label>
                <input
                  type="text"
                  value={scdpForm.numeroSei}
                  onChange={(e) =>
                    setScdpForm((f) => ({ ...f, numeroSei: formatarMascaraSei(e.target.value) }))
                  }
                  placeholder="23069.xxxxxx/xxxx-xx"
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Início</label>
                <input
                  type="date"
                  value={scdpForm.inicio}
                  onChange={(e) => setScdpForm((f) => ({ ...f, inicio: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Término</label>
                <input
                  type="date"
                  value={scdpForm.termino}
                  onChange={(e) => setScdpForm((f) => ({ ...f, termino: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Prazo Prestação de Contas</label>
                <input
                  type="date"
                  value={scdpModalMode === 'prorrogar' ? scdpForm.prazoProrrogacao || scdpForm.prazo : scdpForm.prazo}
                  onChange={(e) =>
                    setScdpForm((f) =>
                      scdpModalMode === 'prorrogar'
                        ? { ...f, prazoProrrogacao: e.target.value }
                        : { ...f, prazo: e.target.value }
                    )
                  }
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Status</label>
                <select
                  value={scdpForm.status}
                  onChange={(e) =>
                    setScdpForm((f) => ({ ...f, status: e.target.value as ScdpRegistro['status'] }))
                  }
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                >
                  <option value="Em análise">Em análise</option>
                  <option value="Pendente">Pendente</option>
                  <option value="Concluído">Concluído</option>
                  <option value="Cancelado">Cancelado</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Local / Destino</label>
                <input
                  type="text"
                  value={scdpForm.local}
                  onChange={(e) => setScdpForm((f) => ({ ...f, local: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Pendência</label>
                <input
                  type="text"
                  value={scdpForm.pendencia}
                  onChange={(e) => setScdpForm((f) => ({ ...f, pendencia: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs pt-1">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={scdpForm.docForaPadrao}
                  onChange={(e) => setScdpForm((f) => ({ ...f, docForaPadrao: e.target.checked }))}
                />
                <span>Documento fora do padrão</span>
              </label>
              {scdpForm.docForaPadrao && (
                <input
                  type="text"
                  value={scdpForm.docForaPadraoMotivo || ''}
                  onChange={(e) => setScdpForm((f) => ({ ...f, docForaPadraoMotivo: e.target.value }))}
                  placeholder="Motivo da desconformidade..."
                  className="flex-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1 text-xs"
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setScdpModalMode(null)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white cursor-pointer"
              >
                Salvar SCDP
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
