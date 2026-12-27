import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Copy,
  CopyPlus,
  Download,
  FilePlus2,
  FileText,
  FolderOpen,
  Pencil,
  PlusCircle,
  Printer,
  RotateCcw,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  PlenariaAno,
  PlenariaReuniaoPreparacao,
  SsnCrossModuleDraft,
  UnifiedOperationsState,
} from '../domain/types';
import {
  PLENARIA_MOTIVOS_DESATIVACAO,
  PLENARIA_STATUS_OPCOES,
  PlenariaMotivoDesativacao,
  aplicarChamadaRapidaPlenaria,
  buildPlenariaDriveFolderPreview,
  computePlenariaDocenteStats,
  desativarDocentePlenaria,
  gerarTextoComunicacaoPlenaria,
  isDocenteInativoPlenaria,
  nomeVisivelDocente,
  reativarDocentePlenaria,
  replicarPlenariaProximoAno,
  sugerirNumeroPlenaria,
} from '../domain/legacyModules';
import { appendPautaFromCrossDraft, renamePlenariaData } from '../domain/integration';
import { executeElementPrint } from '../utils/printSheet';
import { escapeCsvCell } from '../utils/security';
import { useUrlTab } from '../hooks/useUrlTab';
import { ConfirmMutationDialog } from './ConfirmMutationDialog';
import { DocenteSelectField } from './shared/EntityPickers';

interface PlenariasViewProps {
  state: UnifiedOperationsState;
  docenteFilter: string;
  crossDraft: SsnCrossModuleDraft | null;
  onConsumeCrossDraft: () => void;
  onSendCrossDraft: (draft: SsnCrossModuleDraft) => void;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  hasGoogleToken?: boolean;
  isSyncingSheets?: boolean;
  onRequestPushPlenarias?: () => void;
  onExportPlenariaAtaDoc: (plenariaAno: PlenariaAno) => void;
  onCreateGoogleDoc: (title: string, bodyText: string) => void;
  onNotify: (msg: string) => void;
}

