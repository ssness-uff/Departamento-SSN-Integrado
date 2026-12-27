import {
  AfastamentoRegistro,
  ChecklistItem,
  DriveWorkspaceFile,
  DtsPublicacaoRegistro,
  EmentaRegistro,
  FilaOptativaItem,
  FormRespostaMapa,
  FuncionalRegistro,
  GoogleDocPreview,
  MapaEntregaValidacao,
  PatrimonioBem,
  PatrimonioCompra,
  PlenariaAno,
  ScdpRegistro,
  SeiProcesso,
  SheetIdsConfig,
  UnifiedOperationsState,
} from '../domain/types';
import {
  getMapaSheetTabNamesToFetch,
  parseMapaSpreadsheetTabs,
} from '../domain/mapaSheetsParser';
import {
  extractGoogleResourceId,
  parseAfastamentosSheetTabs,
  parseCadastroDocentesRows,
  parseDtsSheetTabs,
  parseEmentasSheetTabs,
  parseFilaOptativasMatrix,
  parseFuncionalSheetMatrix,
  parsePatrimonioSheetRows,
  parsePlanejamentoBaseTabs,
  parsePlenariasSheetTabs,
  parseScdpSheetTabs,
  parseSeiSheetMatrix,
  serializeAfastamentosToMatrix,
  serializeDtsToMatrix,
  serializeEmentasToMatrix,
  serializeFilaOptativasMatrix,
  serializeFuncionalToMatrix,
  serializePatrimonioToMatrix,
  serializePlanejamentoBaseTabs,
  serializePlenariasToTabs,
  serializeScdpToMatrix,
  serializeSeiToMatrix,
} from '../domain/workspaceSheetsParsers';
import {
  buildMasterSpreadsheetFormattingRequests,
  MASTER_SCHEMA_DICTIONARY,
  MASTER_SHEET_TABS,
  MasterSheetTabName,
  parseMasterDatabaseTabs,
  sanitizeCellForSheetsUserEntered,
  serializeMasterDatabaseTabs,
} from '../domain/masterSpreadsheet';
import { ensureUniqueDocentes, unifyCadastrosFromWorkspace } from '../domain/unification';
import { chaveNormalizada } from '../domain/normalization';
import { syncEmentasFromGrade } from '../domain/integration';

async function parseGoogleApiError(res: Response, actionLabel: string): Promise<Error> {
  const errText = await res.text().catch(() => '');
  let detail = errText;
  try {
    const parsed = JSON.parse(errText) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      detail = parsed.error.message;
    }
  } catch {
    // keep raw text
  }
  if (res.status === 401) {
    return new Error(
      `Sessão Google OAuth expirada (401) ao ${actionLabel}. Clique em "Conectar Google" novamente para renovar a autorização.`
    );
  }
  if (res.status === 403) {
    return new Error(
      `Permissão negada no Google Drive/Sheets (403) ao ${actionLabel}: ${detail || 'verifique acesso de edição/escopo OAuth da conta @id.uff.br.'}`
    );
  }
  return new Error(
    `Erro ao ${actionLabel} (${res.status})${detail ? `: ${detail.slice(0, 240)}` : '.'}`
  );
}

