import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpDown,
  Check,
  FilePlus2,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  DtsPublicacaoRegistro,
  MembroNaoDocente,
  SsnCrossModuleDraft,
  UnifiedOperationsState,
} from '../domain/types';
import {
  ASSUNTO_PRESETS_DTS,
  detectarAvisosComissao,
  filterDtsRegistros,
  formatDtsEpigrafe,
  sortDtsRegistros,
  sortPresidenteNoTopo,
  stripSiapeFromText,
} from '../domain/legacyModules';
import { upsertDtsFromCrossDraft } from '../domain/integration';
import { executeElementPrint } from '../utils/printSheet';
import { safeJsonParse } from '../utils/security';
import { DocenteSelectField } from './shared/EntityPickers';
import { Button, SegmentedControl } from './shared/Controls';

interface DtsViewProps {
  state: UnifiedOperationsState;
  docenteFilter: string;
  canViewSiapeInDts?: boolean;
  hasGoogleToken?: boolean;
  isSyncingSheets?: boolean;
  onGoogleSignIn?: () => void;
  onPullFromSheets?: () => void;
  onRequestPushDts?: () => void;
  crossDraft: SsnCrossModuleDraft | null;
  onConsumeCrossDraft: () => void;
  onSendCrossDraft: (draft: SsnCrossModuleDraft) => void;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onNotify: (msg: string) => void;
}

const DTS_DRAFT_KEY = 'ssn_dts_draft_v1';

