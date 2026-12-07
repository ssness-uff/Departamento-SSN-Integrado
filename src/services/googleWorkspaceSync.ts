import {
  ChecklistItem,
  DriveWorkspaceFile,
  DtsPublicacaoRegistro,
  FilaOptativaItem,
  FormRespostaMapa,
  GoogleDocPreview,
  MapaEntregaValidacao,
  PatrimonioBem,
  PatrimonioCompra,
  SeiProcesso,
  SheetIdsConfig,
  UnifiedOperationsState,
} from '../domain/types';
import { getMapaSheetTabNamesToFetch } from '../domain/mapaSheetsParser';
import {
  extractGoogleResourceId,
  serializeDtsToMatrix,
  serializeFilaOptativasMatrix,
  serializePatrimonioToMatrix,
  serializePlanejamentoBaseTabs,
  serializeSeiToMatrix,
} from '../domain/workspaceSheetsParsers';

function classifyDriveMime(mimeType: string): string {
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheets';
  if (mimeType === 'application/vnd.google-apps.script') return 'Apps Script';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Docs';
  if (mimeType === 'application/vnd.google-apps.form') return 'Google Forms';
  if (mimeType === 'application/vnd.google-apps.folder') return 'Pasta Drive';
  return 'Arquivo Drive';
}

export async function listDriveWorkspaceFiles(
  accessToken: string,
  queryFilter = ''
): Promise<DriveWorkspaceFile[]> {
  const mimeFilter =
    "(mimeType='application/vnd.google-apps.spreadsheet' or mimeType='application/vnd.google-apps.script' or mimeType='application/vnd.google-apps.document' or mimeType='application/vnd.google-apps.form' or mimeType='application/vnd.google-apps.folder') and trashed=false";
  const q = queryFilter.trim()
    ? `${mimeFilter} and name contains '${queryFilter.trim().replace(/'/g, "\\'")}'`
    : mimeFilter;

  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&orderBy=modifiedTime desc&pageSize=40&fields=files(id,name,mimeType,modifiedTime,webViewLink)`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao listar Google Drive (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      modifiedTime: string;
      webViewLink?: string;
    }>;
  };

  return (data.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    modifiedTime: f.modifiedTime,
    webViewLink: f.webViewLink,
    kindLabel: classifyDriveMime(f.mimeType),
  }));
}

export async function fetchSpreadsheetTabs(
  accessToken: string,
  spreadsheetId: string
): Promise<{ title: string; tabs: string[] }> {
  const cleanId = extractGoogleResourceId(spreadsheetId);
  if (!cleanId) {
    throw new Error('ID da planilha não informado.');
  }
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}?fields=properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Não foi possível ler metadados da planilha (${res.status})${errText ? `: ${errText.slice(0, 120)}` : '.'}`);
  }
  const json = (await res.json()) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  return {
    title: json.properties?.title || 'Planilha Google Sheets',
    tabs: (json.sheets || []).map((s) => s.properties?.title || '').filter(Boolean),
  };
}