export function columnIndexToLetter(colCount: number): string {
  let n = Math.max(1, Math.floor(colCount));
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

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
    throw await parseGoogleApiError(res, 'ler metadados da planilha');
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
  // Usa o nome da aba sem !A:Z para evitar erro de limite de grade (<26 cols) ou corte em abas >26 cols
  const range = `'${tabName.replace(/'/g, "''")}'`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}/values/${encodeURIComponent(range)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw await parseGoogleApiError(res, `ler aba "${tabName}"`);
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

interface SheetTabGridMeta {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

async function fetchSpreadsheetGridMeta(
  accessToken: string,
  cleanId: string
): Promise<{
  title: string;
  locale: string;
  tabs: SheetTabGridMeta[];
  protectedSheetIds: Set<number>;
}> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}?fields=properties(title,locale),sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),protectedRanges(range(sheetId)))`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) {
    throw await parseGoogleApiError(res, 'abrir estrutura da planilha');
  }
  const json = (await res.json()) as {
    properties?: { title?: string; locale?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
      protectedRanges?: Array<{ range?: { sheetId?: number } }>;
    }>;
  };
  const protectedSheetIds = new Set<number>();
  const tabs: SheetTabGridMeta[] = [];
  for (const s of json.sheets || []) {
    const props = s.properties;
    if (props?.title && props.sheetId !== undefined) {
      tabs.push({
        sheetId: props.sheetId,
        title: props.title,
        rowCount: props.gridProperties?.rowCount || 1000,
        columnCount: props.gridProperties?.columnCount || 26,
      });
    }
    for (const pr of s.protectedRanges || []) {
      if (pr.range?.sheetId !== undefined) {
        protectedSheetIds.add(pr.range.sheetId);
      }
    }
  }
  return {
    title: json.properties?.title || 'Planilha Google Sheets',
    locale: json.properties?.locale || 'pt_BR',
    tabs,
    protectedSheetIds,
  };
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

  const neededRows = Math.max(100, matrix.length + 20);
  const neededCols = Math.max(
    1,
    matrix.reduce((max, row) => Math.max(max, row.length), 1)
  );

  const meta = await fetchSpreadsheetGridMeta(accessToken, cleanId);
  const existing = meta.tabs.find((t) => t.title === tabName);
  const structRequests: Array<Record<string, unknown>> = [];

  if (!existing) {
    if (!createIfMissing) {
      throw new Error(`Aba "${tabName}" não encontrada na planilha ${cleanId}.`);
    }
    structRequests.push({
      addSheet: {
        properties: {
          title: tabName,
          gridProperties: {
            rowCount: Math.max(1000, neededRows),
            columnCount: Math.max(26, neededCols),
          },
        },
      },
    });
  } else if (existing.rowCount < neededRows || existing.columnCount < neededCols) {
    structRequests.push({
      updateSheetProperties: {
        properties: {
          sheetId: existing.sheetId,
          gridProperties: {
            rowCount: Math.max(existing.rowCount, neededRows),
            columnCount: Math.max(existing.columnCount, neededCols),
          },
        },
        fields: 'gridProperties(rowCount,columnCount)',
      },
    });
  }

  if (structRequests.length > 0) {
    const structRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: structRequests }),
      }
    );
    if (!structRes.ok) {
      throw await parseGoogleApiError(structRes, `preparar aba "${tabName}"`);
    }
  }

  const clearRange = `'${tabName.replace(/'/g, "''")}'`;
  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}/values/${encodeURIComponent(clearRange)}:clear`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!clearRes.ok) {
    throw await parseGoogleApiError(clearRes, `limpar aba "${tabName}"`);
  }

  const sanitizedMatrix = matrix.map((row) =>
    row.map((cell) => sanitizeCellForSheetsUserEntered(cell, false, meta.locale))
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
      body: JSON.stringify({ values: sanitizedMatrix }),
    }
  );

  if (!res.ok) {
    throw await parseGoogleApiError(res, `gravar aba "${tabName}"`);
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

export async function pushScdpToSheet(
  accessToken: string,
  scdpSpreadsheetId: string,
  scdp: ScdpRegistro[]
): Promise<void> {
  const cleanId = extractGoogleResourceId(scdpSpreadsheetId);
  if (!cleanId) throw new Error('Planilha de Controle SCDP não configurada.');
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab =
    meta.tabs.find((t) => /atg1|processo|afastamento|scdp/i.test(t)) || meta.tabs[0] || 'ATG1';
  await writeSheetMatrix(accessToken, cleanId, targetTab, serializeScdpToMatrix(scdp), true);
}

export async function pushAfastamentosToSheet(
  accessToken: string,
  afastSpreadsheetId: string,
  afastamentos: AfastamentoRegistro[],
  aliasMap?: Record<string, string>,
  docentes?: Array<{ nome: string }>
): Promise<void> {
  const cleanId = extractGoogleResourceId(afastSpreadsheetId);
  if (!cleanId) throw new Error('Planilha de Afastamentos & Licenças não configurada.');
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab =
    meta.tabs.find((t) => /afastamento|licen[cç]a/i.test(t) && !/mestresync/i.test(t)) ||
    meta.tabs.find((t) => !/mestresync/i.test(t)) ||
    meta.tabs[0] ||
    'Afastamentos';
  await writeSheetMatrix(
    accessToken,
    cleanId,
    targetTab,
    serializeAfastamentosToMatrix(afastamentos, aliasMap, docentes),
    true
  );
}

export async function pushPlenariasToSheet(
  accessToken: string,
  plenariasSpreadsheetId: string,
  plenarias: Record<string, PlenariaAno>
): Promise<{ tabsWritten: number }> {
  const cleanId = extractGoogleResourceId(plenariasSpreadsheetId);
  if (!cleanId) throw new Error('Planilha de Presença em Plenárias não configurada.');
  const matrices = serializePlenariasToTabs(plenarias);
  const anos = Object.keys(matrices).sort((a, b) => Number(a) - Number(b));
  if (anos.length === 0) throw new Error('Nenhum exercício de Plenária disponível para envio.');
  for (const ano of anos) {
    await writeSheetMatrix(accessToken, cleanId, ano, matrices[ano], true);
  }
  return { tabsWritten: anos.length };
}

export async function pushEmentasToSheet(
  accessToken: string,
  ementasSpreadsheetId: string,
  ementas: EmentaRegistro[]
): Promise<void> {
  const cleanId = extractGoogleResourceId(ementasSpreadsheetId);
  if (!cleanId) throw new Error('Planilha de Controle de Ementas não configurada.');
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab =
    meta.tabs.find((t) => /ementa/i.test(t)) || meta.tabs[0] || 'Ementas';
  await writeSheetMatrix(accessToken, cleanId, targetTab, serializeEmentasToMatrix(ementas), true);
}

export async function pushFuncionalToSheet(
  accessToken: string,
  funcionalSpreadsheetId: string,
  funcional: FuncionalRegistro[]
): Promise<void> {
  const cleanId = extractGoogleResourceId(funcionalSpreadsheetId);
  if (!cleanId) throw new Error('Planilha de Acompanhamento Funcional não configurada.');
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const targetTab =
    meta.tabs.find((t) => /funcional|progress/i.test(t)) || meta.tabs[0] || 'Funcional';
  await writeSheetMatrix(
    accessToken,
    cleanId,
    targetTab,
    serializeFuncionalToMatrix(funcional),
    true
  );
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

// ---------------------------------------------------------------------------
// Planilha Google Mestre Única (38 Abas Relacionais · Criação, Push & Pull)
// ---------------------------------------------------------------------------

function buildUserEnteredMasterMatrix(
  tabName: MasterSheetTabName,
  matrix: string[][],
  locale = 'pt_BR'
): (string | number | boolean)[][] {
  return matrix.map((row, rowIdx) =>
    row.map((cell, colIdx) => {
      if (rowIdx === 0) return sanitizeCellForSheetsUserEntered(cell, false, locale);
      const isIntentionalFormula =
        (tabName === '00_DASHBOARD_MESTRE' && colIdx === 3) ||
        (tabName === '15_PLAN_Projecoes' && (colIdx === 7 || colIdx === 8)) ||
        (tabName === '34_CONC_Candidatos_Barema' && colIdx === 13);
      return sanitizeCellForSheetsUserEntered(cell, isIntentionalFormula, locale);
    })
  );
}

export interface MasterPushPreResolvedMeta {
  locale: string;
  sheetIdByTitle: Record<string, number>;
  sheetGridByTitle: Record<string, { rowCount: number; columnCount: number }>;
  existingProtectedSheetIds: Set<number>;
}

export async function createMasterDatabaseSpreadsheet(
  accessToken: string,
  state: UnifiedOperationsState,
  onCreated?: (spreadsheetId: string) => void
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string; tabsCount: number }> {
  const title = `Departamento SSN Integrado — Planilha Mestre Única (${state.semestreAtivo})`;
  const previewMatrices = serializeMasterDatabaseTabs(state);

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title,
        locale: 'pt_BR',
      },
      sheets: MASTER_SCHEMA_DICTIONARY.map((spec, index) => {
        const rows = previewMatrices[spec.tabName] || [spec.colunas];
        const colCount = Math.max(26, spec.colunas.length, rows[0]?.length || 1);
        const rowCount = Math.max(1000, rows.length + 100);
        return {
          properties: {
            title: spec.tabName,
            index,
            gridProperties: {
              frozenRowCount: 1,
              rowCount,
              columnCount: colCount,
            },
          },
        };
      }),
    }),
  });

  if (!createRes.ok) {
    throw await parseGoogleApiError(createRes, 'criar Planilha Mestre no Google Drive');
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string; locale?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  };

  onCreated?.(created.spreadsheetId);

  const sheetIdByTitle: Record<string, number> = {};
  const sheetGridByTitle: Record<string, { rowCount: number; columnCount: number }> = {};
  for (const s of created.sheets || []) {
    const props = s.properties;
    if (props?.title && props.sheetId !== undefined) {
      sheetIdByTitle[props.title] = props.sheetId;
      sheetGridByTitle[props.title] = {
        rowCount: props.gridProperties?.rowCount || 1000,
        columnCount: props.gridProperties?.columnCount || 26,
      };
    }
  }

  const stateWithMasterId: UnifiedOperationsState = {
    ...state,
    sheetIds: {
      ...state.sheetIds,
      masterId: created.spreadsheetId,
    },
  };

  await pushMasterDatabaseToSheet(accessToken, created.spreadsheetId, stateWithMasterId, {
    locale: created.properties?.locale || 'pt_BR',
    sheetIdByTitle,
    sheetGridByTitle,
    existingProtectedSheetIds: new Set<number>(),
  });

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(created.spreadsheetId)}/edit`,
    title: created.properties?.title || title,
    tabsCount: MASTER_SHEET_TABS.length,
  };
}

