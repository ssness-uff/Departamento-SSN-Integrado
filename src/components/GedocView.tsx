import React, { useMemo, useState } from 'react';
import { resolveAppAsset } from '../utils/assets';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  CheckCircle2,
  Download,
  FilePlus2,
  FolderOpen,
  Plus,
  Printer,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  GedocDocumentoSalvo,
  GedocEspecieId,
  GedocListItem,
  SsnCrossModuleDraft,
  UnifiedOperationsState,
} from '../domain/types';
import {
  GEDOC_ESPECIES,
  avaliarConformidadeGedoc,
  formatDataExtensoPtBr,
  formatDataOficioPtBr,
  formatDtsArchiveFilename,
  formatDtsEpigrafeFormal,
  nomeVisivelDocente,
} from '../domain/legacyModules';
import { executeElementPrint } from '../utils/printSheet';
import { escapeHtml } from '../utils/security';
import { DocenteSelectField } from './shared/EntityPickers';

const ROMAN_NUMERALS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
];

function stripAcademicTitles(raw: string): string {
  return (raw || '')
    .replace(/^(?:prof\.?\s*a?\.?\s*)?(?:dr\.?\s*a?\.?\s*|me\.?\s*|msc\.?\s*)?/i, '')
    .trim();
}

function buildDtsClauses(corpo: string): string[] {
  const lines = (corpo || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const filtered = lines.filter(
    (line) =>
      !/^o chefe do departamento/i.test(line) &&
      !/^resolve\s*:?$/i.test(line) &&
      !/^art\.\s*2[ºo]?\s*esta determinaç[ãa]o/i.test(line) &&
      !/^esta dts entra em vigor/i.test(line) &&
      !/^composiç[ãa]o\s*:?$/i.test(line)
  );

  const rawClauses: string[] = [];
  for (const line of filtered) {
    const cleaned = line
      .replace(/^art\.\s*\d+[ºo°]?\s*/i, '')
      .replace(/^[-•]\s*/, '')
      .replace(/^\d+[.)]\s*/, '')
      .replace(/^[IVXLCDM]+\s*[–—\-]\s*/, '')
      .replace(/^\d+[.)]\s*/, '')
      .trim();
    if (cleaned) rawClauses.push(cleaned);
  }

  return rawClauses.map(
    (clause, idx) => `${ROMAN_NUMERALS[idx] || String(idx + 1)} – ${clause}`
  );
}

const BRASAO_ASSET_PATH = '/assets/aistudio/image_15215570.png';