export async function readSheetRange(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<string[][]> {
  const cleanId = extractGoogleResourceId(spreadsheetId);
  const range = `'${tabName.replace(/'/g, "''")}'!A:Z`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}/values/${encodeURIComponent(range)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Falha ao ler aba "${tabName}" (${res.status}).`);
  }
  const json = (await res.json()) as { values?: string[][] };
  return json.values || [];
}

export async function readSpreadsheetRawTabs(
  accessToken: string,
  spreadsheetId: string,
  selectTabs?: (allTabs: string[]) => string[]
): Promise<{
  title: string;
  totalTabs: number;
  rawTabs: Record<string, string[][]>;
  failedTabs: string[];
}> {
  const cleanId = extractGoogleResourceId(spreadsheetId);
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const tabsToRead = selectTabs ? selectTabs(meta.tabs) : meta.tabs;
  const rawTabs: Record<string, string[][]> = {};
  const failedTabs: string[] = [];

  const settled = await Promise.allSettled(
    tabsToRead.map(async (tab) => {
      const rows = await readSheetRange(accessToken, cleanId, tab);
      return { tab, rows };
    })
  );

  for (let i = 0; i < settled.length; i++) {
    const item = settled[i];
    if (item.status === 'fulfilled') {
      rawTabs[item.value.tab] = item.value.rows;
    } else {
      failedTabs.push(tabsToRead[i] || `tab-${i}`);
    }
  }

  return {
    title: meta.title,
    totalTabs: meta.tabs.length,
    rawTabs,
    failedTabs,
  };
}

export async function fetchMapaProducaoRawTabs(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  title: string;
  totalTabs: number;
  rawTabs: Record<string, string[][]>;
  failedTabs: string[];
}> {
  return readSpreadsheetRawTabs(accessToken, spreadsheetId, getMapaSheetTabNamesToFetch);
}

export interface LinkedSheetSyncReportItem {
  key: keyof SheetIdsConfig;
  label: string;
  spreadsheetId: string;
  title?: string;
  ok: boolean;
  tabsCount?: number;
  rowsCount?: number;
  error?: string;
}

export interface FullWorkspacePullResult {
  syncedCount: number;
  details: string[];
  report: LinkedSheetSyncReportItem[];
  rawByKey: Partial<Record<keyof SheetIdsConfig, Record<string, string[][]>>>;
  titlesByKey: Partial<Record<keyof SheetIdsConfig, string>>;
}

export async function syncLinkedSpreadsheets(
  accessToken: string,
  sheetIds: SheetIdsConfig
): Promise<FullWorkspacePullResult> {
  const targets: Array<{
    key: keyof SheetIdsConfig;
    label: string;
    selectTabs?: (tabs: string[]) => string[];
  }> = [
    { key: 'mapaId', label: 'Mapa de Produção', selectTabs: getMapaSheetTabNamesToFetch },
    { key: 'baseId', label: 'Planejamento Base' },
    { key: 'filaId', label: 'Fila de Optativas', selectTabs: (tabs) => tabs.slice(0, 2) },
    { key: 'afastId', label: 'Afastamentos Docentes' },
    { key: 'cadId', label: 'Cadastro Planejamento', selectTabs: (tabs) => tabs.slice(0, 2) },
    { key: 'patrimonioId', label: 'Patrimônio & Compras', selectTabs: (tabs) => tabs.slice(0, 2) },
    { key: 'seiId', label: 'Acompanhamento SEI', selectTabs: (tabs) => tabs.slice(0, 2) },
    { key: 'dtsId', label: 'DTSs & Comissões' },
    { key: 'scdpId', label: 'Controle SCDP', selectTabs: (tabs) => tabs.slice(0, 3) },
    {
      key: 'plenariasId',
      label: 'Presença em Plenárias',
      selectTabs: (tabs) => {
        const yearTabs = tabs.filter((t) => /^\d{4}$/.test(t.trim()));
        return yearTabs.length > 0 ? yearTabs : tabs.slice(0, 3);
      },
    },
    { key: 'ementasId', label: 'Controle de Ementas', selectTabs: (tabs) => tabs.slice(0, 2) },
    { key: 'funcionalId', label: 'Acompanhamento Funcional', selectTabs: (tabs) => tabs.slice(0, 2) },
    { key: 'gedocDocentesId', label: 'Cadastro Docentes (GEDOC)', selectTabs: (tabs) => tabs.slice(0, 1) },
  ];

  const activeTargets = targets.filter((t) => extractGoogleResourceId(sheetIds[t.key] || ''));

  const settled = await Promise.allSettled(
    activeTargets.map(async (target) => {
      const id = extractGoogleResourceId(sheetIds[target.key] || '');
      const res = await readSpreadsheetRawTabs(accessToken, id, target.selectTabs);
      return { target, id, res };
    })
  );

  const details: string[] = [];
  const report: LinkedSheetSyncReportItem[] = [];
  const rawByKey: Partial<Record<keyof SheetIdsConfig, Record<string, string[][]>>> = {};
  const titlesByKey: Partial<Record<keyof SheetIdsConfig, string>> = {};
  let syncedCount = 0;

  for (let i = 0; i < settled.length; i++) {
    const item = settled[i];
    const target = activeTargets[i];
    const cleanId = extractGoogleResourceId(sheetIds[target.key] || '');

    if (item.status === 'fulfilled') {
      const { res } = item.value;
      syncedCount += 1;
      rawByKey[target.key] = res.rawTabs;
      titlesByKey[target.key] = res.title;
      const readTabs = Object.keys(res.rawTabs).length;
      const rowsCount = Object.values(res.rawTabs).reduce(
        (acc, rows) => acc + Math.max(0, rows.length - 1),
        0
      );
      report.push({
        key: target.key,
        label: target.label,
        spreadsheetId: cleanId,
        title: res.title,
        ok: true,
        tabsCount: readTabs,
        rowsCount,
      });
      details.push(`${target.label}: "${res.title}" (${readTabs} aba(s), ${rowsCount} linha(s))`);
    } else {
      const msg = item.reason instanceof Error ? item.reason.message : 'erro de acesso';
      report.push({
        key: target.key,
        label: target.label,
        spreadsheetId: cleanId,
        ok: false,
        error: msg,
      });
      details.push(`${target.label}: ${msg}`);
    }
  }

  return { syncedCount, details, report, rawByKey, titlesByKey };
}

async function ensureSheetTabExists(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<string[]> {
  const cleanId = extractGoogleResourceId(spreadsheetId);
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  if (meta.tabs.includes(tabName)) return meta.tabs;

  const addRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: tabName } } }],
      }),
    }
  );
  if (!addRes.ok) {
    const errText = await addRes.text().catch(() => '');
    throw new Error(`Não foi possível criar a aba "${tabName}" (${addRes.status}): ${errText}`);
  }
  return [...meta.tabs, tabName];
}

export async function writeSheetMatrix(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  matrix: string[][],
  createIfMissing = true
): Promise<void> {
  const cleanId = extractGoogleResourceId(spreadsheetId);
  if (!cleanId) throw new Error('ID da planilha destino não configurado.');

  if (createIfMissing) {
    await ensureSheetTabExists(accessToken, cleanId, tabName);
  }

  const clearRange = `'${tabName.replace(/'/g, "''")}'!A:Z`;
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}/values/${encodeURIComponent(clearRange)}:clear`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const putRange = `'${tabName.replace(/'/g, "''")}'!A1`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}/values/${encodeURIComponent(putRange)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: matrix }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erro ao gravar aba "${tabName}" (${res.status}): ${errText}`);
  }
}