export async function pushMasterDatabaseToSheet(
  accessToken: string,
  masterSpreadsheetId: string,
  state: UnifiedOperationsState,
  preResolvedMeta?: MasterPushPreResolvedMeta
): Promise<{ spreadsheetId: string; tabsWritten: number }> {
  const cleanId = extractGoogleResourceId(masterSpreadsheetId);
  if (!cleanId) {
    throw new Error('Informe o ID da Planilha Google Mestre ou crie uma nova no Google Drive.');
  }

  const stateAligned: UnifiedOperationsState = {
    ...state,
    sheetIds: {
      ...state.sheetIds,
      masterId: cleanId,
    },
  };
  const matrices = serializeMasterDatabaseTabs(stateAligned);

  let locale = preResolvedMeta?.locale || 'pt_BR';
  const sheetIdByTitle: Record<string, number> = preResolvedMeta
    ? { ...preResolvedMeta.sheetIdByTitle }
    : {};
  const sheetGridByTitle: Record<string, { rowCount: number; columnCount: number }> = preResolvedMeta
    ? { ...preResolvedMeta.sheetGridByTitle }
    : {};
  let existingProtectedSheetIds = preResolvedMeta?.existingProtectedSheetIds || new Set<number>();

  if (!preResolvedMeta) {
    const meta = await fetchSpreadsheetGridMeta(accessToken, cleanId);
    locale = meta.locale || 'pt_BR';
    existingProtectedSheetIds = meta.protectedSheetIds;
    for (const tab of meta.tabs) {
      sheetIdByTitle[tab.title] = tab.sheetId;
      sheetGridByTitle[tab.title] = {
        rowCount: tab.rowCount,
        columnCount: tab.columnCount,
      };
    }
  }

  // 1. Garante existência e dimensões mínimas (ex.: 42 cols em 20_MAPA_Respostas_Form) ANTES de limpar/gravar
  const structRequests: Array<Record<string, unknown>> = [];
  const resizeTargets: Array<{ tabName: MasterSheetTabName; rowCount: number; columnCount: number }> = [];

  for (const spec of MASTER_SCHEMA_DICTIONARY) {
    const rows = matrices[spec.tabName] || [spec.colunas];
    const neededCols = Math.max(26, spec.colunas.length, rows[0]?.length || 1);
    const neededRows = Math.max(100, rows.length + 50);
    const currentId = sheetIdByTitle[spec.tabName];

    if (currentId === undefined) {
      structRequests.push({
        addSheet: {
          properties: {
            title: spec.tabName,
            gridProperties: {
              frozenRowCount: 1,
              rowCount: Math.max(1000, neededRows),
              columnCount: neededCols,
            },
          },
        },
      });
      sheetGridByTitle[spec.tabName] = {
        rowCount: Math.max(1000, neededRows),
        columnCount: neededCols,
      };
    } else {
      const currGrid = sheetGridByTitle[spec.tabName] || { rowCount: 1000, columnCount: 26 };
      if (currGrid.rowCount < neededRows || currGrid.columnCount < neededCols) {
        const nextRows = Math.max(currGrid.rowCount, neededRows);
        const nextCols = Math.max(currGrid.columnCount, neededCols);
        structRequests.push({
          updateSheetProperties: {
            properties: {
              sheetId: currentId,
              gridProperties: {
                frozenRowCount: 1,
                rowCount: nextRows,
                columnCount: nextCols,
              },
            },
            fields: 'gridProperties(frozenRowCount,rowCount,columnCount)',
          },
        });
        resizeTargets.push({ tabName: spec.tabName, rowCount: nextRows, columnCount: nextCols });
      }
    }
  }

  if (structRequests.length > 0) {
    const structRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: structRequests }),
      }
    );
    if (!structRes.ok) {
      throw await parseGoogleApiError(structRes, 'ajustar abas e colunas da Planilha Mestre');
    }
    const structJson = (await structRes.json().catch(() => ({}))) as {
      replies?: Array<{ addSheet?: { properties?: { sheetId?: number; title?: string } } }>;
    };
    for (const rep of structJson.replies || []) {
      const props = rep.addSheet?.properties;
      if (props?.title && props.sheetId !== undefined) {
        sheetIdByTitle[props.title] = props.sheetId;
      }
    }
    for (const rt of resizeTargets) {
      sheetGridByTitle[rt.tabName] = { rowCount: rt.rowCount, columnCount: rt.columnCount };
    }
  }

  // 2. Limpar conteúdo das 38 abas usando o nome exato da aba (sem !A:AZ para nunca violar limite de 26 cols)
  const rangesToClear = MASTER_SHEET_TABS.map((t) => `'${t.replace(/'/g, "''")}'`);
  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ranges: rangesToClear }),
    }
  );
  if (!clearRes.ok) {
    throw await parseGoogleApiError(clearRes, 'limpar abas da Planilha Mestre');
  }

  // 3. Gravar as 38 matrizes em lotes seguros (10 abas/chamada) com fórmulas adaptadas ao locale da planilha
  const writeChunkSize = 10;
  for (let i = 0; i < MASTER_SHEET_TABS.length; i += writeChunkSize) {
    const chunk = MASTER_SHEET_TABS.slice(i, i + writeChunkSize);
    const valueData = chunk.map((tabName) => ({
      range: `'${tabName.replace(/'/g, "''")}'!A1`,
      values: buildUserEnteredMasterMatrix(tabName, matrices[tabName], locale),
    }));

    const writeRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: valueData,
        }),
      }
    );
    if (!writeRes.ok) {
      throw await parseGoogleApiError(
        writeRes,
        `gravar dados na Planilha Mestre (lote ${Math.floor(i / writeChunkSize) + 1})`
      );
    }
  }

  // 4. Aplicar formatação institucional, dropdowns de enum e proteções não duplicadas
  const formatRequests = buildMasterSpreadsheetFormattingRequests(sheetIdByTitle, matrices, {
    existingProtectedSheetIds,
    sheetGridByTitle,
  });
  if (formatRequests.length > 0) {
    const fmtRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: formatRequests }),
      }
    );
    if (!fmtRes.ok && (fmtRes.status === 401 || fmtRes.status === 403)) {
      throw await parseGoogleApiError(fmtRes, 'aplicar formatação da Planilha Mestre');
    }
  }

  return { spreadsheetId: cleanId, tabsWritten: MASTER_SHEET_TABS.length };
}