export const DtsView: React.FC<DtsViewProps> = ({
  state,
  docenteFilter,
  canViewSiapeInDts = true,
  hasGoogleToken,
  isSyncingSheets,
  onGoogleSignIn,
  onPullFromSheets,
  onRequestPushDts,
  crossDraft,
  onConsumeCrossDraft,
  onSendCrossDraft,
  onCommitState,
  onNotify,
}) => {
  const [dtsSearch, setDtsSearch] = useState('');
  const [dtsControleFilter, setDtsControleFilter] = useState<
    'TODOS' | 'EM CONSTRUÇÃO' | 'ENVIADA' | 'PUBLICADA'
  >('TODOS');
  const [dtsPrintMode, setDtsPrintMode] = useState<'todas' | 'ano' | 'docente'>('todas');
  const [dtsSortBy, setDtsSortBy] = useState<'planilha' | 'data_numero' | 'data' | 'numero'>(
    'planilha'
  );
  const [dtsSortDir, setDtsSortDir] = useState<'desc' | 'asc'>('desc');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);

  const [dtsModalOpen, setDtsModalOpen] = useState(false);
  const [editingDtsId, setEditingDtsId] = useState<string | null>(null);
  const [dtsToDelete, setDtsToDelete] = useState<DtsPublicacaoRegistro | null>(null);
  const [dtsForm, setDtsForm] = useState<{
    numero: string;
    data: string;
    dts: string;
    assunto: string;
    interessado: string;
    membros: string;
    controle: 'EM CONSTRUÇÃO' | 'ENVIADA' | 'PUBLICADA';
  }>({
    numero: '17',
    data: new Date().toISOString().slice(0, 10),
    dts: formatDtsEpigrafe('17', new Date().toISOString().slice(0, 10)),
    assunto: '',
    interessado: 'Departamento de Serviço Social de Niterói (SSN)',
    membros: '',
    controle: 'EM CONSTRUÇÃO',
  });
  const [hasSavedDtsDraft, setHasSavedDtsDraft] = useState(false);
  const [comissaoDocenteSel, setComissaoDocenteSel] = useState('');
  const [comissaoPapelSel, setComissaoPapelSel] = useState<
    'Membro' | 'Presidente' | 'Titular' | 'Suplente'
  >('Membro');
  const [novoNaoDocente, setNovoNaoDocente] = useState<{
    nome: string;
    categoria: MembroNaoDocente['categoria'];
    orgao: string;
    siape: string;
  }>({ nome: '', categoria: 'Aluno', orgao: '', siape: '' });

  useEffect(() => {
    try {
      if (localStorage.getItem(DTS_DRAFT_KEY)) setHasSavedDtsDraft(true);
    } catch {
      // ignore
    }
  }, []);

  const modalTriggerRef = useRef<HTMLButtonElement | null>(null);

  const closeDtsModal = () => {
    setDtsModalOpen(false);
    requestAnimationFrame(() => modalTriggerRef.current?.focus());
  };

  const handleConfirmDeleteDts = () => {
    if (!dtsToDelete) return;
    const target = dtsToDelete;
    setDtsToDelete(null);
    if (editingDtsId === target.id) {
      setEditingDtsId(null);
      setDtsModalOpen(false);
    }
    onCommitState(
      (prev) => ({
        ...prev,
        dtsPublicacoes: (prev.dtsPublicacoes || []).filter((x) => x.id !== target.id),
      }),
      `DTS "${target.dts}" excluída. Use Desfazer (Ctrl+Z) se precisar recuperar.`
    );
    onNotify(`DTS "${target.dts}" removida.`);
  };

  useEffect(() => {
    if (!dtsModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDtsModal();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dtsModalOpen]);

  useEffect(() => {
    if (!dtsModalOpen) return;
    try {
      localStorage.setItem(DTS_DRAFT_KEY, JSON.stringify(dtsForm));
      setHasSavedDtsDraft(true);
    } catch {
      // ignore
    }
  }, [dtsForm, dtsModalOpen]);

  const incomingDraft = crossDraft?.targetModule === 'dts' ? crossDraft : null;

  const dtsFiltradas = useMemo(
    () =>
      sortDtsRegistros(
        filterDtsRegistros(state.dtsPublicacoes || [], dtsSearch, dtsControleFilter).filter((d) =>
          docenteFilter
            ? `${d.interessado} ${d.membros}`.toLowerCase().includes(docenteFilter.toLowerCase())
            : true
        ),
        dtsSortBy,
        dtsSortDir
      ),
    [state.dtsPublicacoes, dtsSearch, dtsControleFilter, docenteFilter, dtsSortBy, dtsSortDir]
  );

  const dtsParaImpressao = useMemo(() => {
    const all = state.dtsPublicacoes || [];
    const currentYear = String(new Date().getFullYear());
    const base =
      dtsPrintMode === 'ano'
        ? all.filter((d) => (d.data || '').startsWith(currentYear) || d.dts.includes(currentYear))
        : dtsPrintMode === 'docente'
        ? dtsFiltradas
        : all;
    return sortDtsRegistros(base, dtsSortBy, dtsSortDir);
  }, [state.dtsPublicacoes, dtsPrintMode, dtsFiltradas, dtsSortBy, dtsSortDir]);

  const dtsAvisos = useMemo(() => detectarAvisosComissao(dtsForm.membros), [dtsForm.membros]);

  const formatMembrosParaExibicao = (rawMembros: string): string => {
    const stripEmptyParens = (txt: string) =>
      txt
        .replace(/\(\s*\)/g, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/\s+([,;:–-])/g, ' $1')
        .trim();

    if (!canViewSiapeInDts) return stripEmptyParens(stripSiapeFromText(rawMembros));

    const normSimple = (txt: string) =>
      String(txt || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

    return (rawMembros || '')
      .split(/\r?\n/)
      .map((line) => {
        const cleaned = stripEmptyParens(line);
        if (!cleaned) return '';
        if (/\bsiape\s*[:\-]?\s*\d+/i.test(cleaned)) return cleaned;

        // Extrai apenas o nome base (antes de "(Papel)" ou " - Papel" / " – Papel")
        const suffixDashMatch = cleaned.match(/\s+[–-]\s+(presidente|suplente|titular|membro|secret[aá]ri[oa]|coordenador[a]?|relator[a]?)\b.*$/i);
        const suffixParenMatch = !suffixDashMatch ? cleaned.match(/\s*\(([^)]+)\)\s*$/) : null;
        const rawSuffix = suffixDashMatch
          ? suffixDashMatch[0].trim()
          : suffixParenMatch
          ? `(${suffixParenMatch[1].trim()})`
          : '';
        const namePart = suffixDashMatch
          ? cleaned.slice(0, suffixDashMatch.index).trim()
          : suffixParenMatch
          ? cleaned.slice(0, suffixParenMatch.index).trim()
          : cleaned;
        const baseKey = normSimple(namePart.replace(/\s*[-–]\s*$/, ''));

        const docMatch = state.docentes.find((doc) => normSimple(doc.nome) === baseKey);
        if (docMatch?.siape) {
          return rawSuffix
            ? `${namePart} (SIAPE ${docMatch.siape}) ${rawSuffix.startsWith('(') ? rawSuffix : rawSuffix}`
            : `${namePart} (SIAPE ${docMatch.siape})`;
        }
        const mndMatch = (state.membrosNaoDocentes || []).find(
          (m) => normSimple(m.nome) === baseKey
        );
        if (mndMatch?.siape) {
          return rawSuffix
            ? `${namePart} (SIAPE ${mndMatch.siape}) ${rawSuffix}`
            : `${namePart} (SIAPE ${mndMatch.siape})`;
        }
        return cleaned;
      })
      .filter(Boolean)
      .join('\n');
  };

  const handleSaveDts = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dtsForm.assunto.trim()) return;
    const epigrafe = dtsForm.dts.trim() || formatDtsEpigrafe(dtsForm.numero, dtsForm.data);
    const savedMembros = canViewSiapeInDts
      ? formatMembrosParaExibicao(dtsForm.membros)
      : stripSiapeFromText(dtsForm.membros);
    onCommitState((prev) => {
      const list = prev.dtsPublicacoes || [];
      if (editingDtsId) {
        return {
          ...prev,
          dtsPublicacoes: list.map((item) =>
            item.id === editingDtsId
              ? {
                  ...item,
                  dts: epigrafe,
                  numero: dtsForm.numero,
                  data: dtsForm.data,
                  assunto: dtsForm.assunto.trim(),
                  interessado: dtsForm.interessado.trim(),
                  membros: savedMembros,
                  controle: dtsForm.controle,
                }
              : item
          ),
        };
      }
      const maxOrdem = list.reduce((acc, item, idx) => {
        const ord = typeof item.ordemRegistro === 'number' ? item.ordemRegistro : idx + 1;
        return Math.max(acc, ord);
      }, list.length);
      const novo: DtsPublicacaoRegistro = {
        id: `DTS-${Date.now()}`,
        dts: epigrafe,
        numero: dtsForm.numero,
        data: dtsForm.data,
        assunto: dtsForm.assunto.trim(),
        interessado: dtsForm.interessado.trim(),
        membros: savedMembros,
        controle: dtsForm.controle,
        tipo: 'comissao',
        ordemRegistro: maxOrdem + 1,
      };
      return { ...prev, dtsPublicacoes: [...list, novo] };
    }, `DTS ${epigrafe} salva.`);
    try {
      localStorage.removeItem(DTS_DRAFT_KEY);
    } catch {
      // ignore
    }
    setHasSavedDtsDraft(false);
    setDtsModalOpen(false);
  };

  const handlePrepararNoGedoc = (d: DtsPublicacaoRegistro) => {
    const membrosFormatados = formatMembrosParaExibicao(d.membros);
    const corpo = [
      `O CHEFE DO DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN/ESS/UFF), no uso de suas atribuições regimentais,`,
      '',
      'RESOLVE:',
      '',
      `Art. 1º ${d.assunto}`,
      membrosFormatados
        ? `\nComposição:\n${membrosFormatados
            .split('\n')
            .filter(Boolean)
            .map((m) => `- ${m}`)
            .join('\n')}`
        : '',
      d.interessado ? `\nInteressado(a) / Motivo: ${d.interessado}` : '',
      '\nArt. 2º Esta Determinação de Serviço entra em vigor na data de sua publicação no Boletim de Serviços da UFF.',
    ]
      .filter((l) => l !== undefined)
      .join('\n');

    onSendCrossDraft({
      id: `DRAFT-DTS-${Date.now()}`,
      sourceModule: 'dts',
      targetModule: 'gedoc',
      operation: 'dts-to-gedoc',
      createdAt: new Date().toISOString(),
      summary: `${d.dts} · ${d.assunto}`,
      payload: {
        gedocEspecie: 'dts',
        numero: d.numero || d.dts.replace(/[^0-9/]/g, '') || '01/2026/SSN',
        data: d.data || new Date().toISOString().slice(0, 10),
        assunto: d.assunto,
        interessado: d.interessado,
        membros: membrosFormatados,
        corpo,
      },
    });
  };

  const handleApplyIncomingDraft = () => {
    if (!incomingDraft) return;
    onCommitState((prev) => {
      const { nextList, created } = upsertDtsFromCrossDraft(
        prev.dtsPublicacoes || [],
        incomingDraft
      );
      return {
        ...prev,
        dtsPublicacoes: nextList,
        atividadesRecentes: [
          {
            id: `LOG-DTS-${Date.now()}`,
            timestamp: new Date().toISOString(),
            regra: 'Gerador de Documentos → Controle de DTSs',
            detalhe: `${created ? 'Nova DTS registrada' : 'DTS atualizada'}: ${incomingDraft.summary}`,
            ator: 'Gestão SSN',
            modulo: 'dts' as const,
          },
          ...prev.atividadesRecentes,
        ].slice(0, 30),
      };
    }, 'DTS sincronizada a partir do Gerador de Documentos.');
    onConsumeCrossDraft();
  };

  const publicadasCount = (state.dtsPublicacoes || []).filter((d) => d.controle === 'PUBLICADA').length;
  const enviadasCount = (state.dtsPublicacoes || []).filter((d) => d.controle === 'ENVIADA').length;
  const emConstrucaoCount = (state.dtsPublicacoes || []).filter(
    (d) => d.controle === 'EM CONSTRUÇÃO'
  ).length;

  const selectedDocenteComissaoSiape = useMemo(() => {
    if (!comissaoDocenteSel) return '';
    const match = state.docentes.find(
      (doc) => doc.nome.toLowerCase() === comissaoDocenteSel.trim().toLowerCase()
    );
    return match?.siape || '';
  }, [comissaoDocenteSel, state.docentes]);

  return (
    <div className="space-y-4">
      {incomingDraft && (
        <div
          role="region"
          aria-label="Rascunho recebido do Gerador de Documentos"
          className="rounded-xl border-2 border-[var(--gold)] bg-[var(--gold-soft)]/80 dark:bg-[var(--gold)]/15 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-0.5 text-xs">
            <div className="font-semibold text-[#111D13] dark:text-[#F7ECC8] flex items-center gap-1.5">
              <ArrowRightLeft className="w-4 h-4 text-[var(--gold-ink)] dark:text-[var(--gold-ink)]" />
              <span>Rascunho recebido do Gerador de Documentos</span>
            </div>
            <div className="text-[var(--ink-1)]">{incomingDraft.summary}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleApplyIncomingDraft}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Registrar / Atualizar DTS</span>
            </button>
            <button
              type="button"
              onClick={onConsumeCrossDraft}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* KPI Header */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--ink-2)]">Total de DTSs</div>
          <div className="mt-1 font-serif-editorial text-2xl font-bold text-[var(--ink-0)] tabular-nums">
            {(state.dtsPublicacoes || []).length}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--ink-2)]">Em Construção</div>
          <div className="mt-1 font-serif-editorial text-2xl font-bold text-[#1D4ED8] dark:text-[#93C5FD] tabular-nums">
            {emConstrucaoCount}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--ink-2)]">Enviadas / Aguardando</div>
          <div className="mt-1 font-serif-editorial text-2xl font-bold text-[var(--gold-ink)] dark:text-[var(--gold-ink)] tabular-nums">
            {enviadasCount}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
          <div className="text-[11px] font-semibold text-[var(--ink-2)]">Publicadas no Boletim</div>
          <div className="mt-1 font-serif-editorial text-2xl font-bold text-[var(--accent-text)] dark:text-[var(--accent-text)] tabular-nums">
            {publicadasCount}
          </div>
        </div>
      </div>

      {/* Filter & Actions Toolbar */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <input
            type="text"
            aria-label="Buscar DTS ou membro"
            value={dtsSearch}
            onChange={(e) => setDtsSearch(e.target.value)}
            placeholder="Filtrar por DTS, assunto, interessado ou membro..."
            className="flex-1 min-w-[200px] h-9 rounded-lg border border-[var(--line-2)] bg-[var(--paper-0)] px-3 text-xs text-[var(--ink-0)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] focus-visible:outline-offset-1"
          />
          <SegmentedControl
            ariaLabel="Filtrar DTS por situação"
            value={dtsControleFilter}
            onChange={setDtsControleFilter}
            className="flex-wrap"
            options={[
              { id: 'TODOS', label: 'TODOS' },
              { id: 'EM CONSTRUÇÃO', label: 'EM CONSTRUÇÃO' },
              { id: 'ENVIADA', label: 'ENVIADA' },
              { id: 'PUBLICADA', label: 'PUBLICADA' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasGoogleToken && onGoogleSignIn ? (
            <Button
              variant="secondary"
              size="md"
              onClick={onGoogleSignIn}
              leftIcon={<ArrowDownToLine className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
            >
              Conectar &amp; Ler DTS
            </Button>
          ) : (
            <>
              {onPullFromSheets && (
                <Button
                  variant="secondary"
                  size="md"
                  loading={isSyncingSheets}
                  onClick={onPullFromSheets}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  {isSyncingSheets ? 'Lendo...' : 'Receber DTS'}
                </Button>
              )}
              {onRequestPushDts && (
                <Button
                  variant="save"
                  size="md"
                  onClick={onRequestPushDts}
                  leftIcon={<UploadCloud className="w-3.5 h-3.5" />}
                >
                  Salvar DTS no Sheets
                </Button>
              )}
            </>
          )}
          <select
            aria-label="Ordenar DTS por"
            value={dtsSortBy}
            onChange={(e) => setDtsSortBy(e.target.value as typeof dtsSortBy)}
            className="h-9 rounded-lg border border-[var(--line-2)] bg-[var(--paper-0)] px-2.5 text-xs font-medium text-[var(--ink-0)]"
          >
            <option value="planilha">Ordenar: Planilha (Últimas no topo)</option>
            <option value="data_numero">Ordenar: Data e Nº</option>
            <option value="data">Ordenar: Data</option>
            <option value="numero">Ordenar: Número DTS</option>
          </select>
          <Button
            variant="secondary"
            size="md"
            onClick={() => setDtsSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
            aria-label="Alternar ordem crescente ou decrescente das DTS"
            leftIcon={<ArrowUpDown className="w-3.5 h-3.5 text-[var(--accent-text)]" />}
          >
            {dtsSortBy === 'planilha'
              ? dtsSortDir === 'desc'
                ? '↓ Últimas inseridas'
                : '↑ Ordem da planilha'
              : dtsSortDir === 'desc'
              ? '↓ Recentes'
              : '↑ Antigas'}
          </Button>
          <select
            aria-label="Escopo de impressão de DTSs"
            value={dtsPrintMode}
            onChange={(e) => setDtsPrintMode(e.target.value as typeof dtsPrintMode)}
            className="h-9 rounded-lg border border-[var(--line-2)] bg-[var(--paper-0)] px-2.5 text-xs text-[var(--ink-0)]"
          >
            <option value="todas">Imprimir: Todas</option>
            <option value="ano">Imprimir: Ano Corrente</option>
            <option value="docente">Imprimir: Filtro Atual</option>
          </select>
          <Button
            variant="secondary"
            size="md"
            onClick={() => setPrintPreviewOpen(true)}
            leftIcon={<Printer className="w-3.5 h-3.5" />}
          >
            Pré-visualizar A4
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={(e) => {
              modalTriggerRef.current = e.currentTarget;
              setEditingDtsId(null);
              const today = new Date().toISOString().slice(0, 10);
              const currentYear = today.slice(0, 4);
              const maxNumYear = (state.dtsPublicacoes || []).reduce((acc, item) => {
                const sameYear =
                  (item.data || '').startsWith(currentYear) || item.dts.includes(currentYear);
                if (!sameYear) return acc;
                const m = String(item.numero || item.dts || '').match(/(?:n[º°o]?\s*)?(\d+)/i);
                const val = m ? Number(m[1]) : 0;
                return Number.isFinite(val) ? Math.max(acc, val) : acc;
              }, 0);
              const num = String(
                maxNumYear > 0 ? maxNumYear + 1 : (state.dtsPublicacoes || []).length + 14
              );
              setDtsForm({
                numero: num,
                data: today,
                dts: formatDtsEpigrafe(num, today),
                assunto: '',
                interessado: 'Departamento de Serviço Social de Niterói (SSN)',
                membros: '',
                controle: 'EM CONSTRUÇÃO',
              });
              setDtsModalOpen(true);
            }}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Nova DTS
          </Button>
        </div>
      </div>

      {/* Main DTS Table */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
        <div className="overflow-x-auto max-h-[68vh] overflow-y-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="sticky top-0 z-10 bg-[var(--paper-2)]">
              <tr className="border-b border-[var(--line-2)] text-[var(--ink-2)]">
                <th className="py-2.5 pl-4 pr-3 font-semibold whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setDtsSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                    className="inline-flex items-center gap-1 hover:text-[var(--accent-text)] cursor-pointer"
                  >
                    <span>Epígrafe DTS</span>
                    <span>{dtsSortDir === 'desc' ? '↓' : '↑'}</span>
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold">Assunto</th>
                <th className="py-2.5 px-3 font-semibold">Interessado</th>
                <th className="py-2.5 px-3 font-semibold">Composição da Comissão</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Controle</th>
                <th className="py-2.5 pl-3 pr-4 text-right font-semibold whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {dtsFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[var(--ink-2)]">
                    <div className="font-semibold text-[var(--ink-0)]">
                      Nenhuma DTS encontrada para o filtro atual.
                    </div>
                    <div className="mt-1">
                      Ajuste a busca ou o filtro de situação, ou clique em <strong>Nova DTS</strong> acima para cadastrar.
                    </div>
                  </td>
                </tr>
              ) : (
                dtsFiltradas.map((d) => (
                  <tr key={d.id} className="hover:bg-[var(--paper-0)] align-top transition-colors">
                    <td className="py-3 pl-4 pr-3 font-semibold text-[var(--ink-0)] whitespace-nowrap">
                      {d.dts}
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-1)] max-w-xs">{d.assunto}</td>
                    <td className="py-3 px-3 text-[var(--ink-1)]">{d.interessado}</td>
                    <td className="py-3 px-3 text-[11px] whitespace-pre-line text-[var(--ink-1)]">
                      {formatMembrosParaExibicao(d.membros) || '—'}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Status de controle da ${d.dts}`}
                        value={d.controle}
                        onChange={(e) => {
                          const nextStatus = e.target.value as
                            | 'EM CONSTRUÇÃO'
                            | 'ENVIADA'
                            | 'PUBLICADA';
                          onCommitState(
                            (prev) => ({
                              ...prev,
                              dtsPublicacoes: (prev.dtsPublicacoes || []).map((x) =>
                                x.id === d.id ? { ...x, controle: nextStatus } : x
                              ),
                            }),
                            `Status da ${d.dts} atualizado para ${nextStatus}.`
                          );
                          onNotify(`Status de ${d.dts}: ${nextStatus}.`);
                        }}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer border border-transparent ${
                          d.controle === 'PUBLICADA'
                            ? 'bg-[var(--brand)] text-white'
                            : d.controle === 'EM CONSTRUÇÃO'
                            ? 'bg-[#DBEAFE] text-[#1E40AF] dark:bg-blue-950/60 dark:text-blue-200'
                            : 'bg-[var(--gold-soft)] text-[var(--gold-ink)] dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        <option value="EM CONSTRUÇÃO" className="bg-white text-[#1E40AF]">
                          EM CONSTRUÇÃO
                        </option>
                        <option value="ENVIADA" className="bg-white text-[var(--gold-ink)]">
                          ENVIADA
                        </option>
                        <option value="PUBLICADA" className="bg-white text-[var(--accent-text)]">
                          PUBLICADA
                        </option>
                      </select>
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handlePrepararNoGedoc(d)}
                          leftIcon={<FilePlus2 className="w-3 h-3 text-[var(--accent-text)]" />}
                        >
                          Preparar DTS no Gerador de Documentos
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            modalTriggerRef.current = e.currentTarget;
                            setEditingDtsId(d.id);
                            setDtsForm({
                              numero: d.numero || '01',
                              data: d.data || new Date().toISOString().slice(0, 10),
                              dts: d.dts,
                              assunto: d.assunto,
                              interessado: d.interessado,
                              membros: formatMembrosParaExibicao(d.membros),
                              controle: d.controle,
                            });
                            setDtsModalOpen(true);
                          }}
                        >
                          Editar
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          aria-label={`Excluir ${d.dts}`}
                          onClick={() => setDtsToDelete(d)}
                          leftIcon={<Trash2 className="w-3 h-3" />}
                        >
                          Excluir
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Nova / Editar DTS (Zero-PII + Membros não docentes) — Ancorado no topo */}
      {dtsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cadastro de DTS ou Comissão"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-4 sm:pt-6"
        >
          <form
            onSubmit={handleSaveDts}
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl text-xs animate-modal-settle overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--hairline)] shrink-0">
              <h4 className="font-serif-editorial text-base font-semibold">
                {editingDtsId ? 'Editar DTS / Comissão' : 'Nova DTS / Comissão SSN'}
              </h4>
              <button
                type="button"
                onClick={closeDtsModal}
                aria-label="Fechar modal DTS"
                className="ssn-btn-press ssn-btn-ghost p-1.5 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3">

            {hasSavedDtsDraft && !editingDtsId && (
              <div className="flex items-center justify-between rounded-lg border border-[var(--gold)]/50 bg-[var(--gold-soft)] px-3 py-1.5">
                <span>Rascunho automático ativo</span>
                <button
                  type="button"
                  onClick={() => {
                    const raw = localStorage.getItem(DTS_DRAFT_KEY);
                    if (raw) setDtsForm(safeJsonParse(raw, dtsForm));
                  }}
                  className="font-semibold underline cursor-pointer"
                >
                  Restaurar último rascunho
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">Número DTS</label>
                <input
                  type="text"
                  value={dtsForm.numero}
                  onChange={(e) => {
                    const numero = e.target.value;
                    setDtsForm((f) => ({
                      ...f,
                      numero,
                      dts: formatDtsEpigrafe(numero, f.data),
                    }));
                  }}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Data</label>
                <input
                  type="date"
                  value={dtsForm.data}
                  onChange={(e) => {
                    const data = e.target.value;
                    setDtsForm((f) => ({
                      ...f,
                      data,
                      dts: formatDtsEpigrafe(f.numero, data),
                    }));
                  }}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Controle</label>
                <select
                  value={dtsForm.controle}
                  onChange={(e) =>
                    setDtsForm((f) => ({
                      ...f,
                      controle: e.target.value as 'EM CONSTRUÇÃO' | 'ENVIADA' | 'PUBLICADA',
                    }))
                  }
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                >
                  <option value="EM CONSTRUÇÃO">EM CONSTRUÇÃO</option>
                  <option value="ENVIADA">ENVIADA</option>
                  <option value="PUBLICADA">PUBLICADA</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Epígrafe Gerada</label>
              <input
                type="text"
                value={dtsForm.dts}
                onChange={(e) => setDtsForm((f) => ({ ...f, dts: e.target.value }))}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold">Assunto (modelo pré-definido ou personalizado)</label>
              <select
                aria-label="Selecionar modelo de assunto da DTS"
                value={ASSUNTO_PRESETS_DTS.includes(dtsForm.assunto) ? dtsForm.assunto : ''}
                onChange={(e) => {
                  if (e.target.value) setDtsForm((f) => ({ ...f, assunto: e.target.value }));
                }}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
              >
                <option value="">— Escolher assunto padrão da lista suspensa (opcional) —</option>
                {ASSUNTO_PRESETS_DTS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={dtsForm.assunto}
                onChange={(e) => setDtsForm((f) => ({ ...f, assunto: e.target.value }))}
                placeholder="Ex.: Designa Comissão Examinadora para Seleção..."
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Interessado / Docente / Motivo</label>
              <DocenteSelectField
                value={dtsForm.interessado}
                onChange={(v) => setDtsForm((f) => ({ ...f, interessado: v }))}
                docentes={state.docentes}
                compact
                allowCustom
                showSiape={canViewSiapeInDts}
                extraOptions={[
                  'Departamento de Serviço Social de Niterói (SSN)',
                  'Colegiado Departamental SSN',
                  'Coordenação de Curso ESS/UFF',
                ]}
                placeholder="— Selecionar docente ou unidade interessada —"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-semibold">
                  {canViewSiapeInDts
                    ? 'Membros da Comissão (1 por linha · SIAPE exibido e impresso nas DTSs)'
                    : 'Membros da Comissão (1 por linha · SIAPE oculto neste perfil de acesso)'}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setDtsForm((f) => ({ ...f, membros: sortPresidenteNoTopo(f.membros) }))
                  }
                  className="text-[11px] font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Colocar Presidente no topo
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2">
                <DocenteSelectField
                  value={comissaoDocenteSel}
                  onChange={setComissaoDocenteSel}
                  docentes={state.docentes}
                  compact
                  allowCustom={false}
                  showSiape={canViewSiapeInDts}
                  placeholder={
                    canViewSiapeInDts
                      ? '— Selecionar docente da comissão (com SIAPE) —'
                      : '— Selecionar docente da comissão —'
                  }
                  className="flex-1 min-w-[220px]"
                />
                {canViewSiapeInDts && selectedDocenteComissaoSiape && (
                  <span className="px-2 py-1 rounded bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand)]/30 dark:text-[var(--accent-text)] font-mono-code text-[11px] font-semibold">
                    SIAPE {selectedDocenteComissaoSiape}
                  </span>
                )}
                <select
                  aria-label="Papel na comissão"
                  value={comissaoPapelSel}
                  onChange={(e) =>
                    setComissaoPapelSel(
                      e.target.value as 'Membro' | 'Presidente' | 'Titular' | 'Suplente'
                    )
                  }
                  className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="Presidente">Presidente</option>
                  <option value="Membro">Membro</option>
                  <option value="Titular">Titular</option>
                  <option value="Suplente">Suplente</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!comissaoDocenteSel.trim()) return;
                    const siapeSuffix =
                      canViewSiapeInDts && selectedDocenteComissaoSiape
                        ? ` - SIAPE ${selectedDocenteComissaoSiape}`
                        : '';
                    const line = `${comissaoDocenteSel.trim()}${siapeSuffix} (${comissaoPapelSel})`;
                    setDtsForm((f) => ({
                      ...f,
                      membros: f.membros.trim() ? `${f.membros.trim()}\n${line}` : line,
                    }));
                    setComissaoDocenteSel('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[var(--brand)] text-white font-semibold hover:bg-[var(--brand-2)] cursor-pointer"
                >
                  + Inserir Docente
                </button>
              </div>
              <textarea
                rows={4}
                value={dtsForm.membros}
                onChange={(e) => setDtsForm((f) => ({ ...f, membros: e.target.value }))}
                placeholder={'Monica de Castro Maia Senna (Presidente)\nAdriana Ramos (Membro)'}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2.5"
              />
            </div>

            {dtsAvisos.length > 0 && (
              <div className="rounded-lg border border-[var(--gold)]/50 bg-[var(--gold-soft)] p-2.5 space-y-1">
                {dtsAvisos.map((w, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-[11px]">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Membros Não Docentes Quick Picker (exibe SIAPE apenas aqui na criação/edição DTS) */}
            <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 space-y-2">
              <div className="font-semibold text-[11px]">
                {canViewSiapeInDts
                  ? 'Adicionar Membro Não Docente (Discente / Servidor / Externo · com SIAPE para criação da DTS)'
                  : 'Adicionar Membro Não Docente (Discente / Servidor / Externo · SIAPE oculto neste perfil)'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(state.membrosNaoDocentes || []).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setDtsForm((f) => ({
                        ...f,
                        membros: `${f.membros ? `${f.membros}\n` : ''}${m.nome}${
                          canViewSiapeInDts && m.siape ? ` - SIAPE ${m.siape}` : ''
                        } (${m.categoria}${m.orgao ? ` · ${m.orgao}` : ''})`,
                      }))
                    }
                    className="px-2 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-[11px] hover:bg-[var(--paper-2)] cursor-pointer text-left"
                  >
                    + {m.nome}
                    {canViewSiapeInDts && m.siape ? ` - SIAPE ${m.siape}` : ''} ({m.categoria})
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <input
                  type="text"
                  value={novoNaoDocente.nome}
                  onChange={(e) => setNovoNaoDocente((n) => ({ ...n, nome: e.target.value }))}
                  placeholder="Novo membro não docente..."
                  className="flex-1 min-w-[160px] rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1"
                />
                {canViewSiapeInDts && (
                  <input
                    type="text"
                    value={novoNaoDocente.siape}
                    onChange={(e) =>
                      setNovoNaoDocente((n) => ({
                        ...n,
                        siape: e.target.value.replace(/\D/g, '').slice(0, 9),
                      }))
                    }
                    placeholder="SIAPE (opcional)"
                    className="w-28 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1 font-mono-code"
                  />
                )}
                <select
                  value={novoNaoDocente.categoria}
                  onChange={(e) =>
                    setNovoNaoDocente((n) => ({
                      ...n,
                      categoria: e.target.value as MembroNaoDocente['categoria'],
                    }))
                  }
                  className="rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1"
                >
                  <option value="Aluno">Aluno</option>
                  <option value="Servidor">Servidor</option>
                  <option value="Externo">Externo</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!novoNaoDocente.nome.trim()) return;
                    const cleanSiape = novoNaoDocente.siape.trim() || undefined;
                    onCommitState((prev) => ({
                      ...prev,
                      membrosNaoDocentes: [
                        ...(prev.membrosNaoDocentes || []),
                        {
                          id: `MND-${Date.now()}`,
                          nome: novoNaoDocente.nome.trim(),
                          categoria: novoNaoDocente.categoria,
                          orgao: novoNaoDocente.orgao || 'ESS/UFF',
                          ...(cleanSiape ? { siape: cleanSiape } : {}),
                        },
                      ],
                    }));
                    setDtsForm((f) => ({
                      ...f,
                      membros: `${f.membros ? `${f.membros}\n` : ''}${novoNaoDocente.nome.trim()}${
                        canViewSiapeInDts && cleanSiape ? ` - SIAPE ${cleanSiape}` : ''
                      } (${novoNaoDocente.categoria})`,
                    }));
                    setNovoNaoDocente({ nome: '', categoria: 'Aluno', orgao: '', siape: '' });
                  }}
                  className="px-2.5 py-1 rounded-md bg-[var(--paper-2)] font-semibold cursor-pointer"
                >
                  Cadastrar & Inserir
                </button>
              </div>
            </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-[var(--hairline)] bg-[var(--paper-1)] shrink-0">
              <div>
                {editingDtsId && (
                  <Button
                    variant="danger"
                    size="md"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => {
                      const current = (state.dtsPublicacoes || []).find((x) => x.id === editingDtsId);
                      if (current) {
                        setDtsToDelete(current);
                      }
                    }}
                  >
                    Excluir DTS
                  </Button>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="md" onClick={closeDtsModal}>
                  Cancelar
                </Button>
                <Button variant="primary" size="md" type="submit">
                  Salvar DTS
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Confirmação de Exclusão de DTS */}
      {dtsToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exclusão da DTS"
          className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center bg-black/55 p-4 pt-12 sm:pt-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 shadow-2xl space-y-4 animate-modal-settle">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Excluir DTS?
                </h4>
                <p className="text-xs text-[var(--ink-2)] mt-1 leading-relaxed">
                  Você está prestes a remover <strong className="text-[var(--ink-0)]">{dtsToDelete.dts}</strong>
                  {dtsToDelete.assunto ? ` (${dtsToDelete.assunto})` : ''}. Você poderá desfazer esta ação logo em seguida com <kbd className="font-mono-code">Ctrl+Z</kbd>.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar confirmação de exclusão"
                onClick={() => setDtsToDelete(null)}
                className="ssn-btn-press ssn-btn-ghost p-1.5 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--hairline)]">
              <Button variant="secondary" size="md" onClick={() => setDtsToDelete(null)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                size="md"
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                onClick={handleConfirmDeleteDts}
              >
                Confirmar exclusão
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* A4 Print Preview Modal */}
      {printPreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pré-visualização A4 DTSs e Comissões"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[var(--brand-2)] text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold">
                  Pré-visualização A4 Paisagem · Controle de DTSs & Comissões ({dtsPrintMode.toUpperCase()})
                </h3>
                <p className="text-[11px] text-[#DCE9DC]">
                  {canViewSiapeInDts ? 'SIAPE exibido e impresso nas DTSs e comissões' : 'SIAPE oculto neste perfil'} · {dtsParaImpressao.length} registro(s) selecionado(s)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    executeElementPrint(
                      'ssn-dts-a4-sheet',
                      `Controle de DTSs & Comissões SSN · ${dtsPrintMode.toUpperCase()}`,
                      'landscape'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gold)] hover:opacity-90 text-[#111D13] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir documento</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  aria-label="Cancelar"
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-[#E7ECE5]">
              <div
                id="ssn-dts-a4-sheet"
                className="ssn-pp bg-white text-[#1A241E] p-6 rounded shadow-sm mx-auto max-w-[1040px]"
              >
                <div className="ph">
                  <div>
                    <div className="ph-kicker">
                      Universidade Federal Fluminense · Escola de Serviço Social · SSN
                    </div>
                    <h2>Registro de Determinações de Serviço (DTSs) & Comissões</h2>
                  </div>
                  <div className="ph-meta">
                    <div>Escopo: {dtsPrintMode.toUpperCase()}</div>
                    <div>Emitido em {new Date().toLocaleDateString('pt-BR')}</div>
                  </div>
                </div>

                <table>
                  <thead>
                    <tr>
                      <th style={{ width: '16%' }}>Epígrafe DTS</th>
                      <th style={{ width: '28%' }}>Assunto</th>
                      <th style={{ width: '18%' }}>Interessado</th>
                      <th style={{ width: '28%' }}>Composição</th>
                      <th style={{ width: '10%' }}>Controle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dtsParaImpressao.map((d) => (
                      <tr key={d.id}>
                        <td className="dn">{d.dts}</td>
                        <td>{d.assunto}</td>
                        <td>{d.interessado}</td>
                        <td style={{ whiteSpace: 'pre-line' }}>
                          {formatMembrosParaExibicao(d.membros) || '—'}
                        </td>
                        <td>{d.controle}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="total-row">
                      <td colSpan={3}>Totais do Quadro de DTSs ({dtsPrintMode.toUpperCase()})</td>
                      <td colSpan={2} style={{ textAlign: 'right' }}>
                        {dtsParaImpressao.length} registro(s) ·{' '}
                        {dtsParaImpressao.filter((x) => x.controle === 'PUBLICADA').length} publicada(s)
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