export async function createConsolidatedOperationsSheet(
  accessToken: string,
  state: UnifiedOperationsState
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: `Planejamento SSN — Base Integrada (${state.semestreAtivo})`,
      },
      sheets: [
        { properties: { title: 'Aulas' } },
        { properties: { title: 'Semestres' } },
        { properties: { title: 'Salas' } },
        { properties: { title: 'ChecklistOperacional' } },
      ],
    }),
  });

  if (!createRes.ok) {
    const msg = await createRes.text();
    throw new Error(`Falha ao criar planilha no Google Drive (${createRes.status}): ${msg}`);
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
  };

  await pushPlanejamentoBaseToSheet(accessToken, created.spreadsheetId, state);
  return created;
}

export async function pushPlanejamentoBaseToSheet(
  accessToken: string,
  baseSpreadsheetId: string,
  state: UnifiedOperationsState
): Promise<{ spreadsheetId: string; created: boolean }> {
  let targetId = extractGoogleResourceId(baseSpreadsheetId);
  let created = false;
  if (!targetId) {
    const createdSheet = await createConsolidatedOperationsSheet(accessToken, state);
    return { spreadsheetId: createdSheet.spreadsheetId, created: true };
  }

  const matrices = serializePlanejamentoBaseTabs(state);
  await writeSheetMatrix(accessToken, targetId, 'Aulas', matrices.Aulas, true);
  await writeSheetMatrix(accessToken, targetId, 'Semestres', matrices.Semestres, true);
  await writeSheetMatrix(accessToken, targetId, 'Salas', matrices.Salas, true);
  await writeSheetMatrix(
    accessToken,
    targetId,
    'ChecklistOperacional',
    matrices.ChecklistOperacional,
    true
  );
  return { spreadsheetId: targetId, created };
}