export async function pullMasterDatabaseFromSheet(
  accessToken: string,
  masterSpreadsheetId: string,
  currentState: UnifiedOperationsState
): Promise<{
  nextState: UnifiedOperationsState;
  title: string;
  tabsReadCount: number;
}> {
  const cleanId = extractGoogleResourceId(masterSpreadsheetId);
  if (!cleanId) {
    throw new Error('Informe o ID da Planilha Google Mestre antes de restaurar.');
  }
  const meta = await fetchSpreadsheetTabs(accessToken, cleanId);
  const existingMasterTabs = MASTER_SHEET_TABS.filter((tab) => meta.tabs.includes(tab));
  if (existingMasterTabs.length === 0) {
    throw new Error(
      `A planilha "${meta.title}" não possui abas no padrão da Planilha Mestre (00_DASHBOARD_MESTRE .. 37_PAT_Lista_Compras).`
    );
  }

  const rawTabs: Record<string, string[][]> = {};
  const chunkSize = 10;
  for (let i = 0; i < existingMasterTabs.length; i += chunkSize) {
    const chunk = existingMasterTabs.slice(i, i + chunkSize);
    // Usa o nome da aba sem !A:AZ para ler qualquer largura de colunas (26, 42 ou mais) sem erro de grid
    const params = chunk
      .map((t) => `ranges=${encodeURIComponent(`'${t.replace(/'/g, "''")}'`)}`)
      .join('&');
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        cleanId
      )}/values:batchGet?${params}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!res.ok) {
      throw await parseGoogleApiError(res, 'ler abas da Planilha Mestre');
    }
    const json = (await res.json()) as {
      valueRanges?: Array<{ range?: string; values?: string[][] }>;
    };
    chunk.forEach((tabName, idx) => {
      rawTabs[tabName] = json.valueRanges?.[idx]?.values || [];
    });
  }

  const parsedState = parseMasterDatabaseTabs(rawTabs, {
    ...currentState,
    sheetIds: {
      ...currentState.sheetIds,
      masterId: cleanId,
    },
  });
  const nextState: UnifiedOperationsState = {
    ...parsedState,
    docentes: ensureUniqueDocentes(
      parsedState.docentes,
      parsedState.docenteAliasMap,
      parsedState.docentesExcluidos
    ),
  };

  return {
    nextState,
    title: meta.title,
    tabsReadCount: existingMasterTabs.length,
  };
}

