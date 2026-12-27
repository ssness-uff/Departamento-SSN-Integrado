import {
  AfastamentoRegistro,
  AlocacaoGrade,
  DiaSemana,
  DocenteRegistro,
  DtsPublicacaoRegistro,
  EmentaRegistro,
  FilaOptativaItem,
  FuncionalRegistro,
  PatrimonioBem,
  PatrimonioCompra,
  PlenariaAno,
  PlenariaDocentePresenca,
  SalaRegistro,
  ScdpRegistro,
  SeiProcesso,
  SheetIdsConfig,
  TurnoType,
  UnifiedOperationsState,
} from './types';
import {
  PATRIMONIO_SALAS_OFICIAIS,
  sanitizePatrimonioBens,
} from './legacyModules';
import {
  capitalizarPtBr,
  chaveNormalizada,
  isTestRowForSheet,
  toCodCompleto,
} from './normalization';
import {
  allocateUniqueDocenteId,
  canonicalizarNomeCadastro,
  normalizeSalaCode,
  resolverNomeDocenteCompleto,
} from './unification';

/**
 * Extrai o ID limpo de URLs do Google Sheets, Google Docs, Google Drive Folders ou query ?id=...
 */
export function extractGoogleResourceId(raw: string): string {
  const value = String(raw || '').trim();
  if (!value) return '';

  // Padrões /spreadsheets/d/ID, /document/d/ID, /file/d/ID, /presentation/d/ID
  const docMatch = value.match(/\/d\/([a-zA-Z0-9_-]{12,})/);
  if (docMatch) return docMatch[1];

  // Padrão /drive/folders/ID ou /folders/ID
  const folderMatch = value.match(/\/folders\/([a-zA-Z0-9_-]{12,})/);
  if (folderMatch) return folderMatch[1];

  // Padrão ?id=ID ou &id=ID
  const queryMatch = value.match(/[?&]id=([a-zA-Z0-9_-]{12,})/);
  if (queryMatch) return queryMatch[1];

  // Caso usuário tenha colado ID seguido de /edit ou #gid=
  if (!/^https?:\/\//i.test(value)) {
    return value.split(/[/?#&\s]/)[0].trim();
  }

  return value;
}

export type WorkspaceResourceKind = 'sheet' | 'doc' | 'folder';

export function getWorkspaceResourceKind(key: keyof SheetIdsConfig): WorkspaceResourceKind {
  if (key === 'gedocFolderId' || key === 'plenariasFolderId') return 'folder';
  if (key === 'quadroDocId' || key === 'ensalamentoDocId') return 'doc';
  return 'sheet';
}

export function buildGoogleResourceUrl(key: keyof SheetIdsConfig, rawId: string): string {
  const id = extractGoogleResourceId(rawId);
  if (!id) return '';
  const kind = getWorkspaceResourceKind(key);
  if (kind === 'folder') {
    return `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;
  }
  if (kind === 'doc') {
    return `https://docs.google.com/document/d/${encodeURIComponent(id)}/edit`;
  }
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;
}

function normTxt(raw: unknown): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function stripSiapeSuffix(raw: string): string {
  return String(raw || '')
    .replace(/\s*\(?\s*SIAPE\s*[:\-]?\s*\d+\s*\)?/gi, '')
    .trim();
}

function parseDiaSemana(raw: string): DiaSemana {
  const n = normTxt(raw);
  if (n === '1' || n.startsWith('seg')) return 'Seg';
  if (n === '2' || n.startsWith('ter')) return 'Ter';
  if (n === '3' || n.startsWith('qua')) return 'Qua';
  if (n === '4' || n.startsWith('qui')) return 'Qui';
  if (n === '5' || n.startsWith('sex')) return 'Sex';
  if (n === '6' || n.startsWith('sab')) return 'Sáb';
  return 'Seg';
}

function diaSemanaToNumero(dia: DiaSemana): string {
  const map: Record<DiaSemana, string> = {
    Seg: '1',
    Ter: '2',
    Qua: '3',
    Qui: '4',
    Sex: '5',
    'Sáb': '6',
  };
  return map[dia] || '1';
}

function parseTurno(raw: string, horario?: string): TurnoType {
  const n = normTxt(`${raw} ${horario || ''}`);
  if (n.includes('noit') || n.includes('noturn') || /\b(18|19|20|21|22)[:h]/.test(n)) {
    return 'Noite';
  }
  return 'Tarde';
}

function normalizeIsoDate(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) {
    return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  }
  return s;
}

// ---------------------------------------------------------------------------
// 1. Patrimônio & Compras (Nina_q)
// ---------------------------------------------------------------------------

export function parsePatrimonioSheetRows(rows: string[][]): {
  bens: PatrimonioBem[];
  compras: PatrimonioCompra[];
  ignoredOtherRooms: number;
} {
  if (!rows || rows.length < 2) {
    return { bens: [], compras: [], ignoredOtherRooms: 0 };
  }

  let headerIdx = 0;
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const joined = (rows[i] || []).map(normTxt).join(' ');
    if (joined.includes('descri') || joined.includes('tombamento') || joined.includes('tipo')) {
      headerIdx = i;
      break;
    }
  }

  const headers = (rows[headerIdx] || []).map(normTxt);
  const idxQtd = headers.findIndex((h) => h.includes('quantidade') && !h.includes('rec'));
  const idxDesc = headers.findIndex((h) => h.includes('descri') || h === 'item');
  const idxTomb = headers.findIndex((h) => h.includes('tombamento'));
  const idxLocal = headers.findIndex((h) => h === 'local' || h.includes('sala'));
  const idxTipo = headers.findIndex((h) => h === 'tipo');
  const idxAno = headers.findIndex((h) => h === 'ano');
  const idxQtdRec = headers.findIndex((h) => h.includes('rec') && h.includes('quant'));
  const idxConserv = headers.findIndex((h) => h.includes('conserva'));
  const idxEntrega = headers.findIndex((h) => h.includes('entrega') || h === 'status');
  const idxObs = headers.findIndex((h) => h.includes('observa'));

  const rawBens: PatrimonioBem[] = [];
  const compras: PatrimonioCompra[] = [];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    if (r.every((c) => !String(c || '').trim())) continue;
    if (isTestRowForSheet(rows[headerIdx] || [], r)) continue;

    const tipo = idxTipo >= 0 ? String(r[idxTipo] || '').trim() : '';
    const desc = idxDesc >= 0 ? String(r[idxDesc] || '').trim() : '';
    const tomb = idxTomb >= 0 ? String(r[idxTomb] || '').trim() : '';
    const localRaw = idxLocal >= 0 ? String(r[idxLocal] || '').trim() : '';
    const anoRaw = idxAno >= 0 ? String(r[idxAno] || '').trim() : '';
    const obsRaw = idxObs >= 0 ? String(r[idxObs] || '').trim() : '';

    const isCompra =
      normTxt(tipo).includes('compra') ||
      (!tomb && !localRaw && Boolean(anoRaw) && Boolean(desc));

    if (isCompra) {
      if (!desc) continue;
      const qtdSol = Number.parseInt(String((idxQtd >= 0 ? r[idxQtd] : '') || '1'), 10) || 1;
      const qtdRec = Number.parseInt(String((idxQtdRec >= 0 ? r[idxQtdRec] : '') || '0'), 10) || 0;
      const stNorm = normTxt(idxEntrega >= 0 ? r[idxEntrega] : '');
      const statusEntrega: PatrimonioCompra['statusEntrega'] =
        stNorm.includes('complet') || stNorm.includes('entregue') || (qtdRec >= qtdSol && qtdSol > 0)
          ? 'Completo'
          : stNorm.includes('parcial') || (qtdRec > 0 && qtdRec < qtdSol)
          ? 'Parcial'
          : 'Pendente';

      compras.push({
        id: `SHEET-CMP-${i + 1}`,
        ano: anoRaw || String(new Date().getFullYear()),
        item: desc,
        unidade: 'Unidade',
        qtdSolicitada: qtdSol,
        qtdRecebida: qtdRec,
        statusEntrega,
        observacao: obsRaw,
      });
      continue;
    }

    if (!desc && !tomb) continue;
    const consNorm = normTxt(idxConserv >= 0 ? r[idxConserv] : '');
    const estadoConservacao: PatrimonioBem['estadoConservacao'] =
      consNorm.includes('quebr') || consNorm.includes('ruim') || consNorm.includes('baix')
        ? 'Quebrado'
        : consNorm.includes('aten') || consNorm.includes('regular') || consNorm.includes('manut')
        ? 'Atenção'
        : 'Normal';

    const localCandidate = localRaw || (normTxt(`${desc} ${obsRaw}`).includes('chefia') ? 'Sala da Chefia SSN' : 'Sala 516');
    rawBens.push({
      id: `SHEET-PAT-${i + 1}`,
      tombamento: tomb || `S/T-${i + 1}`,
      descricao: desc || tomb,
      local: localCandidate,
      estadoConservacao,
      observacao: obsRaw,
    });
  }

  const sanitizedBens = sanitizePatrimonioBens(rawBens);
  return {
    bens: sanitizedBens,
    compras,
    ignoredOtherRooms: Math.max(0, rawBens.length - sanitizedBens.length),
  };
}