export async function pushFilaOptativasToSheet(
  accessToken: string,
  filaSpreadsheetId: string,
  fila: FilaOptativaItem[]
): Promise<void> {
  const cleanId = extractGoogleResourceId(filaSpreadsheetId);
  if (!cleanId) throw new Error('Planilha da Fila de Optativas não configurada.');
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab =
    meta.tabs.find((t) => /fila/i.test(t)) || meta.tabs[0] || 'Fila de Interesse';

  // Preserva cabeçalho institucional caso haja linhas de título antes de "Docente"
  const existing = await readSheetRange(accessToken, cleanId, targetTab);
  const headerIdx = existing.findIndex((r) => /docente|professor/i.test(String(r?.[0] || '')));
  const prefixRows = headerIdx > 0 ? existing.slice(0, headerIdx) : [];
  const matrix = [...prefixRows, ...serializeFilaOptativasMatrix(fila)];
  await writeSheetMatrix(accessToken, cleanId, targetTab, matrix, true);
}

export async function pushPatrimonioToSheet(
  accessToken: string,
  patrimonioSpreadsheetId: string,
  bens: PatrimonioBem[],
  compras: PatrimonioCompra[]
): Promise<void> {
  const cleanId = extractGoogleResourceId(patrimonioSpreadsheetId);
  if (!cleanId) throw new Error('Planilha de Patrimônio & Compras não configurada.');
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab = meta.tabs[0] || 'Patrimônio';
  await writeSheetMatrix(
    accessToken,
    cleanId,
    targetTab,
    serializePatrimonioToMatrix(bens, compras),
    true
  );
}

export async function pushSeiToSheet(
  accessToken: string,
  seiSpreadsheetId: string,
  sei: SeiProcesso[]
): Promise<void> {
  const cleanId = extractGoogleResourceId(seiSpreadsheetId);
  if (!cleanId) throw new Error('Planilha SEI não configurada.');
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab =
    meta.tabs.find((t) => /p[aá]gina1|processo/i.test(t)) || meta.tabs[0] || 'Página1';
  await writeSheetMatrix(accessToken, cleanId, targetTab, serializeSeiToMatrix(sei), true);
}

export async function pushDtsToSheet(
  accessToken: string,
  dtsSpreadsheetId: string,
  dtsList: DtsPublicacaoRegistro[]
): Promise<void> {
  const cleanId = extractGoogleResourceId(dtsSpreadsheetId);
  if (!cleanId) throw new Error('Planilha de DTSs & Comissões não configurada.');
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab = meta.tabs.find((t) => /dts/i.test(t)) || meta.tabs[0] || 'DTS';
  await writeSheetMatrix(accessToken, cleanId, targetTab, serializeDtsToMatrix(dtsList), true);
}