// ---------------------------------------------------------------------------
// Integração Unificada: Planilhas do Projeto <-> Plataforma <-> Planilha Mestre
// ---------------------------------------------------------------------------

export function mergeLinkedSpreadsheetsIntoState(
  currentState: UnifiedOperationsState,
  rawByKey: FullWorkspacePullResult['rawByKey'],
  actorEmail?: string | null
): {
  nextState: UnifiedOperationsState;
  importedSummaries: string[];
} {
  let next: UnifiedOperationsState = { ...currentState };
  const importedSummaries: string[] = [];

  // 1. Mapa de Produção
  const mapaRaw = rawByKey.mapaId;
  let skippedTestRowsTotal = 0;
  if (mapaRaw && Object.keys(mapaRaw).length > 0) {
    const parsedMapa = parseMapaSpreadsheetTabs(mapaRaw, next);
    if (parsedMapa.abasLidas.length > 0) {
      next = { ...next, ...parsedMapa.patch };
      skippedTestRowsTotal += parsedMapa.skippedTestRows;
      importedSummaries.push(
        `Mapa (${parsedMapa.counts.respostas} resp., ${parsedMapa.semestreRecomendado || next.semestreAtivo}${
          parsedMapa.skippedTestRows > 0 ? `, ${parsedMapa.skippedTestRows} teste(s) ignorado(s)` : ''
        })`
      );
    }
  }

  // 2. Cadastro de Docentes Planejamento (Zero-PII)
  const cadRaw = rawByKey.cadId;
  if (cadRaw) {
    const firstRows = Object.values(cadRaw)[0] || [];
    const docsCad = parseCadastroDocentesRows(firstRows, next.docenteAliasMap);
    if (docsCad.length > 0) {
      const unified = unifyCadastrosFromWorkspace(next, {
        origem: 'Google Sheets',
        docentes: docsCad,
      });
      next = unified.nextState;
      importedSummaries.push(`Cadastro (${docsCad.length} doc.)`);
    }
  }

  // 2b. Cadastro Auxiliar GEDOC (Zero-PII)
  const gedocRaw = rawByKey.gedocDocentesId;
  if (gedocRaw) {
    const firstRows = Object.values(gedocRaw)[0] || [];
    const docsGedoc = parseCadastroDocentesRows(firstRows, next.docenteAliasMap);
    if (docsGedoc.length > 0) {
      const unified = unifyCadastrosFromWorkspace(next, {
        origem: 'Google Sheets',
        docentes: docsGedoc,
      });
      next = unified.nextState;
      importedSummaries.push(`GEDOC Docentes (${docsGedoc.length} doc.)`);
    }
  }

  // 3. Base Integrada do Planejamento
  const baseRaw = rawByKey.baseId;
  if (baseRaw && Object.keys(baseRaw).length > 0) {
    const parsedBase = parsePlanejamentoBaseTabs(baseRaw, next);
    next = {
      ...next,
      semestreStatus: parsedBase.semestreStatus,
      salas: parsedBase.salas,
      ...(parsedBase.hasAulasTab && parsedBase.alocacoesGrade.length > 0
        ? { alocacoesGrade: parsedBase.alocacoesGrade }
        : {}),
    };
    if (parsedBase.alocacoesGrade.length > 0) {
      importedSummaries.push(`Grade Base (${parsedBase.alocacoesGrade.length} aulas)`);
    }
  }

  // 4. Fila de Optativas
  const filaRaw = rawByKey.filaId;
  if (filaRaw) {
    const firstRows = Object.values(filaRaw)[0] || [];
    const parsedFila = parseFilaOptativasMatrix(firstRows, next);
    if (parsedFila.length > 0) {
      next = { ...next, filaOptativas: parsedFila };
      importedSummaries.push(`Fila Optativas (${parsedFila.length})`);
    }
  }

  // 5. Afastamentos
  const afastRaw = rawByKey.afastId;
  if (afastRaw && Object.keys(afastRaw).length > 0) {
    const parsedAfast = parseAfastamentosSheetTabs(afastRaw, next.docenteAliasMap, next.docentes);
    if (parsedAfast.length > 0) {
      next = { ...next, afastamentos: parsedAfast };
      importedSummaries.push(`Afastamentos (${parsedAfast.length})`);
    }
  }

  // 6. Patrimônio & Compras
  const patRaw = rawByKey.patrimonioId;
  if (patRaw) {
    const firstRows = Object.values(patRaw)[0] || [];
    const parsedPat = parsePatrimonioSheetRows(firstRows);
    if (parsedPat.bens.length > 0 || parsedPat.compras.length > 0) {
      next = {
        ...next,
        ...(parsedPat.bens.length > 0 ? { patrimonioBens: parsedPat.bens } : {}),
        ...(parsedPat.compras.length > 0 ? { patrimonioCompras: parsedPat.compras } : {}),
      };
      importedSummaries.push(
        `Patrimônio (${parsedPat.bens.length} bens, ${parsedPat.compras.length} compras)`
      );
    }
  }

  // 7. SEI & SCDP
  const seiRaw = rawByKey.seiId;
  if (seiRaw) {
    const firstRows = Object.values(seiRaw)[0] || [];
    const parsedSei = parseSeiSheetMatrix(firstRows);
    if (parsedSei.length > 0) {
      next = { ...next, sei: parsedSei };
      importedSummaries.push(`SEI (${parsedSei.length})`);
    }
  }
  const scdpRaw = rawByKey.scdpId;
  if (scdpRaw && Object.keys(scdpRaw).length > 0) {
    const parsedScdp = parseScdpSheetTabs(scdpRaw, next.docenteAliasMap);
    if (parsedScdp.length > 0) {
      next = { ...next, scdp: parsedScdp };
      importedSummaries.push(`SCDP (${parsedScdp.length})`);
    }
  }

  // 8. DTS
  const dtsRaw = rawByKey.dtsId;
  if (dtsRaw && Object.keys(dtsRaw).length > 0) {
    const parsedDts = parseDtsSheetTabs(dtsRaw);
    if (parsedDts.length > 0) {
      next = { ...next, dtsPublicacoes: parsedDts };
      importedSummaries.push(`DTS (${parsedDts.length})`);
    }
  }

  // 9. Plenárias (preserva metadados locais de desligamento/inativação)
  const plenRaw = rawByKey.plenariasId;
  if (plenRaw && Object.keys(plenRaw).length > 0) {
    const parsedPlen = parsePlenariasSheetTabs(plenRaw, next.docenteAliasMap);
    if (Object.keys(parsedPlen).length > 0) {
      const mergedPlen = { ...next.plenarias };
      for (const [yrKey, incomingPlen] of Object.entries(parsedPlen)) {
        const prevYear = next.plenarias[yrKey];
        if (!prevYear) {
          mergedPlen[yrKey] = incomingPlen;
        } else {
          const prevByDoc = new Map(
            prevYear.docentes.map((pd) => [chaveNormalizada(pd.nome), pd])
          );
          mergedPlen[yrKey] = {
            ...incomingPlen,
            docentes: incomingPlen.docentes.map((pd) => {
              const prevDoc = prevByDoc.get(chaveNormalizada(pd.nome));
              return prevDoc
                ? {
                    ...pd,
                    inativoEm: prevDoc.inativoEm,
                    inativoDesdeData: prevDoc.inativoDesdeData,
                    motivoInativacao: prevDoc.motivoInativacao,
                    presencas: { ...pd.presencas, ...prevDoc.presencas },
                  }
                : pd;
            }),
          };
        }
      }
      next = { ...next, plenarias: mergedPlen };
      importedSummaries.push(`Plenárias (${Object.keys(parsedPlen).length} anos)`);
    }
  }

  // 10. Ementas & Funcional
  const emRaw = rawByKey.ementasId;
  if (emRaw && Object.keys(emRaw).length > 0) {
    const parsedEm = parseEmentasSheetTabs(emRaw, next.ementas, next.docenteAliasMap);
    if (parsedEm.length > 0) {
      next = { ...next, ementas: parsedEm };
      importedSummaries.push(`Ementas (${parsedEm.length})`);
    }
  }
  const syncedEm = syncEmentasFromGrade(
    next.ementas,
    next.alocacoesGrade,
    next.semestreAtivo,
    next.docenteAliasMap
  );
  if (syncedEm.adicionadas > 0) {
    next = { ...next, ementas: syncedEm.nextEmentas };
  }

  const funcRaw = rawByKey.funcionalId;
  if (funcRaw) {
    const firstRows = Object.values(funcRaw)[0] || [];
    const parsedFunc = parseFuncionalSheetMatrix(firstRows, next.docenteAliasMap);
    if (parsedFunc.length > 0) {
      next = { ...next, funcional: parsedFunc };
      importedSummaries.push(`Funcional (${parsedFunc.length})`);
    }
  }

  next = {
    ...next,
    docentes: ensureUniqueDocentes(next.docentes, next.docenteAliasMap, next.docentesExcluidos),
    atividadesRecentes: [
      {
        id: `ACT-SYNC-${Date.now()}`,
        timestamp: new Date().toISOString(),
        regra: 'Sincronização Real · Google Sheets',
        detalhe:
          importedSummaries.length > 0
            ? `Hidratados: ${importedSummaries.join(' · ')}${
                skippedTestRowsTotal > 0 ? ` · Testes ignorados: ${skippedTestRowsTotal}` : ''
              }`
            : 'Planilhas vinculadas lidas sem novos registros tabulares.',
        ator: actorEmail || 'ssn.ess@id.uff.br',
        modulo: 'workspace',
      },
      ...next.atividadesRecentes.slice(0, 19),
    ],
  };

  return { nextState: next, importedSummaries };
}

