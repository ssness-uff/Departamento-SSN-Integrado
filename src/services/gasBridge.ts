import {
  DriveWorkspaceFile,
  GoogleDocPreview,
  ModuloHubId,
  RouteMode,
  SheetIdsConfig,
  UnifiedOperationsState,
} from '../domain/types';

export interface GasSessionContext {
  email?: string;
  isAuthenticated?: boolean;
  isInstitutional?: boolean;
  isMasterAdmin?: boolean;
  role?: string;
  roleLabel?: string;
  adminEmails?: string[];
  semestreAtivo?: string;
  qtdOptativasPlanejada?: number;
  webAppUrl?: string;
  timestamp?: string;
}

export interface GasBootstrapPayload {
  ok?: boolean;
  spreadsheetId?: string;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  locale?: string;
  loadedAt?: string;
  counts?: Record<string, number>;
  state?: Partial<UnifiedOperationsState>;
}

export interface GasRunRunner {
  withSuccessHandler: (cb: (res: unknown) => void) => GasRunRunner;
  withFailureHandler: (cb: (err: Error) => void) => GasRunRunner;
  [methodName: string]: ((...args: unknown[]) => unknown) | unknown;
}

export interface GasPerfMetrics {
  doGetMs?: number;
  splashShownAt?: number;
  splashHiddenAt?: number;
  timeToFirstScreenMs?: number;
  initialRpcMs?: number;
  initialServerMs?: number;
  initialCacheHit?: boolean;
  initialBytes?: number;
  initialReadSheets?: number;
  initialLoadedDbs?: string[];
  moduleLoads?: Array<{
    module: string;
    dbs: string[];
    rpcMs: number;
    serverMs: number;
    cacheHit: boolean;
    bytes: number;
  }>;
}

declare global {
  interface Window {
    google?: {
      script?: {
        run?: GasRunRunner;
      };
    };
    __SSN_GAS_MODE__?: RouteMode;
    __SSN_GAS_ROLE__?: string;
    __SSN_GAS_MODULE__?: ModuloHubId;
    __SSN_GAS_SESSION__?: GasSessionContext;
    __SSN_GAS_BOOTSTRAP__?: GasBootstrapPayload | null;
    __SSN_PERF__?: GasPerfMetrics;
    esconderSplash?: () => void;
    falhaSplash?: (err: unknown) => void;
    registrarRetrySplash?: (fn: () => void) => void;
  }
}

export function isRunningInGas(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.google && window.google.script && window.google.script.run)
  );
}

export function getGasSessionContext(): GasSessionContext | null {
  if (typeof window === 'undefined') return null;
  return window.__SSN_GAS_SESSION__ || null;
}

export function getGasBootstrapPayload(): GasBootstrapPayload | null {
  if (typeof window === 'undefined') return null;
  return window.__SSN_GAS_BOOTSTRAP__ || null;
}

export function esconderSplash(): void {
  if (typeof window !== 'undefined' && typeof window.esconderSplash === 'function') {
    window.esconderSplash();
  }
}

export function falhaSplash(err: unknown): void {
  if (typeof window !== 'undefined' && typeof window.falhaSplash === 'function') {
    window.falhaSplash(err);
  }
}

export function registrarRetrySplash(fn: () => void): void {
  if (typeof window !== 'undefined' && typeof window.registrarRetrySplash === 'function') {
    window.registrarRetrySplash(fn);
  }
}

export const MODULE_TO_GAS_DBS: Record<string, string[]> = {
  overview: ['DB01', 'DB02', 'DB03', 'DB06', 'DB07', 'DB09', 'DB12'],
  planejamento: ['DB01', 'DB02', 'DB03', 'DB04', 'DB05'],
  'mapa-form': ['DB01', 'DB02', 'DB05', 'DB06'],
  'sei-scdp': ['DB01', 'DB02', 'DB07'],
  dts: ['DB01', 'DB02', 'DB08'],
  plenarias: ['DB01', 'DB02', 'DB09'],
  colegiado: ['DB01', 'DB02', 'DB09'],
  concursos: ['DB01', 'DB02', 'DB10'],
  gedoc: ['DB01', 'DB02', 'DB11'],
  patrimonio: ['DB01', 'DB02', 'DB11'],
  'sistemas-uff': ['DB01', 'DB12'],
  workspace: ['DB01', 'DB02', 'DB12'],
  'gestao-manual': ['DB01', 'DB02', 'DB03', 'DB07', 'DB12'],
};