export async function pushMapaValidacoesToSheet(
  accessToken: string,
  mapaSpreadsheetId: string,
  entregas: MapaEntregaValidacao[],
  semestreAtivo: string
): Promise<void> {
  const cleanId = extractGoogleResourceId(mapaSpreadsheetId);
  if (!cleanId) throw new Error('Planilha do Mapa de Produção não configurada.');
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab =
    meta.tabs.find((t) => /valida[çc][õo]es|13_validacoes/i.test(t)) || 'Validações';

  const manuais = (entregas || []).filter((e) => e.origem === 'Validacao Manual');
  const matrix = [
    ['Semestre', 'SIAPE', 'Docente', 'DataValidação', 'Cargo', 'Cargo (Outro)', 'Cargo/Função'],
    ...manuais.map((v) => [
      v.semestre || semestreAtivo,
      '',
      v.docenteNome,
      v.dataRegistro || new Date().toISOString().slice(0, 10),
      v.cargo || 'Validado manualmente',
      v.cargoOutro || '',
      v.cargoFuncao || '',
    ]),
  ];
  await writeSheetMatrix(accessToken, cleanId, targetTab, matrix, true);
}

export async function writeChecklistsToSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  checklists: ChecklistItem[]
): Promise<void> {
  const cleanId = extractGoogleResourceId(spreadsheetId);
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab = meta.tabs.includes('ChecklistOperacional')
    ? 'ChecklistOperacional'
    : meta.tabs[0] || 'ChecklistOperacional';

  const rows = [
    ['ID', 'Manual', 'Título', 'Setor', 'Responsável', 'Prazo', 'Prioridade', 'Status', 'Concluído Em'],
    ...checklists.map((c) => [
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

  await writeSheetMatrix(accessToken, cleanId, targetTab, rows, true);
}

export async function appendFormSubmissionToSheet(
  accessToken: string,
  spreadsheetId: string,
  resposta: FormRespostaMapa
): Promise<void> {
  const cleanId = extractGoogleResourceId(spreadsheetId);
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab =
    meta.tabs.find((t) => /identifica|respostas/i.test(t)) || meta.tabs[0];
  if (!targetTab) throw new Error('Planilha destino sem aba válida.');

  const row = [
    resposta.enviadoEm,
    resposta.semestre,
    resposta.emailInstitucional || '',
    resposta.docenteNome,
    '',
    resposta.isSubstituto ? 'Substituto' : 'Efetivo',
    resposta.substitutoNome || '',
    '',
    '',
    resposta.cargoFuncao || 'Não exercendo cargo',
    resposta.cargoOutro || '',
    resposta.cargoFuncao || '',
    resposta.programacaoLicenca || '',
  ];

  const range = `'${targetTab.replace(/'/g, "''")}'!A1`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [row] }),
    }
  );

  if (!res.ok) {
    throw new Error(`Falha ao anexar resposta no Google Sheets (${res.status}).`);
  }
}

export interface RawGoogleDocBodyElement {
  endIndex?: number;
  paragraph?: {
    paragraphStyle?: { namedStyleType?: string };
    elements?: Array<{
      textRun?: { content?: string };
    }>;
  };
  table?: {
    tableRows?: Array<{
      tableCells?: Array<{
        content?: RawGoogleDocBodyElement[];
      }>;
    }>;
  };
}

export interface RawGoogleDocResponse {
  documentId?: string;
  title?: string;
  revisionId?: string;
  body?: {
    content?: RawGoogleDocBodyElement[];
  };
}