async function resolveBrasaoHtmlSrc(): Promise<string> {
  const resolved = resolveAppAsset('brasao_republica');
  if (resolved.startsWith('data:image/')) {
    return resolved;
  }
  const fallbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${BRASAO_ASSET_PATH}` : BRASAO_ASSET_PATH;
  try {
    const res = await fetch(BRASAO_ASSET_PATH);
    if (!res.ok) return fallbackUrl;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : fallbackUrl);
      reader.onerror = () => resolve(fallbackUrl);
      reader.readAsDataURL(blob);
    });
  } catch {
    return fallbackUrl;
  }
}

const BrasaoArmasImg: React.FC<{ className?: string }> = ({
  className = 'w-16 h-16 object-contain',
}) => (
  <img
    src={resolveAppAsset('brasao_republica')}
    alt="Brasão de Armas da República Federativa do Brasil"
    className={className}
  />
);

interface GedocViewProps {
  state: UnifiedOperationsState;
  crossDraft: SsnCrossModuleDraft | null;
  onConsumeCrossDraft: () => void;
  onSendCrossDraft: (draft: SsnCrossModuleDraft) => void;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onCreateGoogleDoc: (title: string, bodyText: string) => void;
  onNotify: (msg: string) => void;
}

export const GedocView: React.FC<GedocViewProps> = ({
  state,
  crossDraft,
  onConsumeCrossDraft,
  onSendCrossDraft,
  onCommitState,
  onCreateGoogleDoc,
  onNotify,
}) => {
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [especie, setEspecie] = useState<GedocEspecieId>('oficio');
  const [numero, setNumero] = useState('043/2026/SSN/ESS');
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [assunto, setAssunto] = useState(
    'Encaminha solicitação de aprovação de pauta e composição de banca'
  );
  const [finalidade, setFinalidade] = useState('Expediente Departamental 2026.2');
  const [orientacao, setOrientacao] = useState<'portrait' | 'landscape'>('portrait');
  const [zoom, setZoom] = useState<number>(0.85);

  const [destinatario, setDestinatario] = useState(
    'Direção da Escola de Serviço Social — ESS/UFF'
  );
  const [vocativo, setVocativo] = useState('Senhor(a) Diretor(a),');
  const [corpo, setCorpo] = useState(
    '1. Encaminhamos para conhecimento e deliberação as demandas aprovadas em Plenária Departamental do Serviço Social de Niterói.\n\n2. Permanecemos à disposição para esclarecimentos complementares.'
  );
  const [fecho, setFecho] = useState('Atenciosamente,');
  const [signatario, setSignatario] = useState('Marco Marques Pestana de Aguiar Guedes');
  const [cargoSignatario, setCargoSignatario] = useState(
    'Chefe do Departamento de Serviço Social de Niterói (SSN/ESS/UFF)'
  );
  const [siapeSignatarioManual, setSiapeSignatarioManual] = useState('');
  const [seiRef, setSeiRef] = useState('23069.170368/2025-83');

  // Listas Acadêmicas (LA-1 / LA-2 / LA-3)
  const [itensLista, setItensLista] = useState<GedocListItem[]>([
    { nome: 'Adriana Ramos', cargo: 'Efetivo', ausente: false },
    { nome: 'Andrea Araujo do Vale', cargo: 'Coordenação', ausente: false },
    { nome: 'Fabio do Nascimento Simas', cargo: 'Efetivo', ausente: false },
  ]);
  const [colunasNotas, setColunasNotas] = useState<string[]>(['Av. 1', 'Av. 2', 'Média']);
  const [duasColunas, setDuasColunas] = useState(false);
  const [pasteNamesText, setPasteNamesText] = useState('');
  const [novaColunaNota, setNovaColunaNota] = useState('');

  const especieMeta = useMemo(
    () => GEDOC_ESPECIES.find((g) => g.id === especie) || GEDOC_ESPECIES[0],
    [especie]
  );

  const isListMode = especie.startsWith('lista_');

  const conformidade = useMemo(
    () =>
      avaliarConformidadeGedoc({
        especie,
        assunto,
        corpo,
        vocativo: isListMode ? '' : vocativo,
        signatario,
      }),
    [especie, assunto, corpo, vocativo, signatario, isListMode]
  );

  const signatarioLimpo = useMemo(() => stripAcademicTitles(signatario), [signatario]);

  const signatarioSiape = useMemo(() => {
    const manual = siapeSignatarioManual.trim();
    if (manual) return manual;
    const targetLower = signatarioLimpo.toLowerCase();
    const rawLower = signatario.trim().toLowerCase();
    const matchDoc = state.docentes.find(
      (d) =>
        d.nome.toLowerCase() === targetLower ||
        d.nome.toLowerCase() === rawLower
    );
    if (matchDoc?.siape) return matchDoc.siape;
    const matchMnd = (state.membrosNaoDocentes || []).find(
      (m) =>
        m.nome.toLowerCase() === targetLower ||
        m.nome.toLowerCase() === rawLower
    );
    return matchMnd?.siape || '';
  }, [siapeSignatarioManual, state.docentes, state.membrosNaoDocentes, signatarioLimpo, signatario]);

  const dtsClauses = useMemo(() => buildDtsClauses(corpo), [corpo]);

  const fullPlainText = useMemo(() => {
    const isDts = especie === 'dts';
    const isOficio = especie === 'oficio' || especie === 'carta';
    const headerLines = [
      'MINISTÉRIO DA EDUCAÇÃO',
      'UNIVERSIDADE FEDERAL FLUMINENSE',
      ...(!isDts
        ? ['ESCOLA DE SERVIÇO SOCIAL', 'DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN)']
        : []),
      'Classificação Documental: Público',
      '',
    ];

    if (isDts) {
      return [
        ...headerLines,
        formatDtsEpigrafeFormal(numero, data),
        '',
        assunto,
        '',
        'O CHEFE DO DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI DA UNIVERSIDADE FEDERAL FLUMINENSE, no uso de suas atribuições legais e regimentais,',
        'RESOLVE:',
        '',
        ...dtsClauses,
        '',
        'Esta DTS entra em vigor na data de sua publicação.',
        '',
        signatarioLimpo.toUpperCase(),
        cargoSignatario,
        ...(signatarioSiape ? [`SIAPE ${signatarioSiape}`] : []),
      ].join('\n');
    }

    const header = [
      ...headerLines,
      `${especieMeta.siglaPadrao} ${numero}`,
      isOficio ? formatDataOficioPtBr(data) : formatDataExtensoPtBr(data),
      seiRef ? `Processo SEI nº ${seiRef}` : '',
      '',
      `Assunto: ${assunto}`,
      destinatario && !isListMode ? `Ao/À: ${destinatario}` : '',
      '',
    ]
      .filter(Boolean)
      .join('\n');

    if (isListMode) {
      const lines = itensLista.map(
        (it, i) =>
          `${i + 1}. ${it.nome}${it.siape ? ` - SIAPE ${it.siape}` : ''}${it.cargo ? ` (${it.cargo})` : ''}${
            it.ausente ? ` [AUSENTE${it.motivoAusencia ? `: ${it.motivoAusencia}` : ''}]` : ' · Assinatura: __________________'
          }`
      );
      return `${header}\n${lines.join('\n')}\n\n${signatarioLimpo.toUpperCase()}\n${cargoSignatario}${
        signatarioSiape ? `\nSIAPE ${signatarioSiape}` : ''
      }`;
    }

    return [
      header,
      vocativo,
      '',
      corpo,
      '',
      fecho,
      '',
      signatarioLimpo.toUpperCase(),
      cargoSignatario,
      ...(signatarioSiape ? [`SIAPE ${signatarioSiape}`] : []),
    ]
      .filter((x) => x !== undefined)
      .join('\n');
  }, [
    especie,
    especieMeta,
    numero,
    data,
    seiRef,
    assunto,
    destinatario,
    isListMode,
    itensLista,
    vocativo,
    corpo,
    dtsClauses,
    fecho,
    signatarioLimpo,
    cargoSignatario,
    signatarioSiape,
  ]);

  const handleSaveDocumento = () => {
    const doc: GedocDocumentoSalvo = {
      id: `GDOC-${Date.now()}`,
      especie,
      numero,
      data,
      assunto,
      finalidade: finalidade.trim() || 'Sem finalidade informada',
      orientacao,
      campos: {
        destinatario,
        vocativo,
        corpo,
        fecho,
        signatario,
        cargoSignatario,
        seiReferencia: seiRef,
      },
      itensLista,
      colunasNotas,
      duasColunas,
      atualizadoEm: new Date().toISOString().slice(0, 10),
    };
    onCommitState(
      (prev) => ({
        ...prev,
        gedocDocumentos: [doc, ...(prev.gedocDocumentos || [])],
      }),
      `Documento "${especieMeta.label} ${numero}" salvo no histórico do Gerador de Documentos.`
    );
  };

  const handleLoadDocumento = (doc: GedocDocumentoSalvo) => {
    setEspecie(doc.especie);
    setNumero(doc.numero);
    setData(doc.data);
    setAssunto(doc.assunto);
    setFinalidade(doc.finalidade);
    setOrientacao(doc.orientacao);
    setDestinatario(doc.campos.destinatario || '');
    setVocativo(doc.campos.vocativo || '');
    setCorpo(doc.campos.corpo || '');
    setFecho(doc.campos.fecho || '');
    setSignatario(doc.campos.signatario || '');
    setCargoSignatario(doc.campos.cargoSignatario || '');
    setSeiRef(doc.campos.seiReferencia || '');
    setItensLista(doc.itensLista || []);
    if (doc.colunasNotas) setColunasNotas(doc.colunasNotas);
    setDuasColunas(Boolean(doc.duasColunas));
    onNotify(`Documento "${doc.numero}" carregado no editor.`);
  };

  const handleDownloadHtml = async () => {
    const isDts = especie === 'dts';
    const isOficio = especie === 'oficio' || especie === 'carta';
    const safeDocTitle = escapeHtml(
      isDts ? formatDtsEpigrafeFormal(numero, data) : `${especieMeta.siglaPadrao} ${numero}`
    );
    const filename = isDts
      ? formatDtsArchiveFilename(numero, data, assunto)
      : `GeradorDocumentos_${especie}_${numero.replace(/[^\w-]+/g, '_')}.html`;
    const brasaoSrc = await resolveBrasaoHtmlSrc();

    const timbreExtra = !isDts
      ? `<div class="timbre-sub">ESCOLA DE SERVIÇO SOCIAL</div><div class="timbre-sub">DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN)</div>`
      : '';

    const corpoHtml = isDts
      ? `
        <div class="epigrafe">${escapeHtml(formatDtsEpigrafeFormal(numero, data))}</div>
        ${seiRef ? `<div class="sei-ref center">Processo SEI nº ${escapeHtml(seiRef)}</div>` : ''}
        <div class="ementa">${escapeHtml(assunto)}</div>
        <p class="recuo"><strong>O CHEFE DO DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI DA UNIVERSIDADE FEDERAL FLUMINENSE</strong>, no uso de suas atribuições legais e regimentais,</p>
        <div class="recuo resolve">RESOLVE:</div>
        ${dtsClauses.map((cl) => `<p class="recuo">${escapeHtml(cl)}</p>`).join('')}
        <p class="recuo">Esta DTS entra em vigor na data de sua publicação.</p>
      `
      : `
        <div class="meta-row">
          <div class="specie-num">${escapeHtml(especieMeta.siglaPadrao)} ${escapeHtml(numero)}</div>
          <div>${escapeHtml(isOficio ? formatDataOficioPtBr(data) : formatDataExtensoPtBr(data))}</div>
        </div>
        ${seiRef ? `<div class="sei-ref">Processo SEI nº ${escapeHtml(seiRef)}</div>` : ''}
        <div class="assunto"><strong>Assunto:</strong> ${escapeHtml(assunto)}</div>
        ${destinatario && !isListMode ? `<div class="dest"><strong>Ao/À:</strong> ${escapeHtml(destinatario)}</div>` : ''}
        ${!isListMode ? `<div>${escapeHtml(vocativo)}</div><div class="body-text">${escapeHtml(corpo).replace(/\n/g, '<br/>')}</div><div class="fecho">${escapeHtml(fecho)}</div>` : `<pre style="white-space:pre-wrap;font-family:inherit">${escapeHtml(fullPlainText)}</pre>`}
      `;

    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${safeDocTitle}</title><style>@page{size:A4 ${orientacao};margin:2cm 1.5cm 2cm 3cm;}body{font-family:Calibri,Roboto,Arial,sans-serif;font-size:12pt;line-height:1.35;color:#111D13;max-width:210mm;margin:0 auto;padding:2cm 1.5cm 2cm 3cm;box-sizing:border-box;}.classif{text-align:right;font-size:9.5pt;color:#525252;margin-bottom:6px;}.timbre{text-align:center;font-family:Calibri,Roboto,sans-serif;font-size:12pt;line-height:1.15;padding-bottom:10px;margin-bottom:18px;border-bottom:1px solid #d4d4d4;}.timbre-main{font-weight:700;text-transform:uppercase;letter-spacing:0.04em;}.timbre-sub{font-weight:600;font-size:11pt;text-transform:uppercase;}.epigrafe{text-align:center;text-transform:uppercase;margin-bottom:12px;}.sei-ref{font-size:10.5pt;color:#404040;margin-bottom:12px;}.sei-ref.center{text-align:center;}.ementa{margin-left:auto;width:9cm;max-width:100%;text-align:justify;font-size:11.5pt;line-height:1.25;margin-bottom:16px;}.recuo{text-indent:2.5cm;text-align:justify;margin:0 0 8px 0;}.resolve{font-weight:700;text-transform:uppercase;margin:12px 0;}.meta-row{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px;}.specie-num{font-weight:700;font-size:13pt;}.assunto,.dest{margin-bottom:10px;}.body-text{text-align:justify;margin-top:12px;}.fecho{margin-top:18px;}.sig{margin-top:38px;text-align:center;line-height:1.25;}.sig-name{text-transform:uppercase;}</style></head><body><div class="classif">Classificação Documental: Público</div><div class="timbre"><img src="${brasaoSrc}" width="64" height="64" alt="Brasão de Armas da República Federativa do Brasil" style="display:block;margin:0 auto 6px auto;object-fit:contain;" /><div class="timbre-main">MINISTÉRIO DA EDUCAÇÃO</div><div class="timbre-main">UNIVERSIDADE FEDERAL FLUMINENSE</div>${timbreExtra}</div>${corpoHtml}<div class="sig"><div class="sig-name">${escapeHtml(signatarioLimpo.toUpperCase())}</div><div>${escapeHtml(cargoSignatario)}</div>${signatarioSiape ? `<div>SIAPE ${escapeHtml(signatarioSiape)}</div>` : ''}</div></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Arquivo HTML oficial (${filename}) baixado.`);
  };

  const loadCadastroDocentesIntoList = () => {
    const ativos = state.docentes
      .filter((d) => d.ativo)
      .map((d) => ({
        nome: nomeVisivelDocente(d.nome),
        siape: d.siape || undefined,
        cargo: d.vinculo === 'efetivo' ? 'Efetivo' : 'Substituto',
        ausente: false,
      }));
    setItensLista(ativos);
    onNotify(`${ativos.length} docentes ativos do Cadastro SSN carregados na lista (com SIAPE quando disponível).`);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= itensLista.length) return;
    const next = [...itensLista];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    setItensLista(next);
  };

  const incomingGedocDraft =
    crossDraft && crossDraft.targetModule === 'gedoc' ? crossDraft : null;

  const handleApplyIncomingDraft = () => {
    if (!incomingGedocDraft) return;
    const p = incomingGedocDraft.payload;
    if (p.gedocEspecie) {
      setEspecie(p.gedocEspecie);
      const meta = GEDOC_ESPECIES.find((g) => g.id === p.gedocEspecie);
      if (meta) setOrientacao(meta.orientacaoPadrao);
    }
    if (p.numero || p.dtsNumero) setNumero(p.numero || p.dtsEpigrafe || p.dtsNumero || numero);
    if (p.data || p.dtsData) setData(p.data || p.dtsData || data);
    if (p.assunto) setAssunto(p.assunto);
    if (p.interessado) setDestinatario(p.interessado);
    if (p.seiRef) setSeiRef(p.seiRef);
    if (p.corpo) setCorpo(p.corpo);
    if (p.itensLista?.length) setItensLista(p.itensLista);
    setFinalidade(`Integração ${incomingGedocDraft.sourceModule.toUpperCase()} → Gerador de Documentos`);
    onConsumeCrossDraft();
    onNotify(`Minuta "${incomingGedocDraft.summary}" aplicada ao Gerador de Documentos.`);
  };

  const renderOfficialSheetContent = () => {
    const isDts = especie === 'dts';
    const isOficio = especie === 'oficio' || especie === 'carta';
    const half = Math.ceil(itensLista.length / 2);
    const listChunks = duasColunas ? [itensLista.slice(0, half), itensLista.slice(half)] : [itensLista];

    return (
      <>
        {/* Classificação Documental no canto superior direito */}
        <div className="flex justify-end text-[9.5px] text-neutral-600 mb-1">
          <span>Classificação Documental: Público</span>
        </div>

        {/* Cabeçalho Institucional com Brasão de Armas da República (Manual UFF 4.1.1: Calibri/Roboto 12pt simples centralizado) */}
        <div
          className="flex flex-col items-center text-center pb-3 mb-5 border-b border-neutral-300"
          style={{ fontFamily: 'Calibri, Roboto, sans-serif', fontSize: '12pt', lineHeight: 1.15 }}
        >
          <BrasaoArmasImg className="w-16 h-16 object-contain mb-1.5" />
          <div className="font-bold tracking-wide uppercase text-[#111D13]">
            MINISTÉRIO DA EDUCAÇÃO
          </div>
          <div className="font-bold tracking-wide uppercase text-[#111D13]">
            UNIVERSIDADE FEDERAL FLUMINENSE
          </div>
          {!isDts && (
            <>
              <div className="text-[11pt] font-semibold uppercase text-neutral-800">
                ESCOLA DE SERVIÇO SOCIAL
              </div>
              <div className="text-[11pt] font-semibold uppercase text-neutral-800">
                DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN)
              </div>
            </>
          )}
        </div>

        {isDts ? (
          /* Padrão DTS / Manual UFF 5.13 & pp. 120–124 */
          <div
            className="space-y-4 text-xs leading-relaxed text-[#111D13]"
            style={{ fontFamily: 'Calibri, Roboto, sans-serif' }}
          >
            <div className="text-center font-normal uppercase tracking-wide text-[12px]">
              {formatDtsEpigrafeFormal(numero, data)}
            </div>

            {seiRef && (
              <div className="text-center text-[10.5px] font-mono-code text-neutral-700">
                Processo SEI nº {seiRef}
              </div>
            )}

            {/* Ementa com largura 9 cm recuada à direita sem negrito nem rótulo "EMENTA" (Manual UFF 5.13) */}
            <div className="ml-auto w-[9cm] max-w-full text-justify font-normal text-[11.5px] leading-snug">
              {assunto}
            </div>

            {/* Preâmbulo com recuo de 2,5 cm */}
            <p className="text-justify leading-relaxed" style={{ textIndent: '2.5cm' }}>
              <strong className="font-bold uppercase">
                O CHEFE DO DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI DA UNIVERSIDADE FEDERAL FLUMINENSE
              </strong>
              , no uso de suas atribuições legais e regimentais,
            </p>

            <div className="font-bold uppercase tracking-wide" style={{ textIndent: '2.5cm' }}>
              RESOLVE:
            </div>

            <div className="space-y-2 text-justify">
              {dtsClauses.map((cl, i) => (
                <p key={i} style={{ textIndent: '2.5cm' }}>
                  {cl}
                </p>
              ))}
              <p style={{ textIndent: '2.5cm' }}>
                Esta DTS entra em vigor na data de sua publicação.
              </p>
            </div>
          </div>
        ) : (
          /* Demais Espécies (Ofícios, Atas, Comunicados, Listas Acadêmicas) */
          <>
            <div className="flex items-baseline justify-between gap-4 text-xs mb-4">
              <div className="font-bold text-sm tracking-wide">
                {especieMeta.siglaPadrao} {numero}
              </div>
              <div>{isOficio ? formatDataOficioPtBr(data) : formatDataExtensoPtBr(data)}</div>
            </div>

            {seiRef && (
              <div className="text-[11px] font-mono-code text-neutral-700 mb-3">
                Processo SEI nº {seiRef}
              </div>
            )}

            <div className="text-xs mb-4">
              <strong>Assunto: </strong>
              {assunto}
            </div>

            {!isListMode ? (
              <div className="space-y-4 text-xs leading-relaxed">
                {destinatario && (
                  <div>
                    <strong>Ao/À: </strong>
                    {destinatario}
                  </div>
                )}
                {vocativo && <div>{vocativo}</div>}
                <div className="whitespace-pre-wrap text-justify">{corpo}</div>
                <div className="pt-4">{fecho}</div>
              </div>
            ) : (
              <div className={`mt-4 ${duasColunas ? 'grid grid-cols-2 gap-4' : ''}`}>
                {listChunks.map((chunk, chunkIdx) => {
                  const baseIndex = chunkIdx === 0 ? 0 : half;
                  return (
                    <table key={chunkIdx} className="w-full border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-neutral-100">
                          <th className="border border-neutral-400 px-2 py-1.5 text-left w-8">#</th>
                          <th className="border border-neutral-400 px-2 py-1.5 text-left">Nome</th>
                          {especie === 'lista_notas' ? (
                            colunasNotas.map((c) => (
                              <th
                                key={c}
                                className="border border-neutral-400 px-2 py-1.5 text-center"
                              >
                                {c}
                              </th>
                            ))
                          ) : (
                            <th className="border border-neutral-400 px-2 py-1.5 text-left w-44">
                              Assinatura / Registro
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {chunk.map((it, idx) => (
                          <tr key={`${it.nome}-${baseIndex + idx}`}>
                            <td className="border border-neutral-400 px-2 py-1.5">
                              {baseIndex + idx + 1}
                            </td>
                            <td className="border border-neutral-400 px-2 py-1.5 font-medium">
                              {it.nome}
                              {it.siape ? ` — SIAPE ${it.siape}` : ''}
                              {it.cargo ? ` (${it.cargo})` : ''}
                            </td>
                            {especie === 'lista_notas' ? (
                              colunasNotas.map((c) => (
                                <td key={c} className="border border-neutral-400 px-2 py-1.5" />
                              ))
                            ) : (
                              <td className="border border-neutral-400 px-2 py-1.5 text-[10px] text-neutral-600">
                                {it.ausente
                                  ? `AUSENTE${it.motivoAusencia ? ` (${it.motivoAusencia})` : ''}`
                                  : ''}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Assinatura conforme Manual UFF p. 16: sem traço horizontal e sem título acadêmico */}
        <div className="mt-12 text-center text-xs leading-snug">
          <div className="uppercase font-normal tracking-wide text-[#111D13]">
            {signatarioLimpo.toUpperCase()}
          </div>
          <div className="text-[11px] font-normal text-neutral-700">{cargoSignatario}</div>
          {signatarioSiape && (
            <div className="text-[10.5px] font-normal text-neutral-700">
              SIAPE {signatarioSiape}
            </div>
          )}
        </div>
      </>
    );
  };

  const handleEnviarParaControleDts = () => {
    onSendCrossDraft({
      id: `CROSS-GDTS-${Date.now()}`,
      sourceModule: 'gedoc',
      targetModule: 'dts',
      operation: 'gedoc-to-dts',
      createdAt: new Date().toISOString(),
      summary: `Registrar ${numero} no Controle DTS`,
      payload: {
        dtsNumero: numero,
        dtsData: data,
        dtsEpigrafe: numero.toUpperCase().includes('DTS') ? numero : `DTS Nº ${numero}`,
        assunto,
        interessado: destinatario,
        membros: corpo,
        dtsControle: 'ENVIADA',
      },
    });
  };

  return (
    <div className="space-y-5">
      {incomingGedocDraft && (
        <div className="rounded-[var(--radius-card)] border border-[var(--gold)]/60 bg-[var(--gold-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <div className="font-semibold text-[var(--gold-ink)]">
              Minuta recebida de módulo integrado: {incomingGedocDraft.summary}
            </div>
            <div className="text-[11px] text-[var(--ink-1)]">
              Assunto: {incomingGedocDraft.payload.assunto || 'Sem assunto'} · Origem:{' '}
              {incomingGedocDraft.sourceModule.toUpperCase()}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onConsumeCrossDraft}
              className="px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--gold)]/50 bg-[var(--paper-1)] font-semibold cursor-pointer"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={handleApplyIncomingDraft}
              className="px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--brand)] text-white font-semibold cursor-pointer"
            >
              Aplicar no Gerador de Documentos
            </button>
          </div>
        </div>
      )}

      {/* Top Action & Conformity Header */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
            Gerador de Documentos Oficiais SSN/ESS
          </h2>
          <div className="text-xs text-[var(--ink-2)]">
            18 espécies documentais padronizadas · Auditoria automática IN 26/2022 &amp; Manual da Presidência
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-xs tabular-nums">
            <span className="text-[var(--ink-2)]">Conformidade IN 26: </span>
            <span
              className={`font-semibold ${
                conformidade.pct >= 80
                  ? 'text-[var(--accent-text)]'
                  : 'text-[var(--gold-ink)]'
              }`}
            >
              {conformidade.pct}%
            </span>
          </div>
          {state.sheetIds.gedocFolderId && (
            <a
              href={`https://drive.google.com/drive/folders/${encodeURIComponent(state.sheetIds.gedocFolderId)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)]"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Acervo Drive</span>
            </a>
          )}
          <button
            type="button"
            onClick={handleSaveDocumento}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>HTML</span>
          </button>
          <button
            type="button"
            onClick={handleEnviarParaControleDts}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--gold)]/60 bg-[var(--gold-soft)] text-[var(--ink-0)] hover:opacity-90 cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Registrar DTS no Controle DTS</span>
          </button>
          <button
            type="button"
            onClick={() => setPrintPreviewOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir A4</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onCreateGoogleDoc(`${especieMeta.siglaPadrao} ${numero} — ${assunto}`, fullPlainText)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Exportar Google Docs</span>
          </button>
        </div>
      </div>

      {/* Main Split: Form Editor (Left) + Live A4 Preview & Saved Docs (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Structured Editor */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 space-y-3 text-xs">
            <div>
              <label htmlFor="gedoc-especie" className="block font-semibold mb-1">
                Espécie Documental (18 modelos)
              </label>
              <select
                id="gedoc-especie"
                value={especie}
                onChange={(e) => {
                  const nextEsp = e.target.value as GedocEspecieId;
                  setEspecie(nextEsp);
                  const meta = GEDOC_ESPECIES.find((g) => g.id === nextEsp);
                  if (meta) setOrientacao(meta.orientacaoPadrao);
                }}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 font-semibold"
              >
                {(['Comunicações', 'Atos & Expedientes', 'Listas Acadêmicas'] as const).map(
                  (grp) => (
                    <optgroup key={grp} label={grp}>
                      {GEDOC_ESPECIES.filter((g) => g.grupo === grp).map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </optgroup>
                  )
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Número / Identificador</label>
                <input
                  type="text"
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Data</label>
                <input
                  type="date"
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Assunto / Título Oficial</label>
              <input
                type="text"
                value={assunto}
                onChange={(e) => setAssunto(e.target.value)}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Processo SEI (Opcional)</label>
                <input
                  type="text"
                  value={seiRef}
                  onChange={(e) => setSeiRef(e.target.value)}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Finalidade (Acervo)</label>
                <input
                  type="text"
                  value={finalidade}
                  onChange={(e) => setFinalidade(e.target.value)}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
            </div>

            {!isListMode ? (
              <>
                <div>
                  <label className="block font-semibold mb-1">Destinatário</label>
                  <input
                    type="text"
                    value={destinatario}
                    onChange={(e) => setDestinatario(e.target.value)}
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Vocativo</label>
                  <input
                    type="text"
                    value={vocativo}
                    onChange={(e) => setVocativo(e.target.value)}
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Corpo do Documento</label>
                  <textarea
                    rows={6}
                    value={corpo}
                    onChange={(e) => setCorpo(e.target.value)}
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2.5 leading-relaxed"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-3 border-t border-[var(--hairline)] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">Participantes / Docentes ({itensLista.length})</span>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={loadCadastroDocentesIntoList}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--brand)] text-white font-semibold cursor-pointer"
                    >
                      <Users className="w-3 h-3" />
                      <span>Cadastro SSN</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setItensLista((prev) =>
                          [...prev].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
                        )
                      }
                      className="px-2 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] cursor-pointer"
                    >
                      A–Z
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setItensLista((prev) =>
                          [...prev].sort((a, b) => b.nome.localeCompare(a.nome, 'pt-BR'))
                        )
                      }
                      className="px-2 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] cursor-pointer"
                    >
                      Z–A
                    </button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={duasColunas}
                    onChange={(e) => setDuasColunas(e.target.checked)}
                  />
                  <span>Exibir lista em duas colunas</span>
                </label>

                <div className="flex gap-1.5">
                  <textarea
                    rows={2}
                    value={pasteNamesText}
                    onChange={(e) => setPasteNamesText(e.target.value)}
                    placeholder="Colar nomes (1 por linha)..."
                    className="flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const novos = pasteNamesText
                        .split(/\r?\n/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .map((nome) => ({ nome, cargo: 'Participante', ausente: false }));
                      if (novos.length) {
                        setItensLista((prev) => [...prev, ...novos]);
                        setPasteNamesText('');
                      }
                    }}
                    className="px-3 rounded-lg bg-[var(--paper-2)] font-semibold cursor-pointer"
                  >
                    + Colar
                  </button>
                </div>

                {especie === 'lista_notas' && (
                  <div className="space-y-1.5">
                    <div className="font-semibold">Colunas de Avaliação (LA-2)</div>
                    <div className="flex flex-wrap gap-1">
                      {colunasNotas.map((col, idx) => (
                        <span
                          key={`${col}-${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--paper-0)] border border-[var(--hairline)]"
                        >
                          {col}
                          <button
                            type="button"
                            onClick={() =>
                              setColunasNotas((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-red-600 cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={novaColunaNota}
                        onChange={(e) => setNovaColunaNota(e.target.value)}
                        placeholder="Nova coluna (ex.: Trab. Final)"
                        className="flex-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!novaColunaNota.trim()) return;
                          setColunasNotas((prev) => [...prev, novaColunaNota.trim()]);
                          setNovaColunaNota('');
                        }}
                        className="px-2.5 py-1 rounded-md bg-[var(--paper-2)] font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="max-h-48 overflow-y-auto divide-y divide-[var(--hairline)] rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5">
                  {itensLista.map((it, idx) => (
                    <div key={`${it.nome}-${idx}`} className="py-1.5 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-medium truncate flex-1">{it.nome}</span>
                        <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(it.ausente)}
                            onChange={(e) =>
                              setItensLista((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, ausente: e.target.checked } : x
                                )
                              )
                            }
                          />
                          <span>Ausente</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          aria-label="Mover para cima"
                          className="p-0.5 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          aria-label="Mover para baixo"
                          className="p-0.5 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setItensLista((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Remover ${it.nome}`}
                          className="p-0.5 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      {it.ausente && (
                        <input
                          type="text"
                          value={it.motivoAusencia || ''}
                          onChange={(e) =>
                            setItensLista((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, motivoAusencia: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Motivo da ausência (ex.: Licença médica)..."
                          className="w-full rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-0.5 text-[11px]"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Signatário</label>
                <DocenteSelectField
                  value={signatario}
                  onChange={(v) => {
                    setSignatario(v);
                    setSiapeSignatarioManual('');
                  }}
                  docentes={state.docentes}
                  compact
                  allowCustom
                  showSiape
                  placeholder="— Selecionar signatário —"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">SIAPE (exibido/impresso)</label>
                <input
                  type="text"
                  value={siapeSignatarioManual || signatarioSiape}
                  onChange={(e) => setSiapeSignatarioManual(e.target.value.replace(/\D/g, '').slice(0, 9))}
                  placeholder="Automático ou manual"
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 font-mono-code"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-semibold mb-1">Cargo / Função</label>
                <input
                  type="text"
                  value={cargoSignatario}
                  onChange={(e) => setCargoSignatario(e.target.value)}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
                />
              </div>
            </div>
          </div>

          {/* Auditoria IN 26/2022 */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 space-y-2 text-xs">
            <div className="font-semibold text-[var(--ink-0)]">
              Checklist Automático de Redação Oficial (IN 26/2022)
            </div>
            {conformidade.checks.map((ck, i) => (
              <div key={i} className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    ck.ok ? 'text-[var(--accent-text)]' : 'text-[var(--ink-2)] opacity-40'
                  }`}
                />
                <span className={ck.ok ? 'text-[var(--ink-0)]' : 'text-[var(--ink-2)]'}>
                  {ck.label}
                </span>
              </div>
            ))}
            {(conformidade.errs.length > 0 || conformidade.warns.length > 0) && (
              <div className="mt-2 rounded-lg border border-[var(--gold)]/50 bg-[var(--gold-soft)] p-2.5 space-y-1 text-[11px]">
                {conformidade.errs.map((er, i) => (
                  <div key={`e-${i}`} className="font-semibold text-red-700">
                    • {er}
                  </div>
                ))}
                {conformidade.warns.map((wr, i) => (
                  <div key={`w-${i}`}>• {wr}</div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Live A4 Preview + Saved Drawer */}
        <div className="xl:col-span-7 space-y-4">
          {/* Preview Controls */}
          <div className="rounded-[var(--radius-card)] border border-[var(--hairline)] bg-[var(--paper-1)] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-1 p-1 rounded-[var(--radius-control)] bg-[var(--paper-0)] border border-[var(--hairline)]">
              <button
                type="button"
                onClick={() => setOrientacao('portrait')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  orientacao === 'portrait' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
                }`}
              >
                Retrato (A4)
              </button>
              <button
                type="button"
                onClick={() => setOrientacao('landscape')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  orientacao === 'landscape' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
                }`}
              >
                Paisagem (A4)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="gedoc-zoom" className="text-[var(--ink-2)]">
                Zoom ({Math.round(zoom * 100)}%)
              </label>
              <input
                id="gedoc-zoom"
                type="range"
                min={0.5}
                max={1.2}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
            </div>
          </div>

          {/* Live A4 Sheet */}
          <div className="overflow-auto rounded-xl border border-[var(--hairline)] bg-[var(--paper-2)] p-4 flex justify-center">
            <div
              id="ssn-gedoc-a4-preview"
              style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
              className={`bg-white text-[#111D13] shadow-md border border-neutral-300 p-8 sm:p-10 transition-transform ${
                orientacao === 'landscape' ? 'w-[860px] min-h-[600px]' : 'w-[640px] min-h-[820px]'
              }`}
            >
              {renderOfficialSheetContent()}
            </div>
          </div>

          {/* Documentos Salvos por Finalidade */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--ink-0)]">
              Documentos Salvos ({(state.gedocDocumentos || []).length})
            </div>
            <div className="divide-y divide-[var(--hairline)]">
              {(state.gedocDocumentos || []).map((doc) => (
                <div
                  key={doc.id}
                  className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--ink-0)] truncate">
                      {doc.numero} · {doc.assunto}
                    </div>
                    <div className="text-[11px] text-[var(--ink-2)]">
                      Finalidade: {doc.finalidade} · Atualizado em {doc.atualizadoEm}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleLoadDocumento(doc)}
                      className="px-2.5 py-1 rounded-md bg-[var(--paper-0)] border border-[var(--hairline)] font-semibold hover:bg-[var(--paper-2)] cursor-pointer"
                    >
                      Carregar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onCommitState(
                          (prev) => ({
                            ...prev,
                            gedocDocumentos: (prev.gedocDocumentos || []).filter(
                              (d) => d.id !== doc.id
                            ),
                          }),
                          'Documento removido do histórico do Gerador de Documentos.'
                        )
                      }
                      aria-label={`Excluir ${doc.numero}`}
                      className="p-1.5 rounded-md text-[#B91C1C] hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* A4 Print Preview Modal */}
      {printPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-5xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden my-4">
            <div className="px-5 py-3.5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2 bg-[var(--paper-0)]">
              <div>
                <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Pré-visualização A4 · {especieMeta.siglaPadrao} {numero}
                </h4>
                <p className="text-[11px] text-[var(--ink-2)]">
                  Orientação: {orientacao === 'landscape' ? 'Paisagem' : 'Retrato'} · Conferência oficial pré-impressão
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
                      'ssn-gedoc-a4-modal-sheet',
                      `${especieMeta.siglaPadrao} ${numero}`,
                      orientacao
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#245A1F] text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir documento</span>
                </button>
              </div>
            </div>

            <div className="p-5 bg-[var(--paper-2)] overflow-auto max-h-[75vh] flex justify-center">
              <div
                id="ssn-gedoc-a4-modal-sheet"
                className={`bg-white text-[#111D13] border border-neutral-300 p-8 sm:p-10 ${
                  orientacao === 'landscape' ? 'w-[960px] min-h-[620px]' : 'w-[700px] min-h-[860px]'
                }`}
              >
                {renderOfficialSheetContent()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