export function serializePatrimonioToMatrix(
  bens: PatrimonioBem[],
  compras: PatrimonioCompra[]
): string[][] {
  const cleanBens = sanitizePatrimonioBens(bens);
  const headers = [
    'Tipo',
    'Tombamento',
    'Descrição',
    'Local',
    'Estado de Conservação',
    'Ano',
    'Quantidade',
    'Quantidade Recebida',
    'Status Entrega',
    'Observação',
  ];

  const rowsBens = cleanBens.map((b) => [
    'Patrimônio',
    b.tombamento,
    b.descricao,
    (PATRIMONIO_SALAS_OFICIAIS as readonly string[]).includes(b.local) ? b.local : 'Sala 516',
    b.estadoConservacao,
    '',
    '1',
    '',
    '',
    b.observacao || '',
  ]);

  const rowsCompras = (compras || []).map((c) => [
    'Compras',
    '',
    c.item,
    'Sala 516',
    '',
    c.ano,
    String(c.qtdSolicitada),
    String(c.qtdRecebida),
    c.statusEntrega,
    c.observacao || '',
  ]);

  return [headers, ...rowsBens, ...rowsCompras];
}

// ---------------------------------------------------------------------------
// 2. Planejamento: Fila de Optativas, Afastamentos, Cadastro & Base (Nina_v)
// ---------------------------------------------------------------------------

export function parseFilaOptativasMatrix(
  rows: string[][],
  currentState: UnifiedOperationsState
): FilaOptativaItem[] {
  if (!rows || rows.length === 0) return [];
  const headerIdx = rows.findIndex((r) => /docente|professor/i.test(String(r?.[0] || '')));
  const dataRows = rows.slice(headerIdx >= 0 ? headerIdx + 1 : 0);

  const aliases = currentState.docenteAliasMap;
  const existingByDoc = new Map<string, FilaOptativaItem>();
  for (const item of currentState.filaOptativas || []) {
    existingByDoc.set(chaveNormalizada(canonicalizarNomeCadastro(item.docenteNome, aliases)), item);
  }

  const out: FilaOptativaItem[] = [];
  const seen = new Set<string>();
  const usedFilaIds = new Set<string>();
  const usedDocIds = new Set<string>(currentState.docentes.map((d) => d.id).filter(Boolean));

  for (const r of dataRows) {
    const rawName = stripSiapeSuffix(String(r?.[0] || '').trim());
    if (!rawName || /^substituto/i.test(rawName)) continue;
    const canonName = canonicalizarNomeCadastro(rawName, aliases);
    const key = chaveNormalizada(canonName);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const hist = String(r?.[1] || '').trim();
    const obs = String(r?.[2] || '').trim();
    const prevItem = existingByDoc.get(key);
    const docMatch = currentState.docentes.find(
      (d) => chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)) === key
    );

    const codeMatch = obs.match(/SSN0*\d{3}/i);
    const cod = codeMatch ? toCodCompleto(codeMatch[0]) : prevItem?.disciplinaCodigo || 'OPT';

    let filaId = prevItem?.id && !usedFilaIds.has(prevItem.id) ? prevItem.id : '';
    if (!filaId) {
      filaId = allocateUniqueDocenteId('FILA-WS', usedFilaIds);
    } else {
      usedFilaIds.add(filaId);
    }

    const fallbackDocId =
      docMatch?.id ||
      prevItem?.docenteId ||
      allocateUniqueDocenteId('DOC-EXT', usedDocIds);
    usedDocIds.add(fallbackDocId);

    out.push({
      id: filaId,
      ordem: out.length + 1,
      docenteId: fallbackDocId,
      docenteNome: docMatch?.nome || canonName,
      disciplinaCodigo: cod,
      disciplinaNome: obs || prevItem?.disciplinaNome || 'Optativa a definir',
      turnoPreferencial: prevItem?.turnoPreferencial || 'Tarde',
      semestreAlvo: prevItem?.semestreAlvo || currentState.semestreAtivo,
      turmaCodigo: prevItem?.turmaCodigo,
      historicoPrioridade: hist || prevItem?.historicoPrioridade || 'Planilha Fila',
      observacao: obs || undefined,
      status: prevItem?.status || 'na_fila',
    });
  }

  return out;
}

export function serializeFilaOptativasMatrix(fila: FilaOptativaItem[]): string[][] {
  const headers = ['Docente', 'Histórico / Prioridade', 'Observação / Optativa'];
  const ordered = [...(fila || [])].sort((a, b) => a.ordem - b.ordem);
  return [
    headers,
    ...ordered.map((f) => [
      f.docenteNome,
      f.historicoPrioridade || (f.status === 'ofertada' ? `Ofertada (${f.semestreAlvo})` : 'Na fila'),
      f.observacao || `${f.disciplinaCodigo !== 'OPT' ? `${f.disciplinaCodigo} - ` : ''}${f.disciplinaNome}`,
    ]),
  ];
}