export function extractGoogleDocPlainText(doc: RawGoogleDocResponse): {
  contentText: string;
  headings: string[];
  wordCount: number;
  endIndex: number;
} {
  const lines: string[] = [];
  const headings: string[] = [];
  let maxEndIndex = 1;

  const walkElements = (elements: RawGoogleDocBodyElement[] = []) => {
    for (const el of elements) {
      if (typeof el.endIndex === 'number' && el.endIndex > maxEndIndex) {
        maxEndIndex = el.endIndex;
      }
      if (el.paragraph?.elements) {
        const text = el.paragraph.elements
          .map((pe) => pe.textRun?.content || '')
          .join('')
          .replace(/\r?\n$/, '');
        if (text.trim()) {
          lines.push(text);
          const styleType = el.paragraph.paragraphStyle?.namedStyleType || '';
          if (styleType.startsWith('HEADING_') || styleType === 'TITLE') {
            headings.push(text.trim());
          }
        } else {
          lines.push('');
        }
      }
      if (el.table?.tableRows) {
        for (const row of el.table.tableRows) {
          const rowCells = (row.tableCells || []).map((cell) => {
            const cellParts: string[] = [];
            for (const cel of cell.content || []) {
              if (cel.paragraph?.elements) {
                cellParts.push(
                  cel.paragraph.elements.map((pe) => pe.textRun?.content || '').join('').trim()
                );
              }
            }
            return cellParts.filter(Boolean).join(' ');
          });
          const rowText = rowCells.filter(Boolean).join(' | ');
          if (rowText) lines.push(rowText);
        }
      }
    }
  };

  walkElements(doc.body?.content || []);
  const contentText = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const wordCount = contentText ? contentText.split(/\s+/).filter(Boolean).length : 0;

  return {
    contentText,
    headings,
    wordCount,
    endIndex: maxEndIndex,
  };
}

export async function readGoogleDocument(
  accessToken: string,
  documentId: string
): Promise<GoogleDocPreview> {
  const cleanId = extractGoogleResourceId(documentId);
  if (!cleanId) {
    throw new Error('Informe o ID do documento Google Docs.');
  }
  const res = await fetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(cleanId)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao ler Google Docs (${res.status}): ${errText}`);
  }
  const doc = (await res.json()) as RawGoogleDocResponse;
  const parsed = extractGoogleDocPlainText(doc);
  return {
    documentId: doc.documentId || cleanId,
    title: doc.title || 'Documento Google Docs',
    revisionId: doc.revisionId,
    contentText: parsed.contentText,
    headings: parsed.headings,
    wordCount: parsed.wordCount,
    loadedAt: new Date().toISOString(),
    documentUrl: `https://docs.google.com/document/d/${encodeURIComponent(doc.documentId || cleanId)}/edit`,
  };
}

export async function createGoogleDocument(
  accessToken: string,
  title: string,
  bodyText: string
): Promise<{ documentId: string; title: string; documentUrl: string }> {
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Falha ao criar Google Docs (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as { documentId: string; title: string };
  if (bodyText.trim()) {
    const batchRes = await fetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(created.documentId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: bodyText,
              },
            },
          ],
        }),
      }
    );
    if (!batchRes.ok) {
      const batchErr = await batchRes.text();
      throw new Error(`Documento criado, mas falhou ao gravar texto (${batchRes.status}): ${batchErr}`);
    }
  }

  return {
    documentId: created.documentId,
    title: created.title || title,
    documentUrl: `https://docs.google.com/document/d/${encodeURIComponent(created.documentId)}/edit`,
  };
}