export async function integrateAllProjectSheetsWithMaster(
  accessToken: string,
  currentState: UnifiedOperationsState,
  actorEmail?: string | null,
  onMasterCreated?: (spreadsheetId: string) => void
): Promise<{
  nextState: UnifiedOperationsState;
  syncResult: FullWorkspacePullResult;
  importedSummaries: string[];
  masterSpreadsheetId: string;
  masterCreated: boolean;
  tabsWritten: number;
}> {
  const syncResult = await syncLinkedSpreadsheets(accessToken, currentState.sheetIds);
  const { nextState: consolidatedState, importedSummaries } = mergeLinkedSpreadsheetsIntoState(
    currentState,
    syncResult.rawByKey,
    actorEmail
  );

  const existingMasterId = extractGoogleResourceId(consolidatedState.sheetIds.masterId || '');
  let masterSpreadsheetId = existingMasterId;
  let masterCreated = false;
  let tabsWritten: number = MASTER_SHEET_TABS.length;

  if (existingMasterId) {
    const pushed = await pushMasterDatabaseToSheet(
      accessToken,
      existingMasterId,
      consolidatedState
    );
    masterSpreadsheetId = pushed.spreadsheetId;
    tabsWritten = pushed.tabsWritten;
  } else {
    const created = await createMasterDatabaseSpreadsheet(
      accessToken,
      consolidatedState,
      onMasterCreated
    );
    masterSpreadsheetId = created.spreadsheetId;
    tabsWritten = created.tabsCount;
    masterCreated = true;
  }

  const finalState: UnifiedOperationsState = {
    ...consolidatedState,
    sheetIds: {
      ...consolidatedState.sheetIds,
      masterId: masterSpreadsheetId,
    },
    atividadesRecentes: [
      {
        id: `ACT-INT-MASTER-${Date.now()}`,
        timestamp: new Date().toISOString(),
        regra: 'Integração Completa · Planilhas ↔ Planilha Mestre',
        detalhe: `${syncResult.syncedCount}/${syncResult.report.length} planilhas consolidadas e ${tabsWritten} abas atualizadas na Planilha Mestre (${masterSpreadsheetId}).`,
        ator: actorEmail || 'ssn.ess@id.uff.br',
        modulo: 'workspace',
      },
      ...consolidatedState.atividadesRecentes.slice(0, 19),
    ],
  };

  return {
    nextState: finalState,
    syncResult,
    importedSummaries,
    masterSpreadsheetId,
    masterCreated,
    tabsWritten,
  };
}