export const GAS_DB_TO_STATE_FIELDS: Record<string, Array<keyof UnifiedOperationsState>> = {
  DB01: [
    'semestreAtivo',
    'qtdOptativasPlanejada',
    'semestreStatus',
    'docentesOcultosSemestre',
    'docenteAliasMap',
    'docentesExcluidos',
    'salasExcluidas',
    'disciplinasExcluidas',
    'alertasConferidos',
    'sheetIds',
  ],
  DB02: ['docentes', 'disciplinasCatalogo', 'salas', 'regrasCH', 'membrosNaoDocentes'],
  DB03: ['alocacoesGrade', 'projecoes'],
  DB04: ['filaOptativas', 'criteriosOptativas', 'afastamentos'],
  DB05: ['respostasFormulario', 'mapaEntregas'],
  DB06: [
    'mapaOptativas',
    'mapaOrientacoes',
    'mapaPesquisas',
    'mapaExtensoes',
    'mapaLicencas',
    'mapaSugestoes',
    'auditoriaMapa',
    'atividadesRecentes',
  ],
  DB07: ['sei', 'scdp'],
  DB08: ['dtsPublicacoes'],
  DB09: ['plenariaPreparacoes', 'ementas', 'funcional'],
  DB10: ['concursosCertames'],
  DB11: ['patrimonioBens', 'patrimonioCompras', 'gedocDocumentos'],
  DB12: ['checklists', 'automacoes', 'sistemasUffLinks', 'manuaisVivos'],
};

export function mergeGasSubsetIntoState(
  prev: UnifiedOperationsState,
  patch: Partial<UnifiedOperationsState>,
  loadedDbs: string[]
): UnifiedOperationsState {
  if (!patch || typeof patch !== 'object') return prev;
  const next: Record<string, unknown> = { ...prev };
  const isFull = loadedDbs.length >= 12;
  const targetKeys = new Set<keyof UnifiedOperationsState>();

  if (isFull) {
    (Object.keys(patch) as Array<keyof UnifiedOperationsState>).forEach((k) => targetKeys.add(k));
  } else {
    for (const db of loadedDbs) {
      const fields = GAS_DB_TO_STATE_FIELDS[db.toUpperCase()];
      if (fields) {
        for (const f of fields) targetKeys.add(f);
      }
    }
  }

  for (const field of targetKeys) {
    const val = patch[field];
    if (val === undefined) continue;
    if (field === 'sheetIds' && val && typeof val === 'object') {
      next[field] = { ...prev.sheetIds, ...(val as SheetIdsConfig) };
    } else {
      next[field] = val;
    }
  }

  return next as unknown as UnifiedOperationsState;
}