export async function appendToGoogleDocument(
  accessToken: string,
  documentId: string,
  textToAppend: string
): Promise<GoogleDocPreview> {
  const cleanId = extractGoogleResourceId(documentId);
  const res = await fetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(cleanId)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Não foi possível abrir o Google Docs para edição (${res.status}).`);
  }
  const doc = (await res.json()) as RawGoogleDocResponse;
  const parsed = extractGoogleDocPlainText(doc);
  const insertAt = Math.max(1, parsed.endIndex - 1);
  const payloadText = `\n\n${textToAppend.trim()}\n`;

  const batchRes = await fetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(cleanId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: insertAt },
              text: payloadText,
            },
          },
        ],
      }),
    }
  );
  if (!batchRes.ok) {
    const errText = await batchRes.text();
    throw new Error(`Erro ao atualizar Google Docs (${batchRes.status}): ${errText}`);
  }

  return readGoogleDocument(accessToken, cleanId);
}

export function buildManualGoogleDocText(
  semestreAtivo: string,
  manual: {
    codigo: string;
    titulo: string;
    versao: string;
    publicoAlvo: string;
    atualizadoEm: string;
    resumo: string;
    passos: string[];
    regrasSemestre2?: string;
    indicadorVivo?: string;
  },
  itensChecklist: ChecklistItem[]
): string {
  const lines: string[] = [
    `UNIVERSIDADE FEDERAL FLUMINENSE (UFF) — ESS / SSN`,
    `${manual.codigo} · ${manual.titulo} (${manual.versao})`,
    `Semestre de Referência: ${semestreAtivo} | Público: ${manual.publicoAlvo} | Atualizado: ${manual.atualizadoEm}`,
    manual.indicadorVivo ? `Indicador Vivo: ${manual.indicadorVivo}` : '',
    '',
    `RESUMO OPERACIONAL`,
    manual.resumo,
    '',
  ];

  if (manual.regrasSemestre2) {
    lines.push(`REGRA CONTEXTUAL DO SEMESTRE`);
    lines.push(manual.regrasSemestre2);
    lines.push('');
  }

  lines.push(`PROCEDIMENTOS OPERACIONAIS PADRONIZADOS`);
  manual.passos.forEach((p, idx) => {
    lines.push(`${idx + 1}. ${p}`);
  });

  if (itensChecklist.length > 0) {
    lines.push('');
    lines.push(`CHECKLIST DE EXECUÇÃO (${itensChecklist.filter((c) => c.concluido).length}/${itensChecklist.length} concluídos)`);
    for (const item of itensChecklist) {
      const mark = item.concluido ? '[X]' : '[ ]';
      lines.push(`${mark} ${item.titulo} — ${item.setor} (${item.responsavel}) · Prazo ${item.prazo}`);
    }
  }

  return lines.filter((l) => l !== undefined).join('\n');
}

export function buildPlenariaAtaGoogleDocText(
  semestreAtivo: string,
  ano: string,
  datas: string[],
  docentes: Array<{ nome: string; substituto: boolean; presencas: Record<string, string> }>
): string {
  const ultimaData = datas[datas.length - 1] || `${ano}`;
  const presentes = docentes.filter((d) => d.presencas[ultimaData] === 'PRESENTE');
  const justificados = docentes.filter((d) =>
    (d.presencas[ultimaData] || '').includes('JUSTIFICADA') ||
    (d.presencas[ultimaData] || '').includes('AFASTAMENTO') ||
    (d.presencas[ultimaData] || '').includes('LICENÇA')
  );
  const ausentes = docentes.filter((d) => d.presencas[ultimaData] === 'AUSENTE');

  return [
    `UNIVERSIDADE FEDERAL FLUMINENSE (UFF)`,
    `ESCOLA DE SERVIÇO SOCIAL — DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN)`,
    `MINUTA DE ATA & REGISTRO DE PRESENÇA EM PLENÁRIA DEPARTAMENTAL`,
    `Semestre: ${semestreAtivo} | Exercício: ${ano} | Sessão de referência: ${ultimaData}`,
    '',
    `1. QUÓRUM E REGISTRO DE PRESENÇA`,
    `Docentes Presentes (${presentes.length}): ${presentes.map((d) => d.nome).join(', ') || '—'}`,
    '',
    `Ausências Justificadas / Afastamentos / Licenças (${justificados.length}): ${justificados.map((d) => `${d.nome} (${d.presencas[ultimaData]})`).join(', ') || '—'}`,
    '',
    `Ausências Registradas (${ausentes.length}): ${ausentes.map((d) => d.nome).join(', ') || '—'}`,
    '',
    `2. PAUTA E DELIBERAÇÕES`,
    `- Homologação de planejamento acadêmico, ensalamento e processos SEI/SCDP em curso.`,
    `- Registro gerado automaticamente pela plataforma Departamento SSN Integrado.`,
  ].join('\n');
}