export const PlenariasView: React.FC<PlenariasViewProps> = ({
  state,
  docenteFilter,
  crossDraft,
  onConsumeCrossDraft,
  onSendCrossDraft,
  onCommitState,
  onRequestPushPlenarias,
  onExportPlenariaAtaDoc,
  onCreateGoogleDoc,
  onNotify,
}) => {
  const [subTab, setSubTab] = useUrlTab<'presenca' | 'preparacao'>(
    ['presenca', 'preparacao'],
    'presenca'
  );
  const [printPreviewMode, setPrintPreviewMode] = useState<'presenca' | 'pauta' | null>(null);

  // 1. Presença em Plenárias
  const anosDisponiveis = useMemo(
    () => Object.keys(state.plenarias).sort((a, b) => Number(b) - Number(a)),
    [state.plenarias]
  );
  const [plenariaAno, setPlenariaAno] = useState<string>(anosDisponiveis[0] || '2026');
  const plenariaAtual = state.plenarias[plenariaAno] || Object.values(state.plenarias)[0];

  const [showChamadaRapida, setShowChamadaRapida] = useState(false);
  const [chamadaDataCol, setChamadaDataCol] = useState<string>('');
  const [chamadaPresentes, setChamadaPresentes] = useState('');
  const [chamadaJustificadas, setChamadaJustificadas] = useState('');
  const [chamadaMarcarAusente, setChamadaMarcarAusente] = useState(true);
  const [chamadaNaoEncontrados, setChamadaNaoEncontrados] = useState<string[]>([]);
  const [novaReuniaoLabel, setNovaReuniaoLabel] = useState('');
  const [novaPessoaNome, setNovaPessoaNome] = useState('');
  const [novaPessoaSub, setNovaPessoaSub] = useState(false);
  const [editingDateCol, setEditingDateCol] = useState<string | null>(null);
  const [editingDateVal, setEditingDateVal] = useState('');
  const [dateEditError, setDateEditError] = useState<string | null>(null);
  const [deleteMeetingTarget, setDeleteMeetingTarget] = useState<string | null>(null);
  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [extraMode, setExtraMode] = useState<'linked' | 'manual'>('linked');
  const [extraDataIso, setExtraDataIso] = useState(new Date().toISOString().slice(0, 10));
  const [extraNumero, setExtraNumero] = useState('1.1');
  const [extraColLabel, setExtraColLabel] = useState('');
  const [extraPauta, setExtraPauta] = useState(
    '1. Pauta específica da Reunião Plenária Extraordinária\n2. Deliberações urgentes da Chefia e Colegiado.'
  );
  const [extraChamadaTipo, setExtraChamadaTipo] = useState<
    '1a_chamada' | '2a_chamada' | 'pauta_final'
  >('1a_chamada');

  // Replicação anual & Desativação (Remoção / Aposentadoria / Fim de Contrato)
  const [replicarModalOpen, setReplicarModalOpen] = useState(false);
  const [replicarTargetAno, setReplicarTargetAno] = useState<string>('');
  const [desativarModalOpen, setDesativarModalOpen] = useState(false);
  const [desativarDocenteNome, setDesativarDocenteNome] = useState<string>('');
  const [desativarMotivo, setDesativarMotivo] = useState<PlenariaMotivoDesativacao>('Aposentadoria');
  const [desativarDesdeData, setDesativarDesdeData] = useState<string>('');

  // 2. Preparação de Plenárias
  const [prepTipo, setPrepTipo] = useState<'Ordinária' | 'Extraordinária'>('Ordinária');
  const [prepAno, setPrepAno] = useState('2026');
  const [prepManualNum, setPrepManualNum] = useState(false);
  const [prepNumero, setPrepNumero] = useState('12');
  const [prepDataIso, setPrepDataIso] = useState('2026-12-09');
  const [prepPauta, setPrepPauta] = useState(
    '1. Informes da Chefia Departamental\n2. Aprovação de Ementas e Ensalamento\n3. Homologação de Pareceres de Comissões\n4. Assuntos gerais.'
  );
  const [prepChamadaTipo, setPrepChamadaTipo] = useState<
    '1a_chamada' | '2a_chamada' | 'pauta_final'
  >('1a_chamada');
  const [prepDocNome, setPrepDocNome] = useState('');
  const [prepDocCat, setPrepDocCat] = useState<'Documento' | 'Parecer'>('Documento');

  useEffect(() => {
    if (!prepManualNum) {
      const sug = sugerirNumeroPlenaria(state.plenariaPreparacoes || [], prepAno, prepTipo);
      setPrepNumero(sug);
    }
  }, [prepAno, prepTipo, prepManualNum, state.plenariaPreparacoes]);

  const incomingDraft = crossDraft?.targetModule === 'plenarias' ? crossDraft : null;

  const plenariaStats = useMemo(() => {
    if (!plenariaAtual) return [];
    const list = docenteFilter
      ? plenariaAtual.docentes.filter((d) => d.nome.toLowerCase() === docenteFilter.toLowerCase())
      : plenariaAtual.docentes;
    return computePlenariaDocenteStats(list, plenariaAtual.datas);
  }, [plenariaAtual, docenteFilter]);

  const plenariaChartBars = useMemo(() => {
    if (!plenariaAtual) return [];
    return plenariaAtual.datas.map((dt) => {
      const pres = plenariaAtual.docentes.filter((d) => d.presencas[dt] === 'PRESENTE').length;
      const aus = plenariaAtual.docentes.filter((d) => d.presencas[dt] === 'AUSENTE').length;
      const baseMes = dt.split(' - ')[0];
      const label = dt.includes('EXTRA') ? `${baseMes.slice(0, 3)}*` : baseMes.slice(0, 3);
      return { fullDt: dt, dt: label, pres, aus };
    });
  }, [plenariaAtual]);

  const rankingFaltas = useMemo(
    () => [...plenariaStats].sort((a, b) => b.faltas - a.faltas).slice(0, 5),
    [plenariaStats]
  );

  const pastaDrivePreview = useMemo(
    () => buildPlenariaDriveFolderPreview(prepAno, prepNumero, prepTipo, prepDataIso),
    [prepAno, prepNumero, prepTipo, prepDataIso]
  );

  const comunicacaoPreview = useMemo(
    () =>
      gerarTextoComunicacaoPlenaria({
        chamadaTipo: prepChamadaTipo,
        numero: prepNumero,
        tipo: prepTipo,
        dataIso: prepDataIso,
        pautaTexto: prepPauta,
        pastaDrive: pastaDrivePreview,
      }),
    [prepChamadaTipo, prepNumero, prepTipo, prepDataIso, prepPauta, pastaDrivePreview]
  );

  const downloadCsv = (filename: string, rows: string[][]) => {
    const csv = rows.map((r) => r.map((c) => escapeCsvCell(c)).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Arquivo ${filename} exportado.`);
  };

  const formatExtraColumnLabel = (dataIso: string, numero: string) => {
    const m = (dataIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const meses = [
      'JANEIRO',
      'FEVEREIRO',
      'MARÇO',
      'ABRIL',
      'MAIO',
      'JUNHO',
      'JULHO',
      'AGOSTO',
      'SETEMBRO',
      'OUTUBRO',
      'NOVEMBRO',
      'DEZEMBRO',
    ];
    if (!m) return `EXTRA ${numero}`.trim().toUpperCase();
    const [, yr, mo, dy] = m;
    const mes = meses[Math.max(0, Math.min(11, Number(mo) - 1))] || 'EXTRA';
    return `${mes} - ${dy}.${mo}.${yr} (EXTRA ${numero || '1.1'})`.toUpperCase();
  };

  const handleOpenExtraModal = () => {
    const ano = plenariaAtual?.ano || '2026';
    const nextNum = sugerirNumeroPlenaria(state.plenariaPreparacoes || [], ano, 'Extraordinária');
    const defaultIso = `${ano}-12-15`;
    setExtraMode('linked');
    setExtraDataIso(defaultIso);
    setExtraNumero(nextNum);
    setExtraColLabel(formatExtraColumnLabel(defaultIso, nextNum));
    setExtraModalOpen(true);
  };

  const handleConfirmDeleteMeeting = () => {
    if (!deleteMeetingTarget || !plenariaAtual) return;
    const colToDelete = deleteMeetingTarget;
    onCommitState((prev) => {
      const targetYear = prev.plenarias[plenariaAtual.ano];
      if (!targetYear) return prev;
      return {
        ...prev,
        plenarias: {
          ...prev.plenarias,
          [plenariaAtual.ano]: {
            ...targetYear,
            datas: targetYear.datas.filter((d) => d !== colToDelete),
            docentes: targetYear.docentes.map((doc) => {
              const nextPres = { ...doc.presencas };
              delete nextPres[colToDelete];
              return { ...doc, presencas: nextPres };
            }),
          },
        },
      };
    }, `Reunião "${colToDelete}" excluída da matriz de presença.`);
    if (chamadaDataCol === colToDelete) setChamadaDataCol('');
    if (editingDateCol === colToDelete) setEditingDateCol(null);
    setDeleteMeetingTarget(null);
  };

  const handleCreateExtraordinaria = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plenariaAtual) return;
    const ano = plenariaAtual.ano;
    const colLabel = (
      extraColLabel.trim() || formatExtraColumnLabel(extraDataIso, extraNumero)
    ).toUpperCase();
    if (plenariaAtual.datas.some((d) => d.toUpperCase() === colLabel)) {
      onNotify(`Já existe uma reunião registrada com o rótulo "${colLabel}".`);
      return;
    }

    if (extraMode === 'linked') {
      const num = extraNumero.trim() || '1.1';
      const pastaDrive = buildPlenariaDriveFolderPreview(ano, num, 'Extraordinária', extraDataIso);
      const prepEntry: PlenariaReuniaoPreparacao = {
        id: `PREP-${ano}-EXTRA-${num}-${Date.now()}`,
        ano,
        tipo: 'Extraordinária',
        numero: num,
        dataIso: extraDataIso,
        pastaDrive,
        pautaTexto: extraPauta.trim(),
        chamadaTipo: extraChamadaTipo,
        documentosAnexos: [],
      };
      onCommitState((prev) => {
        const yrObj = prev.plenarias[ano];
        return {
          ...prev,
          plenarias: yrObj
            ? {
                ...prev.plenarias,
                [ano]: {
                  ...yrObj,
                  datas: [...yrObj.datas, colLabel],
                },
              }
            : prev.plenarias,
          plenariaPreparacoes: [prepEntry, ...(prev.plenariaPreparacoes || [])],
        };
      }, `Plenária Extraordinária "${colLabel}" criada e vinculada à Preparação & Pauta.`);
      setPrepAno(ano);
      setPrepTipo('Extraordinária');
      setPrepManualNum(true);
      setPrepNumero(num);
      setPrepDataIso(extraDataIso);
      setPrepPauta(extraPauta.trim());
      setPrepChamadaTipo(extraChamadaTipo);
    } else {
      onCommitState((prev) => {
        const yrObj = prev.plenarias[ano];
        if (!yrObj) return prev;
        return {
          ...prev,
          plenarias: {
            ...prev.plenarias,
            [ano]: {
              ...yrObj,
              datas: [...yrObj.datas, colLabel],
            },
          },
        };
      }, `Plenária Extraordinária manual "${colLabel}" adicionada.`);
    }

    setExtraModalOpen(false);
  };

  const handleAplicarChamadaRapida = () => {
    if (!plenariaAtual) return;
    const targetCol = chamadaDataCol || plenariaAtual.datas[plenariaAtual.datas.length - 1];
    if (!targetCol) return;
    const res = aplicarChamadaRapidaPlenaria(
      plenariaAtual.docentes,
      targetCol,
      chamadaPresentes,
      chamadaJustificadas,
      chamadaMarcarAusente,
      plenariaAtual.datas
    );
    setChamadaNaoEncontrados(res.naoEncontrados);
    onCommitState(
      (prev) => ({
        ...prev,
        plenarias: {
          ...prev.plenarias,
          [plenariaAtual.ano]: {
            ...prev.plenarias[plenariaAtual.ano],
            docentes: res.updatedDocentes,
          },
        },
      }),
      `Chamada Rápida (${targetCol}): ${res.aplicadosPresentes} presentes, ${res.aplicadosJustificados} justificadas.`
    );
  };

  const replicacaoPreview = useMemo(() => {
    if (!plenariaAtual) return { incluidos: 0, excluidosInativos: [] as string[] };
    const targetYear = replicarTargetAno.trim() || String(Number(plenariaAtual.ano) + 1);
    const res = replicarPlenariaProximoAno(
      state.plenarias,
      plenariaAtual.ano,
      targetYear,
      state.docentes,
      state.docenteAliasMap
    );
    return { incluidos: res.incluidos, excluidosInativos: res.excluidosInativos };
  }, [plenariaAtual, replicarTargetAno, state.plenarias, state.docentes, state.docenteAliasMap]);

  const handleOpenDesativarModal = (presetDocente?: string) => {
    if (!plenariaAtual) return;
    const firstActive = plenariaAtual.docentes.find(
      (d) => !isDocenteInativoPlenaria(d, state.docentes, state.docenteAliasMap)
    );
    setDesativarDocenteNome(presetDocente || firstActive?.nome || plenariaAtual.docentes[0]?.nome || '');
    setDesativarMotivo('Remoção');
    setDesativarDesdeData(plenariaAtual.datas[plenariaAtual.datas.length - 1] || plenariaAtual.datas[0] || '');
    setDesativarModalOpen(true);
  };

  const handleConfirmDesativacao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plenariaAtual || !desativarDocenteNome) return;
    onCommitState(
      (prev) =>
        desativarDocentePlenaria(
          prev,
          plenariaAtual.ano,
          desativarDocenteNome,
          desativarMotivo,
          desativarDesdeData || undefined
        ),
      `${nomeVisivelDocente(desativarDocenteNome)} desativado(a) por ${desativarMotivo} a partir de ${desativarDesdeData || plenariaAtual.ano}.`
    );
    setDesativarModalOpen(false);
  };

  const handleConfirmReplicarProximoAno = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plenariaAtual) return;
    const targetYear = replicarTargetAno.trim() || String(Number(plenariaAtual.ano) + 1);
    const preview = replicarPlenariaProximoAno(
      state.plenarias,
      plenariaAtual.ano,
      targetYear,
      state.docentes,
      state.docenteAliasMap
    );
    onCommitState(
      (prev) => {
        const res = replicarPlenariaProximoAno(
          prev.plenarias,
          plenariaAtual.ano,
          targetYear,
          prev.docentes,
          prev.docenteAliasMap
        );
        return {
          ...prev,
          plenarias: res.nextPlenarias,
        };
      },
      `Lista de ${plenariaAtual.ano} replicada para ${targetYear}: ${preview.incluidos} ativo(s) mantido(s) e ${preview.excluidosInativos.length} inativo(s) removido(s).`
    );
    setPlenariaAno(targetYear);
    setReplicarModalOpen(false);
  };

  const handleApplyIncomingPatrimonioDraft = () => {
    if (!incomingDraft) return;
    const addendum = incomingDraft.payload.pautaAddendum || incomingDraft.payload.corpo || incomingDraft.summary;
    const { nextPauta, added } = appendPautaFromCrossDraft(prepPauta, addendum);
    setPrepPauta(nextPauta);
    setSubTab('preparacao');
    if (added) {
      onCommitState((prev) => {
        const list = prev.plenariaPreparacoes || [];
        const targetId = `PREP-${prepAno}-${prepNumero}`;
        const existing = list.find((p) => p.id === targetId);
        const updatedPreps = existing
          ? list.map((p) => (p.id === targetId ? { ...p, pautaTexto: nextPauta } : p))
          : [
              {
                id: targetId,
                ano: prepAno,
                tipo: prepTipo,
                numero: prepNumero,
                dataIso: prepDataIso,
                pastaDrive: pastaDrivePreview,
                pautaTexto: nextPauta,
                chamadaTipo: prepChamadaTipo,
                documentosAnexos: [],
              },
              ...list,
            ];
        return {
          ...prev,
          plenariaPreparacoes: updatedPreps,
          atividadesRecentes: [
            {
              id: `LOG-PL-${Date.now()}`,
              timestamp: new Date().toISOString(),
              regra: 'Patrimônio → Pauta Plenária',
              detalhe: `Demanda anexada à ${prepNumero}ª Plenária (${prepAno}).`,
              ator: 'Gestão SSN',
              modulo: 'plenarias' as const,
            },
            ...prev.atividadesRecentes,
          ].slice(0, 30),
        };
      }, 'Itens pendentes incluídos na pauta da Plenária.');
    } else {
      onNotify('Estes itens já constavam na pauta atual.');
    }
    onConsumeCrossDraft();
  };

  const sendPlenariaToGedoc = (especie: 'comunicado' | 'ata' | 'lista_plenaria') => {
    const numFormat = `${prepNumero}/${prepAno}/SSN/ESS`;
    if (especie === 'lista_plenaria') {
      const lista = (plenariaAtual?.docentes || []).map((d) => ({
        nome: nomeVisivelDocente(d.nome),
        cargo: d.substituto ? 'Substituto' : 'Efetivo',
        ausente: false,
      }));
      onSendCrossDraft({
        id: `DRAFT-PL-LA3-${Date.now()}`,
        sourceModule: 'plenarias',
        targetModule: 'gedoc',
        operation: 'plenaria-to-gedoc',
        createdAt: new Date().toISOString(),
        summary: `Lista de Presença (LA-3) · ${prepNumero}ª Plenária ${prepTipo} (${prepDataIso})`,
        payload: {
          gedocEspecie: 'lista_plenaria',
          numero: `LA-3 · ${prepNumero}ª/${prepAno}`,
          data: prepDataIso,
          assunto: `Lista de Presença da ${prepNumero}ª Reunião Plenária ${prepTipo} do Departamento de Serviço Social de Niterói (SSN)`,
          itensLista: lista,
        },
      });
      return;
    }

    if (especie === 'ata') {
      onSendCrossDraft({
        id: `DRAFT-PL-ATA-${Date.now()}`,
        sourceModule: 'plenarias',
        targetModule: 'gedoc',
        operation: 'plenaria-to-gedoc',
        createdAt: new Date().toISOString(),
        summary: `Ata da ${prepNumero}ª Plenária ${prepTipo} (${prepDataIso})`,
        payload: {
          gedocEspecie: 'ata',
          numero: numFormat,
          data: prepDataIso,
          assunto: `Ata da ${prepNumero}ª Reunião Plenária ${prepTipo} do SSN/ESS/UFF`,
          corpo: [
            `Aos dias de referência de ${prepDataIso}, reuniu-se o Colegiado do Departamento de Serviço Social de Niterói (SSN), em sessão ${prepTipo.toLowerCase()}, sob a presidência da Chefia Departamental.`,
            '',
            'PAUTA APRECIADA E DELIBERAÇÕES:',
            prepPauta,
            '',
            `Pasta oficial de documentos no Google Drive: ${pastaDrivePreview}`,
            '',
            'Nada mais havendo a tratar, foi lavrada a presente ata que vai assinada pela Chefia e Secretaria.',
          ].join('\n'),
        },
      });
      return;
    }

    onSendCrossDraft({
      id: `DRAFT-PL-CONV-${Date.now()}`,
      sourceModule: 'plenarias',
      targetModule: 'gedoc',
      operation: 'plenaria-to-gedoc',
      createdAt: new Date().toISOString(),
      summary: `Convocação / Pauta · ${prepNumero}ª Plenária ${prepTipo}`,
      payload: {
        gedocEspecie: 'comunicado',
        numero: numFormat,
        data: prepDataIso,
        assunto: `Convocação — ${prepNumero}ª Reunião Plenária ${prepTipo} SSN (${prepDataIso})`,
        interessado: 'Corpo Docente e Representação Discente do SSN/ESS/UFF',
        corpo: comunicacaoPreview,
      },
    });
  };

  return (
    <div className="space-y-4">
      {incomingDraft && (
        <div
          role="region"
          aria-label="Rascunho recebido para Pauta da Plenária"
          className="rounded-xl border-2 border-[var(--gold)] bg-[var(--gold-soft)]/80 dark:bg-[var(--gold)]/15 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-0.5 text-xs">
            <div className="font-semibold text-[#111D13] dark:text-[#F7ECC8] flex items-center gap-1.5">
              <ArrowRightLeft className="w-4 h-4 text-[var(--gold-ink)] dark:text-[var(--gold-ink)]" />
              <span>Demanda recebida para Pauta da Plenária</span>
            </div>
            <div className="text-[var(--ink-1)]">{incomingDraft.summary}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleApplyIncomingPatrimonioDraft}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Anexar à Pauta ({prepNumero}ª Plenária)</span>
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

      {/* Subtab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Sub-abas de Plenárias"
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--paper-1)] border border-[var(--hairline)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'presenca'}
            onClick={() => setSubTab('presenca')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
              subTab === 'presenca' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
            }`}
          >
            Presença em Plenárias ({plenariaAtual?.ano || '2026'})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'preparacao'}
            onClick={() => setSubTab('preparacao')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
              subTab === 'preparacao' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
            }`}
          >
            Preparação & Pauta ({prepNumero}ª {prepTipo})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => sendPlenariaToGedoc('lista_plenaria')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand)]/30 dark:text-[var(--accent-text)] cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Preparar Lista LA-3 no Gerador</span>
          </button>
          <button
            type="button"
            onClick={() => setPrintPreviewMode(subTab === 'presenca' ? 'presenca' : 'pauta')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Pré-visualizar A4</span>
          </button>
        </div>
      </div>

      {/* SUBTAB 1: PRESENÇA EM PLENÁRIAS */}
      {subTab === 'presenca' && plenariaAtual && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper-1)] border border-[var(--hairline)]">
                {anosDisponiveis.map((ano) => (
                  <button
                    key={ano}
                    type="button"
                    onClick={() => setPlenariaAno(ano)}
                    className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer tabular-nums ${
                      plenariaAtual.ano === ano
                        ? 'bg-[var(--brand)] text-white'
                        : 'text-[var(--ink-2)]'
                    }`}
                  >
                    {ano}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextYear = String(Number(anosDisponiveis[0] || '2026') + 1);
                  if (state.plenarias[nextYear]) {
                    setPlenariaAno(nextYear);
                    return;
                  }
                  const preview = replicarPlenariaProximoAno(
                    state.plenarias,
                    plenariaAtual.ano,
                    nextYear,
                    state.docentes,
                    state.docenteAliasMap
                  );
                  onCommitState(
                    (prev) => ({
                      ...prev,
                      plenarias: replicarPlenariaProximoAno(
                        prev.plenarias,
                        plenariaAtual.ano,
                        nextYear,
                        prev.docentes,
                        prev.docenteAliasMap
                      ).nextPlenarias,
                    }),
                    `Exercício ${nextYear} criado com ${preview.incluidos} ativo(s) (${preview.excluidosInativos.length} inativo(s) excluído(s)).`
                  );
                  setPlenariaAno(nextYear);
                }}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] hover:bg-[var(--paper-2)] cursor-pointer"
              >
                + Novo Ano
              </button>
              <button
                type="button"
                onClick={() => {
                  setReplicarTargetAno(String(Number(plenariaAtual.ano) + 1));
                  setReplicarModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--accent-text)] hover:bg-[var(--paper-3)] dark:bg-[var(--brand)]/25 dark:text-[var(--accent-text)] cursor-pointer"
              >
                <CopyPlus className="w-3.5 h-3.5" />
                <span>Replicar Lista Próx. Ano</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenDesativarModal()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-300 bg-red-50 text-red-800 hover:bg-red-100 dark:bg-red-950/30 dark:border-red-800/60 dark:text-red-200 cursor-pointer"
              >
                <UserMinus className="w-3.5 h-3.5" />
                <span>Remoção / Aposentadoria</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setChamadaDataCol(plenariaAtual.datas[plenariaAtual.datas.length - 1] || '');
                  setShowChamadaRapida(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Chamada Rápida</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(`plenarias_${plenariaAtual.ano}.csv`, [
                    ['Docente', 'Vínculo', ...plenariaAtual.datas],
                    ...plenariaAtual.docentes.map((d) => [
                      nomeVisivelDocente(d.nome),
                      d.substituto ? 'Substituto' : 'Efetivo',
                      ...plenariaAtual.datas.map((dt) => d.presencas[dt] || ''),
                    ]),
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => sendPlenariaToGedoc('ata')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand)]/30 dark:text-[var(--accent-text)] cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Preparar Ata no Gerador</span>
              </button>
              {onRequestPushPlenarias && (
                <button
                  type="button"
                  onClick={onRequestPushPlenarias}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Salvar no Sheets</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onExportPlenariaAtaDoc(plenariaAtual)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Ata Google Docs</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4">
              <div className="text-xs font-semibold text-[var(--ink-0)] mb-2">
                Comparecimento por Reunião · Exercício {plenariaAtual.ano}
              </div>
              <div className="flex items-end justify-between gap-2 overflow-x-auto min-h-[112px] pt-3 border-b border-[var(--hairline)] pb-1">
                {plenariaChartBars.map((b) => {
                  const max = Math.max(plenariaAtual.docentes.length, 1);
                  const hp = Math.max(4, Math.round((b.pres / max) * 72));
                  return (
                    <div
                      key={b.fullDt}
                      title={b.fullDt}
                      className="flex flex-col items-center gap-1 min-w-[44px] flex-1"
                    >
                      <span className="text-[10px] font-semibold tabular-nums text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                        {b.pres}P/{b.aus}F
                      </span>
                      <div className="w-6 rounded-t bg-[var(--brand)]" style={{ height: `${hp}px` }} />
                      <span className="text-[10px] text-[var(--ink-2)] truncate max-w-full">
                        {b.dt}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4">
              <div className="text-xs font-semibold text-[var(--ink-0)] mb-2">
                Ranking de Faltas Não Justificadas ({plenariaAtual.ano})
              </div>
              <div className="space-y-1.5 text-xs">
                {rankingFaltas.map((r) => (
                  <div key={r.nome} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[var(--ink-1)]">{r.nome}</span>
                    <span className="font-semibold tabular-nums text-[var(--ink-0)]">
                      {r.faltas} falta(s) · {r.freqPct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3 flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={novaReuniaoLabel}
                onChange={(e) => setNovaReuniaoLabel(e.target.value)}
                placeholder="Nova reunião (ex.: DEZEMBRO - 10.12.2026)"
                className="rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 w-60"
              />
              <button
                type="button"
                onClick={() => {
                  if (!novaReuniaoLabel.trim()) return;
                  const label = novaReuniaoLabel.trim().toUpperCase();
                  onCommitState(
                    (prev) => ({
                      ...prev,
                      plenarias: {
                        ...prev.plenarias,
                        [plenariaAtual.ano]: {
                          ...prev.plenarias[plenariaAtual.ano],
                          datas: [...prev.plenarias[plenariaAtual.ano].datas, label],
                        },
                      },
                    }),
                    `Reunião ${label} adicionada.`
                  );
                  setNovaReuniaoLabel('');
                }}
                className="px-2.5 py-1.5 rounded-md bg-[var(--brand)] text-white font-semibold cursor-pointer"
              >
                + Reunião
              </button>
              <button
                type="button"
                onClick={handleOpenExtraModal}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[var(--gold)] text-[#111D13] font-semibold hover:opacity-90 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Plenária Extraordinária</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <DocenteSelectField
                value={novaPessoaNome}
                onChange={setNovaPessoaNome}
                docentes={state.docentes}
                compact
                allowCustom
                placeholder="— Selecionar docente para incluir —"
                className="w-64"
              />
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={novaPessoaSub}
                  onChange={(e) => setNovaPessoaSub(e.target.checked)}
                />
                <span>Sub.</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  if (!novaPessoaNome.trim()) return;
                  const nome = nomeVisivelDocente(novaPessoaNome);
                  onCommitState(
                    (prev) => ({
                      ...prev,
                      plenarias: {
                        ...prev.plenarias,
                        [plenariaAtual.ano]: {
                          ...prev.plenarias[plenariaAtual.ano],
                          docentes: [
                            ...prev.plenarias[plenariaAtual.ano].docentes,
                            { nome, substituto: novaPessoaSub, presencas: {} },
                          ],
                        },
                      },
                    }),
                    `${nome} incluído(a) na lista de plenárias.`
                  );
                  setNovaPessoaNome('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Pessoa</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-2">
            {dateEditError && (
              <div className="rounded-lg border border-[#B91C1C]/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] flex items-center justify-between">
                <span>{dateEditError}</span>
                <button
                  type="button"
                  onClick={() => setDateEditError(null)}
                  className="text-[11px] underline cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                    <th className="py-2 pr-3 font-semibold sticky left-0 bg-[var(--paper-1)]">
                      Docente
                    </th>
                    {plenariaAtual.datas.map((d) => (
                      <th key={d} className="py-2 px-2 font-semibold whitespace-nowrap">
                        {editingDateCol === d ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              aria-label={`Editar data ${d}`}
                              value={editingDateVal}
                              onChange={(e) => setEditingDateVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const res = renamePlenariaData(plenariaAtual, d, editingDateVal);
                                  if (!res.ok || res.error) {
                                    setDateEditError(res.error || 'Não foi possível renomear a data.');
                                    return;
                                  }
                                  setDateEditError(null);
                                  onCommitState(
                                    (prev) => ({
                                      ...prev,
                                      plenarias: {
                                        ...prev.plenarias,
                                        [plenariaAtual.ano]: res.nextPlenaria,
                                      },
                                    }),
                                    `Data da coluna atualizada para ${editingDateVal.trim().toUpperCase()}.`
                                  );
                                  setEditingDateCol(null);
                                } else if (e.key === 'Escape') {
                                  setEditingDateCol(null);
                                  setDateEditError(null);
                                }
                              }}
                              className="w-40 rounded border border-[var(--brand)] bg-[var(--paper-0)] px-2 py-0.5 text-[11px] text-[var(--ink-0)]"
                            />
                            <button
                              type="button"
                              aria-label="Salvar data da reunião"
                              onClick={() => {
                                const res = renamePlenariaData(plenariaAtual, d, editingDateVal);
                                if (!res.ok || res.error) {
                                  setDateEditError(res.error || 'Não foi possível renomear a data.');
                                  return;
                                }
                                setDateEditError(null);
                                onCommitState(
                                  (prev) => ({
                                    ...prev,
                                    plenarias: {
                                      ...prev.plenarias,
                                      [plenariaAtual.ano]: res.nextPlenaria,
                                    },
                                  }),
                                  `Data da coluna atualizada para ${editingDateVal.trim().toUpperCase()}.`
                                );
                                setEditingDateCol(null);
                              }}
                              className="p-1 rounded bg-[var(--brand)] text-white cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Cancelar edição de data"
                              onClick={() => {
                                setEditingDateCol(null);
                                setDateEditError(null);
                              }}
                              className="p-1 rounded border border-[var(--hairline)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 group">
                            <span>{d}</span>
                            <button
                              type="button"
                              aria-label={`Editar data ${d}`}
                              title="Editar título/data da reunião"
                              onClick={() => {
                                setEditingDateCol(d);
                                setEditingDateVal(d);
                                setDateEditError(null);
                              }}
                              className="p-0.5 rounded hover:bg-[var(--paper-2)] text-[var(--ink-2)] hover:text-[var(--accent-text)] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Excluir reunião ${d}`}
                              title="Excluir reunião"
                              onClick={() => setDeleteMeetingTarget(d)}
                              className="p-0.5 rounded hover:bg-red-500/10 text-[var(--ink-2)] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </th>
                    ))}
                    <th className="py-2 pl-3 font-semibold text-right">Freq.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {plenariaAtual.docentes
                    .filter((d) =>
                      docenteFilter ? d.nome.toLowerCase() === docenteFilter.toLowerCase() : true
                    )
                    .map((doc) => {
                      const stat = plenariaStats.find(
                        (s) => s.nome === nomeVisivelDocente(doc.nome)
                      );
                      const isInativo = isDocenteInativoPlenaria(
                        doc,
                        state.docentes,
                        state.docenteAliasMap
                      );
                      return (
                        <tr
                          key={doc.nome}
                          className={
                            isInativo
                              ? 'bg-red-50/40 dark:bg-red-950/15'
                              : 'hover:bg-[var(--paper-0)]'
                          }
                        >
                          <td
                            className={`py-2 pr-3 font-medium text-[var(--ink-0)] whitespace-nowrap sticky left-0 ${
                              isInativo
                                ? 'bg-[#FDF2F2] dark:bg-[#231414]'
                                : 'bg-[var(--paper-1)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <span className={isInativo ? 'line-through opacity-75' : ''}>
                                  {nomeVisivelDocente(doc.nome)}
                                </span>{' '}
                                {doc.substituto ? (
                                  <span className="text-[10px] text-[var(--ink-2)]">(Sub.)</span>
                                ) : null}
                                {isInativo && (
                                  <span className="ml-1.5 rounded bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200 px-1.5 py-0.5 text-[10px] font-semibold">
                                    {doc.motivoInativacao || 'Inativo'}
                                    {doc.inativoDesdeData ? ` · desde ${doc.inativoDesdeData}` : ''}
                                  </span>
                                )}
                              </div>
                              {isInativo ? (
                                <button
                                  type="button"
                                  title="Reativar docente na lista e no Cadastro Mestre"
                                  aria-label={`Reativar ${nomeVisivelDocente(doc.nome)}`}
                                  onClick={() =>
                                    onCommitState(
                                      (prev) =>
                                        reativarDocentePlenaria(prev, plenariaAtual.ano, doc.nome),
                                      `${nomeVisivelDocente(doc.nome)} reativado(a) na lista e no Cadastro Mestre.`
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--hairline)] bg-[var(--paper-0)] text-[10px] font-semibold text-[var(--ink-1)] hover:text-[var(--accent-text)] cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Reativar</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  title="Remover / desativar docente (Fim de Contrato, Aposentadoria ou Remoção) para não aparecer no próximo ano"
                                  aria-label={`Remover ou desativar ${nomeVisivelDocente(doc.nome)}`}
                                  onClick={() => handleOpenDesativarModal(doc.nome)}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-red-200/80 bg-red-50/70 text-[10px] font-semibold text-red-700 hover:bg-red-100 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-200 cursor-pointer"
                                >
                                  <UserMinus className="w-3 h-3" />
                                  <span>Desativar</span>
                                </button>
                              )}
                            </div>
                          </td>
                          {plenariaAtual.datas.map((dt) => {
                            const cellVal = doc.presencas[dt] || '';
                            const isDesligamentoCell =
                              cellVal === 'FIM DE CONTRATO' ||
                              cellVal === 'APOSENTADORIA' ||
                              cellVal === 'REMOÇÃO';
                            return (
                              <td key={dt} className="py-1.5 px-1.5 whitespace-nowrap">
                                <select
                                  aria-label={`Presença de ${nomeVisivelDocente(doc.nome)} em ${dt}`}
                                  value={cellVal}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const isDeslig =
                                      val === 'FIM DE CONTRATO' ||
                                      val === 'APOSENTADORIA' ||
                                      val === 'REMOÇÃO';
                                    if (isDeslig) {
                                      const motivoMap: Record<string, PlenariaMotivoDesativacao> = {
                                        'FIM DE CONTRATO': 'Fim de Contrato',
                                        APOSENTADORIA: 'Aposentadoria',
                                        REMOÇÃO: 'Remoção',
                                      };
                                      onCommitState(
                                        (prev) =>
                                          desativarDocentePlenaria(
                                            prev,
                                            plenariaAtual.ano,
                                            doc.nome,
                                            motivoMap[val],
                                            dt
                                          ),
                                        `${nomeVisivelDocente(doc.nome)} marcado(a) como ${motivoMap[val]} a partir de ${dt} e desativado(a).`
                                      );
                                      return;
                                    }
                                    onCommitState((prev) => ({
                                      ...prev,
                                      plenarias: {
                                        ...prev.plenarias,
                                        [plenariaAtual.ano]: {
                                          ...prev.plenarias[plenariaAtual.ano],
                                          docentes: prev.plenarias[plenariaAtual.ano].docentes.map(
                                            (item) =>
                                              item.nome === doc.nome
                                                ? {
                                                    ...item,
                                                    presencas: { ...item.presencas, [dt]: val },
                                                  }
                                                : item
                                          ),
                                        },
                                      },
                                    }));
                                  }}
                                  className={`rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-1.5 py-1 text-[11px] font-semibold ${
                                    cellVal === 'PRESENTE'
                                      ? 'text-[var(--accent-text)] dark:text-[var(--accent-text)]'
                                      : cellVal === 'AUSENTE'
                                      ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                                      : isDesligamentoCell
                                      ? 'text-red-800 bg-red-50 dark:text-red-200 dark:bg-red-950/30'
                                      : 'text-[var(--ink-2)]'
                                  }`}
                                >
                                  {PLENARIA_STATUS_OPCOES.map((opt) => (
                                    <option key={opt || 'vazio'} value={opt}>
                                      {opt || '—'}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            );
                          })}
                          <td className="py-2 pl-3 text-right font-semibold">
                            {stat ? `${stat.freqPct}%` : '—'}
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

      {/* SUBTAB 2: PREPARAÇÃO DE PLENÁRIAS */}
      {subTab === 'preparacao' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
            <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
              Preparação da Reunião Plenária · Pasta Drive & Documentos
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Tipo de Reunião</label>
                <select
                  value={prepTipo}
                  onChange={(e) =>
                    setPrepTipo(e.target.value as 'Ordinária' | 'Extraordinária')
                  }
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                >
                  <option value="Ordinária">Ordinária (N)</option>
                  <option value="Extraordinária">Extraordinária (N.k)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Ano</label>
                <input
                  type="text"
                  value={prepAno}
                  onChange={(e) => setPrepAno(e.target.value)}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold">Numeração</label>
                  <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] text-[var(--ink-2)]">
                    <input
                      type="checkbox"
                      checked={prepManualNum}
                      onChange={(e) => setPrepManualNum(e.target.checked)}
                    />
                    <span>Manual</span>
                  </label>
                </div>
                <input
                  type="text"
                  disabled={!prepManualNum}
                  value={prepNumero}
                  onChange={(e) => setPrepNumero(e.target.value)}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Data da Plenária</label>
                <input
                  type="date"
                  value={prepDataIso}
                  onChange={(e) => setPrepDataIso(e.target.value)}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
            </div>

            <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--ink-0)] flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5 text-[var(--accent-text)] dark:text-[var(--accent-text)]" />
                  <span>Pasta Padrão no Google Drive</span>
                </span>
                {state.sheetIds.plenariasFolderId && (
                  <a
                    href={`https://drive.google.com/drive/folders/${encodeURIComponent(state.sheetIds.plenariasFolderId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] hover:underline"
                  >
                    Abrir Pasta Drive →
                  </a>
                )}
              </div>
              <div className="font-mono-code text-[11px] text-[var(--ink-1)] break-all">
                {pastaDrivePreview}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Pontos da Pauta</label>
              <textarea
                rows={4}
                value={prepPauta}
                onChange={(e) => setPrepPauta(e.target.value)}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 text-xs"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--ink-0)]">
                Documentos & Pareceres da Reunião
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <input
                  type="text"
                  value={prepDocNome}
                  onChange={(e) => setPrepDocNome(e.target.value)}
                  placeholder="Nome do documento ou parecer (PDF)..."
                  className="flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
                <select
                  value={prepDocCat}
                  onChange={(e) => setPrepDocCat(e.target.value as 'Documento' | 'Parecer')}
                  className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                >
                  <option value="Documento">Documento</option>
                  <option value="Parecer">Parecer</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!prepDocNome.trim()) return;
                    onCommitState((prev) => {
                      const list = prev.plenariaPreparacoes || [];
                      const targetId = `PREP-${prepAno}-${prepNumero}`;
                      const existing = list.find((p) => p.id === targetId);
                      const docEntry = {
                        nome: prepDocNome.trim(),
                        categoria: prepDocCat,
                        enviadoEm: new Date().toISOString().slice(0, 10),
                      };
                      if (existing) {
                        return {
                          ...prev,
                          plenariaPreparacoes: list.map((p) =>
                            p.id === targetId
                              ? { ...p, documentosAnexos: [...p.documentosAnexos, docEntry] }
                              : p
                          ),
                        };
                      }
                      const created: PlenariaReuniaoPreparacao = {
                        id: targetId,
                        ano: prepAno,
                        tipo: prepTipo,
                        numero: prepNumero,
                        dataIso: prepDataIso,
                        pastaDrive: pastaDrivePreview,
                        pautaTexto: prepPauta,
                        chamadaTipo: prepChamadaTipo,
                        documentosAnexos: [docEntry],
                      };
                      return { ...prev, plenariaPreparacoes: [created, ...list] };
                    }, `Anexo "${prepDocNome}" adicionado à pauta.`);
                    setPrepDocNome('');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--brand)] text-white font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Anexar</span>
                </button>
              </div>
              <div className="divide-y divide-[var(--hairline)] rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3">
                {(state.plenariaPreparacoes || [])
                  .flatMap((p) =>
                    p.documentosAnexos.map((a, idx) => ({ ...a, prepId: p.id, idx, num: p.numero }))
                  )
                  .map((doc) => (
                    <div
                      key={`${doc.prepId}-${doc.idx}`}
                      className="py-2 flex items-center justify-between text-xs"
                    >
                      <span>
                        <strong className="text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                          [{doc.categoria}]
                        </strong>{' '}
                        {doc.nome} <span className="text-[var(--ink-2)]">(Plenária {doc.num})</span>
                      </span>
                      <span className="text-[11px] text-[var(--ink-2)] tabular-nums">
                        {doc.enviadoEm}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                Comunicação & Convocação (E-mail / Pauta)
              </h3>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)]">
                {[
                  { id: '1a_chamada', label: '1ª Chamada' },
                  { id: '2a_chamada', label: '2ª Chamada' },
                  { id: 'pauta_final', label: 'Pauta Final' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setPrepChamadaTipo(c.id as '1a_chamada' | '2a_chamada' | 'pauta_final')
                    }
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                      prepChamadaTipo === c.id
                        ? 'bg-[var(--brand)] text-white'
                        : 'text-[var(--ink-2)]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <pre className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-4 text-xs whitespace-pre-wrap leading-relaxed min-h-[240px]">
              {comunicacaoPreview}
            </pre>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(comunicacaoPreview);
                    onNotify('Texto da convocação copiado.');
                  } catch {
                    onNotify('Selecione o texto para copiar.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Comunicação</span>
              </button>
              <button
                type="button"
                onClick={() => sendPlenariaToGedoc('comunicado')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand)]/30 dark:text-[var(--accent-text)] cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Preparar Convocação no Gerador</span>
              </button>
              <button
                type="button"
                onClick={() => sendPlenariaToGedoc('ata')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Preparar Ata no Gerador</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCreateGoogleDoc(
                    `Pauta ${prepNumero}ª Plenária ${prepTipo} SSN (${prepDataIso})`,
                    comunicacaoPreview
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Gerar Minuta no Google Docs</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Chamada Rápida Plenária */}
      {showChamadaRapida && plenariaAtual && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chamada Rápida da Plenária"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-2xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold">
                Chamada Rápida · Plenária {plenariaAtual.ano}
              </h4>
              <button
                type="button"
                onClick={() => setShowChamadaRapida(false)}
                aria-label="Fechar chamada rápida"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs">
              <label className="block font-semibold mb-1">Reunião Alvo</label>
              <select
                value={chamadaDataCol}
                onChange={(e) => setChamadaDataCol(e.target.value)}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
              >
                {plenariaAtual.datas.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Presentes (1 por linha)</label>
                <textarea
                  rows={5}
                  value={chamadaPresentes}
                  onChange={(e) => setChamadaPresentes(e.target.value)}
                  placeholder={'Adriana Ramos\nAndrea Araujo do Vale'}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Justificadas (Nome — motivo)</label>
                <textarea
                  rows={5}
                  value={chamadaJustificadas}
                  onChange={(e) => setChamadaJustificadas(e.target.value)}
                  placeholder={'Valeria Rosa Bicudo — licença capacitação\nMaria Cristina — pós-doc'}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2.5"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={chamadaMarcarAusente}
                onChange={(e) => setChamadaMarcarAusente(e.target.checked)}
              />
              <span>Marcar docentes restantes sem registro como AUSENTE nesta data</span>
            </label>
            {chamadaNaoEncontrados.length > 0 && (
              <div className="rounded-lg border border-[var(--gold)]/50 bg-[var(--gold-soft)] p-2.5 text-xs">
                Não localizados: {chamadaNaoEncontrados.join(', ')}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowChamadaRapida(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={handleAplicarChamadaRapida}
                className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Aplicar Chamada</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A4 Print Preview Modal */}
      {printPreviewMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pré-visualização A4 Plenárias"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[var(--brand-2)] text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold">
                  {printPreviewMode === 'presenca'
                    ? `Pré-visualização A4 Paisagem · Presença em Plenárias (${plenariaAtual?.ano})`
                    : `Pré-visualização A4 Retrato · Pauta & Convocação (${prepNumero}ª Plenária ${prepTipo})`}
                </h3>
                <p className="text-[11px] text-[#DCE9DC]">
                  Layout institucional sem dados pessoais sensíveis · Pronto para impressão
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    executeElementPrint(
                      'ssn-plenarias-a4-sheet',
                      printPreviewMode === 'presenca'
                        ? `Lista de Presença em Plenárias · ${plenariaAtual?.ano}`
                        : `Pauta ${prepNumero}ª Plenária ${prepTipo} SSN`,
                      printPreviewMode === 'presenca' ? 'landscape' : 'portrait'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gold)] hover:opacity-90 text-[#111D13] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir documento</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewMode(null)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-[#E7ECE5]">
              <div
                id="ssn-plenarias-a4-sheet"
                className="ssn-pp bg-white text-[#1A241E] p-6 rounded shadow-sm mx-auto max-w-[1040px]"
              >
                <div className="ph">
                  <div>
                    <div className="ph-kicker">
                      Universidade Federal Fluminense · Escola de Serviço Social · SSN
                    </div>
                    <h2>
                      {printPreviewMode === 'presenca'
                        ? `Quadro Anual de Frequência em Plenárias Departamentais — ${plenariaAtual?.ano}`
                        : `${prepNumero}ª Reunião Plenária ${prepTipo} SSN (${prepDataIso})`}
                    </h2>
                  </div>
                  <div className="ph-meta">Emitido em {new Date().toLocaleDateString('pt-BR')}</div>
                </div>

                {printPreviewMode === 'presenca' && plenariaAtual ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Docente</th>
                        {plenariaAtual.datas.map((d) => (
                          <th key={d}>{d}</th>
                        ))}
                        <th>Freq.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plenariaAtual.docentes.map((doc) => {
                        const st = plenariaStats.find(
                          (s) => s.nome === nomeVisivelDocente(doc.nome)
                        );
                        return (
                          <tr key={doc.nome}>
                            <td className="dn">
                              {nomeVisivelDocente(doc.nome)}
                              {doc.substituto ? ' (Sub.)' : ''}
                              {isDocenteInativoPlenaria(doc, state.docentes, state.docenteAliasMap)
                                ? ` · [${doc.motivoInativacao || 'Inativo'}]`
                                : ''}
                            </td>
                            {plenariaAtual.datas.map((dt) => (
                              <td key={dt}>{doc.presencas[dt] || '—'}</td>
                            ))}
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>
                              {st ? `${st.freqPct}%` : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="total-row">
                        <td colSpan={plenariaAtual.datas.length + 1}>
                          Quórum consolidado ({plenariaAtual.datas.length} reuniões registradas)
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {plenariaAtual.docentes.length} docente(s)
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                ) : (
                  <div className="space-y-4">
                    <div className="rel-sum">
                      <strong>Pasta no Google Drive:</strong> {pastaDrivePreview}
                    </div>
                    <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '11px', lineHeight: 1.55 }}>
                      {comunicacaoPreview}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modal: Criar Plenária Extraordinária */}
      {extraModalOpen && plenariaAtual && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Criar Plenária Extraordinária"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleCreateExtraordinaria}
            className="w-full max-w-xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                Criar Plenária Extraordinária · Exercício {plenariaAtual.ano}
              </h4>
              <button
                type="button"
                onClick={() => setExtraModalOpen(false)}
                aria-label="Fechar modal Plenária Extraordinária"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setExtraMode('linked')}
                className={`p-3 rounded-lg border text-left cursor-pointer ${
                  extraMode === 'linked'
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)]/70 dark:bg-[var(--brand)]/25'
                    : 'border-[var(--hairline)] bg-[var(--paper-0)]'
                }`}
              >
                <div className="font-semibold text-[var(--ink-0)]">
                  Conectar com Preparação &amp; Pauta
                </div>
                <div className="text-[11px] text-[var(--ink-2)] mt-0.5">
                  Cria a coluna na Presença e gera pauta, numeração N.k e pasta Drive vinculadas.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setExtraMode('manual')}
                className={`p-3 rounded-lg border text-left cursor-pointer ${
                  extraMode === 'manual'
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)]/70 dark:bg-[var(--brand)]/25'
                    : 'border-[var(--hairline)] bg-[var(--paper-0)]'
                }`}
              >
                <div className="font-semibold text-[var(--ink-0)]">
                  Criar Isolada Manualmente
                </div>
                <div className="text-[11px] text-[var(--ink-2)] mt-0.5">
                  Insere apenas a coluna da reunião na matriz de frequência deste exercício.
                </div>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Data da Reunião</label>
                <input
                  type="date"
                  value={extraDataIso}
                  onChange={(e) => {
                    const iso = e.target.value;
                    setExtraDataIso(iso);
                    setExtraColLabel(formatExtraColumnLabel(iso, extraNumero));
                  }}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Numeração (N.k)</label>
                <input
                  type="text"
                  value={extraNumero}
                  onChange={(e) => {
                    const num = e.target.value;
                    setExtraNumero(num);
                    setExtraColLabel(formatExtraColumnLabel(extraDataIso, num));
                  }}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Título da Coluna na Tabela</label>
              <input
                type="text"
                required
                value={extraColLabel}
                onChange={(e) => setExtraColLabel(e.target.value)}
                placeholder="Ex.: DEZEMBRO - 15.12.2026 (EXTRA 1.1)"
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-semibold"
              />
            </div>

            {extraMode === 'linked' && (
              <>
                <div>
                  <label className="block font-semibold mb-1">Chamada Inicial</label>
                  <select
                    value={extraChamadaTipo}
                    onChange={(e) =>
                      setExtraChamadaTipo(
                        e.target.value as '1a_chamada' | '2a_chamada' | 'pauta_final'
                      )
                    }
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
                  >
                    <option value="1a_chamada">1ª Chamada</option>
                    <option value="2a_chamada">2ª Chamada</option>
                    <option value="pauta_final">Pauta Final</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Pontos da Pauta Extraordinária
                  </label>
                  <textarea
                    rows={3}
                    value={extraPauta}
                    onChange={(e) => setExtraPauta(e.target.value)}
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2.5"
                  />
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExtraModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--brand)] text-white font-semibold hover:bg-[var(--brand-2)] cursor-pointer"
              >
                Criar Plenária Extraordinária
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Desativação de Docente (Remoção / Aposentadoria / Fim de Contrato) */}
      {desativarModalOpen && plenariaAtual && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Registrar Remoção, Aposentadoria ou Fim de Contrato"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <form
            onSubmit={handleConfirmDesativacao}
            className="w-full max-w-lg rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserMinus className="w-4 h-4 text-red-700" />
                <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Remoção / Aposentadoria / Fim de Contrato
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setDesativarModalOpen(false)}
                aria-label="Fechar modal de desativação"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg border border-red-200 bg-red-50/70 dark:bg-red-950/30 dark:border-red-800/50 p-3 text-red-900 dark:text-red-200 leading-relaxed">
              Esta ação preenche as plenárias <strong>a partir da reunião selecionada</strong> em diante com o motivo escolhido, desativa o(a) docente no Cadastro Mestre e impede que seja replicado(a) para o próximo ano.
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Docente na lista ({plenariaAtual.ano})</label>
                <select
                  value={desativarDocenteNome}
                  onChange={(e) => setDesativarDocenteNome(e.target.value)}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                >
                  {plenariaAtual.docentes.map((d) => (
                    <option key={d.nome} value={d.nome}>
                      {nomeVisivelDocente(d.nome)}{d.substituto ? ' (Sub.)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Motivo da Desativação</label>
                  <select
                    value={desativarMotivo}
                    onChange={(e) => setDesativarMotivo(e.target.value as PlenariaMotivoDesativacao)}
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-semibold"
                  >
                    {PLENARIA_MOTIVOS_DESATIVACAO.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">A partir de qual plenária</label>
                  <select
                    value={desativarDesdeData}
                    onChange={(e) => setDesativarDesdeData(e.target.value)}
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                  >
                    {plenariaAtual.datas.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDesativarModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold cursor-pointer"
              >
                <UserMinus className="w-3.5 h-3.5" />
                <span>Confirmar Desativação</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Replicar Lista de Docentes para o Próximo Ano (sem inativos) */}
      {replicarModalOpen && plenariaAtual && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Replicar Lista de Plenárias para o Próximo Ano"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <form
            onSubmit={handleConfirmReplicarProximoAno}
            className="w-full max-w-lg rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CopyPlus className="w-4 h-4 text-[var(--accent-text)]" />
                <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Replicar Lista de Docentes ({plenariaAtual.ano} → Próximo Ano)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setReplicarModalOpen(false)}
                aria-label="Fechar modal de replicação"
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-semibold mb-1">Ano de Destino</label>
              <input
                type="text"
                required
                value={replicarTargetAno}
                onChange={(e) => setReplicarTargetAno(e.target.value)}
                placeholder="Ex.: 2027"
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code font-semibold"
              />
            </div>

            <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)]/60 dark:bg-[var(--brand)]/20 p-3 space-y-1.5">
              <div className="font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                Resumo da Replicação para {replicarTargetAno || Number(plenariaAtual.ano) + 1}
              </div>
              <p className="text-[var(--ink-1)]">
                • <strong>{replicacaoPreview.incluidos}</strong> docente(s) ativo(s) serão incluídos na lista do novo exercício.
              </p>
              <p className="text-[var(--ink-1)]">
                • <strong>{replicacaoPreview.excluidosInativos.length}</strong> docente(s) inativo(s) / desligado(s) (Fim de Contrato, Aposentadoria ou Remoção) serão <strong>removidos automaticamente</strong>.
              </p>
              {replicacaoPreview.excluidosInativos.length > 0 && (
                <div className="pt-1 text-[11px] text-red-700 dark:text-red-300">
                  Excluídos: {replicacaoPreview.excluidosInativos.join(', ')}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplicarModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white font-semibold cursor-pointer"
              >
                <CopyPlus className="w-3.5 h-3.5" />
                <span>Replicar Somente Ativos</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dialog: Confirmar Exclusão de Reunião */}
      <ConfirmMutationDialog
        open={Boolean(deleteMeetingTarget)}
        title="Excluir Reunião da Lista de Presença?"
        description="Esta operação remove a coluna da reunião selecionada e os registros de presença associados a essa data no exercício atual. Você poderá reverter via Desfazer (Ctrl+Z)."
        affectedItems={
          deleteMeetingTarget && plenariaAtual
            ? [
                `Exercício: ${plenariaAtual.ano}`,
                `Reunião: ${deleteMeetingTarget}`,
                `Docentes impactados: ${plenariaAtual.docentes.length}`,
              ]
            : []
        }
        confirmLabel="Excluir Reunião"
        onConfirm={handleConfirmDeleteMeeting}
        onCancel={() => setDeleteMeetingTarget(null)}
      />
    </div>
  );
};