export function parseAfastamentosSheetTabs(
  rawTabs: Record<string, string[][]>,
  aliasMap?: Record<string, string>,
  docentes?: Array<{ nome: string }>
): AfastamentoRegistro[] {
  const results: AfastamentoRegistro[] = [];
  const seen = new Set<string>();

  for (const [tabName, rows] of Object.entries(rawTabs || {})) {
    if (!rows || rows.length < 2) continue;
    if (chaveNormalizada(tabName).includes('mestresync')) continue;

    let headerIdx = -1;
    for (let i = 0; i < Math.min(5, rows.length); i++) {
      const joined = (rows[i] || []).map(normTxt).join(' ');
      if (
        (joined.includes('docente') || joined.includes('professor') || joined.includes('nome')) &&
        (joined.includes('tipo') || joined.includes('afast') || joined.includes('licenc') || joined.includes('inicio'))
      ) {
        headerIdx = i;
        break;
      }
    }
    if (headerIdx < 0) headerIdx = 0;

    const headers = (rows[headerIdx] || []).map(normTxt);
    const idxDoc = headers.findIndex((h) => h.includes('docente') || h.includes('professor') || h === 'nome' || h.includes('servidor'));
    if (idxDoc < 0) continue;

    const idxTipo = headers.findIndex((h) => h.includes('tipo') || h.includes('modalidade') || h.includes('afast'));
    const idxInicio = headers.findIndex((h) => h.includes('inicio'));
    const idxTermino = headers.findIndex((h) => h.includes('termin') || h === 'fim');
    const idxInst = headers.findIndex((h) => h.includes('institui') || h.includes('local') || h.includes('destino'));
    const idxStatus = headers.findIndex((h) => h.includes('status') || h.includes('situac'));
    const idxPlen = headers.findIndex((h) => h.includes('plenar') || h.includes('ata') || h.includes('processo') || h.includes('sei'));
    const idxAno = headers.findIndex((h) => h === 'ano');

    const mapTipo = (raw: string): AfastamentoRegistro['tipo'] => {
      const n = normTxt(raw);
      if (n.includes('pos-dout') || n.includes('pos dout') || n.includes('pós')) return 'Pós-Doutorado';
      if (n.includes('dout')) return 'Doutorado';
      if (n.includes('capacita')) return 'Licença Capacitação';
      if (n.includes('premio')) return 'Licença Prêmio';
      if (n.includes('saude')) return 'Licença Saúde';
      if (n.includes('medic')) return 'Licença Médica';
      if (n.includes('conjug')) return 'Licença Cônjuge';
      if (n.includes('aposent')) return 'Aposentadoria';
      if (n.includes('miss') || n.includes('event')) return 'Missão / Evento';
      return 'Capacitação';
    };

    const mapStatus = (raw: string): AfastamentoRegistro['status'] => {
      const n = normTxt(raw);
      if (n.includes('conclu') || n.includes('encerr') || n.includes('retorn')) return 'Concluído';
      if (n.includes('cancel')) return 'Cancelado';
      if (n.includes('prog') || n.includes('futur')) return 'Programado';
      return 'Ativo';
    };

    for (let r = headerIdx + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      if (isTestRowForSheet(rows[headerIdx] || [], row)) continue;
      const docRaw = stripSiapeSuffix(String(row[idxDoc] || '').trim());
      if (!docRaw) continue;
      const docCanon = resolverNomeDocenteCompleto(docRaw, docentes, aliasMap);
      const tipoStr = idxTipo >= 0 ? String(row[idxTipo] || '') : tabName;
      const inicio = idxInicio >= 0 ? normalizeIsoDate(String(row[idxInicio] || '')) : '';
      const termino = idxTermino >= 0 ? normalizeIsoDate(String(row[idxTermino] || '')) : '';
      const anoFromTab = tabName.match(/20\d{2}/)?.[0];
      const anoNum =
        Number.parseInt(String((idxAno >= 0 ? row[idxAno] : '') || inicio.slice(0, 4) || anoFromTab || new Date().getFullYear()), 10) ||
        new Date().getFullYear();

      const dedupKey = `${chaveNormalizada(docCanon)}|${inicio}|${termino}|${normTxt(tipoStr)}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      results.push({
        id: `AF-WS-${results.length + 1}`,
        docenteNome: docCanon,
        ano: anoNum,
        tipo: mapTipo(tipoStr),
        inicio: inicio || `${anoNum}-03-01`,
        termino: termino || `${anoNum}-12-31`,
        plenaria: idxPlen >= 0 ? String(row[idxPlen] || '').trim() || undefined : undefined,
        instituicao: idxInst >= 0 ? String(row[idxInst] || '').trim() || 'UFF / Externa' : 'UFF / Externa',
        status: mapStatus(idxStatus >= 0 ? String(row[idxStatus] || '') : ''),
      });
    }
  }

  return results;
}

export function serializeAfastamentosToMatrix(
  afastamentos: AfastamentoRegistro[],
  aliasMap?: Record<string, string>,
  docentes?: Array<{ nome: string }>
): string[][] {
  return [
    ['Ano', 'Docente', 'Modalidade', 'Início', 'Término', 'Instituição', 'Plenária / Processo', 'Situação'],
    ...(afastamentos || []).map((a) => [
      String(a.ano || ''),
      resolverNomeDocenteCompleto(a.docenteNome || '', docentes, aliasMap),
      a.tipo || 'Capacitação',
      a.inicio || '',
      a.termino || '',
      a.instituicao || 'UFF / Externa',
      a.plenaria || '',
      a.status || 'Ativo',
    ]),
  ];
}

export function parseCadastroDocentesRows(
  rows: string[][],
  aliasMap?: Record<string, string>
): Array<{
  nome: string;
  vinculo: 'efetivo' | 'substituto';
  ativo: boolean;
}> {
  if (!rows || rows.length < 2) return [];
  const headers = (rows[0] || []).map(normTxt);
  const idxNome = Math.max(0, headers.findIndex((h) => h.includes('docente') || h.includes('nome') || h.includes('professor')));
  const idxVinculo = headers.findIndex((h) => h.includes('tipo') || h.includes('vincul'));
  const idxAtivo = headers.findIndex((h) => h.includes('ativ') || h.includes('status'));

  const out: Array<{ nome: string; vinculo: 'efetivo' | 'substituto'; ativo: boolean }> = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] || [];
    if (isTestRowForSheet(rows[0] || [], row)) continue;
    const nomeRaw = stripSiapeSuffix(String(row[idxNome] || '').trim());
    if (!nomeRaw) continue;
    const vincRaw = idxVinculo >= 0 ? normTxt(row[idxVinculo]) : '';
    const ativoRaw = idxAtivo >= 0 ? normTxt(row[idxAtivo]) : 'sim';
    out.push({
      nome: canonicalizarNomeCadastro(nomeRaw, aliasMap),
      vinculo: vincRaw.includes('subst') ? 'substituto' : 'efetivo',
      ativo: !/^(nao|não|false|0|inativ)/.test(ativoRaw),
    });
  }
  return out;
}

export function parsePlanejamentoBaseTabs(
  rawTabs: Record<string, string[][]>,
  currentState: UnifiedOperationsState
): {
  alocacoesGrade: AlocacaoGrade[];
  semestreStatus: Record<string, 'rascunho' | 'confirmado'>;
  salas: SalaRegistro[];
  hasAulasTab: boolean;
} {
  const tabKeys = Object.keys(rawTabs || {});
  const findTab = (target: string) =>
    tabKeys.find((k) => chaveNormalizada(k) === chaveNormalizada(target));

  const aulasKey = findTab('Aulas');
  const semKey = findTab('Semestres');
  const salasKey = findTab('Salas');

  const aliases = currentState.docenteAliasMap;
  const excludedSalaKeys = new Set(
    (currentState.salasExcluidas || []).map(normalizeSalaCode).filter(Boolean)
  );

  const alocacoesGrade: AlocacaoGrade[] = [];
  if (aulasKey && (rawTabs[aulasKey] || []).length > 1) {
    const rows = rawTabs[aulasKey];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i] || [];
      const sem = String(r[0] || '').trim();
      const codRaw = String(r[1] || '').trim();
      if (!sem || !codRaw) continue;
      const cod = toCodCompleto(codRaw);
      const turma = String(r[2] || '').trim();
      const salaRaw = String(r[3] || '').trim();
      const dia = parseDiaSemana(String(r[4] || 'Seg'));
      const horario = String(r[5] || '14:00–18:00').trim();
      const docenteNome =
        canonicalizarNomeCadastro(stripSiapeSuffix(String(r[6] || '').trim()), aliases) || 'A definir';
      const periodoCodigo = String(r[7] || '').trim() || undefined;
      const enfase = String(r[8] || '').trim() || undefined;
      const vagas = Number.parseInt(String(r[9] || '45'), 10) || 45;

      const discMatch = currentState.disciplinasCatalogo.find(
        (d) => toCodCompleto(d.codigo) === cod
      );
      const docMatch = currentState.docentes.find(
        (d) =>
          chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)) ===
          chaveNormalizada(docenteNome)
      );
      const salaNormTxt = normTxt(salaRaw);
      const isSemSalaRaw =
        !salaRaw ||
        salaRaw === '-' ||
        salaNormTxt === 'sem sala' ||
        salaNormTxt === 'semsala' ||
        salaNormTxt === 'a definir' ||
        salaNormTxt === 'virtual' ||
        salaNormTxt === 'sala virtual';
      const salaNorm = isSemSalaRaw
        ? ''
        : salaNormTxt.includes('avanc') || salaNormTxt === 'av'
        ? 'AV'
        : salaRaw.replace(/^sala\s*/i, '').trim();
      const salaMatch = salaNorm
        ? currentState.salas.find(
            (s) => s.codigo.toUpperCase() === salaNorm.toUpperCase() || s.id === salaRaw
          )
        : undefined;
      const docFallbackId = docMatch?.id || `DOC-EXT-${chaveNormalizada(docenteNome).slice(0, 12) || i}`;

      alocacoesGrade.push({
        id: `AL-WS-${sem}-${i}`,
        semestre: sem,
        docenteId: docFallbackId,
        docenteNome: docMatch?.nome || docenteNome,
        disciplinaCodigo: cod,
        disciplinaNome: discMatch?.nome || cod,
        turma,
        dia,
        horario,
        turno: parseTurno(String(r[7] || ''), horario),
        chSemanal: discMatch?.chSemanal || 4,
        salaId: isSemSalaRaw ? 'SEM-SALA' : salaMatch?.id || `SALA-${salaNorm}`,
        alunosPrevistos: vagas,
        isOptativa:
          discMatch?.tipo === 'optativa' ||
          ['SSN00280', 'SSN00281', 'SSN00282'].includes(cod) ||
          /opt/i.test(`${enfase || ''} ${periodoCodigo || ''}`),
        periodoCodigo,
        enfase,
      });
    }
  }

  const semestreStatus: Record<string, 'rascunho' | 'confirmado'> = {
    ...(currentState.semestreStatus || {}),
  };
  if (semKey && (rawTabs[semKey] || []).length > 1) {
    for (const r of rawTabs[semKey].slice(1)) {
      const s = String(r?.[0] || '').trim();
      if (!s) continue;
      semestreStatus[s] = /rascunho/i.test(String(r?.[1] || '')) ? 'rascunho' : 'confirmado';
    }
  }

  let salas = currentState.salas;
  if (salasKey && (rawTabs[salasKey] || []).length > 1) {
    const salaMap = new Map<string, SalaRegistro>();
    for (const s of currentState.salas) {
      salaMap.set(normalizeSalaCode(s.codigo), s);
    }
    for (const r of rawTabs[salasKey].slice(1)) {
      const codRaw = String(r?.[0] || '').trim();
      if (!codRaw) continue;
      const cod = /esp[aá][çc]o\s*avan[çc]ado/i.test(codRaw) ? 'AV' : codRaw;
      const codNorm = normalizeSalaCode(cod);
      if (!codNorm || excludedSalaKeys.has(codNorm)) continue;
      const cap = Number.parseInt(String(r?.[2] || '45'), 10) || 45;
      const existing = salaMap.get(codNorm);
      if (existing) {
        // Preserva edições e inclusões manuais locais do Cadastro Mestre de Salas
        salaMap.set(codNorm, {
          ...existing,
          infraResumo: existing.infraResumo || String(r?.[3] || '').trim(),
          observacao: existing.observacao || (/sim/i.test(String(r?.[9] || '')) ? 'Contingencial Pós' : undefined),
        });
      } else {
        salaMap.set(codNorm, {
          id: `SALA-${cod}`,
          codigo: cod,
          nome: cod === 'AV' ? 'Espaço Avançado' : `Sala ${cod}`,
          bloco: String(r?.[1] || 'Bloco E — ESS').trim(),
          capacidade: cap,
          arCondicionado: !/^n/i.test(String(r?.[6] || 'S').trim()),
          ventilador: !/^n/i.test(String(r?.[5] || 'S').trim()),
          datashowSom: /sim/i.test(String(r?.[7] || '')),
          datashowSemHdmi: /s\/hdmi/i.test(String(r?.[7] || '')),
          caixaSom: /^s/i.test(String(r?.[8] || '')),
          infraResumo: String(r?.[3] || '').trim(),
          modulacaoEspacoAvancado: cod === 'AV' ? (cap === 20 || cap === 80 ? cap : 60) : undefined,
          observacao: /sim/i.test(String(r?.[9] || '')) ? 'Contingencial Pós' : undefined,
        });
      }
    }
    salas = Array.from(salaMap.values());
  }

  return {
    alocacoesGrade,
    semestreStatus,
    salas,
    hasAulasTab: Boolean(aulasKey),
  };
}

export function serializePlanejamentoBaseTabs(state: UnifiedOperationsState): {
  Aulas: string[][];
  Semestres: string[][];
  Salas: string[][];
  ChecklistOperacional: string[][];
} {
  const aulasHeader = [
    'Semestre',
    'Código',
    'Turma',
    'Sala',
    'Dia',
    'Horário',
    'Docentes',
    'Período',
    'Ênfase',
    'Vagas',
    'ModuloSala',
  ];

  const salaCodeById = new Map(state.salas.map((s) => [s.id, s.codigo]));
  const aulasRows = state.alocacoesGrade.map((a) => {
    const salaCod = salaCodeById.get(a.salaId) || a.salaId.replace(/^SALA-/, '');
    const salaObj = state.salas.find((s) => s.id === a.salaId);
    return [
      a.semestre,
      a.disciplinaCodigo,
      a.turma,
      salaCod === 'AV' ? 'Espaço Avançado' : salaCod,
      diaSemanaToNumero(a.dia),
      a.horario,
      a.docenteNome,
      a.periodoCodigo || (a.turno === 'Noite' ? 'Noturno' : 'Vespertino'),
      a.enfase || '',
      String(a.alunosPrevistos || 45),
      salaCod === 'AV' ? String(salaObj?.modulacaoEspacoAvancado || 60) : '',
    ];
  });

  const semKeys = Array.from(
    new Set([
      state.semestreAtivo,
      ...Object.keys(state.semestreStatus || {}),
      ...state.alocacoesGrade.map((a) => a.semestre),
    ])
  ).sort();
  const semRows = [
    ['Semestre', 'Status'],
    ...semKeys.map((s) => [s, state.semestreStatus?.[s] || 'confirmado']),
  ];

  const salasHeader = [
    'Sala',
    'Bloco',
    'Capacidade',
    'Infraestrutura',
    'SemArCondicionado',
    'Ventiladores',
    'ArCondicionado',
    'Datashow',
    'CaixaSom',
    'ContingencialPos',
  ];
  const salasRows = state.salas.map((s) => [
    s.codigo === 'AV' ? 'Espaço Avançado' : s.codigo,
    s.bloco,
    String(s.codigo === 'AV' ? s.modulacaoEspacoAvancado || s.capacidade : s.capacidade),
    s.infraResumo || '',
    s.arCondicionado ? 'Não' : 'Sim',
    s.ventilador === false ? 'N' : 'S',
    s.arCondicionado ? 'S' : 'N',
    s.datashowSom ? (s.datashowSemHdmi ? 'SIM, S/HDMI' : 'SIM, C/HDMI') : 'N',
    s.caixaSom ? 'S' : 'N',
    /conting/i.test(s.observacao || s.bloco) ? 'Sim' : 'Não',
  ]);

  const checklistRows = [
    ['ID', 'Manual', 'Título', 'Setor', 'Responsável', 'Prazo', 'Prioridade', 'Status', 'Concluído Em'],
    ...state.checklists.map((c) => [
      c.id,
      c.manualId,
      c.titulo,
      c.setor,
      c.responsavel,
      c.prazo,
      c.prioridade,
      c.concluido ? 'Concluído' : 'Pendente',
      c.concluidoEm || '',
    ]),
  ];

  return {
    Aulas: [aulasHeader, ...aulasRows],
    Semestres: semRows,
    Salas: [salasHeader, ...salasRows],
    ChecklistOperacional: checklistRows,
  };
}

// ---------------------------------------------------------------------------
// 3. Processos SEI (Nina_a)
// ---------------------------------------------------------------------------

export function parseSeiSheetMatrix(rows: string[][]): SeiProcesso[] {
  if (!rows || rows.length < 2) return [];
  const headers = (rows[0] || []).map(normTxt);
  const idxNum = headers.findIndex((h) => h.includes('processo') || h.includes('numero'));
  const idxTipo = headers.findIndex((h) => h.includes('tipo'));
  const idxInter = headers.findIndex((h) => h.includes('interessad'));
  const idxData = headers.findIndex((h) => h === 'data');
  const idxUni = headers.findIndex((h) => h === 'unidade');
  const idxDesc = headers.findIndex((h) => h.includes('descri') || h.includes('encaminhamento/'));
  const idxSit = headers.findIndex((h) => h.includes('situac'));
  const idxPend = headers.findIndex((h) => h.includes('pend'));
  const idxUniEnc = headers.findIndex((h) => h.includes('unidadeencaminhar'));
  const idxVisto = headers.findIndex((h) => h.includes('vistossn'));
  const idxCienciaCh = headers.findIndex((h) => h.includes('cienciachefia'));
  const idxCienciaInt = headers.findIndex((h) => h.includes('cienciainteressado'));
  const idxEnc = headers.findIndex((h) => h === 'encaminhado');
  const idxDataEnc = headers.findIndex((h) => h.includes('dataencaminhamento'));
  const idxUniOrig = headers.findIndex((h) => h.includes('unidadeorigem'));
  const idxHist = headers.findIndex((h) => h.includes('historicojson'));

  const isTrue = (v: string) => /^(true|sim|1|x)$/i.test(String(v || '').trim());

  const out: SeiProcesso[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    if (isTestRowForSheet(rows[0] || [], r)) continue;
    const numero = String(r[idxNum >= 0 ? idxNum : 0] || '').trim();
    if (!numero) continue;

    const sitRaw = normTxt(idxSit >= 0 ? r[idxSit] : '');
    const situacao: SeiProcesso['situacao'] =
      sitRaw.includes('concluido') || sitRaw.includes('concluir')
        ? sitRaw.includes('ciencia')
          ? 'Concluir após ciência do Interessado'
          : 'Concluído'
        : sitRaw.includes('encaminhar')
        ? 'Para encaminhar'
        : 'Em andamento';

    let historico: SeiProcesso['historico'] = [];
    if (idxHist >= 0 && r[idxHist]) {
      try {
        const parsed = JSON.parse(r[idxHist]);
        if (Array.isArray(parsed)) historico = parsed;
      } catch {
        // ignore invalid json
      }
    }

    out.push({
      id: i,
      numero,
      assunto: String(r[idxTipo >= 0 ? idxTipo : 1] || 'Processo Administrativo').trim(),
      interessado: String(r[idxInter >= 0 ? idxInter : 2] || 'SSN/UFF').trim(),
      dataEntrada: normalizeIsoDate(String(r[idxData >= 0 ? idxData : 3] || '')),
      unidade: String(r[idxUni >= 0 ? idxUni : 4] || 'SSN').trim(),
      descricao: String(r[idxDesc >= 0 ? idxDesc : 6] || '').trim(),
      situacao,
      pendencia: String(r[idxPend >= 0 ? idxPend : 8] || 'Nenhuma').trim() || 'Nenhuma',
      unidadeEncaminhar: String(r[idxUniEnc >= 0 ? idxUniEnc : 9] || '').trim(),
      unidadeOrigem: String(r[idxUniOrig >= 0 ? idxUniOrig : 16] || 'SSN').trim(),
      vistoSSN: idxVisto >= 0 ? isTrue(r[idxVisto]) : false,
      cienciaChefia: idxCienciaCh >= 0 ? isTrue(r[idxCienciaCh]) : false,
      cienciaInteressado: idxCienciaInt >= 0 ? isTrue(r[idxCienciaInt]) : false,
      encaminhado: idxEnc >= 0 ? isTrue(r[idxEnc]) : false,
      dataEncaminhamento: idxDataEnc >= 0 ? normalizeIsoDate(r[idxDataEnc] || '') : '',
      observacoes: '',
      historico,
    });
  }
  return out;
}

export function serializeSeiToMatrix(sei: SeiProcesso[]): string[][] {
  const headers = [
    'Nº Processo',
    'Tipo de Processo',
    'Interessados',
    'Data',
    'Unidade',
    'Usuário',
    'Encaminhamento/Descrição',
    'Situação',
    'Pendência',
    'UnidadeEncaminhar',
    'VistoSSN',
    'CienciaChefia',
    'CienciaInteressado',
    'Encaminhado',
    'DataEncaminhamento',
    'LinkDocumento',
    'UnidadeOrigem',
    'HistoricoJSON',
  ];

  return [
    headers,
    ...(sei || []).map((p) => [
      p.numero,
      p.assunto,
      p.interessado,
      p.dataEntrada,
      p.unidade,
      'Secretaria SSN',
      p.descricao,
      p.situacao,
      p.pendencia,
      p.unidadeEncaminhar,
      p.vistoSSN ? 'TRUE' : 'FALSE',
      p.cienciaChefia ? 'TRUE' : 'FALSE',
      p.cienciaInteressado ? 'TRUE' : 'FALSE',
      p.encaminhado ? 'TRUE' : 'FALSE',
      p.dataEncaminhamento,
      '',
      p.unidadeOrigem,
      JSON.stringify(p.historico || []),
    ]),
  ];
}

// ---------------------------------------------------------------------------
// 4. DTSs & Comissões (Nina_g)
// ---------------------------------------------------------------------------

const MESES_DTS_PT: Record<string, string> = {
  janeiro: '01',
  fevereiro: '02',
  marco: '03',
  março: '03',
  abril: '04',
  maio: '05',
  junho: '06',
  julho: '07',
  agosto: '08',
  setembro: '09',
  outubro: '10',
  novembro: '11',
  dezembro: '12',
};

function parseEpigrafeDtsMeta(dtsStr: string): { numero?: string; data?: string } {
  const numMatch = dtsStr.match(/n[º°o]?\s*(\d+(?:\/\d{4})?)/i);
  const dataMatch = dtsStr.match(/(\d{1,2})\s+de\s+([a-zç]+)\s+de\s+(\d{4})/i);
  let data: string | undefined;
  if (dataMatch) {
    const mes = MESES_DTS_PT[chaveNormalizada(dataMatch[2])];
    if (mes) {
      data = `${dataMatch[3]}-${mes}-${String(Number(dataMatch[1])).padStart(2, '0')}`;
    }
  }
  return {
    ...(numMatch ? { numero: numMatch[1] } : {}),
    ...(data ? { data } : {}),
  };
}

export function parseDtsSheetTabs(rawTabs: Record<string, string[][]>): DtsPublicacaoRegistro[] {
  for (const rows of Object.values(rawTabs || {})) {
    if (!rows || rows.length < 2) continue;
    for (let r = 0; r < rows.length; r++) {
      const normRow = (rows[r] || []).map(normTxt);
      const colDts = normRow.findIndex((c) => c.includes('dts') && c.includes('ssn'));
      const colAssunto = normRow.findIndex((c) => c === 'assunto');
      if (colDts === -1 || colAssunto === -1) continue;

      const colInter = normRow.findIndex((c) => c.includes('interessado'));
      const colMembros = normRow.findIndex((c) => c.includes('membros'));
      const colControle = normRow.findIndex((c) => c.includes('controle'));

      const out: DtsPublicacaoRegistro[] = [];
      for (let i = r + 1; i < rows.length; i++) {
        const line = rows[i] || [];
        const dtsStr = String(line[colDts] || '').trim();
        if (!dtsStr) continue;
        const ctrlRaw = normTxt(colControle >= 0 ? line[colControle] : '');
        const controle: DtsPublicacaoRegistro['controle'] = ctrlRaw.includes('public')
          ? 'PUBLICADA'
          : ctrlRaw.includes('enviad')
          ? 'ENVIADA'
          : 'EM CONSTRUÇÃO';
        const membros = colMembros >= 0 ? String(line[colMembros] || '').trim() : '';
        const meta = parseEpigrafeDtsMeta(dtsStr);
        out.push({
          id: `DTS-WS-${i + 1}`,
          dts: dtsStr,
          assunto: String(line[colAssunto] || '').trim(),
          interessado: colInter >= 0 ? String(line[colInter] || '').trim() : '',
          membros,
          controle,
          tipo: membros ? 'comissao' : 'docente',
          ordemRegistro: i,
          ...meta,
        });
      }
      return out;
    }
  }
  return [];
}

export function serializeDtsToMatrix(dtsList: DtsPublicacaoRegistro[]): string[][] {
  const headers = ['DTS-SSN', 'ASSUNTO', 'INTERESSADO', 'MEMBROS', 'CONTROLE'];
  return [
    headers,
    ...(dtsList || []).map((d) => [
      d.dts,
      d.assunto,
      d.interessado,
      d.membros,
      d.controle,
    ]),
  ];
}

// ---------------------------------------------------------------------------
// 5. SCDP, Plenárias, Ementas, Funcional (Zero-PII)
// ---------------------------------------------------------------------------

export function parseScdpSheetTabs(
  rawTabs: Record<string, string[][]>,
  aliasMap?: Record<string, string>
): ScdpRegistro[] {
  const preferred = ['ATG1', 'Processos', 'Afastamentos', 'Processos Docentes'];
  const entries = Object.entries(rawTabs || {});
  const ordered = [
    ...entries.filter(([k]) => preferred.some((p) => chaveNormalizada(k) === chaveNormalizada(p))),
    ...entries.filter(([k]) => !preferred.some((p) => chaveNormalizada(k) === chaveNormalizada(p))),
  ];

  for (const [, rows] of ordered) {
    if (!rows || rows.length < 2) continue;
    let headerIdx = -1;
    for (let r = 0; r < Math.min(5, rows.length); r++) {
      if ((rows[r] || []).some((c) => normTxt(c) === 'pcdp')) {
        headerIdx = r;
        break;
      }
    }
    if (headerIdx < 0) continue;

    const headers = (rows[headerIdx] || []).map(normTxt);
    const idxNome = headers.findIndex((h) => h.includes('servidor') || h === 'nome' || h.includes('docente'));
    const idxPcdp = headers.findIndex((h) => h === 'pcdp');
    const idxProc = headers.findIndex((h) => h.includes('processo') && !h.includes('pcdp'));
    const idxPend = headers.findIndex((h) => h.includes('pend') || h.includes('conclus') || h.includes('observa'));
    const idxPrazo = headers.findIndex((h) => h === 'prazo');
    const idxLocal = headers.findIndex((h) => h === 'local');
    const idxInst = headers.findIndex((h) => h.includes('institui'));
    const idxInicio = headers.findIndex((h) => h === 'inicio');
    const idxTerm = headers.findIndex((h) => h === 'termino');

    if (idxNome < 0 || idxPcdp < 0) continue;

    const out: ScdpRegistro[] = [];
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      if (isTestRowForSheet(rows[headerIdx] || [], r)) continue;
      const doc = canonicalizarNomeCadastro(stripSiapeSuffix(String(r[idxNome] || '').trim()), aliasMap);
      const pcdp = String(r[idxPcdp] || '').trim();
      if (!doc || !pcdp) continue;
      const pend = idxPend >= 0 ? String(r[idxPend] || '').trim() : '';
      const status: ScdpRegistro['status'] = /conclu/i.test(pend)
        ? 'Concluído'
        : /cancel/i.test(pend)
        ? 'Cancelado'
        : pend
        ? 'Pendente'
        : 'Em análise';

      out.push({
        id: `SCDP-WS-${out.length + 1}`,
        docenteNome: doc,
        tipo: 'afastamento',
        inicio: idxInicio >= 0 ? normalizeIsoDate(r[idxInicio] || '') : '',
        termino: idxTerm >= 0 ? normalizeIsoDate(r[idxTerm] || '') : '',
        pcdp,
        numeroSei: idxProc >= 0 ? String(r[idxProc] || '').trim() : '',
        local: idxLocal >= 0 ? String(r[idxLocal] || '').trim() : '',
        instituicao: idxInst >= 0 ? String(r[idxInst] || '').trim() : '',
        pendencia: pend || 'Em acompanhamento',
        status,
        enviarDoc: false,
        usufruida: status === 'Concluído',
        observacoes: '',
        prazo: idxPrazo >= 0 ? normalizeIsoDate(r[idxPrazo] || '') : '',
        docForaPadrao: false,
      });
    }
    return out;
  }
  return [];
}

export function parsePlenariasSheetTabs(
  rawTabs: Record<string, string[][]>,
  aliasMap?: Record<string, string>
): Record<string, PlenariaAno> {
  const result: Record<string, PlenariaAno> = {};
  const isSummaryCol = (up: string) =>
    [
      'PRESENÇAS',
      'PRESENCAS',
      'PRESENCA',
      'FALTAS',
      'FALTA',
      'JUSTIFICADA',
      'JUSTIFICADAS',
      'AUSENCIA JUSTIFICADA',
      'AUSÊNCIA JUSTIFICADA',
      'FALTAS TOTAIS',
      'OBSERVACAO',
      'OBSERVAÇÃO',
      'OBS',
      'TOTAL',
      'FREQ',
      'FREQUENCIA',
      'FREQUÊNCIA',
    ].includes(up);

  const isSummaryDocRow = (up: string) =>
    /^(PRESEN[ÇC]AS?|FALTAS|AUS[ÊE]NCIA\s+JUSTIFICADA|FALTAS\s+TOTAIS|TOTAL|LEGENDA)\b/.test(up);

  for (const [tabName, rows] of Object.entries(rawTabs || {})) {
    if (!rows || rows.length < 2) continue;
    const headerIdx = rows.findIndex((r) => {
      const c0 = normTxt(r?.[0]);
      return c0 === 'docente' || c0.startsWith('docente ') || c0.includes('professor') || c0 === 'nome';
    });
    if (headerIdx < 0) continue;

    const header = rows[headerIdx] || [];
    const datas: string[] = [];
    const dateCols: Array<{ label: string; col: number }> = [];
    let yearMatch = tabName.trim().match(/\b(20\d{2})\b/)?.[1] || '';

    for (let c = 1; c < header.length; c++) {
      const label = String(header[c] || '').trim();
      const up = label.toUpperCase();
      if (!label) continue;
      if (isSummaryCol(up)) break;
      if (!yearMatch) {
        const yInCol = label.match(/\b(20\d{2})\b/)?.[1];
        if (yInCol) yearMatch = yInCol;
      }
      datas.push(label);
      dateCols.push({ label, col: c });
    }

    if (dateCols.length === 0) continue;
    const anoKey = yearMatch || String(new Date().getFullYear());

    const docentes: PlenariaDocentePresenca[] = [];
    const seenDoc = new Set<string>();
    let substituto = false;

    for (let r = headerIdx + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const rawNome = String(row[0] || '').trim();
      if (!rawNome) continue;
      const upNome = rawNome.toUpperCase();
      if (isSummaryDocRow(upNome)) continue;
      if (/^SUBSTITUT[OA]S?\b/.test(upNome)) {
        substituto = true;
        continue;
      }

      const cleaned = stripSiapeSuffix(rawNome);
      if (!cleaned) continue;
      const canonical = canonicalizarNomeCadastro(cleaned, aliasMap) || capitalizarPtBr(cleaned);
      const dedupKey = `${substituto ? 'S' : 'E'}|${chaveNormalizada(canonical)}`;
      if (seenDoc.has(dedupKey)) continue;
      seenDoc.add(dedupKey);

      const presencas: Record<string, string> = {};
      for (const dc of dateCols) {
        const val = String(row[dc.col] || '').trim();
        if (val) presencas[dc.label] = val;
      }
      docentes.push({
        nome: canonical,
        substituto,
        presencas,
      });
    }

    if (docentes.length === 0) continue;

    // Se já existir aba do mesmo ano, mescla sem perder docentes/reuniões.
    const existing = result[anoKey];
    if (existing) {
      const mergedDatas = Array.from(new Set([...existing.datas, ...datas]));
      const byKey = new Map<string, PlenariaDocentePresenca>();
      for (const d of [...existing.docentes, ...docentes]) {
        const k = `${d.substituto ? 'S' : 'E'}|${chaveNormalizada(d.nome)}`;
        const prev = byKey.get(k);
        byKey.set(
          k,
          prev
            ? { ...prev, presencas: { ...prev.presencas, ...d.presencas } }
            : d
        );
      }
      result[anoKey] = {
        ano: anoKey,
        datas: mergedDatas,
        docentes: Array.from(byKey.values()),
      };
    } else {
      result[anoKey] = {
        ano: anoKey,
        datas,
        docentes,
      };
    }
  }
  return result;
}

export function parseEmentasSheetTabs(
  rawTabs: Record<string, string[][]>,
  current: EmentaRegistro[],
  aliasMap?: Record<string, string>
): EmentaRegistro[] {
  const key =
    Object.keys(rawTabs || {}).find((k) => chaveNormalizada(k).includes('ementa')) ||
    Object.keys(rawTabs || {})[0];
  if (!key) return [];
  const rows = rawTabs[key] || [];
  if (rows.length < 2) return [];

  const deliveredSet = new Set(
    (current || [])
      .filter((e) => e.enviou === 'Sim')
      .map((e) => `${e.semestre}|${e.turma}|${chaveNormalizada(canonicalizarNomeCadastro(e.docente, aliasMap))}|${toCodCompleto(e.coddisc)}`)
  );

  const out: EmentaRegistro[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const sem = String(r[0] || '').trim();
    const turma = String(r[1] || '').trim();
    const docente = canonicalizarNomeCadastro(stripSiapeSuffix(String(r[2] || '').trim()), aliasMap);
    // Col 3 is SIAPE -> intentionally skipped (Zero-PII)
    const rawCod = String(r[4] || '').trim().toUpperCase();
    const rawNome = String(r[5] || '').trim();
    const isCode = (v: string) => /^(?:[A-Z]{2,4}\d{3,5}|\d{3,5})$/i.test(v.trim());
    const isTurma = (v: string) => /^(?:[A-Z]\d{1,2}|VAG|SUB|EXT|TCC)$/i.test(v.trim());
    let coddisc = toCodCompleto(rawCod);
    let nomedisc = rawNome;
    let turmaFinal = turma;
    if (!isCode(rawCod) && isCode(rawNome)) {
      if (!turmaFinal && isTurma(rawCod)) turmaFinal = rawCod;
      coddisc = toCodCompleto(rawNome);
      nomedisc = '';
    }
    if (!sem && !coddisc) continue;

    const k = `${sem}|${turmaFinal}|${chaveNormalizada(docente)}|${coddisc}`;
    const enviou: 'Sim' | 'Não' =
      /^sim$/i.test(String(r[6] || '').trim()) || deliveredSet.has(k) ? 'Sim' : 'Não';
    const modelo: 'Sim' | 'Não' = /^sim$/i.test(String(r[7] || '').trim()) ? 'Sim' : 'Não';

    out.push({
      id: `EM-WS-${i + 1}`,
      semestre: sem,
      turma: turmaFinal,
      docente,
      coddisc,
      nomedisc,
      enviou,
      modelo,
    });
  }
  return out;
}

export function parseFuncionalSheetMatrix(
  rows: string[][],
  aliasMap?: Record<string, string>
): FuncionalRegistro[] {
  if (!rows || rows.length < 2) return [];
  const headerIdx = rows.findIndex((r) => normTxt(r?.[0]) === 'docente');
  const start = headerIdx >= 0 ? headerIdx + 1 : 1;

  const out: FuncionalRegistro[] = [];
  for (let i = start; i < rows.length; i++) {
    const r = rows[i] || [];
    const nomeRaw = stripSiapeSuffix(String(r[0] || '').trim());
    if (!nomeRaw) continue;
    const vencRaw = String(r[5] || '').trim().toUpperCase();
    const vencimento: FuncionalRegistro['vencimento'] =
      vencRaw.includes('VENCID') ? 'VENCIDA' : vencRaw.includes('TETO') ? 'TETO' : 'EM ANDAMENTO';

    out.push({
      id: `FUNC-WS-${out.length + 1}`,
      nome: canonicalizarNomeCadastro(nomeRaw, aliasMap),
      nivelAtual: String(r[1] || '').trim(),
      proximoNivel: String(r[2] || '').trim(),
      ultimaProgr: String(r[3] || '').trim(),
      proximaProgr: String(r[4] || '').trim(),
      vencimento,
    });
  }
  return out;
}

/**
 * Serializadores Zero-PII para Push seguro de SCDP, Plenárias, Ementas e Funcional.
 */
export function serializeScdpToMatrix(scdp: ScdpRegistro[]): string[][] {
  return [
    [
      'Servidor',
      'PCDP',
      'Processo SEI',
      'Tipo',
      'Início',
      'Término',
      'Local',
      'Instituição',
      'Prazo',
      'Status',
      'Pendência',
      'Observações',
    ],
    ...(scdp || []).map((item) => [
      item.docenteNome || '',
      item.pcdp || '',
      item.numeroSei || '',
      item.tipo || 'afastamento',
      item.inicio || '',
      item.termino || '',
      item.local || '',
      item.instituicao || '',
      item.prazo || '',
      item.status || 'Em análise',
      item.pendencia || '',
      item.observacoes || '',
    ]),
  ];
}

export function serializePlenariasToTabs(
  plenarias: Record<string, PlenariaAno>
): Record<string, string[][]> {
  const out: Record<string, string[][]> = {};
  for (const [ano, dados] of Object.entries(plenarias || {})) {
    const datas = dados.datas || [];
    const header = ['Docente', ...datas, 'PRESENÇAS', 'FALTAS', 'JUSTIFICADA'];
    const efetivos = (dados.docentes || []).filter((d) => !d.substituto);
    const substitutos = (dados.docentes || []).filter((d) => d.substituto);

    const buildRow = (doc: PlenariaDocentePresenca): string[] => {
      let pres = 0;
      let falt = 0;
      let just = 0;
      const cols = datas.map((dt) => {
        const val = String(doc.presencas?.[dt] || '').trim();
        const up = val.toUpperCase();
        if (up === 'PRESENTE') pres += 1;
        else if (up === 'AUSENTE') falt += 1;
        else if (
          up.includes('JUSTIFICADA') ||
          up.includes('AFASTAMENTO') ||
          up.includes('LICENÇA') ||
          up.includes('LICENCA')
        ) {
          just += 1;
        }
        return val;
      });
      return [doc.nome, ...cols, String(pres), String(falt), String(just)];
    };

    const matrix: string[][] = [header, ...efetivos.map(buildRow)];
    if (substitutos.length > 0) {
      matrix.push(['SUBSTITUTOS']);
      for (const s of substitutos) {
        matrix.push(buildRow(s));
      }
    }
    out[ano] = matrix;
  }
  return out;
}

export function serializeEmentasToMatrix(ementas: EmentaRegistro[]): string[][] {
  // Coluna 3 ("SIAPE") mantida vazia intencionalmente (política Zero-PII)
  return [
    ['Semestre', 'Turma', 'Docente', 'SIAPE', 'Código', 'Disciplina', 'Enviou', 'Modelo'],
    ...(ementas || []).map((e) => [
      e.semestre || '',
      e.turma || '',
      e.docente || '',
      '',
      e.coddisc || '',
      e.nomedisc || '',
      e.enviou || 'Não',
      e.modelo || 'Não',
    ]),
  ];
}

export function serializeFuncionalToMatrix(funcional: FuncionalRegistro[]): string[][] {
  return [
    [
      'Docente',
      'Nível Atual',
      'Próximo Nível',
      'Última Progressão',
      'Próxima Progressão',
      'Situação / Vencimento',
    ],
    ...(funcional || []).map((f) => [
      f.nome || '',
      f.nivelAtual || '',
      f.proximoNivel || '',
      f.ultimaProgr || '',
      f.proximaProgr || '',
      f.vencimento || 'EM ANDAMENTO',
    ]),
  ];
}

