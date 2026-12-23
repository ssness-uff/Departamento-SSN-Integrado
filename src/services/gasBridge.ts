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
  isInstitutional?: boolean;
  isMasterAdmin?: boolean;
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
    __SSN_GAS_BOOTSTRAP__?: GasBootstrapPayload;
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
  dts_comissoes: ['DB07'],
  plenarias_ssn: ['DB08'],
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

export async function gasGetBootstrapData(forceRefresh = false): Promise<{
  ok: boolean;
  session: GasSessionContext;
  database: GasBootstrapPayload;
}> {
  return gasCall('getBootstrapData', forceRefresh);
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