export interface MasterDistributionItemResult {
  key: keyof SheetIdsConfig;
  label: string;
  spreadsheetId: string;
  ok: boolean;
  detail: string;
}

export async function distributeMasterToLinkedSheets(
  accessToken: string,
  state: UnifiedOperationsState
): Promise<{
  results: MasterDistributionItemResult[];
  createdBaseId?: string;
}> {
  const results: MasterDistributionItemResult[] = [];
  let createdBaseId: string | undefined;

  const baseId = extractGoogleResourceId(state.sheetIds.baseId || '');
  try {
    const baseRes = await pushPlanejamentoBaseToSheet(accessToken, baseId, state);
    if (baseRes.created) createdBaseId = baseRes.spreadsheetId;
    results.push({
      key: 'baseId',
      label: 'Planejamento Base (Aulas, Semestres, Salas, Checklist)',
      spreadsheetId: baseRes.spreadsheetId,
      ok: true,
      detail: `${state.alocacoesGrade.length} aulas gravadas`,
    });
  } catch (err) {
    results.push({
      key: 'baseId',
      label: 'Planejamento Base',
      spreadsheetId: baseId,
      ok: false,
      detail: err instanceof Error ? err.message : 'Falha ao gravar Base',
    });
  }

  const filaId = extractGoogleResourceId(state.sheetIds.filaId || '');
  if (filaId) {
    try {
      await pushFilaOptativasToSheet(accessToken, filaId, state.filaOptativas);
      results.push({
        key: 'filaId',
        label: 'Fila de Optativas',
        spreadsheetId: filaId,
        ok: true,
        detail: `${state.filaOptativas.length} docentes gravados`,
      });
    } catch (err) {
      results.push({
        key: 'filaId',
        label: 'Fila de Optativas',
        spreadsheetId: filaId,
        ok: false,
        detail: err instanceof Error ? err.message : 'Falha ao gravar Fila',
      });
    }
  }

  const mapaId = extractGoogleResourceId(state.sheetIds.mapaId || '');
  if (mapaId) {
    try {
      await pushMapaValidacoesToSheet(
        accessToken,
        mapaId,
        state.mapaEntregas || [],
        state.semestreAtivo
      );
      results.push({
        key: 'mapaId',
        label: 'Mapa de Produção (Validações)',
        spreadsheetId: mapaId,
        ok: true,
        detail: 'Validações atualizadas (Zero-PII)',
      });
    } catch (err) {
      results.push({
        key: 'mapaId',
        label: 'Mapa de Produção (Validações)',
        spreadsheetId: mapaId,
        ok: false,
        detail: err instanceof Error ? err.message : 'Falha ao gravar Mapa',
      });
    }
  }

  const patrimonioId = extractGoogleResourceId(state.sheetIds.patrimonioId || '');
  if (patrimonioId) {
    try {
      await pushPatrimonioToSheet(
        accessToken,
        patrimonioId,
        state.patrimonioBens || [],
        state.patrimonioCompras || []
      );
      results.push({
        key: 'patrimonioId',
        label: 'Patrimônio & Compras',
        spreadsheetId: patrimonioId,
        ok: true,
        detail: `${(state.patrimonioBens || []).length} bens / ${(state.patrimonioCompras || []).length} compras`,
      });
    } catch (err) {
      results.push({
        key: 'patrimonioId',
        label: 'Patrimônio & Compras',
        spreadsheetId: patrimonioId,
        ok: false,
        detail: err instanceof Error ? err.message : 'Falha ao gravar Patrimônio',
      });
    }
  }

  const seiId = extractGoogleResourceId(state.sheetIds.seiId || '');
  if (seiId) {
    try {
      await pushSeiToSheet(accessToken, seiId, state.sei);
      results.push({
        key: 'seiId',
        label: 'Processos SEI',
        spreadsheetId: seiId,
        ok: true,
        detail: `${state.sei.length} processos gravados`,
      });
    } catch (err) {
      results.push({
        key: 'seiId',
        label: 'Processos SEI',
        spreadsheetId: seiId,
        ok: false,
        detail: err instanceof Error ? err.message : 'Falha ao gravar SEI',
      });
    }
  }

  const dtsId = extractGoogleResourceId(state.sheetIds.dtsId || '');
  if (dtsId) {
    try {
      await pushDtsToSheet(accessToken, dtsId, state.dtsPublicacoes || []);
      results.push({
        key: 'dtsId',
        label: 'DTSs & Comissões',
        spreadsheetId: dtsId,
        ok: true,
        detail: `${(state.dtsPublicacoes || []).length} DTSs gravadas`,
      });
    } catch (err) {
      results.push({
        key: 'dtsId',
        label: 'DTSs & Comissões',
        spreadsheetId: dtsId,
        ok: false,
        detail: err instanceof Error ? err.message : 'Falha ao gravar DTS',
      });
    }
  }

  const scdpId = extractGoogleResourceId(state.sheetIds.scdpId || '');
  if (scdpId) {
    try {
      await pushScdpToSheet(accessToken, scdpId, state.scdp || []);
      results.push({
        key: 'scdpId',
        label: 'Controle SCDP',
        spreadsheetId: scdpId,
        ok: true,
        detail: `${(state.scdp || []).length} registros gravados`,
      });
    } catch (err) {
      results.push({
        key: 'scdpId',
        label: 'Controle SCDP',
        spreadsheetId: scdpId,
        ok: false,
        detail: err instanceof Error ? err.message : 'Falha ao gravar SCDP',
      });
    }
  }

  const plenariasId = extractGoogleResourceId(state.sheetIds.plenariasId || '');
  if (plenariasId) {
    try {
      const resPlen = await pushPlenariasToSheet(accessToken, plenariasId, state.plenarias || {});
      results.push({
        key: 'plenariasId',
        label: 'Presença em Plenárias',
        spreadsheetId: plenariasId,
        ok: true,
        detail: `${resPlen.tabsWritten} exercício(s) gravado(s)`,
      });
    } catch (err) {
      results.push({
        key: 'plenariasId',
        label: 'Presença em Plenárias',
        spreadsheetId: plenariasId,
        ok: false,
        detail: err instanceof Error ? err.message : 'Falha ao gravar Plenárias',
      });
    }
  }

  const ementasId = extractGoogleResourceId(state.sheetIds.ementasId || '');
  if (ementasId) {
    try {
      await pushEmentasToSheet(accessToken, ementasId, state.ementas || []);
      results.push({
        key: 'ementasId',
        label: 'Controle de Ementas',
        spreadsheetId: ementasId,
        ok: true,
        detail: `${(state.ementas || []).length} ementas gravadas (Zero-PII)`,
      });
    } catch (err) {
      results.push({
        key: 'ementasId',
        label: 'Controle de Ementas',
        spreadsheetId: ementasId,
        ok: false,
        detail: err instanceof Error ? err.message : 'Falha ao gravar Ementas',
      });
    }
  }

  const funcionalId = extractGoogleResourceId(state.sheetIds.funcionalId || '');
  if (funcionalId) {
    try {
      await pushFuncionalToSheet(accessToken, funcionalId, state.funcional || []);
      results.push({
        key: 'funcionalId',
        label: 'Acompanhamento Funcional',
        spreadsheetId: funcionalId,
        ok: true,
        detail: `${(state.funcional || []).length} docentes gravados`,
      });
    } catch (err) {
      results.push({
        key: 'funcionalId',
        label: 'Acompanhamento Funcional',
        spreadsheetId: funcionalId,
        ok: false,
        detail: err instanceof Error ? err.message : 'Falha ao gravar Funcional',
      });
    }
  }

  return { results, createdBaseId };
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