export function gasCall<T = unknown>(fnName: string, ...args: unknown[]): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const runner = typeof window !== 'undefined' ? window.google?.script?.run : undefined;
    if (!runner) {
      reject(new Error('Ambiente Google Apps Script (google.script.run) não disponível.'));
      return;
    }
    try {
      const configured = runner
        .withSuccessHandler((res) => resolve(res as T))
        .withFailureHandler((err) => reject(err instanceof Error ? err : new Error(String(err))));
      const target = configured[fnName];
      if (typeof target !== 'function') {
        reject(new Error(`RPC server-side "${fnName}" não encontrada no projeto Apps Script.`));
        return;
      }
      (target as (...fnArgs: unknown[]) => void).apply(configured, args);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

/**
 * Mapeamento canônico entre os 10 domínios do Cloud Firestore e os 12 Bancos GAS.
 */
export const FIRESTORE_DOMAIN_TO_GAS_DBS: Record<string, string[]> = {
  config_cadastros: ['DB01', 'DB02'],
  planejamento_grade: ['DB03', 'DB04'],
  mapa_producao: ['DB05', 'DB06'],
  sei_scdp: ['DB07', 'DB12'],
  dts_comissoes: ['DB08'],
  plenarias_ssn: ['DB09'],
  concursos_selecoes: ['DB10'],
  gedoc_patrimonio: ['DB11'],
  colegiado_links: ['DB09', 'DB12'],
  atividades_acesso: ['DB01', 'DB06'],
};

export interface GasSyncResult {
  ok: boolean;
  semestreAtivo?: string;
  importedSummaries?: string[];
  skippedTestRows?: number;
  syncedDbs?: string[];
  syncedAt?: string;
  error?: string;
}

export interface GasFirestoreResult {
  ok: boolean;
  count?: number;
  written?: number;
  domains?: string[];
  statePatch?: Partial<UnifiedOperationsState>;
  mode?: string;
  message?: string;
  error?: string;
  projectId?: string;
  databaseId?: string;
  reachable?: boolean;
  statusCode?: number;
}

export interface GasSheetsPushResult {
  ok: boolean;
  results?: Array<{ ok: boolean; key?: string; label?: string; tab?: string; error?: string; rows?: number }>;
  error?: string;
}

export interface GasLoadMetrics {
  serverMs: number;
  cacheHit: boolean;
  readSheets: number;
  bytes: number;
  loadedDbs: string[];
  mode?: string;
}

export async function gasObterDadosIniciais(
  moduloInicial: string,
  forceRefresh = false
): Promise<{
  ok: boolean;
  restricted?: boolean;
  session: GasSessionContext;
  database: GasBootstrapPayload & { loadedDbs?: string[]; fromCache?: boolean; readSheets?: number; serverMs?: number };
  audit?: unknown;
  metrics?: GasLoadMetrics;
}> {
  return gasCall('obterDadosIniciais', moduloInicial, forceRefresh);
}

export async function gasObterDadosModulo(
  dbKeys: string[],
  forceRefresh = false
): Promise<{
  ok: boolean;
  database: GasBootstrapPayload & { loadedDbs?: string[]; fromCache?: boolean; readSheets?: number; serverMs?: number };
  metrics?: GasLoadMetrics;
  error?: string;
}> {
  return gasCall('obterDadosModulo', dbKeys, forceRefresh);
}

export async function gasGetBootstrapData(forceRefresh = false, includeAudit = false): Promise<{
  ok: boolean;
  session: GasSessionContext;
  database: GasBootstrapPayload;
}> {
  return gasCall('getBootstrapData', forceRefresh, includeAudit);
}

export async function gasSaveDirtyDomains(
  state: UnifiedOperationsState,
  dirtyDbs: string[]
): Promise<{ ok: boolean; savedDbs?: string[]; error?: string }> {
  return gasCall('saveDirtyDomainsTo12Dbs', JSON.stringify(state), JSON.stringify(dirtyDbs));
}

export async function gasSaveFullState(
  state: UnifiedOperationsState
): Promise<{ ok: boolean; savedDbs?: string[]; error?: string }> {
  return gasCall('saveFullStateTo12Dbs', JSON.stringify(state));
}

export async function gasSyncLinkedSheetsToMaster(): Promise<GasSyncResult> {
  return gasCall('syncLinkedSheetsToMaster');
}

export async function gasPushMasterToLinkedSheets(): Promise<GasSheetsPushResult> {
  return gasCall('pushMasterToLinkedSheets');
}

export async function gasListDriveFiles(query = ''): Promise<{
  ok: boolean;
  files?: DriveWorkspaceFile[];
  error?: string;
}> {
  return gasCall('listDriveFilesFromGas', query);
}

export async function gasCreateGoogleDoc(
  title: string,
  bodyText: string,
  especie = 'Documento Oficial',
  meta: Record<string, unknown> = {}
): Promise<{ ok: boolean; documentId?: string; title?: string; url?: string; error?: string }> {
  const res = await gasCall<{
    ok: boolean;
    docId?: string;
    documentId?: string;
    title?: string;
    docUrl?: string;
    url?: string;
    error?: string;
  }>('exportDocumentToGoogleDocs', title, bodyText, especie, meta);
  return {
    ok: Boolean(res?.ok),
    documentId: res?.documentId || res?.docId,
    title: res?.title,
    url: res?.url || res?.docUrl,
    error: res?.error,
  };
}

export async function gasReadGoogleDoc(docId: string): Promise<{
  ok: boolean;
  document?: GoogleDocPreview;
  error?: string;
}> {
  const res = await gasCall<{
    ok: boolean;
    docId?: string;
    documentId?: string;
    title?: string;
    url?: string;
    text?: string;
    headings?: string[];
    wordCount?: number;
    readAt?: string;
    error?: string;
  }>('readGoogleDocFromGas', docId);
  if (!res?.ok) {
    return { ok: false, error: res?.error || 'Falha ao ler documento do Google Docs no Apps Script.' };
  }
  const contentText = res.text || '';
  const wordCount =
    typeof res.wordCount === 'number'
      ? res.wordCount
      : contentText.trim()
      ? contentText.trim().split(/\s+/).length
      : 0;
  return {
    ok: true,
    document: {
      documentId: res.documentId || res.docId || docId,
      title: res.title || 'Documento Oficial',
      contentText,
      headings: Array.isArray(res.headings) ? res.headings : [],
      wordCount,
      loadedAt: res.readAt || new Date().toISOString(),
      documentUrl: res.url || `https://docs.google.com/document/d/${encodeURIComponent(res.documentId || res.docId || docId)}/edit`,
    },
  };
}

export async function gasAppendGoogleDoc(docId: string, text: string): Promise<{
  ok: boolean;
  documentId?: string;
  error?: string;
}> {
  return gasCall('appendGoogleDocFromGas', docId, text);
}

export async function gasPullFromFirestore(): Promise<GasFirestoreResult> {
  return gasCall('pullFromFirestoreGas');
}

export async function gasPushToFirestore(
  state?: UnifiedOperationsState,
  domainIds?: string[]
): Promise<GasFirestoreResult> {
  return gasCall(
    'pushToFirestoreGas',
    state ? JSON.stringify(state) : '',
    domainIds ? JSON.stringify(domainIds) : ''
  );
}

export async function gasTestFirestoreConnectivity(): Promise<GasFirestoreResult> {
  return gasCall('testFirestoreConnectivityGas');
}

export async function gasCheckLinkedSheetsConnectivity(): Promise<{
  ok: boolean;
  summary?: string;
  results?: Array<{
    key: keyof SheetIdsConfig;
    label: string;
    sheetId: string;
    connected: boolean;
    canEdit?: boolean;
    error?: string;
    title?: string;
  }>;
}> {
  return gasCall('checkLinkedSheetsConnectivity');
}
