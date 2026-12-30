import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Award,
  BookOpen,
  Building2,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  Cloud,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  FolderGit2,
  KeyRound,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  Plus,
  Printer,
  Search,
  Shield,
  Sun,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import {
  AccessRole,
  ChecklistItem,
  DriveWorkspaceFile,
  FormRespostaMapa,
  GoogleDocPreview,
  ModuloHubId,
  RouteMode,
  SheetIdsConfig,
  SsnCrossModuleDraft,
  UnifiedOperationsState,
} from './domain/types';
import { INITIAL_STATE } from './domain/seedData';
import {
  ACCESS_ROLE_LABELS,
  BANCA_ALLOWED_MODULES,
  COMISSAO_ALLOWED_MODULES,
  COMISSAO_EXTRA_MAX,
  DEFAULT_ACCESS_CONTROL_STATE,
  createAccessKeyRecord,
  evaluateRoleCapabilities,
  resolveEffectiveKeyWindow,
  verifyAccessKey,
} from './domain/accessControl';
import {
  advanceSeiWorkflow,
  applyFormularioSubmission,
  buildLivingManualSections,
  computeCrossProjectAlerts,
  syncEmentasFromGrade,
} from './domain/integration';
import { sanitizePatrimonioBens } from './domain/legacyModules';
import { parseMapaSpreadsheetTabs } from './domain/mapaSheetsParser';
import { chaveNormalizada } from './domain/normalization';
import {
  allocateUniqueDocenteId,
  ensureUniqueDocentes,
} from './domain/unification';
import { extractGoogleResourceId } from './domain/workspaceSheetsParsers';
import { buildCommandSearchIndex, CommandSearchItem } from './domain/commandSearch';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  isAuthorizedManagerEmail,
  logout,
} from './services/googleAuth';
import {
  FIRESTORE_DOMAIN_IDS,
  sanitizeFirestoreId,
  SsnFirestoreDomainId,
} from './services/firestoreSchemaConstants';
import {
  computePayloadFingerprint,
  ensureUserAccountRecords,
  fetchAllAllowedDomainsOnce,
  FirestoreUserRole,
  getAllowedReadDomainsForRole,
  getAllowedWriteDomainsForRole,
  loadPublicFormCatalog,
  markMapaSubmissionIntegrated,
  mergeDomainSnapshotsIntoState,
  splitStateToDomainPayloads,
  submitMapaSubmissionToCloud,
  subscribeDomainSnapshots,
  subscribePendingMapaSubmissions,
  syncPublicFormCatalog,
  writeSingleDomainSnapshot,
} from './services/firestoreSync';
import {
  LinkedSheetSyncReportItem,
  appendToGoogleDocument,
  buildManualGoogleDocText,
  buildPlenariaAtaGoogleDocText,
  createConsolidatedOperationsSheet,
  createGoogleDocument,
  createMasterDatabaseSpreadsheet,
  distributeMasterToLinkedSheets,
  fetchMapaProducaoRawTabs,
  integrateAllProjectSheetsWithMaster,
  listDriveWorkspaceFiles,
  mergeLinkedSpreadsheetsIntoState,
  pullMasterDatabaseFromSheet,
  pushAfastamentosToSheet,
  pushDtsToSheet,
  pushEmentasToSheet,
  pushFilaOptativasToSheet,
  pushFuncionalToSheet,
  pushMapaValidacoesToSheet,
  pushMasterDatabaseToSheet,
  pushPatrimonioToSheet,
  pushPlanejamentoBaseToSheet,
  pushPlenariasToSheet,
  pushScdpToSheet,
  pushSeiToSheet,
  readGoogleDocument,
  syncLinkedSpreadsheets,
  writeChecklistsToSpreadsheet,
} from './services/googleWorkspaceSync';
import { MASTER_SHEET_TABS } from './domain/masterSpreadsheet';
import { executeElementPrint } from './utils/printSheet';
import {
  DESIGN_VARIANT_STORAGE_KEY,
  DesignVariantId,
  resolveDesignVariant,
} from './utils/designAndPrint';
import { safeJsonParse } from './utils/security';
import { resolveAppAsset } from './utils/assets';
import {
  FIRESTORE_DOMAIN_TO_GAS_DBS,
  MODULE_TO_GAS_DBS,
  esconderSplash,
  falhaSplash,
  gasAppendGoogleDoc,
  gasCall,
  gasCreateGoogleDoc,
  gasGetBootstrapData,
  gasListDriveFiles,
  gasObterDadosIniciais,
  gasObterDadosModulo,
  gasPullFromFirestore,
  gasPushMasterToLinkedSheets,
  gasPushToFirestore,
  gasReadGoogleDoc,
  gasSaveDirtyDomains,
  gasSyncLinkedSheetsToMaster,
  getGasBootstrapPayload,
  getGasSessionContext,
  isRunningInGas,
  mergeGasSubsetIntoState,
  registrarRetrySplash,
} from './services/gasBridge';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { ConfirmMutationDialog } from './components/ConfirmMutationDialog';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { OverviewDashboardView } from './components/OverviewDashboardView';
import { PlanejamentoView } from './components/PlanejamentoView';
import { MapaProducaoView } from './components/MapaProducaoView';
import { SeiScdpView } from './components/SeiScdpView';
import { DtsView } from './components/DtsView';
import { PlenariasView } from './components/PlenariasView';
import { ConcursosView } from './components/ConcursosView';
import { ColegiadoView } from './components/ColegiadoView';
import { WorkspaceIntegracaoView } from './components/WorkspaceIntegracaoView';
import { StandaloneFormView } from './components/StandaloneFormView';
import { ManagerManualDashboardView } from './components/ManagerManualDashboardView';
import { UnificacaoCadastrosModal } from './components/UnificacaoCadastrosModal';
import { PrototypeTestLabModal } from './components/PrototypeTestLabModal';
import { GedocView } from './components/GedocView';
import { PatrimonioView } from './components/PatrimonioView';
import { SistemasUffView } from './components/SistemasUffView';
import { DesignVariantSwitcher } from './components/shared/DesignVariantSwitcher';
import { FlexiblePrintModal } from './components/shared/FlexiblePrintModal';
import { SplashScreen } from './components/shared/SplashScreen';
import {
  MODULES_WITH_GLOBAL_FILTER,
  STORAGE_KEY,
  ToastMessage,
  VALID_MODULES,
  getInitialActiveModule,
  getInitialRouteMode,
  getIsRespondentUrl,
} from './components/app/appNavigation';



function loadPersistedState(): UnifiedOperationsState {
  try {
    // Dentro do Google Apps Script, hidrata diretamente da Planilha Mestre (12 Bancos)
    const gasBoot = isRunningInGas() ? getGasBootstrapPayload() : null;
    if (gasBoot?.state && typeof gasBoot.state === 'object') {
      const mergedGas: UnifiedOperationsState = {
        ...INITIAL_STATE,
        ...(gasBoot.state as Partial<UnifiedOperationsState>),
        sheetIds: {
          ...INITIAL_STATE.sheetIds,
          ...(gasBoot.state.sheetIds || {}),
        },
        accessControl: gasBoot.state.accessControl
          ? {
              ...DEFAULT_ACCESS_CONTROL_STATE,
              ...gasBoot.state.accessControl,
              keys: Array.isArray(gasBoot.state.accessControl.keys)
                ? gasBoot.state.accessControl.keys
                : [],
            }
          : DEFAULT_ACCESS_CONTROL_STATE,
      };
      if (Array.isArray(mergedGas.docentes)) {
        mergedGas.docentes = ensureUniqueDocentes(
          mergedGas.docentes,
          mergedGas.docenteAliasMap,
          mergedGas.docentesExcluidos
        );
      }
      return mergedGas;
    }

    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const synced = syncEmentasFromGrade(
        INITIAL_STATE.ementas,
        INITIAL_STATE.alocacoesGrade,
        INITIAL_STATE.semestreAtivo,
        INITIAL_STATE.docenteAliasMap,
        INITIAL_STATE.disciplinasCatalogo
      );
      return synced.adicionadas > 0
        ? { ...INITIAL_STATE, ementas: synced.nextEmentas }
        : INITIAL_STATE;
    }
    const parsed = safeJsonParse<Partial<UnifiedOperationsState> | null>(raw, null);
    if (!parsed || typeof parsed !== 'object') {
      return INITIAL_STATE;
    }
    const rawBens = parsed.patrimonioBens;
    const cleanBens = rawBens
      ? sanitizePatrimonioBens(rawBens)
      : INITIAL_STATE.patrimonioBens || [];
    const finalBens =
      rawBens && rawBens.length > 0 && cleanBens.length === 0
        ? INITIAL_STATE.patrimonioBens || []
        : cleanBens;

    const aliasMap =
      parsed.docenteAliasMap && typeof parsed.docenteAliasMap === 'object'
        ? parsed.docenteAliasMap
        : INITIAL_STATE.docenteAliasMap || {};
    const excludedDocs = Array.isArray(parsed.docentesExcluidos) ? parsed.docentesExcluidos : [];
    const excludedSalas = Array.isArray(parsed.salasExcluidas) ? parsed.salasExcluidas : [];
    const excludedDiscs = Array.isArray(parsed.disciplinasExcluidas) ? parsed.disciplinasExcluidas : [];

    // Deduplica docentes já gravados em localStorage respeitando aliases salvos, preservando inativos e reparando IDs colididos
    const rawDocentes = Array.isArray(parsed.docentes) ? parsed.docentes : INITIAL_STATE.docentes;
    const cleanDocentes = ensureUniqueDocentes(rawDocentes, aliasMap, excludedDocs);

    const baseSemestre = parsed.semestreAtivo || INITIAL_STATE.semestreAtivo;
    const baseAlocacoes = parsed.alocacoesGrade || INITIAL_STATE.alocacoesGrade;
    const baseEmentas = parsed.ementas || INITIAL_STATE.ementas;
    const baseCatalogo = parsed.disciplinasCatalogo || INITIAL_STATE.disciplinasCatalogo;
    const syncedEmentas = syncEmentasFromGrade(baseEmentas, baseAlocacoes, baseSemestre, aliasMap, baseCatalogo);

    const mergedSheetIds: SheetIdsConfig = { ...INITIAL_STATE.sheetIds };
    if (parsed.sheetIds && typeof parsed.sheetIds === 'object') {
      (Object.keys(parsed.sheetIds) as Array<keyof SheetIdsConfig>).forEach((k) => {
        const cleaned = extractGoogleResourceId(String(parsed.sheetIds?.[k] || ''));
        if (cleaned) {
          mergedSheetIds[k] = cleaned;
        }
      });
    }

    return {
      ...INITIAL_STATE,
      ...parsed,
      docentes: cleanDocentes,
      docenteAliasMap: aliasMap,
      docentesExcluidos: excludedDocs,
      salasExcluidas: excludedSalas,
      disciplinasExcluidas: excludedDiscs,
      ementas: syncedEmentas.nextEmentas,
      sheetIds: mergedSheetIds,
      semestreStatus: { ...(INITIAL_STATE.semestreStatus || {}), ...(parsed.semestreStatus || {}) },
      docentesOcultosSemestre: {
        ...(INITIAL_STATE.docentesOcultosSemestre || {}),
        ...(parsed.docentesOcultosSemestre || {}),
      },
      regrasCH: parsed.regrasCH?.length ? parsed.regrasCH : INITIAL_STATE.regrasCH,
      criteriosOptativas: parsed.criteriosOptativas?.length
        ? parsed.criteriosOptativas
        : INITIAL_STATE.criteriosOptativas,
      dtsPublicacoes: parsed.dtsPublicacoes?.length
        ? parsed.dtsPublicacoes
        : INITIAL_STATE.dtsPublicacoes,
      membrosNaoDocentes: parsed.membrosNaoDocentes?.length
        ? parsed.membrosNaoDocentes
        : INITIAL_STATE.membrosNaoDocentes,
      plenariaPreparacoes: parsed.plenariaPreparacoes?.length
        ? parsed.plenariaPreparacoes
        : INITIAL_STATE.plenariaPreparacoes,
      gedocDocumentos: parsed.gedocDocumentos?.length
        ? parsed.gedocDocumentos
        : INITIAL_STATE.gedocDocumentos,
      concursosCertames: parsed.concursosCertames?.length
        ? parsed.concursosCertames
        : INITIAL_STATE.concursosCertames,
      patrimonioBens: finalBens,
      patrimonioCompras: parsed.patrimonioCompras?.length
        ? parsed.patrimonioCompras
        : INITIAL_STATE.patrimonioCompras,
      sistemasUffLinks: parsed.sistemasUffLinks?.length
        ? parsed.sistemasUffLinks.map((l) => {
            const matchNum = l.id.match(/^uff-(\d{2})$/);
            if (matchNum && Number(matchNum[1]) >= 1 && Number(matchNum[1]) <= 12) {
              return { ...l, cat: 'Sistemas UFF', status: 'on' as const };
            }
            return l;
          })
        : INITIAL_STATE.sistemasUffLinks,
      accessControl: parsed.accessControl
        ? {
            ...DEFAULT_ACCESS_CONTROL_STATE,
            ...parsed.accessControl,
            keys: Array.isArray(parsed.accessControl.keys) ? parsed.accessControl.keys : [],
          }
        : DEFAULT_ACCESS_CONTROL_STATE,
    };
  } catch {
    return INITIAL_STATE;
  }
}

export default function App() {
  const [routeMode, setRouteMode] = useState<RouteMode>(getInitialRouteMode);
  const [isRespondentUrl, setIsRespondentUrl] = useState<boolean>(getIsRespondentUrl);
  const [activeModule, setActiveModule] = useState<ModuloHubId>(getInitialActiveModule);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('ssn_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [designVariant, setDesignVariant] = useState<DesignVariantId>(() => {
    try {
      return resolveDesignVariant(localStorage.getItem(DESIGN_VARIANT_STORAGE_KEY));
    } catch {
      return 'botanico';
    }
  });
  const [overviewPrintOpen, setOverviewPrintOpen] = useState(false);

  const [state, setState] = useState<UnifiedOperationsState>(loadPersistedState);
  const [pastStates, setPastStates] = useState<UnifiedOperationsState[]>([]);
  const [splashVisible, setSplashVisible] = useState<boolean>(true);
  const [splashError, setSplashError] = useState<string | null>(null);
  const [gasInitialReady, setGasInitialReady] = useState<boolean>(() => !isRunningInGas());
  const loadedGasDbsRef = useRef<Set<string>>(new Set());
  const loadingGasDbsRef = useRef<Set<string>>(new Set());

  // Global filters
  const [docenteFilter, setDocenteFilter] = useState('');
  const [turnoFilter, setTurnoFilter] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [unificacaoOpen, setUnificacaoOpen] = useState(false);
  const [testLabOpen, setTestLabOpen] = useState(false);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [accessKeyInput, setAccessKeyInput] = useState('');
  const [accessEmailInput, setAccessEmailInput] = useState('');
  const [accessAuthError, setAccessAuthError] = useState<string | null>(null);
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKeyRole, setNewKeyRole] = useState<AccessRole>('comissao_planejamento');
  const [newKeyDocenteNome, setNewKeyDocenteNome] = useState('');
  const [newKeyEmail, setNewKeyEmail] = useState('');
  const [newKeySecret, setNewKeySecret] = useState('');
  const [newKeyCertameId, setNewKeyCertameId] = useState('');
  const [newKeyFrom, setNewKeyFrom] = useState('');
  const [newKeyTo, setNewKeyTo] = useState('');
  const [liberatedAccessNotice, setLiberatedAccessNotice] = useState<{
    role: AccessRole;
    label: string;
    docenteNome?: string;
    email?: string;
    validFrom?: string;
    validTo?: string;
    shareUrl: string;
  } | null>(null);
  const [crossDraft, setCrossDraft] = useState<SsnCrossModuleDraft | null>(null);
  const [workspaceSubTab, setWorkspaceSubTab] = useState<'workspace' | 'manuais'>('workspace');

  // Google Auth & Workspace states (token never stored in localStorage)
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);
  const [authUserName, setAuthUserName] = useState<string | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [managerSessionEmail, setManagerSessionEmail] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveWorkspaceFile[]>([]);
  const [isDriveLoading, setIsDriveLoading] = useState(false);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastSyncReport, setLastSyncReport] = useState<LinkedSheetSyncReportItem[]>([]);
  const [syncStatusMessage, setSyncStatusMessage] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isBackgroundSaving, setIsBackgroundSaving] = useState(false);
  const [activeDocPreview, setActiveDocPreview] = useState<GoogleDocPreview | null>(null);
  const [isDocLoading, setIsDocLoading] = useState(false);

  // Firebase Cloud Firestore Auth & Multi-user Sync states
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudUserRole, setCloudUserRole] = useState<FirestoreUserRole>('docente');
  const [cloudAuthReady, setCloudAuthReady] = useState(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [fatalCloudError, setFatalCloudError] = useState<Error | null>(null);
  const stateRef = useRef<UnifiedOperationsState>(state);
  stateRef.current = state;
  const domainVersionsRef = useRef<Partial<Record<SsnFirestoreDomainId, number>>>({});
  const domainHashesRef = useRef<Partial<Record<SsnFirestoreDomainId, string>>>({});
  const baselineLocalHashesRef = useRef<Partial<Record<SsnFirestoreDomainId, string>>>({});
  const cloudExistingDomainsRef = useRef<Set<SsnFirestoreDomainId>>(new Set());
  const handledSubmissionsRef = useRef<Set<string>>(new Set());
  const locallyAppliedSubmissionsRef = useRef<Set<string>>(new Set());

  if (fatalCloudError) {
    throw fatalCloudError;
  }

  // Confirm dialog for Google Workspace writes
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    affectedItems: string[];
    actionType:
      | 'write-checklists'
      | 'create-base'
      | 'create-master'
      | 'push-master'
      | 'pull-master'
      | 'integrate-all-to-master'
      | 'distribute-master-to-linked'
      | 'create-doc'
      | 'append-doc'
      | 'push-planejamento'
      | 'push-patrimonio'
      | 'push-sei'
      | 'push-dts'
      | 'push-scdp'
      | 'push-afastamentos'
      | 'push-plenarias'
      | 'push-ementas'
      | 'push-funcional'
      | 'push-mapa'
      | null;
    docTitle?: string;
    docText?: string;
    docId?: string;
    isBusy: boolean;
  }>({
    open: false,
    title: '',
    description: '',
    affectedItems: [],
    actionType: null,
    isBusy: false,
  });

  // Reversible Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, canUndo = false) => {
    const id = `T-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, canUndo }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const commitState = useCallback(
    (updater: (prev: UnifiedOperationsState) => UnifiedOperationsState, toastMsg?: string) => {
      setState((prev) => {
        let next = updater(prev);
        if (
          next.alocacoesGrade !== prev.alocacoesGrade ||
          next.semestreAtivo !== prev.semestreAtivo ||
          next.respostasFormulario !== prev.respostasFormulario
        ) {
          const synced = syncEmentasFromGrade(
            next.ementas,
            next.alocacoesGrade,
            next.semestreAtivo
          );
          if (synced.adicionadas > 0) {
            next = { ...next, ementas: synced.nextEmentas };
          }
        }
        setPastStates((hist) => [...hist.slice(-14), prev]);
        return next;
      });
      setPendingSyncCount((c) => c + 1);
      if (toastMsg) pushToast(toastMsg, true);
    },
    [pushToast]
  );

  const handleUndo = useCallback(() => {
    setPastStates((hist) => {
      if (hist.length === 0) return hist;
      const previous = hist[hist.length - 1];
      setState(previous);
      pushToast('Última alteração desfeita.');
      return hist.slice(0, -1);
    });
  }, [pushToast]);

  // Persist operational state (non-sensitive operational state only; zero tokens)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  // Sync theme & design variant attributes
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ssn_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-design-variant', designVariant);
    try {
      localStorage.setItem(DESIGN_VARIANT_STORAGE_KEY, designVariant);
    } catch {
      // Ignora erro de cota localStorage
    }
  }, [designVariant]);

  // Sync activeModule to URL ?modulo=... without polluting history stack
  const prevActiveModuleRef = useRef<ModuloHubId>(activeModule);
  useEffect(() => {
    if (routeMode !== 'hub') return;
    const url = new URL(window.location.href);
    if (activeModule === 'overview') {
      url.searchParams.delete('modulo');
    } else {
      url.searchParams.set('modulo', activeModule);
    }
    if (prevActiveModuleRef.current !== activeModule) {
      url.searchParams.delete('tab');
      prevActiveModuleRef.current = activeModule;
    }
    window.history.replaceState(
      { mode: routeMode, modulo: activeModule },
      '',
      url.toString()
    );
  }, [activeModule, routeMode]);

  // Sync URL ?mode=... via History API
  const switchRouteMode = useCallback((nextMode: RouteMode, options?: { respondent?: boolean }) => {
    setRouteMode(nextMode);
    const url = new URL(window.location.href);
    if (nextMode === 'hub') {
      url.searchParams.delete('mode');
      url.searchParams.delete('perfil');
      setIsRespondentUrl(false);
    } else {
      url.searchParams.set('mode', nextMode);
      if (options?.respondent) {
        url.searchParams.set('perfil', 'respondente');
        setIsRespondentUrl(true);
      } else {
        url.searchParams.delete('perfil');
        setIsRespondentUrl(false);
      }
    }
    window.history.pushState({ mode: nextMode }, '', url.toString());
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRouteMode(getInitialRouteMode());
      setIsRespondentUrl(getIsRespondentUrl());
      setActiveModule(getInitialActiveModule());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const carregarDadosIniciaisGas = useCallback(async () => {
    if (!isRunningInGas()) return;
    const targetMod =
      routeMode === 'form' || isRespondentUrl
        ? 'form'
        : routeMode === 'gestao-manual'
        ? 'gestao-manual'
        : activeModule;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      setSplashError(null);
      const res = await gasObterDadosIniciais(targetMod, false);
      const rpcMs = Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0
      );
      if (!res || !res.ok || !res.database) {
        throw new Error('Resposta inválida do servidor ao carregar os dados iniciais.');
      }

      const sess = res.session || getGasSessionContext();
      const email = sess?.email || '';
      setAuthUserEmail(email || 'gas-session@id.uff.br');
      setAuthUserName(email ? email.split('@')[0] : 'Sessão Apps Script');
      setHasToken(Boolean(sess?.isAuthenticated || email));
      if (sess?.isMasterAdmin || sess?.isInstitutional) {
        setManagerSessionEmail(email || 'ssn.ess@id.uff.br');
      }

      const loadedDbs = Array.isArray(res.database.loadedDbs)
        ? res.database.loadedDbs.map((k) => String(k).toUpperCase())
        : [];
      for (const dbKey of loadedDbs) {
        loadedGasDbsRef.current.add(dbKey);
      }

      if (res.database.state && typeof res.database.state === 'object') {
        const merged = mergeGasSubsetIntoState(
          stateRef.current,
          res.database.state as Partial<UnifiedOperationsState>,
          loadedDbs
        );
        if (Array.isArray(merged.docentes)) {
          merged.docentes = ensureUniqueDocentes(
            merged.docentes,
            merged.docenteAliasMap,
            merged.docentesExcluidos
          );
        }
        stateRef.current = merged;
        setState(merged);
        const currentPayloads = splitStateToDomainPayloads(merged);
        const baseline: Partial<Record<SsnFirestoreDomainId, string>> = {};
        for (const domainId of FIRESTORE_DOMAIN_IDS) {
          baseline[domainId] = computePayloadFingerprint(currentPayloads[domainId]);
        }
        baselineLocalHashesRef.current = baseline;
        domainHashesRef.current = { ...baseline };
      }

      if (res.database.loadedAt) {
        setLastSyncAt(res.database.loadedAt);
        setSyncStatusMessage(
          `Conectado ao Apps Script · ${res.database.spreadsheetName || 'Planilha Mestre 12 Bancos'} (${loadedDbs.length}/12 bancos)`
        );
      }

      if (typeof window !== 'undefined') {
        window.__SSN_PERF__ = {
          ...(window.__SSN_PERF__ || {}),
          initialRpcMs: rpcMs,
          initialServerMs: res.metrics?.serverMs ?? res.database.serverMs ?? 0,
          initialCacheHit: Boolean(res.metrics?.cacheHit ?? res.database.fromCache),
          initialBytes: res.metrics?.bytes ?? 0,
          initialReadSheets: res.metrics?.readSheets ?? res.database.readSheets ?? 0,
          initialLoadedDbs: loadedDbs,
        };
      }

      setGasInitialReady(true);
      setSplashVisible(false);
      // Fecha o splash SOMENTE após o React confirmar o primeiro frame dos dados iniciais
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          esconderSplash();
        });
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Falha ao consultar o Apps Script.');
      setSplashError(msg);
      falhaSplash(err);
    }
  }, [activeModule, isRespondentUrl, routeMode]);

  // Carregamento inicial único em Apps Script (ou fechamento imediato após primeiro paint local)
  useEffect(() => {
    if (isRunningInGas()) {
      registrarRetrySplash(() => {
        void carregarDadosIniciaisGas();
      });
      const existingBoot = getGasBootstrapPayload();
      if (existingBoot?.state && typeof existingBoot.state === 'object') {
        const sess = getGasSessionContext();
        const email = sess?.email || '';
        setAuthUserEmail(email || 'gas-session@id.uff.br');
        setAuthUserName(email ? email.split('@')[0] : 'Sessão Apps Script');
        setHasToken(true);
        if (sess?.isMasterAdmin || sess?.isInstitutional) {
          setManagerSessionEmail(email || 'ssn.ess@id.uff.br');
        }
        if (existingBoot.loadedAt) {
          setLastSyncAt(existingBoot.loadedAt);
          setSyncStatusMessage(
            `Conectado nativamente ao Apps Script · ${existingBoot.spreadsheetName || 'Planilha Mestre 12 Bancos'}`
          );
        }
        const currentPayloads = splitStateToDomainPayloads(stateRef.current);
        const baseline: Partial<Record<SsnFirestoreDomainId, string>> = {};
        for (const domainId of FIRESTORE_DOMAIN_IDS) {
          baseline[domainId] = computePayloadFingerprint(currentPayloads[domainId]);
        }
        baselineLocalHashesRef.current = baseline;
        domainHashesRef.current = { ...baseline };
        setGasInitialReady(true);
        setSplashVisible(false);
        window.requestAnimationFrame(() => esconderSplash());
        return;
      }
      void carregarDadosIniciaisGas();
      return;
    }

    // Fora do GAS: fecha o splash assim que a primeira tela já estiver desenhada (sem timer fixo)
    const rafId = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setSplashVisible(false);
        esconderSplash();
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Carregamento sob demanda dos demais bancos no GAS ao abrir abas secundárias
  useEffect(() => {
    if (!isRunningInGas() || !gasInitialReady || routeMode === 'form' || isRespondentUrl) return;
    const needed = (MODULE_TO_GAS_DBS[routeMode === 'gestao-manual' ? 'gestao-manual' : activeModule] || [])
      .filter((k) => !loadedGasDbsRef.current.has(k) && !loadingGasDbsRef.current.has(k));
    if (needed.length === 0) return;

    needed.forEach((k) => loadingGasDbsRef.current.add(k));
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    void gasObterDadosModulo(needed, false)
      .then((res) => {
        const rpcMs = Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0
        );
        if (!res?.ok || !res.database?.state) return;
        const loaded = Array.isArray(res.database.loadedDbs)
          ? res.database.loadedDbs.map((k) => String(k).toUpperCase())
          : needed;
        loaded.forEach((k) => loadedGasDbsRef.current.add(k));
        setState((prev) => {
          const merged = mergeGasSubsetIntoState(
            prev,
            res.database.state as Partial<UnifiedOperationsState>,
            loaded
          );
          if (Array.isArray(merged.docentes)) {
            merged.docentes = ensureUniqueDocentes(
              merged.docentes,
              merged.docenteAliasMap,
              merged.docentesExcluidos
            );
          }
          stateRef.current = merged;
          const payloads = splitStateToDomainPayloads(merged);
          const baseline: Partial<Record<SsnFirestoreDomainId, string>> = {};
          for (const domainId of FIRESTORE_DOMAIN_IDS) {
            baseline[domainId] = computePayloadFingerprint(payloads[domainId]);
          }
          baselineLocalHashesRef.current = baseline;
          domainHashesRef.current = { ...baseline };
          return merged;
        });
        if (typeof window !== 'undefined') {
          const perf = window.__SSN_PERF__ || {};
          const loads = Array.isArray(perf.moduleLoads) ? perf.moduleLoads : [];
          loads.push({
            module: activeModule,
            dbs: loaded,
            rpcMs,
            serverMs: res.metrics?.serverMs ?? 0,
            cacheHit: Boolean(res.metrics?.cacheHit),
            bytes: res.metrics?.bytes ?? 0,
          });
          window.__SSN_PERF__ = { ...perf, moduleLoads: loads };
        }
      })
      .catch(() => {
        // Silencioso: mantemos dados já carregados e permitimos tentar de novo ao reabrir aba
      })
      .finally(() => {
        needed.forEach((k) => loadingGasDbsRef.current.delete(k));
      });
  }, [activeModule, gasInitialReady, isRespondentUrl, routeMode]);

  // Firebase Google Auth listener + Cloud Firestore RBAC bootstrap (ignorado em modo nativo GAS)
  useEffect(() => {
    if (isRunningInGas()) {
      return;
    }

    let active = true;
    const unsub = initAuth(
      (user, token) => {
        setAuthUserEmail(user.email);
        setAuthUserName(user.displayName);
        setHasToken(Boolean(token));

        if (!user.emailVerified) {
          setCloudUser(null);
          setCloudAuthReady(false);
          pushToast(
            'Conta Google sem e-mail verificado. A sincronização com a nuvem Firestore permanece bloqueada.'
          );
          return;
        }

        setCloudUser(user);
        const currentPayloads = splitStateToDomainPayloads(stateRef.current);
        const baseline: Partial<Record<SsnFirestoreDomainId, string>> = {};
        for (const domainId of FIRESTORE_DOMAIN_IDS) {
          baseline[domainId] = computePayloadFingerprint(currentPayloads[domainId]);
        }
        baselineLocalHashesRef.current = baseline;

        void ensureUserAccountRecords(user)
          .then((role) => {
            if (!active) return;
            setCloudUserRole(role);
            setCloudAuthReady(true);
          })
          .catch((err) => {
            if (!active) return;
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes('Quota exceeded')) {
              setFatalCloudError(err instanceof Error ? err : new Error(msg));
            } else {
              pushToast('Falha ao validar perfil na nuvem Firestore.');
            }
          });
      },
      () => {
        setAuthUserEmail(null);
        setAuthUserName(null);
        setHasToken(false);
        setDriveFiles([]);
        setCloudUser(null);
        setCloudUserRole('docente');
        setCloudAuthReady(false);
        domainVersionsRef.current = {};
        domainHashesRef.current = {};
        baselineLocalHashesRef.current = {};
        cloudExistingDomainsRef.current = new Set();
        handledSubmissionsRef.current = new Set();
        locallyAppliedSubmissionsRef.current = new Set();
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [pushToast]);

  // Real-time Cloud Firestore subscriptions (domains + public catalog + submission queue)
  useEffect(() => {
    if (!cloudAuthReady || !cloudUser) return;
    let cancelled = false;

    if (cloudUserRole === 'docente' || routeMode === 'form') {
      void loadPublicFormCatalog()
        .then((catalog) => {
          if (cancelled || !catalog) return;
          setState((prev) => {
            const existingByNorm = new Map(
              prev.docentes.map((d) => [chaveNormalizada(d.nome), d])
            );
            const usedDocIds = new Set(prev.docentes.map((d) => d.id).filter(Boolean));
            const nextDocentes = [...prev.docentes];
            (catalog.docentesAtivosNomes || []).forEach((nome) => {
              const key = chaveNormalizada(nome);
              if (!key || existingByNorm.has(key)) return;
              nextDocentes.push({
                id: allocateUniqueDocenteId('DOC-PUB', usedDocIds),
                nome,
                vinculo: 'efetivo',
                depto: 'SSN',
                ativo: true,
                cargoGestao: 'nenhum',
              });
            });
            const nextDisciplinas =
              catalog.disciplinasCatalogo && catalog.disciplinasCatalogo.length > 0
                ? catalog.disciplinasCatalogo
                : prev.disciplinasCatalogo;

            const next: UnifiedOperationsState = {
              ...prev,
              semestreAtivo: catalog.semestreAtivo || prev.semestreAtivo,
              docentes: nextDocentes,
              disciplinasCatalogo: nextDisciplinas,
            };
            const payloads = splitStateToDomainPayloads(next);
            const nextBase = { ...baselineLocalHashesRef.current };
            for (const domainId of FIRESTORE_DOMAIN_IDS) {
              nextBase[domainId] = computePayloadFingerprint(payloads[domainId]);
            }
            baselineLocalHashesRef.current = nextBase;
            return next;
          });
        })
        .catch((err) => {
          if (cancelled) return;
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('Quota exceeded')) {
            setFatalCloudError(err instanceof Error ? err : new Error(msg));
          }
        });
    }

    const readDomains = getAllowedReadDomainsForRole(cloudUserRole);
    const unsubDomains =
      readDomains.length > 0
        ? subscribeDomainSnapshots(readDomains, (domainId, payload, version) => {
            if (cancelled) return;
            if (!payload) {
              delete domainVersionsRef.current[domainId];
              cloudExistingDomainsRef.current.delete(domainId);
              return;
            }
            domainVersionsRef.current[domainId] = version;
            cloudExistingDomainsRef.current.add(domainId);

            const incomingFp = computePayloadFingerprint(payload);
            if (domainHashesRef.current[domainId] === incomingFp) return;

            setState((prev) => {
              const next = mergeDomainSnapshotsIntoState(prev, { [domainId]: payload });
              const normalizedFp = computePayloadFingerprint(
                splitStateToDomainPayloads(next)[domainId]
              );
              domainHashesRef.current[domainId] = normalizedFp;
              baselineLocalHashesRef.current[domainId] = normalizedFp;
              return next;
            });
          })
        : () => {};

    const unsubSubmissions =
      cloudUserRole === 'admin' || cloudUserRole === 'departamento'
        ? subscribePendingMapaSubmissions((items) => {
            if (cancelled) return;
            for (const sub of items) {
              if (handledSubmissionsRef.current.has(sub.submissionId)) continue;
              handledSubmissionsRef.current.add(sub.submissionId);
              if (!locallyAppliedSubmissionsRef.current.has(sub.submissionId)) {
                commitState(
                  (prev) => applyFormularioSubmission(prev, sub.resposta),
                  `Nova resposta recebida na nuvem: ${sub.docenteNome} (${sub.semestre}).`
                );
              }
              void markMapaSubmissionIntegrated(sub.submissionId).catch(() => {});
            }
          })
        : () => {};

    return () => {
      cancelled = true;
      unsubDomains();
      unsubSubmissions();
    };
  }, [cloudAuthReady, cloudUser, cloudUserRole, routeMode, commitState]);

  // Debounced persistence to 12 Bancos GAS (when running inside Apps Script)
  useEffect(() => {
    if (!isRunningInGas() || isRespondentUrl) return;
    const timer = window.setTimeout(() => {
      const payloads = splitStateToDomainPayloads(stateRef.current);
      const dirtyDbSet = new Set<string>();
      const changedDomains: Array<{ id: SsnFirestoreDomainId; fp: string }> = [];
      for (const domainId of FIRESTORE_DOMAIN_IDS) {
        const fp = computePayloadFingerprint(payloads[domainId]);
        const prevFp = domainHashesRef.current[domainId];
        if (typeof prevFp === 'string' && fp !== prevFp) {
          changedDomains.push({ id: domainId, fp });
          (FIRESTORE_DOMAIN_TO_GAS_DBS[domainId] || []).forEach((dbKey) => dirtyDbSet.add(dbKey));
        }
      }
      if (dirtyDbSet.size === 0) return;
      const dirtyDbs = Array.from(dirtyDbSet);
      setIsBackgroundSaving(true);
      void gasSaveDirtyDomains(stateRef.current, dirtyDbs)
        .then((res) => {
          if (res?.ok !== false) {
            changedDomains.forEach(({ id, fp }) => {
              domainHashesRef.current[id] = fp;
              baselineLocalHashesRef.current[id] = fp;
            });
            setLastSyncAt(new Date().toISOString());
            setPendingSyncCount(0);
          }
        })
        .catch(() => {
          // Mantém cópia local e permite sincronizar manualmente na aba Workspace
        })
        .finally(() => {
          setIsBackgroundSaving(false);
        });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [state, isRespondentUrl]);

  // Debounced incremental domain persistence (only changed writable domains; zero auto-seeding)
  useEffect(() => {
    if (isRunningInGas()) return;
    if (!cloudAuthReady || !cloudUser || !cloudUser.emailVerified) return;
    const writeDomains = getAllowedWriteDomainsForRole(cloudUserRole);
    if (writeDomains.length === 0) return;

    const timer = window.setTimeout(() => {
      const payloads = splitStateToDomainPayloads(stateRef.current);
      const dirtyDomains = writeDomains.filter((domainId) => {
        const currentFp = computePayloadFingerprint(payloads[domainId]);
        const remoteHash = domainHashesRef.current[domainId];
        if (typeof remoteHash === 'string') {
          return currentFp !== remoteHash;
        }
        const baselineHash = baselineLocalHashesRef.current[domainId];
        return typeof baselineHash === 'string' && currentFp !== baselineHash;
      });

      if (dirtyDomains.length === 0) return;

      setIsBackgroundSaving(true);
      void (async () => {
        for (const domainId of dirtyDomains) {
          const fp = computePayloadFingerprint(payloads[domainId]);
          const nextVer = await writeSingleDomainSnapshot({
            domainId,
            payload: payloads[domainId],
            currentVersion: domainVersionsRef.current[domainId] || 0,
            user: cloudUser,
          });
          domainVersionsRef.current[domainId] = nextVer;
          domainHashesRef.current[domainId] = fp;
          baselineLocalHashesRef.current[domainId] = fp;
          cloudExistingDomainsRef.current.add(domainId);

          if (
            domainId === 'config_cadastros' &&
            (cloudUserRole === 'admin' || cloudUserRole === 'departamento')
          ) {
            await syncPublicFormCatalog(cloudUser, stateRef.current);
          }
        }
        setPendingSyncCount(0);
      })()
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('Quota exceeded')) {
            setFatalCloudError(err instanceof Error ? err : new Error(msg));
          } else {
            pushToast('Alteração salva localmente; sincronização Firestore pendente.');
          }
        })
        .finally(() => {
          setIsBackgroundSaving(false);
        });
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [state, cloudAuthReady, cloudUser, cloudUserRole, pushToast]);

  // Global keyboard shortcuts (Ctrl+K, Ctrl+Z, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
          e.preventDefault();
          handleUndo();
        }
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setMobileNavOpen(false);
        setUnificacaoOpen(false);
        setTestLabOpen(false);
        setAccessModalOpen(false);
        setConfirmState((prev) => ({ ...prev, open: false }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo]);

  const accessControl = state.accessControl || DEFAULT_ACCESS_CONTROL_STATE;
  const activeKeyRecord = useMemo(
    () => accessControl.keys.find((k) => k.id === accessControl.activeKeyId),
    [accessControl.keys, accessControl.activeKeyId]
  );
  const effectiveAccessRole: AccessRole = isRespondentUrl
    ? 'docente_respondente'
    : accessControl.activeRole;
  const roleCapabilities = useMemo(
    () =>
      evaluateRoleCapabilities(
        effectiveAccessRole,
        state.concursosCertames,
        effectiveAccessRole === 'docente_respondente' ? undefined : activeKeyRecord
      ),
    [effectiveAccessRole, state.concursosCertames, activeKeyRecord]
  );

  useEffect(() => {
    if (
      roleCapabilities.allowedModules.length > 0 &&
      !roleCapabilities.allowedModules.includes(activeModule)
    ) {
      setActiveModule(roleCapabilities.allowedModules[0]);
    }
  }, [roleCapabilities.allowedModules, activeModule]);

  const availableSemestres = useMemo(() => {
    const set = new Set<string>(['2026.2', '2027.1', state.semestreAtivo]);
    Object.keys(state.semestreStatus || {}).forEach((s) => set.add(s));
    state.alocacoesGrade.forEach((a) => set.add(a.semestre));
    state.respostasFormulario.forEach((r) => set.add(r.semestre));
    return Array.from(set).sort();
  }, [state.semestreAtivo, state.semestreStatus, state.alocacoesGrade, state.respostasFormulario]);

  // Compute live Living Manuals & Cross-Project Alerts
  const stateWithLivingManuals = useMemo<UnifiedOperationsState>(() => {
    return {
      ...state,
      manuaisVivos: buildLivingManualSections(state.semestreAtivo, state),
    };
  }, [state]);

  const crossAlerts = useMemo(
    () => computeCrossProjectAlerts(stateWithLivingManuals),
    [stateWithLivingManuals]
  );

  const cmdItems = useMemo(
    () => (cmdOpen ? buildCommandSearchIndex(stateWithLivingManuals) : []),
    [cmdOpen, stateWithLivingManuals]
  );

  // Google Sign-In / Sign-Out
  const handleGoogleSignIn = async (options?: { skipAutoSync?: boolean }): Promise<string | null> => {
    if (isRunningInGas()) {
      const sess = getGasSessionContext();
      setAuthUserEmail(sess?.email || 'gas-session@id.uff.br');
      setHasToken(true);
      if (!options?.skipAutoSync) {
        await handleSyncSheets();
      }
      return 'gas-native-session';
    }
    setIsAuthLoading(true);
    try {
      const res = await googleSignIn();
      if (res) {
        setAuthUserEmail(res.user.email);
        setAuthUserName(res.user.displayName);
        setHasToken(true);
        if (options?.skipAutoSync || routeMode === 'form' || isRespondentUrl) {
          pushToast(`Conectado como ${res.user.email}.`);
        } else {
          pushToast(`Conectado ao Google Workspace como ${res.user.email}. Sincronizando planilhas...`);
          await handleSyncSheets(res.accessToken);
        }
        return res.accessToken;
      }
      return null;
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Autenticação cancelada ou bloqueada pelo navegador.'
      );
      return null;
    } finally {
      setIsAuthLoading(false);
    }
  };

  const runWithInlineGoogleAuth = async (onReady: () => void, notice: string) => {
    if (hasToken) {
      onReady();
      return;
    }
    pushToast(notice);
    const token = await handleGoogleSignIn({ skipAutoSync: true });
    if (token) {
      onReady();
    }
  };

  const handlePushAllToFirestore = async () => {
    if (isRunningInGas()) {
      setIsCloudSyncing(true);
      try {
        const res = await gasPushToFirestore(stateRef.current);
        if (!res.ok) {
          throw new Error(res.error || res.message || 'Falha ao publicar no Firestore via Apps Script.');
        }
        pushToast(
          res.message || `Base publicada no Firestore via Apps Script (${res.written || 0} domínios).`
        );
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Erro ao publicar no Firestore via Apps Script.');
      } finally {
        setIsCloudSyncing(false);
      }
      return;
    }
    if (!cloudUser || !cloudUser.emailVerified) {
      pushToast('Entre com sua conta Google verificada antes de publicar no Firestore.');
      return;
    }
    const writeDomains = getAllowedWriteDomainsForRole(cloudUserRole);
    if (writeDomains.length === 0) {
      pushToast('Seu perfil atual não possui permissão de escrita em domínios compartilhados.');
      return;
    }
    setIsCloudSyncing(true);
    try {
      const payloads = splitStateToDomainPayloads(stateRef.current);
      let written = 0;
      for (const domainId of writeDomains) {
        const fp = computePayloadFingerprint(payloads[domainId]);
        const nextVer = await writeSingleDomainSnapshot({
          domainId,
          payload: payloads[domainId],
          currentVersion: domainVersionsRef.current[domainId] || 0,
          user: cloudUser,
        });
        domainVersionsRef.current[domainId] = nextVer;
        domainHashesRef.current[domainId] = fp;
        baselineLocalHashesRef.current[domainId] = fp;
        cloudExistingDomainsRef.current.add(domainId);
        written += 1;
      }
      if (cloudUserRole === 'admin' || cloudUserRole === 'departamento') {
        await syncPublicFormCatalog(cloudUser, stateRef.current);
      }
      pushToast(`Base publicada no Firestore (${written} domínios sincronizados).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Quota exceeded')) {
        setFatalCloudError(err instanceof Error ? err : new Error(msg));
      } else {
        pushToast(msg || 'Erro ao publicar dados no Firestore.');
      }
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handlePullFromFirestore = async () => {
    if (isRunningInGas()) {
      setIsCloudSyncing(true);
      try {
        const res = await gasPullFromFirestore();
        if (!res.ok) {
          throw new Error(res.error || res.message || 'Falha ao consultar Firestore via Apps Script.');
        }
        if (res.statePatch) {
          commitState(
            (prev) => ({ ...prev, ...res.statePatch }),
            `Estado atualizado do Firestore via Apps Script (${res.count || 0} domínios).`
          );
          setLastSyncAt(new Date().toISOString());
        } else {
          pushToast(res.message || 'Nenhum domínio novo encontrado no Firestore.');
        }
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Erro ao ler Firestore via Apps Script.');
      } finally {
        setIsCloudSyncing(false);
      }
      return;
    }
    if (!cloudUser || !cloudUser.emailVerified) {
      pushToast('Entre com sua conta Google verificada antes de carregar do Firestore.');
      return;
    }
    setIsCloudSyncing(true);
    try {
      const res = await fetchAllAllowedDomainsOnce(cloudUserRole);
      if (res.count === 0) {
        pushToast('Nenhum domínio encontrado ainda no Firestore para este perfil.');
        return;
      }
      Object.entries(res.versions).forEach(([d, ver]) => {
        if (typeof ver === 'number') {
          domainVersionsRef.current[d as SsnFirestoreDomainId] = ver;
          cloudExistingDomainsRef.current.add(d as SsnFirestoreDomainId);
        }
      });
      setState((prev) => {
        const merged = mergeDomainSnapshotsIntoState(prev, res.snapshots);
        const normalizedPayloads = splitStateToDomainPayloads(merged);
        for (const domainId of Object.keys(res.snapshots) as SsnFirestoreDomainId[]) {
          const normFp = computePayloadFingerprint(normalizedPayloads[domainId]);
          domainHashesRef.current[domainId] = normFp;
          baselineLocalHashesRef.current[domainId] = normFp;
        }
        return merged;
      });
      pushToast(`Estado atualizado a partir do Firestore (${res.count} domínios).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Quota exceeded')) {
        setFatalCloudError(err instanceof Error ? err : new Error(msg));
      } else {
        pushToast(msg || 'Erro ao baixar dados do Firestore.');
      }
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await logout();
    setAuthUserEmail(null);
    setAuthUserName(null);
    setHasToken(false);
    setDriveFiles([]);
    setSyncStatusMessage(null);
    setLastSyncAt(null);
    setLastSyncReport([]);
    pushToast('Sessão Google encerrada.');
  };

  const handleRefreshDrive = async () => {
    if (isRunningInGas()) {
      setIsDriveLoading(true);
      try {
        const res = await gasListDriveFiles('');
        const files = res?.files || [];
        setDriveFiles(files);
        setSyncStatusMessage(`${files.length} arquivos localizados no Google Drive (Apps Script).`);
        pushToast(`Google Drive sincronizado via Apps Script (${files.length} arquivos).`);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Falha ao consultar Google Drive.');
      } finally {
        setIsDriveLoading(false);
      }
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      pushToast('Entre com sua conta Google antes de listar o Drive.');
      return;
    }
    setIsDriveLoading(true);
    try {
      const files = await listDriveWorkspaceFiles(token);
      setDriveFiles(files);
      setSyncStatusMessage(`${files.length} arquivos localizados no Google Drive.`);
      pushToast(`Google Drive sincronizado (${files.length} arquivos).`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Falha ao consultar Google Drive.');
    } finally {
      setIsDriveLoading(false);
    }
  };

  const applyMapaRawTabsToState = (rawTabs: Record<string, string[][]>) => {
    const parsed = parseMapaSpreadsheetTabs(rawTabs, stateWithLivingManuals);
    if (parsed.abasLidas.length === 0) return parsed;
    commitState(
      (prev) => ({
        ...prev,
        ...parsed.patch,
        atividadesRecentes: [
          {
            id: `ACT-${Date.now()}`,
            timestamp: new Date().toISOString(),
            regra: 'Mapa de Produção · Google Sheets',
            detalhe: `Importadas ${parsed.abasLidas.length} abas (${parsed.counts.respostas} respostas, ${parsed.counts.disciplinas} disciplinas, ${parsed.counts.validacoes} validações) · Semestres: ${parsed.semestresDetectados.join(', ') || prev.semestreAtivo}.`,
            ator: authUserEmail || 'ssn.ess@id.uff.br',
            modulo: 'mapa-form',
          },
          ...prev.atividadesRecentes.slice(0, 19),
        ],
      }),
      `Mapa real importado (${parsed.counts.respostas} respostas, ${parsed.counts.disciplinas} disciplinas).`
    );
    return parsed;
  };

  const handleSyncSheets = async (explicitToken?: string) => {
    if (isRunningInGas()) {
      setIsSyncingSheets(true);
      try {
        const res = await gasSyncLinkedSheetsToMaster();
        const boot = await gasGetBootstrapData(true);
        if (boot?.database?.state) {
          const nextStateRaw = boot.database.state;
          commitState((prev) => ({
            ...prev,
            ...(nextStateRaw as Partial<UnifiedOperationsState>),
            sheetIds: { ...prev.sheetIds, ...(nextStateRaw.sheetIds || {}) },
          }));
        }
        const nowIso = new Date().toISOString();
        setLastSyncAt(nowIso);
        const summary = `Apps Script nativo: ${(res.importedSummaries || []).join(' | ') || 'Sincronização concluída'}`;
        setSyncStatusMessage(summary);
        pushToast('Sincronização real concluída via Google Apps Script (12 Bancos).');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao ler planilhas via Apps Script.';
        setSyncStatusMessage(`Erro Apps Script: ${msg}`);
        pushToast(msg);
      } finally {
        setIsSyncingSheets(false);
      }
      return;
    }
    const token = explicitToken || (await getAccessToken());
    if (!token) {
      pushToast('Entre com sua conta Google para ler as planilhas.');
      return;
    }
    setIsSyncingSheets(true);
    try {
      const res = await syncLinkedSpreadsheets(token, state.sheetIds);
      setLastSyncReport(res.report);
      const nowIso = new Date().toISOString();
      setLastSyncAt(nowIso);

      let importedSummaries: string[] = [];
      commitState((prev) => {
        const merged = mergeLinkedSpreadsheetsIntoState(prev, res.rawByKey, authUserEmail);
        importedSummaries = merged.importedSummaries;
        return merged.nextState;
      });

      const okCount = res.report.filter((r) => r.ok).length;
      const summary = `${okCount}/${res.report.length} planilha(s) lidas · ${
        importedSummaries.join(' | ') || res.details.slice(0, 3).join(' | ')
      }`;
      setSyncStatusMessage(summary);
      pushToast(`Sincronização real concluída (${okCount} planilha(s) conectadas).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao ler planilhas.';
      setSyncStatusMessage(`Erro Workspace: ${msg}`);
      pushToast(msg);
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleSyncMapaReal = async () => {
    const token = await getAccessToken();
    if (!token) {
      pushToast('Conecte sua conta Google (@id.uff.br) em "Conectar Google" para importar o Mapa real.');
      return;
    }
    const mapaId = extractGoogleResourceId(state.sheetIds.mapaId || '');
    if (!mapaId) {
      pushToast('Informe o ID da planilha do Mapa de Produção na aba Google Workspace.');
      return;
    }
    setIsSyncingSheets(true);
    try {
      const mapaRes = await fetchMapaProducaoRawTabs(token, mapaId);
      const parsed = applyMapaRawTabsToState(mapaRes.rawTabs);
      setLastSyncAt(new Date().toISOString());
      setSyncStatusMessage(
        `Mapa "${mapaRes.title}": ${parsed.abasLidas.length} abas lidas (${parsed.counts.respostas} respostas, ${parsed.counts.disciplinas} disciplinas).`
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Falha ao importar planilha do Mapa de Produção.');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleRequestPushPlanejamento = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de gravar no Google Sheets.');
      return;
    }
    const alvoBase = extractGoogleResourceId(state.sheetIds.baseId || '') || '(será criada nova Base no Drive)';
    const alvoFila = extractGoogleResourceId(state.sheetIds.filaId || '') || '(Fila não vinculada)';
    setConfirmState({
      open: true,
      title: 'Enviar Planejamento & Fila de Optativas ao Google Sheets?',
      description:
        'A Grade Unificada (Aulas), Semestres, Salas, Checklist e a ordem atual da Fila de Optativas serão gravados nas planilhas vinculadas.',
      affectedItems: [
        `Planilha Base: ${alvoBase} (${state.alocacoesGrade.length} aulas)`,
        `Planilha Fila de Optativas: ${alvoFila} (${state.filaOptativas.length} docentes)`,
      ],
      actionType: 'push-planejamento',
      isBusy: false,
    });
  };

  const handleRequestPushPatrimonio = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de gravar no Google Sheets.');
      return;
    }
    const alvo = extractGoogleResourceId(state.sheetIds.patrimonioId || '');
    if (!alvo) {
      pushToast('Informe o ID da Planilha de Patrimônio & Compras na aba Google Workspace.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Enviar Patrimônio & Lista de Compras ao Google Sheets?',
      description:
        'Os bens patrimoniais (restritos à Sala 516 e Sala da Chefia SSN) e os itens de compras serão gravados na planilha oficial.',
      affectedItems: [
        `Planilha: ${alvo}`,
        `${sanitizePatrimonioBens(state.patrimonioBens || []).length} bem(ns) e ${(state.patrimonioCompras || []).length} item(ns) de compra`,
      ],
      actionType: 'push-patrimonio',
      isBusy: false,
    });
  };

  const handleRequestPushSei = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de gravar no Google Sheets.');
      return;
    }
    const alvo = extractGoogleResourceId(state.sheetIds.seiId || '');
    if (!alvo) {
      pushToast('Informe o ID da Planilha de Processos SEI na aba Google Workspace.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Enviar Processos SEI ao Google Sheets?',
      description:
        'A lista atualizada de processos SEI, vistos, ciências e encaminhamentos será gravada na planilha SEI vinculada.',
      affectedItems: [`Planilha SEI: ${alvo}`, `${state.sei.length} processo(s) registrado(s)`],
      actionType: 'push-sei',
      isBusy: false,
    });
  };

  const handleRequestPushDts = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de gravar no Google Sheets.');
      return;
    }
    const alvo = extractGoogleResourceId(state.sheetIds.dtsId || '');
    if (!alvo) {
      pushToast('Informe o ID da Planilha de DTSs & Comissões na aba Google Workspace.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Enviar DTSs & Comissões ao Google Sheets?',
      description:
        'Todas as DTSs cadastradas (EM CONSTRUÇÃO, ENVIADA e PUBLICADA) serão gravadas na planilha vinculada.',
      affectedItems: [`Planilha DTS: ${alvo}`, `${(state.dtsPublicacoes || []).length} DTS(s)`],
      actionType: 'push-dts',
      isBusy: false,
    });
  };

  const handleRequestPushScdp = () => {
    void runWithInlineGoogleAuth(() => {
      const alvo = extractGoogleResourceId(state.sheetIds.scdpId || '');
      if (!alvo) {
        pushToast('Informe o ID da Planilha de Controle SCDP na aba Google Workspace.');
        return;
      }
      setConfirmState({
        open: true,
        title: 'Enviar Controle SCDP ao Google Sheets?',
        description:
          'Os registros de afastamentos, prorrogações e pendências PCDP/SEI serão gravados na planilha vinculada (Zero-PII).',
        affectedItems: [`Planilha SCDP: ${alvo}`, `${(state.scdp || []).length} registro(s)`],
        actionType: 'push-scdp',
        isBusy: false,
      });
    }, 'Conecte sua conta Google na janela aberta para enviar o SCDP ao Sheets.');
  };

  const handleRequestPushAfastamentos = () => {
    void runWithInlineGoogleAuth(() => {
      const alvo = extractGoogleResourceId(state.sheetIds.afastId || '');
      if (!alvo) {
        pushToast('Informe o ID da Planilha de Afastamentos & Licenças na aba Google Workspace.');
        return;
      }
      setConfirmState({
        open: true,
        title: 'Equalizar e Salvar Afastamentos no Google Sheets?',
        description:
          'Todos os nomes curtos serão substituídos pelo nome completo canônico cadastrado (Zero-PII) na aba principal de Afastamentos.',
        affectedItems: [
          `Planilha Afastamentos: ${alvo}`,
          `${(state.afastamentos || []).length} registro(s) com nomes completos equalizados`,
        ],
        actionType: 'push-afastamentos',
        isBusy: false,
      });
    }, 'Conecte sua conta Google na janela aberta para salvar Afastamentos no Sheets.');
  };

  const handleRequestPushPlenarias = () => {
    void runWithInlineGoogleAuth(() => {
      const alvo = extractGoogleResourceId(state.sheetIds.plenariasId || '');
      if (!alvo) {
        pushToast('Informe o ID da Planilha de Plenárias na aba Google Workspace.');
        return;
      }
      const anos = Object.keys(state.plenarias || {}).sort((a, b) => Number(b) - Number(a));
      setConfirmState({
        open: true,
        title: 'Enviar Presença em Plenárias ao Google Sheets?',
        description:
          'Cada exercício será gravado em sua aba anual (Zero-PII), mantendo a lista de efetivos e substitutos.',
        affectedItems: [
          `Planilha Plenárias: ${alvo}`,
          `${anos.length} exercício(s): ${anos.join(', ') || 'nenhum'}`,
        ],
        actionType: 'push-plenarias',
        isBusy: false,
      });
    }, 'Conecte sua conta Google na janela aberta para enviar as Plenárias ao Sheets.');
  };

  const handleRequestPushEmentas = () => {
    void runWithInlineGoogleAuth(() => {
      const alvo = extractGoogleResourceId(state.sheetIds.ementasId || '');
      if (!alvo) {
        pushToast('Informe o ID da Planilha de Ementas na aba Google Workspace.');
        return;
      }
      setConfirmState({
        open: true,
        title: 'Enviar Controle de Ementas ao Google Sheets?',
        description:
          'A lista de ementas, turmas e situação de entrega será gravada na planilha vinculada mantendo a coluna SIAPE em branco (Zero-PII).',
        affectedItems: [`Planilha Ementas: ${alvo}`, `${(state.ementas || []).length} registro(s)`],
        actionType: 'push-ementas',
        isBusy: false,
      });
    }, 'Conecte sua conta Google na janela aberta para enviar Ementas ao Sheets.');
  };

  const handleRequestPushFuncional = () => {
    void runWithInlineGoogleAuth(() => {
      const alvo = extractGoogleResourceId(state.sheetIds.funcionalId || '');
      if (!alvo) {
        pushToast('Informe o ID da Planilha de Acompanhamento Funcional na aba Google Workspace.');
        return;
      }
      setConfirmState({
        open: true,
        title: 'Enviar Acompanhamento Funcional ao Google Sheets?',
        description:
          'Os registros de níveis, datas de progressão e situação de vencimento serão gravados na planilha vinculada (Zero-PII).',
        affectedItems: [`Planilha Funcional: ${alvo}`, `${(state.funcional || []).length} docente(s)`],
        actionType: 'push-funcional',
        isBusy: false,
      });
    }, 'Conecte sua conta Google na janela aberta para enviar o controle Funcional ao Sheets.');
  };

  const handleRequestPushMapa = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de gravar no Google Sheets.');
      return;
    }
    const alvo = extractGoogleResourceId(state.sheetIds.mapaId || '');
    if (!alvo) {
      pushToast('Informe o ID da Planilha do Mapa de Produção na aba Google Workspace.');
      return;
    }
    const manuais = (state.mapaEntregas || []).filter((e) => e.origem === 'Validacao Manual');
    setConfirmState({
      open: true,
      title: 'Salvar Validações Manuais na Planilha do Mapa?',
      description:
        'As validações manuais registradas na plataforma serão gravadas na aba Validações do Mapa de Produção (Zero-PII).',
      affectedItems: [`Planilha Mapa: ${alvo}`, `${manuais.length} validação(ões) manual(is)`],
      actionType: 'push-mapa',
      isBusy: false,
    });
  };

  const handleRequestCreateMasterSheet = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de criar a Planilha Mestre no Drive.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Criar Planilha Google Mestre Única (38 Abas)?',
      description:
        'Será criada no seu Google Drive uma planilha relacional completa unificando todas as decisões, regras Zero-PII, cadastros, grade, Mapa, SEI, SCDP, DTS, Plenárias, Concursos (8 fases), GEDOC e Patrimônio, com fórmulas ao vivo no Dashboard.',
      affectedItems: [
        `Título: Departamento SSN Integrado — Planilha Mestre Única (${state.semestreAtivo})`,
        `${MASTER_SHEET_TABS.length} abas estruturadas + formatação institucional + validações dropdown`,
        `${state.docentes.length} docentes · ${state.alocacoesGrade.length} aulas · ${state.respostasFormulario.length} respostas · ${state.sei.length} SEI`,
      ],
      actionType: 'create-master',
      isBusy: false,
    });
  };

  const handleRequestPushMasterSheet = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de gravar na Planilha Mestre.');
      return;
    }
    const alvo = extractGoogleResourceId(state.sheetIds.masterId || '');
    if (!alvo) {
      handleRequestCreateMasterSheet();
      return;
    }
    setConfirmState({
      open: true,
      title: 'Atualizar Planilha Google Mestre (38 Abas)?',
      description:
        'Todas as 38 abas relacionais da Planilha Mestre vinculada serão reescritas com os dados atuais da plataforma, preservando Zero-PII e recalculando fórmulas do Dashboard, Projeções e Concursos.',
      affectedItems: [
        `Planilha Mestre ID: ${alvo}`,
        `${MASTER_SHEET_TABS.length} abas relacionais atualizadas em lote`,
      ],
      actionType: 'push-master',
      isBusy: false,
    });
  };

  const handleRequestPullMasterSheet = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de restaurar da Planilha Mestre.');
      return;
    }
    const alvo = extractGoogleResourceId(state.sheetIds.masterId || '');
    if (!alvo) {
      pushToast('Informe ou vincule o ID da Planilha Google Mestre antes de restaurar.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Restaurar Sistema Integral da Planilha Mestre?',
      description:
        'O estado atual na plataforma será substituído pelos dados lidos das 38 abas da Planilha Mestre no Google Drive (cadastros, grade, Mapa, SEI, SCDP, DTS, Plenárias, Concursos, GEDOC e Patrimônio).',
      affectedItems: [
        `Origem: Planilha Mestre ${alvo}`,
        'Todas as coleções do aplicativo serão sincronizadas com a planilha',
      ],
      actionType: 'pull-master',
      isBusy: false,
    });
  };

  const handleRequestIntegrateAllToMaster = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de integrar as planilhas à Planilha Mestre.');
      return;
    }
    const masterId = extractGoogleResourceId(state.sheetIds.masterId || '');
    setConfirmState({
      open: true,
      title: 'Integrar Todas as Planilhas do Projeto → Planilha Mestre?',
      description:
        'A plataforma lerá todas as planilhas vinculadas no Google Drive (Mapa, Base, Fila, Afastamentos, Cadastros, SEI, SCDP, DTS, Plenárias, Ementas, Funcional, Patrimônio e GEDOC), consolidará os dados sem duplicidades nem PII e atualizará todas as 38 abas da Planilha Mestre.',
      affectedItems: [
        masterId
          ? `Planilha Mestre destino: ${masterId}`
          : 'Planilha Mestre destino: será criada automaticamente no seu Drive',
        'Fontes conectadas: Mapa, Base, Fila Optativas, Afastamentos, Cadastros, SEI, SCDP, DTS, Plenárias, Ementas, Funcional, Patrimônio e GEDOC',
      ],
      actionType: 'integrate-all-to-master',
      isBusy: false,
    });
  };

  const handleRequestDistributeMasterToLinked = () => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de propagar dados às planilhas vinculadas.');
      return;
    }
    const targets: string[] = [];
    if (extractGoogleResourceId(state.sheetIds.baseId || '')) targets.push('Planejamento Base (Aulas, Salas, Semestres, Checklist)');
    else targets.push('Planejamento Base (será criada no Drive)');
    if (extractGoogleResourceId(state.sheetIds.filaId || '')) targets.push('Fila de Optativas');
    if (extractGoogleResourceId(state.sheetIds.mapaId || '')) targets.push('Mapa de Produção (Validações)');
    if (extractGoogleResourceId(state.sheetIds.patrimonioId || '')) targets.push('Patrimônio & Compras');
    if (extractGoogleResourceId(state.sheetIds.seiId || '')) targets.push('Processos SEI');
    if (extractGoogleResourceId(state.sheetIds.dtsId || '')) targets.push('DTSs & Comissões');
    if (extractGoogleResourceId(state.sheetIds.scdpId || '')) targets.push('Controle SCDP');
    if (extractGoogleResourceId(state.sheetIds.plenariasId || '')) targets.push('Presença em Plenárias');
    if (extractGoogleResourceId(state.sheetIds.ementasId || '')) targets.push('Controle de Ementas');
    if (extractGoogleResourceId(state.sheetIds.funcionalId || '')) targets.push('Acompanhamento Funcional');

    setConfirmState({
      open: true,
      title: 'Propagar Planilha Mestre / Plataforma → Planilhas do Projeto?',
      description:
        'Os dados consolidados da plataforma e da Planilha Mestre serão gravados nas planilhas setoriais vinculadas (respeitando Zero-PII).',
      affectedItems: targets,
      actionType: 'distribute-master-to-linked',
      isBusy: false,
    });
  };

  const handleReadGoogleDoc = async (documentId: string) => {
    if (isRunningInGas()) {
      setIsDocLoading(true);
      try {
        const res = await gasReadGoogleDoc(documentId);
        if (!res.ok || !res.document) {
          throw new Error(res.error || 'Falha ao ler documento do Google Docs no Apps Script.');
        }
        setActiveDocPreview(res.document);
        setSyncStatusMessage(`Google Doc lido: "${res.document.title}" (${res.document.wordCount} palavras).`);
        pushToast(`Documento "${res.document.title}" carregado do Google Docs.`);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Falha ao ler documento do Google Docs.');
      } finally {
        setIsDocLoading(false);
      }
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      pushToast('Entre com sua conta Google antes de ler documentos do Google Docs.');
      return;
    }
    setIsDocLoading(true);
    try {
      const preview = await readGoogleDocument(token, documentId);
      setActiveDocPreview(preview);
      setSyncStatusMessage(`Google Doc lido: "${preview.title}" (${preview.wordCount} palavras).`);
      pushToast(`Documento "${preview.title}" carregado do Google Docs.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Falha ao ler documento do Google Docs.');
    } finally {
      setIsDocLoading(false);
    }
  };

  const handleRequestCreateGoogleDoc = (title: string, bodyText: string) => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de gerar documentos no Google Docs.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Criar Documento no Google Docs?',
      description:
        'Será criado um novo documento Google Docs na sua conta conectada com o conteúdo consolidado da plataforma.',
      affectedItems: [
        `Título: ${title}`,
        `Tamanho aproximado: ${bodyText.split('\n').length} linhas`,
      ],
      actionType: 'create-doc',
      docTitle: title,
      docText: bodyText,
      isBusy: false,
    });
  };

  const handleRequestAppendGoogleDoc = (
    documentId: string,
    docTitle: string,
    textToAppend: string
  ) => {
    if (!hasToken) {
      pushToast('Conecte sua conta Google Workspace antes de editar documentos no Google Docs.');
      return;
    }
    setConfirmState({
      open: true,
      title: `Anexar Registro em "${docTitle}"?`,
      description:
        'O texto informado será inserido ao final do documento selecionado no Google Docs.',
      affectedItems: [
        `Documento ID: ${documentId}`,
        `Trecho: ${textToAppend.slice(0, 120)}${textToAppend.length > 120 ? '...' : ''}`,
      ],
      actionType: 'append-doc',
      docId: documentId,
      docTitle,
      docText: textToAppend,
      isBusy: false,
    });
  };

  const handleConfirmedWorkspaceWrite = async () => {
    if (isRunningInGas()) {
      setConfirmState((p) => ({ ...p, isBusy: true }));
      try {
        if (confirmState.actionType === 'create-doc') {
          const created = await gasCreateGoogleDoc(
            confirmState.docTitle || `Departamento SSN Integrado · ${state.semestreAtivo}`,
            confirmState.docText || ''
          );
          if (!created.ok) throw new Error(created.error || 'Falha ao criar Google Doc.');
          if (created.documentId) {
            const readRes = await gasReadGoogleDoc(created.documentId);
            if (readRes.ok && readRes.document) {
              setActiveDocPreview(readRes.document);
            } else {
              const fallbackText = confirmState.docText || '';
              setActiveDocPreview({
                documentId: created.documentId,
                title: created.title || 'Documento Oficial',
                contentText: fallbackText,
                headings: [],
                wordCount: fallbackText.trim() ? fallbackText.trim().split(/\s+/).length : 0,
                loadedAt: new Date().toISOString(),
                documentUrl: created.url || `https://docs.google.com/document/d/${encodeURIComponent(created.documentId)}/edit`,
              });
            }
          }
          setActiveModule('workspace');
          pushToast(`Documento "${created.title || 'Google Doc'}" criado via Apps Script.`);
        } else if (confirmState.actionType === 'append-doc' && confirmState.docId) {
          const appRes = await gasAppendGoogleDoc(confirmState.docId, confirmState.docText || '');
          if (!appRes.ok) throw new Error(appRes.error || 'Falha ao anexar ao Google Doc.');
          const readRes = await gasReadGoogleDoc(confirmState.docId);
          if (readRes.ok && readRes.document) {
            setActiveDocPreview(readRes.document);
          }
          pushToast('Registro anexado ao Google Doc via Apps Script.');
        } else {
          await gasSaveDirtyDomains(stateRef.current, [
            'DB01', 'DB02', 'DB03', 'DB04', 'DB05', 'DB06',
            'DB07', 'DB08', 'DB09', 'DB10', 'DB11', 'DB12',
          ]);
          const pushRes = await gasPushMasterToLinkedSheets();
          const okCount = (pushRes.results || []).filter((r) => r.ok).length;
          setLastSyncAt(new Date().toISOString());
          setSyncStatusMessage(`Gravação Apps Script concluída (${okCount} planilha(s) atualizadas).`);
          pushToast(`Planilhas vinculadas atualizadas via Apps Script (${okCount}).`);
        }
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Erro ao gravar via Apps Script.');
      } finally {
        setConfirmState({
          open: false,
          title: '',
          description: '',
          affectedItems: [],
          actionType: null,
          isBusy: false,
        });
      }
      return;
    }

    const token = await getAccessToken();
    if (!token) {
      setConfirmState((p) => ({ ...p, open: false }));
      pushToast('Sessão Google expirada. Faça login novamente.');
      return;
    }
    setConfirmState((p) => ({ ...p, isBusy: true }));
    try {
      if (confirmState.actionType === 'create-base') {
        const created = await createConsolidatedOperationsSheet(token, stateWithLivingManuals);
        commitState(
          (prev) => ({
            ...prev,
            sheetIds: { ...prev.sheetIds, baseId: created.spreadsheetId },
          }),
          'Nova Planilha Base criada e vinculada no Google Drive.'
        );
        setSyncStatusMessage(`Planilha Base criada: ${created.spreadsheetId}`);
      } else if (confirmState.actionType === 'write-checklists') {
        const targetId = state.sheetIds.baseId || state.sheetIds.seiId;
        if (!targetId) {
          throw new Error('Configure o ID da Base Integrada ou crie uma nova planilha antes de gravar.');
        }
        await writeChecklistsToSpreadsheet(token, targetId, state.checklists);
        setSyncStatusMessage(`Checklists gravados na planilha ${targetId}.`);
        pushToast('Checklists gravados no Google Sheets com sucesso.');
      } else if (confirmState.actionType === 'push-planejamento') {
        const resBase = await pushPlanejamentoBaseToSheet(
          token,
          state.sheetIds.baseId || '',
          stateWithLivingManuals
        );
        if (resBase.created) {
          commitState((prev) => ({
            ...prev,
            sheetIds: { ...prev.sheetIds, baseId: resBase.spreadsheetId },
          }));
        }
        const filaId = extractGoogleResourceId(state.sheetIds.filaId || '');
        if (filaId) {
          await pushFilaOptativasToSheet(token, filaId, state.filaOptativas);
        }
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage(
          `Planejamento salvo no Sheets (Base: ${resBase.spreadsheetId}${filaId ? ` · Fila: ${filaId}` : ''}).`
        );
        pushToast('Planejamento (Grade, Salas e Fila de Optativas) salvo no Google Sheets.');
      } else if (confirmState.actionType === 'push-patrimonio') {
        await pushPatrimonioToSheet(
          token,
          state.sheetIds.patrimonioId || '',
          state.patrimonioBens || [],
          state.patrimonioCompras || []
        );
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage('Patrimônio & Compras gravados no Google Sheets.');
        pushToast('Patrimônio & Compras salvos no Google Sheets.');
      } else if (confirmState.actionType === 'push-sei') {
        await pushSeiToSheet(token, state.sheetIds.seiId || '', state.sei);
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage('Processos SEI gravados no Google Sheets.');
        pushToast('Processos SEI salvos no Google Sheets.');
      } else if (confirmState.actionType === 'push-dts') {
        await pushDtsToSheet(token, state.sheetIds.dtsId || '', state.dtsPublicacoes || []);
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage('DTSs & Comissões gravados no Google Sheets.');
        pushToast('DTSs & Comissões salvos no Google Sheets.');
      } else if (confirmState.actionType === 'push-scdp') {
        await pushScdpToSheet(token, state.sheetIds.scdpId || '', state.scdp || []);
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage('Controle SCDP gravado no Google Sheets.');
        pushToast('Controle SCDP salvo no Google Sheets.');
      } else if (confirmState.actionType === 'push-afastamentos') {
        await pushAfastamentosToSheet(
          token,
          state.sheetIds.afastId || '',
          state.afastamentos || [],
          state.docenteAliasMap,
          state.docentes
        );
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage('Afastamentos & Licenças equalizados e gravados no Google Sheets.');
        pushToast('Afastamentos salvos no Google Sheets com nomes completos.');
      } else if (confirmState.actionType === 'push-plenarias') {
        const resPlen = await pushPlenariasToSheet(
          token,
          state.sheetIds.plenariasId || '',
          state.plenarias || {}
        );
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage(`Plenárias gravadas no Google Sheets (${resPlen.tabsWritten} exercício(s)).`);
        pushToast(`Plenárias salvas no Google Sheets (${resPlen.tabsWritten} exercício(s)).`);
      } else if (confirmState.actionType === 'push-ementas') {
        await pushEmentasToSheet(token, state.sheetIds.ementasId || '', state.ementas || []);
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage('Controle de Ementas gravado no Google Sheets (Zero-PII).');
        pushToast('Controle de Ementas salvo no Google Sheets.');
      } else if (confirmState.actionType === 'push-funcional') {
        await pushFuncionalToSheet(token, state.sheetIds.funcionalId || '', state.funcional || []);
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage('Acompanhamento Funcional gravado no Google Sheets.');
        pushToast('Acompanhamento Funcional salvo no Google Sheets.');
      } else if (confirmState.actionType === 'push-mapa') {
        await pushMapaValidacoesToSheet(
          token,
          state.sheetIds.mapaId,
          state.mapaEntregas || [],
          state.semestreAtivo
        );
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage('Validações do Mapa gravadas no Google Sheets.');
        pushToast('Validações do Mapa salvas no Google Sheets.');
      } else if (confirmState.actionType === 'create-master') {
        const created = await createMasterDatabaseSpreadsheet(
          token,
          stateWithLivingManuals,
          (createdId) =>
            commitState((prev) => ({
              ...prev,
              sheetIds: { ...prev.sheetIds, masterId: createdId },
            }))
        );
        commitState(
          (prev) => ({
            ...prev,
            sheetIds: { ...prev.sheetIds, masterId: created.spreadsheetId },
            atividadesRecentes: [
              {
                id: `ACT-MASTER-CREATE-${Date.now()}`,
                timestamp: new Date().toISOString(),
                regra: 'Planilha Mestre Única · Criação',
                detalhe: `Planilha Mestre (${created.tabsCount} abas) criada no Drive: ${created.spreadsheetId}.`,
                ator: authUserEmail || 'ssn.ess@id.uff.br',
                modulo: 'workspace',
              },
              ...prev.atividadesRecentes.slice(0, 19),
            ],
          }),
          `Planilha Google Mestre (${created.tabsCount} abas) criada e vinculada no Drive.`
        );
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage(`Planilha Mestre criada (${created.tabsCount} abas): ${created.spreadsheetId}`);
      } else if (confirmState.actionType === 'push-master') {
        const res = await pushMasterDatabaseToSheet(
          token,
          state.sheetIds.masterId || '',
          stateWithLivingManuals
        );
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage(`Planilha Mestre atualizada (${res.tabsWritten} abas): ${res.spreadsheetId}`);
        pushToast(`Todas as ${res.tabsWritten} abas da Planilha Mestre foram atualizadas com sucesso.`);
      } else if (confirmState.actionType === 'pull-master') {
        const pulled = await pullMasterDatabaseFromSheet(
          token,
          state.sheetIds.masterId || '',
          stateWithLivingManuals
        );
        commitState(
          () => ({
            ...pulled.nextState,
            atividadesRecentes: [
              {
                id: `ACT-MASTER-PULL-${Date.now()}`,
                timestamp: new Date().toISOString(),
                regra: 'Planilha Mestre Única · Restauração',
                detalhe: `Sistema restaurado de "${pulled.title}" (${pulled.tabsReadCount} abas lidas).`,
                ator: authUserEmail || 'ssn.ess@id.uff.br',
                modulo: 'workspace',
              },
              ...(pulled.nextState.atividadesRecentes || []).slice(0, 19),
            ],
          }),
          `Sistema restaurado da Planilha Mestre (${pulled.tabsReadCount} abas lidas).`
        );
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage(`Restauração concluída de "${pulled.title}" (${pulled.tabsReadCount} abas).`);
      } else if (confirmState.actionType === 'integrate-all-to-master') {
        const integrated = await integrateAllProjectSheetsWithMaster(
          token,
          stateWithLivingManuals,
          authUserEmail,
          (createdId) =>
            commitState((prev) => ({
              ...prev,
              sheetIds: { ...prev.sheetIds, masterId: createdId },
            }))
        );
        setLastSyncReport(integrated.syncResult.report);
        commitState(
          () => integrated.nextState,
          `Integração completa concluída: ${integrated.syncResult.syncedCount} planilha(s) consolidadas e ${integrated.tabsWritten} abas atualizadas na Planilha Mestre.`
        );
        setLastSyncAt(new Date().toISOString());
        setSyncStatusMessage(
          `Integração completa (${integrated.syncResult.syncedCount}/${integrated.syncResult.report.length} planilhas → ${integrated.tabsWritten} abas da Mestre ${integrated.masterSpreadsheetId}): ${
            integrated.importedSummaries.join(' | ') || 'Dados consolidados'
          }`
        );
      } else if (confirmState.actionType === 'distribute-master-to-linked') {
        const dist = await distributeMasterToLinkedSheets(token, stateWithLivingManuals);
        if (dist.createdBaseId) {
          const newBaseId = dist.createdBaseId;
          commitState((prev) => ({
            ...prev,
            sheetIds: { ...prev.sheetIds, baseId: newBaseId },
          }));
        }
        const okItems = dist.results.filter((r) => r.ok);
        const failItems = dist.results.filter((r) => !r.ok);
        setLastSyncAt(new Date().toISOString());
        if (failItems.length > 0 && okItems.length === 0) {
          throw new Error(failItems.map((f) => `${f.label}: ${f.detail}`).join(' | '));
        }
        const statusMsg = `Propagação Mestre → Planilhas: ${okItems.length}/${dist.results.length} atualizadas (${okItems
          .map((o) => o.label.split(' ')[0])
          .join(', ')})${
          failItems.length > 0 ? ` · Falhas: ${failItems.map((f) => `${f.label} (${f.detail})`).join('; ')}` : ''
        }.`;
        setSyncStatusMessage(statusMsg);
        pushToast(statusMsg);
      } else if (confirmState.actionType === 'create-doc') {
        const createdDoc = await createGoogleDocument(
          token,
          confirmState.docTitle || `Departamento SSN Integrado · ${state.semestreAtivo}`,
          confirmState.docText || ''
        );
        const preview = await readGoogleDocument(token, createdDoc.documentId);
        setActiveDocPreview(preview);
        setActiveModule('workspace');
        setSyncStatusMessage(`Google Doc criado: "${createdDoc.title}" (${createdDoc.documentId}).`);
        pushToast(`Documento "${createdDoc.title}" criado no Google Docs.`);
      } else if (confirmState.actionType === 'append-doc' && confirmState.docId) {
        const updatedDoc = await appendToGoogleDocument(
          token,
          confirmState.docId,
          confirmState.docText || ''
        );
        setActiveDocPreview(updatedDoc);
        setSyncStatusMessage(`Google Doc atualizado: "${updatedDoc.title}".`);
        pushToast(`Registro anexado ao Google Doc "${updatedDoc.title}".`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao gravar no Google Workspace.';
      setSyncStatusMessage(`Erro Workspace: ${msg}`);
      pushToast(msg);
    } finally {
      setConfirmState({
        open: false,
        title: '',
        description: '',
        affectedItems: [],
        actionType: null,
        isBusy: false,
      });
    }
  };

  // Domain action handlers
  const handleToggleChecklist = (id: string) => {
    commitState(
      (prev) => ({
        ...prev,
        checklists: prev.checklists.map((c) =>
          c.id === id
            ? {
                ...c,
                concluido: !c.concluido,
                concluidoEm: !c.concluido ? new Date().toISOString().slice(0, 10) : undefined,
                concluidoPor: !c.concluido ? authUserEmail || managerSessionEmail || 'Equipe SSN' : undefined,
              }
            : c
        ),
      }),
      'Status do checklist atualizado.'
    );
  };

  const handleAddChecklistItem = (item: Omit<ChecklistItem, 'id' | 'concluido'>) => {
    commitState(
      (prev) => ({
        ...prev,
        checklists: [
          { ...item, id: `CHK-${Date.now()}`, concluido: false },
          ...prev.checklists,
        ],
      }),
      'Nova tarefa adicionada ao Checklist dos Manuais.'
    );
  };

  const handleToggleAutomation = (id: string) => {
    commitState(
      (prev) => ({
        ...prev,
        automacoes: prev.automacoes.map((a) =>
          a.id === id ? { ...a, ativa: !a.ativa } : a
        ),
      }),
      'Regra de automação atualizada.'
    );
  };

  const handleAdvanceSei = (
    processoId: number,
    field: 'vistoSSN' | 'cienciaChefia' | 'cienciaInteressado' | 'encaminhado'
  ) => {
    commitState(
      (prev) =>
        advanceSeiWorkflow(
          prev,
          processoId,
          field,
          authUserEmail || 'Operador SSN'
        ),
      'Tramitação SEI atualizada.'
    );
  };

  const handleSubmitForm = (payload: Omit<FormRespostaMapa, 'id' | 'enviadoEm'>) => {
    const cloudSubId =
      cloudUser && cloudUser.emailVerified
        ? sanitizeFirestoreId(`SUB_${Date.now()}_${sanitizeFirestoreId(cloudUser.uid).slice(0, 8)}`)
        : undefined;
    if (cloudSubId) {
      locallyAppliedSubmissionsRef.current.add(cloudSubId);
    }

    commitState(
      (prev) => applyFormularioSubmission(prev, payload),
      `Planejamento de ${payload.docenteNome} sincronizado com a Grade.`
    );

    if (isRunningInGas()) {
      void gasCall<{ ok?: boolean; error?: string }>('submitFormularioDocente', payload)
        .then((res) => {
          if (res?.ok !== false) {
            pushToast(`Submissão de ${payload.docenteNome} gravada na Planilha Mestre (DB05/DB06).`);
          }
        })
        .catch(() => {
          pushToast('Resposta salva localmente; falha ao gravar na Planilha Mestre.');
        });
      return;
    }

    if (cloudUser && cloudUser.emailVerified && cloudSubId) {
      void submitMapaSubmissionToCloud(cloudUser, payload, cloudSubId)
        .then(() => {
          pushToast(`Submissão de ${payload.docenteNome} enviada para a nuvem Firestore.`);
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('Quota exceeded')) {
            setFatalCloudError(err instanceof Error ? err : new Error(msg));
          } else {
            pushToast('Resposta salva localmente; falha ao enviar para o Firestore.');
          }
        });
    }
  };

  const buildShareUrl = (mode: RouteMode, opts?: { respondent?: boolean; role?: AccessRole }) => {
    const base = isRunningInGas() && getGasSessionContext()?.webAppUrl
      ? String(getGasSessionContext()?.webAppUrl)
      : window.location.href;
    const url = new URL(base);
    if (mode === 'hub') {
      url.searchParams.delete('mode');
      url.searchParams.delete('perfil');
    } else {
      url.searchParams.set('mode', mode);
      if (mode === 'form' || opts?.respondent) {
        url.searchParams.set('perfil', 'respondente');
      } else if (opts?.role) {
        url.searchParams.set('perfil', opts.role);
      } else {
        url.searchParams.delete('perfil');
      }
    }
    return url.toString();
  };

  const openFormInNewTab = () => {
    const formUrl = buildShareUrl('form', { respondent: true });
    const win = window.open(formUrl, '_blank', 'noopener,noreferrer');
    if (!win) {
      pushToast('Pop-up bloqueado pelo navegador. Use o link do Formulário para abrir em nova aba.');
      switchRouteMode('form', { respondent: true });
      return;
    }
    pushToast('Formulário de Planejamento aberto em nova aba (preenchimento livre).');
  };

  const handleCopyShareLink = async (mode: RouteMode, label: string) => {
    const targetUrl = buildShareUrl(mode, mode === 'form' ? { respondent: true } : undefined);
    try {
      await navigator.clipboard.writeText(targetUrl);
      pushToast(`${label} copiado: ${targetUrl}`);
    } catch {
      pushToast(`URL do ${label}: ${targetUrl}`);
    }
  };

  const handleSendCrossDraft = useCallback(
    (draft: SsnCrossModuleDraft) => {
      setCrossDraft(draft);
      setActiveModule(draft.targetModule);
      setMobileNavOpen(false);
      const targetLabel =
        draft.targetModule === 'gedoc'
          ? 'Gerador de Documentos'
          : draft.targetModule.toUpperCase();
      pushToast(`Rascunho enviado para ${targetLabel}: ${draft.summary}`);
    },
    [pushToast]
  );

  const handleCommandSelect = (item: CommandSearchItem) => {
    if (item.action === 'open-form-link') {
      openFormInNewTab();
      return;
    }
    if (item.action === 'open-manager-link') {
      switchRouteMode('gestao-manual');
      return;
    }
    if (item.action === 'toggle-theme') {
      setTheme((t) => (t === 'light' ? 'dark' : 'light'));
      return;
    }
    if (item.action === 'sync-google') {
      setWorkspaceSubTab('workspace');
      setActiveModule('workspace');
      return;
    }
    if (item.action === 'open-sei') {
      setActiveModule('sei-scdp');
      return;
    }
    if (item.action === 'view-sala-207') {
      setActiveModule('planejamento');
      const u = new URL(window.location.href);
      u.searchParams.set('modulo', 'planejamento');
      u.searchParams.set('tab', 'ensalamento');
      window.history.replaceState(null, '', u.toString());
      window.dispatchEvent(new PopStateEvent('popstate'));
      pushToast('Abrindo Ensalamento & Infraestrutura (Sala 207 — 62 lugares).');
      return;
    }
    if (item.action === 'new-dts') {
      setActiveModule('dts');
      pushToast('Abrindo DTSs & Comissões Departamentais.');
      return;
    }
    if (item.action === 'filter-aperto-2027') {
      setState((prev) => ({ ...prev, semestreAtivo: '2027.1' }));
      setActiveModule('planejamento');
      const u = new URL(window.location.href);
      u.searchParams.set('modulo', 'planejamento');
      u.searchParams.set('tab', 'grade');
      window.history.replaceState(null, '', u.toString());
      window.dispatchEvent(new PopStateEvent('popstate'));
      pushToast('Planejamento 2027.1 aberto — clique em "Carregar 73 sugestões 2027.1" para revisar APERTO.');
      return;
    }
    if (item.docenteFilter) {
      setDocenteFilter(item.docenteFilter);
    }
    if (item.modulo === 'workspace') {
      setWorkspaceSubTab(item.categoria === 'Manual & Checklist' ? 'manuais' : 'workspace');
    }
    if (item.modulo) {
      setActiveModule(item.modulo);
    }
  };

  const reactSplashNode = (
    <SplashScreen
      visible={splashVisible && !isRunningInGas()}
      errorMessage={splashError}
      onRetry={() => {
        void carregarDadosIniciaisGas();
      }}
    />
  );

  // Render Separated Routes First (e visitante docente_respondente nunca acessa a Plataforma Central)
  if (routeMode === 'form' || roleCapabilities.role === 'docente_respondente' || !roleCapabilities.canAccessCentralHub) {
    return (
      <>
        {reactSplashNode}
        <StandaloneFormView
          state={stateWithLivingManuals}
          onSubmit={handleSubmitForm}
          onBackToHub={switchRouteMode}
          canReturnToHub={roleCapabilities.canAccessHubFromForm}
          activeRoleLabel={ACCESS_ROLE_LABELS[roleCapabilities.role]}
          cloudUserEmail={cloudUser?.emailVerified ? cloudUser.email : null}
          isAuthLoading={isAuthLoading}
          onGoogleSignIn={handleGoogleSignIn}
        />
        <ToastStack toasts={toasts} onUndo={handleUndo} />
      </>
    );
  }

  if (routeMode === 'gestao-manual') {
    return (
      <>
        {reactSplashNode}
        <ManagerManualDashboardView
          state={stateWithLivingManuals}
          userEmail={authUserEmail}
          userName={authUserName}
          hasToken={hasToken}
          isAuthLoading={isAuthLoading}
          managerSessionEmail={managerSessionEmail}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onAuthorizeManagerEmail={(email) => {
            if (!isAuthorizedManagerEmail(email)) return false;
            setManagerSessionEmail(email.trim().toLowerCase());
            pushToast(`Sessão de gestor validada para ${email.trim().toLowerCase()}.`);
            return true;
          }}
          onToggleChecklist={handleToggleChecklist}
          onAddChecklistItem={handleAddChecklistItem}
          onRequestSyncChecklistsToSheets={() =>
            setConfirmState({
              open: true,
              title: 'Gravar Checklists no Google Sheets?',
              description:
                'Esta operação atualizará a aba ChecklistOperacional da sua planilha integrada no Google Drive.',
              affectedItems: state.checklists.map((c) => `${c.id}: ${c.titulo}`),
              actionType: 'write-checklists',
              isBusy: false,
            })
          }
          onPrintReport={() =>
            executeElementPrint(
              'ssn-gestor-print',
              `Relatório Consolidado Manual & Checklist · ${state.semestreAtivo}`,
              'portrait'
            )
          }
          onBackToHub={switchRouteMode}
          onNavigateToModule={(mod) => {
            setActiveModule(mod);
            switchRouteMode('hub');
          }}
          onCommitState={commitState}
        />
        <ConfirmMutationDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          affectedItems={confirmState.affectedItems}
          isBusy={confirmState.isBusy}
          onConfirm={handleConfirmedWorkspaceWrite}
          onCancel={() => setConfirmState((p) => ({ ...p, open: false }))}
        />
        <ToastStack toasts={toasts} onUndo={handleUndo} />
      </>
    );
  }

  // Central Hub Navigation Items (ordem alfabética entre Painel & Fluxos e Sistemas UFF)
  const allNavItems: Array<{
    id: ModuloHubId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'Painel & Fluxos', icon: LayoutDashboard },
    { id: 'concursos', label: 'Concursos & Seleções', icon: Award },
    { id: 'dts', label: 'DTS & Comissões', icon: FileCheck2 },
    { id: 'colegiado', label: 'Ementas & Funcional', icon: BookOpen },
    { id: 'gedoc', label: 'Gerador de Documentos', icon: FileText },
    { id: 'mapa-form', label: 'Mapa & Formulário', icon: ClipboardList },
    { id: 'patrimonio', label: 'Patrimônio & Compras', icon: Building2 },
    { id: 'planejamento', label: 'Planejamento & Salas', icon: CalendarRange },
    { id: 'plenarias', label: 'Plenárias SSN', icon: Users },
    { id: 'sei-scdp', label: 'Processos SEI & SCDP', icon: FolderGit2 },
    { id: 'sistemas-uff', label: 'Sistemas UFF', icon: ExternalLink },
    { id: 'workspace', label: 'Google Workspace', icon: Cloud },
  ];

  const navItems = allNavItems.filter((item) =>
    roleCapabilities.allowedModules.includes(item.id)
  );
  const activeNavMeta =
    navItems.find((n) => n.id === activeModule) || navItems[0] || allNavItems[0];

  const handleAuthenticateAccessKey = async () => {
    setAccessAuthError(null);
    const result = await verifyAccessKey(
      accessKeyInput,
      accessControl.keys,
      state.concursosCertames,
      new Date().toISOString().slice(0, 10),
      accessEmailInput
    );
    if (!result.ok || !result.matchedKey) {
      setAccessAuthError(result.reason || 'Chave inválida.');
      return;
    }
    const matched = result.matchedKey;
    const win = resolveEffectiveKeyWindow(matched, state.concursosCertames);
    commitState(
      (prev) => ({
        ...prev,
        accessControl: {
          ...(prev.accessControl || DEFAULT_ACCESS_CONTROL_STATE),
          activeRole: matched.role,
          activeKeyId: matched.id,
          activeLabel: matched.docenteNome ? `${matched.docenteNome} (${matched.label})` : matched.label,
        },
      }),
      `Acesso liberado: ${matched.docenteNome || matched.label} (${ACCESS_ROLE_LABELS[matched.role]}).`
    );
    setAccessKeyInput('');
    setAccessEmailInput('');
    if (matched.role === 'banca_temporaria' && !BANCA_ALLOWED_MODULES.includes(activeModule)) {
      setActiveModule('concursos');
    } else if (
      matched.role === 'comissao_planejamento' &&
      !COMISSAO_ALLOWED_MODULES.includes(activeModule)
    ) {
      setActiveModule('planejamento');
    } else if (matched.role === 'docente_respondente') {
      switchRouteMode('form', { respondent: true });
    }
    setAccessModalOpen(false);
    setLiberatedAccessNotice({
      role: matched.role,
      label: matched.label,
      docenteNome: matched.docenteNome,
      email: matched.email,
      validFrom: win.validFrom,
      validTo: win.validTo,
      shareUrl: buildShareUrl(matched.role === 'docente_respondente' ? 'form' : 'hub', {
        respondent: matched.role === 'docente_respondente',
        role: matched.role,
      }),
    });
  };

  const handleCreateNewAccessKey = async () => {
    setAccessAuthError(null);
    if (!newKeySecret.trim()) {
      setAccessAuthError('Defina o segredo/código da nova chave antes de gravar.');
      return;
    }
    if (newKeyRole === 'comissao_planejamento') {
      const ativosComissao = accessControl.keys.filter(
        (k) => !k.revoked && k.role === 'comissao_planejamento'
      ).length;
      if (ativosComissao >= COMISSAO_EXTRA_MAX) {
        setAccessAuthError(
          `Limite atingido: a Comissão de Planejamento permite no máximo ${COMISSAO_EXTRA_MAX} perfis extras ativos além das 5 contas da Chefia.`
        );
        return;
      }
    }
    if (
      (newKeyRole === 'banca_temporaria' || newKeyRole === 'comissao_planejamento') &&
      (!newKeyDocenteNome.trim() || !newKeyEmail.trim() || !newKeyEmail.trim().toLowerCase().endsWith('@id.uff.br'))
    ) {
      setAccessAuthError(
        `Para ${ACCESS_ROLE_LABELS[newKeyRole]}, informe o nome do docente e o e-mail institucional @id.uff.br a ser liberado.`
      );
      return;
    }
    if (
      newKeyRole === 'banca_temporaria' &&
      !newKeyCertameId &&
      (!newKeyFrom || !newKeyTo)
    ) {
      setAccessAuthError(
        'Para Banca Temporária, vincule a um certame ou informe a janela de datas (início e fim).'
      );
      return;
    }
    const created = await createAccessKeyRecord({
      label: newKeyLabel || ACCESS_ROLE_LABELS[newKeyRole],
      role: newKeyRole,
      secret: newKeySecret,
      docenteNome: newKeyDocenteNome.trim() || undefined,
      email: newKeyEmail.trim().toLowerCase() || undefined,
      certameId: newKeyCertameId || undefined,
      validFrom: newKeyFrom || undefined,
      validTo: newKeyTo || undefined,
    });
    const win = resolveEffectiveKeyWindow(created, state.concursosCertames);
    commitState(
      (prev) => ({
        ...prev,
        accessControl: {
          ...(prev.accessControl || DEFAULT_ACCESS_CONTROL_STATE),
          keys: [created, ...(prev.accessControl?.keys || [])],
        },
      }),
      `Perfil liberado e hash SHA-256 registrado para ${created.docenteNome || created.label}.`
    );
    setLiberatedAccessNotice({
      role: created.role,
      label: created.label,
      docenteNome: created.docenteNome,
      email: created.email,
      validFrom: win.validFrom,
      validTo: win.validTo,
      shareUrl: buildShareUrl(created.role === 'docente_respondente' ? 'form' : 'hub', {
        respondent: created.role === 'docente_respondente',
        role: created.role,
      }),
    });
    setNewKeyLabel('');
    setNewKeyDocenteNome('');
    setNewKeyEmail('');
    setNewKeySecret('');
    setNewKeyCertameId('');
    setNewKeyFrom('');
    setNewKeyTo('');
  };

  return (
    <div className="min-h-screen flex bg-[var(--paper-0)] text-[var(--ink-0)]">
      {reactSplashNode}
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Adaptable Left Rail (Botânico UFF / Papel Oficial / Grade Técnica) */}
      <aside
        className={`botanical-rail fixed inset-y-0 left-0 z-50 w-64 shrink-0 flex flex-col justify-between transition-transform duration-200 ease-[var(--ease-drawer)] lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="px-4 pt-5 pb-4 flex items-center justify-between gap-2 border-b" style={{ borderColor: 'var(--rail-border)' }}>
            <div className="flex items-center gap-3 min-w-0">
              <div className="ssn-brand-icon-frame w-10 h-10 shadow-sm">
                <img
                  src={resolveAppAsset('ssn_app_icon')}
                  alt="Identidade visual do Departamento SSN/UFF"
                  className="w-full h-full object-cover"
                  width={40}
                  height={40}
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[var(--rail-muted)] truncate">
                  SSN · ESS · UFF
                </div>
                <div className="font-serif-editorial text-[15px] font-semibold leading-tight text-[var(--rail-ink)] truncate">
                  Departamento SSN
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Fechar menu lateral"
              className="lg:hidden rounded-[var(--radius-control)] p-1.5 text-[var(--rail-muted)] hover:opacity-80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Semestre Selector inside Rail */}
          <div className="px-5 pb-4">
            <label
              htmlFor="semestre-ativo-select"
              className="block text-[11px] text-[var(--rail-muted)] mb-1"
            >
              Semestre ativo
            </label>
            <select
              id="semestre-ativo-select"
              value={state.semestreAtivo}
              onChange={(e) =>
                commitState(
                  (prev) => ({ ...prev, semestreAtivo: e.target.value }),
                  `Semestre ativo alterado para ${e.target.value}.`
                )
              }
              className="rail-select w-full rounded-[var(--radius-control)] px-3 py-1.5 text-xs font-semibold focus:outline-none"
            >
              {availableSemestres.map((semCode) => (
                <option key={semCode} value={semCode} className="text-[#111D13] bg-white">
                  {semCode} ({semCode.endsWith('.2') ? '2º Semestre' : '1º Semestre'})
                </option>
              ))}
            </select>
          </div>

          {/* Main Navigation Links agrupados por tema */}
          <nav aria-label="Navegação principal" className="px-3 space-y-3">
            {([
              { group: 'Visão & Planejamento', ids: ['overview', 'planejamento', 'mapa-form'] },
              { group: 'Gestão docente', ids: ['plenarias', 'colegiado', 'dts', 'concursos'] },
              { group: 'Administrativo & Apoio', ids: ['gedoc', 'sei-scdp', 'patrimonio'] },
              { group: 'Integrações', ids: ['workspace', 'sistemas-uff'] },
            ] as const).map(({ group, ids }) => {
              const items = ids
                .map((id) => navItems.find((n) => n.id === id))
                .filter((x): x is (typeof navItems)[number] => Boolean(x));
              if (items.length === 0) return null;
              return (
                <div key={group} className="space-y-0.5">
                  <div className="px-3.5 pb-1 text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--rail-muted)] opacity-80">
                    {group}
                  </div>
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isOn = activeModule === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveModule(item.id);
                          setMobileNavOpen(false);
                        }}
                        aria-current={isOn ? 'page' : undefined}
                        className={`nav-item w-full flex items-center gap-3 px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                          isOn ? 'on' : ''
                        }`}
                      >
                        <Icon className="nav-item-icon w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Separated Links Shortcut Footer inside Rail */}
        <div
          className="p-4 space-y-2 border-t"
          style={{ borderColor: 'var(--rail-border)' }}
        >
          <a
            href={buildShareUrl('form', { respondent: true })}
            target="_blank"
            rel="noopener noreferrer"
            className="rail-footer-secondary w-full flex items-center justify-between px-3 py-2 rounded-[var(--radius-control)] text-xs font-medium cursor-pointer transition-colors"
            title="Abrir Formulário de Planejamento em nova aba do navegador"
          >
            <span>Link do Formulário</span>
            <ExternalLink className="w-3.5 h-3.5 text-[var(--rail-muted)]" />
          </a>
          <button
            type="button"
            onClick={() => switchRouteMode('gestao-manual')}
            className="rail-footer-primary w-full flex items-center justify-between px-3 py-2 rounded-[var(--radius-control)] text-xs font-semibold cursor-pointer transition-colors"
          >
            <span>Dashboard Gestores</span>
            <BookOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Bar */}
        <header className="sticky top-0 z-30 border-b border-[var(--hairline)] bg-[var(--paper-1)]/95 backdrop-blur px-3 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Abrir menu lateral"
                className="lg:hidden rounded-lg p-2 border border-[var(--hairline)] text-[var(--ink-0)] cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
              <h1 className="font-serif-editorial text-base sm:text-xl font-semibold text-[var(--ink-0)] truncate">
                {activeNavMeta.label}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                aria-label="Buscar na plataforma (Ctrl+K)"
                className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-2 text-xs rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-2)] hover:text-[var(--ink-0)] cursor-pointer whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Buscar</span>
                <kbd className="hidden md:inline font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-[var(--paper-1)] border border-[var(--hairline)]">
                  Ctrl+K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setTestLabOpen(true)}
                aria-label="Auditoria e Diagnóstico do Sistema Integrado"
                title="Auditoria e Diagnóstico do Sistema Integrado SSN"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[var(--gold)]" />
                <span className="hidden xl:inline">Diagnóstico</span>
              </button>

              <button
                type="button"
                onClick={() => setAccessModalOpen(true)}
                aria-label="Perfil e Chave de Acesso"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer whitespace-nowrap min-h-[38px]"
              >
                <KeyRound className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span className="hidden md:inline">
                  {ACCESS_ROLE_LABELS[roleCapabilities.role]}
                </span>
              </button>

              <DesignVariantSwitcher
                value={designVariant}
                onChange={(next) => {
                  setDesignVariant(next);
                  pushToast(
                    `Versão visual alterada para ${
                      next === 'botanico'
                        ? 'Botânico UFF'
                        : next === 'papel'
                        ? 'Papel Oficial'
                        : 'Grade Técnica'
                    }.`
                  );
                }}
              />

              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                aria-label="Alternar tema claro ou escuro"
                className="p-2 rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>

              <GoogleSignInButton
                userEmail={authUserEmail}
                userName={authUserName}
                hasToken={hasToken}
                isLoading={isAuthLoading}
                onSignIn={handleGoogleSignIn}
                onSignOut={handleGoogleSignOut}
                compact
              />
            </div>
          </div>
        </header>

        {/* Contextual Sync & Filter Bar — always visible for 1-click bidirectional sheet sync */}
        <div className="border-b border-[var(--hairline)] bg-[var(--paper-0)] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {MODULES_WITH_GLOBAL_FILTER.has(activeModule) ? (
              <>
                <select
                  aria-label="Filtrar plataforma por docente"
                  value={docenteFilter}
                  onChange={(e) => setDocenteFilter(e.target.value)}
                  className="rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs text-[var(--ink-0)] max-w-[230px]"
                >
                  <option value="">Todos os docentes ({state.docentes.length})</option>
                  {state.docentes.map((d) => (
                    <option key={d.id} value={d.nome}>
                      {d.nome}
                    </option>
                  ))}
                </select>

                {activeModule === 'planejamento' && (
                  <select
                    aria-label="Filtrar plataforma por turno"
                    value={turnoFilter}
                    onChange={(e) => setTurnoFilter(e.target.value)}
                    className="rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 text-xs text-[var(--ink-0)]"
                  >
                    <option value="">Todos os turnos</option>
                    <option value="Tarde">Vespertino</option>
                    <option value="Noite">Noturno</option>
                  </select>
                )}

                {(docenteFilter || turnoFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDocenteFilter('');
                      setTurnoFilter('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--paper-2)] text-[var(--ink-0)] hover:opacity-80 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Limpar filtros</span>
                  </button>
                )}
              </>
            ) : (
              <span className="text-xs font-medium text-[var(--ink-2)]">
                Sistema Integrado SSN · Sincronização bidirecional com Planilha Mestre
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pastStates.length > 0 && (
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Desfazer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (activeModule === 'gedoc') {
                  pushToast(
                    'No Gerador de Documentos (GEDOC), use o botão oficial "Imprimir / PDF" para preservar o Manual de Atos da UFF.'
                  );
                  return;
                }
                executeElementPrint(
                  'ssn-active-module-print',
                  `${activeNavMeta.label} — Semestre ${state.semestreAtivo}`,
                  'landscape',
                  true,
                  {
                    orientation: 'landscape',
                    paperSize: 'A4',
                    includeHeader: true,
                    includeFooter: true,
                    margin: 'compacta',
                    repeatHeaders: true,
                    scalePct: 90,
                  },
                  `Semestre ativo: ${state.semestreAtivo} · Exportação direta em A4 Paisagem`
                );
              }}
              aria-label="Exportar visualização atual para PDF em paisagem"
              title="Exportar o conteúdo exibido atualmente para PDF A4 em paisagem com cabeçalho oficial do Departamento SSN"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span className="hidden sm:inline">PDF (Paisagem)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!hasToken) {
                  void handleGoogleSignIn();
                  return;
                }
                handleRequestIntegrateAllToMaster();
              }}
              disabled={isSyncingSheets}
              aria-label="Planilha para Sistema (Dashboard e Planilha Mestre)"
              title="Importar dados reais (ex.: 2027.1, sem testes) das planilhas vinculadas para o Dashboard e Planilha Mestre"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>{isSyncingSheets ? 'Sincronizando...' : 'Planilha → Sistema'}</span>
            </button>

            {/* Indicador "Do Casarão à Grade": linha e nós dourados de sincronização */}
            <div
              role="status"
              aria-live="polite"
              title={
                isSyncingSheets || isBackgroundSaving || isCloudSyncing
                  ? 'Gravando alterações...'
                  : pendingSyncCount > 0
                  ? `${pendingSyncCount} alteração(ões) pendente(s) de sincronização`
                  : lastSyncAt
                  ? `Gravado às ${new Date(lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                  : 'Estado local pronto para sincronizar'
              }
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-1)] text-[10px] font-semibold text-[var(--ink-2)] tabular-nums"
            >
              <span
                className={`ssn-sync-node ${
                  pendingSyncCount > 0 || isSyncingSheets || isBackgroundSaving || isCloudSyncing
                    ? 'is-filled'
                    : lastSyncAt
                    ? 'is-saved'
                    : ''
                }`}
              />
              <span className="ssn-sync-track" aria-hidden="true">
                <span
                  className="ssn-sync-track-fill"
                  style={{
                    transform: `scaleX(${
                      isSyncingSheets || isBackgroundSaving || isCloudSyncing
                        ? 0.65
                        : pendingSyncCount > 0
                        ? 0.35
                        : lastSyncAt
                        ? 1
                        : 0.18
                    })`,
                  }}
                />
              </span>
              <span
                className={`ssn-sync-node ${
                  isSyncingSheets || isBackgroundSaving || isCloudSyncing
                    ? 'is-filled'
                    : lastSyncAt && pendingSyncCount === 0
                    ? 'is-saved'
                    : ''
                }`}
              />
              <span className="ml-0.5 text-[var(--ink-1)]">
                {isSyncingSheets || isBackgroundSaving || isCloudSyncing
                  ? 'Gravando'
                  : pendingSyncCount > 0
                  ? `${pendingSyncCount} pend.`
                  : 'Gravado'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!hasToken) {
                  void handleGoogleSignIn();
                  return;
                }
                handleRequestDistributeMasterToLinked();
              }}
              disabled={isSyncingSheets}
              aria-label="Dashboard para Planilhas"
              title="Enviar dados do Dashboard e Planilha Mestre de volta para as planilhas vinculadas (com confirmação)"
              className={`ssn-btn-press inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-[var(--radius-control)] cursor-pointer whitespace-nowrap shrink-0 ${
                pendingSyncCount > 0
                  ? 'ssn-btn-save'
                  : 'ssn-btn-secondary border-[var(--gold)]/70'
              }`}
            >
              <ArrowUpFromLine className="w-3.5 h-3.5" />
              <span>Dashboard → Planilha</span>
              {pendingSyncCount > 0 && (
                <span className="font-mono-code text-[10px] px-1.5 py-0.5 leading-none rounded bg-[#111D13]/15 text-[#111D13] font-bold tabular-nums">
                  {pendingSyncCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <div id="ssn-active-module-print" key={activeModule} className="animate-view-enter">
          {activeModule === 'overview' && (
            <OverviewDashboardView
              state={stateWithLivingManuals}
              alerts={crossAlerts}
              onNavigateModule={setActiveModule}
              onToggleChecklist={handleToggleChecklist}
              onToggleAutomation={handleToggleAutomation}
              onSwitchRouteMode={switchRouteMode}
              onCopyShareLink={handleCopyShareLink}
              onPrintSummary={() => setOverviewPrintOpen(true)}
            />
          )}

          {activeModule === 'planejamento' && (
            <PlanejamentoView
              state={stateWithLivingManuals}
              docenteFilter={docenteFilter}
              turnoFilter={turnoFilter}
              roleCapabilities={roleCapabilities}
              hasGoogleToken={hasToken}
              isSyncingSheets={isSyncingSheets}
              lastSyncAt={lastSyncAt}
              onGoogleSignIn={handleGoogleSignIn}
              onPullFromSheets={() => handleSyncSheets()}
              onRequestPushPlanejamento={handleRequestPushPlanejamento}
              onCommitState={commitState}
              onUpdateEspacoAvancado={(modulacao) =>
                commitState(
                  (prev) => ({
                    ...prev,
                    salas: prev.salas.map((s) =>
                      s.codigo === 'AV' ? { ...s, modulacaoEspacoAvancado: modulacao } : s
                    ),
                  }),
                  `Espaço Avançado ajustado para ${modulacao} lugares.`
                )
              }
              onOpenUnificacaoModal={() => setUnificacaoOpen(true)}
            />
          )}

          {activeModule === 'mapa-form' && (
            <MapaProducaoView
              state={stateWithLivingManuals}
              docenteFilter={docenteFilter}
              roleCapabilities={roleCapabilities}
              hasGoogleToken={hasToken}
              isSyncingSheets={isSyncingSheets}
              lastSyncAt={lastSyncAt}
              onGoogleSignIn={handleGoogleSignIn}
              onSyncMapaReal={handleSyncMapaReal}
              onRequestPushMapa={handleRequestPushMapa}
              onCommitState={commitState}
              onSwitchRouteMode={switchRouteMode}
              onCopyFormLink={() =>
                handleCopyShareLink('form', 'Link do Formulário (Modo Respondente)')
              }
              onNotify={(msg) => pushToast(msg)}
            />
          )}

          {activeModule === 'sei-scdp' && (
            <SeiScdpView
              state={stateWithLivingManuals}
              docenteFilter={docenteFilter}
              canEditAfastamentos={roleCapabilities.canEditAfastamentos}
              hasGoogleToken={hasToken}
              isSyncingSheets={isSyncingSheets}
              onGoogleSignIn={handleGoogleSignIn}
              onPullFromSheets={() => handleSyncSheets()}
              onRequestPushSei={handleRequestPushSei}
              onRequestPushScdp={handleRequestPushScdp}
              onRequestPushAfastamentos={handleRequestPushAfastamentos}
              onAdvanceSei={handleAdvanceSei}
              onCommitState={commitState}
              onNotify={(msg) => pushToast(msg)}
            />
          )}

          {activeModule === 'dts' && (
            <DtsView
              state={stateWithLivingManuals}
              docenteFilter={docenteFilter}
              canViewSiapeInDts={roleCapabilities.canViewSiapeInDts}
              hasGoogleToken={hasToken}
              isSyncingSheets={isSyncingSheets}
              onGoogleSignIn={handleGoogleSignIn}
              onPullFromSheets={() => handleSyncSheets()}
              onRequestPushDts={handleRequestPushDts}
              crossDraft={crossDraft}
              onConsumeCrossDraft={() => setCrossDraft(null)}
              onSendCrossDraft={handleSendCrossDraft}
              onCommitState={commitState}
              onNotify={(msg) => pushToast(msg)}
            />
          )}

          {activeModule === 'plenarias' && (
            <PlenariasView
              state={stateWithLivingManuals}
              docenteFilter={docenteFilter}
              crossDraft={crossDraft}
              onConsumeCrossDraft={() => setCrossDraft(null)}
              onSendCrossDraft={handleSendCrossDraft}
              onCommitState={commitState}
              hasGoogleToken={hasToken}
              isSyncingSheets={isSyncingSheets}
              onRequestPushPlenarias={handleRequestPushPlenarias}
              onExportPlenariaAtaDoc={(plenaria) => {
                const openDocConfirm = () => {
                  const ataText = buildPlenariaAtaGoogleDocText(
                    state.semestreAtivo,
                    plenaria.ano,
                    plenaria.datas,
                    plenaria.docentes
                  );
                  handleRequestCreateGoogleDoc(
                    `Ata Plenária SSN/UFF — Exercício ${plenaria.ano} (${state.semestreAtivo})`,
                    ataText
                  );
                };
                void runWithInlineGoogleAuth(
                  openDocConfirm,
                  'Conecte sua conta Google na janela aberta para gerar a ata sem sair desta tela.'
                );
              }}
              onCreateGoogleDoc={(title, bodyText) => {
                void runWithInlineGoogleAuth(
                  () => handleRequestCreateGoogleDoc(title, bodyText),
                  'Conecte sua conta Google na janela aberta para gerar o documento sem perder o contexto.'
                );
              }}
              onNotify={(msg) => pushToast(msg)}
            />
          )}

          {activeModule === 'concursos' && (
            <ConcursosView
              state={stateWithLivingManuals}
              onCommitState={commitState}
              onSendCrossDraft={handleSendCrossDraft}
            />
          )}

          {activeModule === 'colegiado' && (
            <ColegiadoView
              state={stateWithLivingManuals}
              docenteFilter={docenteFilter}
              onToggleEmentaField={(ementaId, field) =>
                commitState(
                  (prev) => ({
                    ...prev,
                    ementas: prev.ementas.map((e) =>
                      e.id === ementaId
                        ? { ...e, [field]: e[field] === 'Sim' ? 'Não' : 'Sim' }
                        : e
                    ),
                  }),
                  'Registro de ementa atualizado.'
                )
              }
              onCommitState={commitState}
              hasGoogleToken={hasToken}
              isSyncingSheets={isSyncingSheets}
              onRequestPushEmentas={handleRequestPushEmentas}
              onRequestPushFuncional={handleRequestPushFuncional}
              onNotify={(msg) => pushToast(msg)}
            />
          )}

          {activeModule === 'gedoc' && (
            <GedocView
              state={stateWithLivingManuals}
              crossDraft={crossDraft}
              onConsumeCrossDraft={() => setCrossDraft(null)}
              onSendCrossDraft={handleSendCrossDraft}
              onCommitState={commitState}
              onCreateGoogleDoc={(title, bodyText) => {
                void runWithInlineGoogleAuth(
                  () => handleRequestCreateGoogleDoc(title, bodyText),
                  'Conecte sua conta Google na janela aberta para exportar ao Google Docs sem sair do GEDOC.'
                );
              }}
              onNotify={(msg) => pushToast(msg)}
            />
          )}

          {activeModule === 'patrimonio' && (
            <PatrimonioView
              state={stateWithLivingManuals}
              hasGoogleToken={hasToken}
              isSyncingSheets={isSyncingSheets}
              lastSyncAt={lastSyncAt}
              onGoogleSignIn={handleGoogleSignIn}
              onPullFromSheets={() => handleSyncSheets()}
              onRequestPushPatrimonio={handleRequestPushPatrimonio}
              onCommitState={commitState}
              onSendCrossDraft={handleSendCrossDraft}
            />
          )}

          {activeModule === 'sistemas-uff' && (
            <SistemasUffView state={stateWithLivingManuals} onCommitState={commitState} />
          )}

          {activeModule === 'workspace' && (
            <WorkspaceIntegracaoView
              state={stateWithLivingManuals}
              userEmail={authUserEmail}
              userName={authUserName}
              hasToken={hasToken}
              isAuthLoading={isAuthLoading}
              isSyncingSheets={isSyncingSheets}
              lastSyncAt={lastSyncAt}
              lastSyncReport={lastSyncReport}
              driveFiles={driveFiles}
              isDriveLoading={isDriveLoading}
              syncStatusMessage={syncStatusMessage}
              activeDocPreview={activeDocPreview}
              isDocLoading={isDocLoading}
              onSignIn={handleGoogleSignIn}
              onSignOut={handleGoogleSignOut}
              onRefreshDrive={handleRefreshDrive}
              onSyncSheets={() => handleSyncSheets()}
              onUpdateSheetId={(key: keyof SheetIdsConfig, value: string) =>
                setState((prev) => ({
                  ...prev,
                  sheetIds: { ...prev.sheetIds, [key]: extractGoogleResourceId(value) },
                }))
              }
              onRequestWriteChecklists={() =>
                setConfirmState({
                  open: true,
                  title: 'Gravar Checklists no Google Sheets?',
                  description:
                    'Os itens atuais do Checklist Operacional serão gravados na aba ChecklistOperacional da planilha configurada.',
                  affectedItems: state.checklists.map((c) => `${c.id}: ${c.titulo}`),
                  actionType: 'write-checklists',
                  isBusy: false,
                })
              }
              onRequestCreateBaseSheet={() =>
                setConfirmState({
                  open: true,
                  title: 'Criar Planilha Base no Google Drive?',
                  description:
                    'Será criada uma nova planilha consolidada no seu Google Drive com abas para Aulas, Semestres, Salas e ChecklistOperacional.',
                  affectedItems: [
                    `Título: Planejamento SSN — Base Integrada (${state.semestreAtivo})`,
                    '4 abas estruturadas compatíveis com Apps Script',
                  ],
                  actionType: 'create-base',
                  isBusy: false,
                })
              }
              onRequestPushPlanejamento={handleRequestPushPlanejamento}
              onRequestPushPatrimonio={handleRequestPushPatrimonio}
              onRequestPushSei={handleRequestPushSei}
              onRequestPushDts={handleRequestPushDts}
              onRequestPushScdp={handleRequestPushScdp}
              onRequestPushPlenarias={handleRequestPushPlenarias}
              onRequestPushEmentas={handleRequestPushEmentas}
              onRequestPushFuncional={handleRequestPushFuncional}
              onRequestPushMapa={handleRequestPushMapa}
              onRequestCreateMasterSheet={handleRequestCreateMasterSheet}
              onRequestPushMasterSheet={handleRequestPushMasterSheet}
              onRequestPullMasterSheet={handleRequestPullMasterSheet}
              onRequestIntegrateAllToMaster={handleRequestIntegrateAllToMaster}
              onRequestDistributeMasterToLinked={handleRequestDistributeMasterToLinked}
              onReadGoogleDoc={handleReadGoogleDoc}
              onRequestCreateGoogleDoc={handleRequestCreateGoogleDoc}
              onRequestAppendGoogleDoc={handleRequestAppendGoogleDoc}
              onOpenUnificacaoModal={() => setUnificacaoOpen(true)}
              onOpenTestLab={() => setTestLabOpen(true)}
              onToggleChecklist={handleToggleChecklist}
              onNavigateModule={(mod) => {
                if (mod === 'workspace') setWorkspaceSubTab('manuais');
                setActiveModule(mod);
              }}
              onSwitchRouteMode={switchRouteMode}
              onExportManualToDoc={(manual, itens) => {
                void runWithInlineGoogleAuth(() => {
                  const docText = buildManualGoogleDocText(state.semestreAtivo, manual, itens);
                  handleRequestCreateGoogleDoc(
                    `${manual.codigo} · ${manual.titulo} (${state.semestreAtivo})`,
                    docText
                  );
                }, 'Conecte sua conta Google na janela aberta para exportar o Manual Vivo ao Google Docs.');
              }}
              activeSubTab={workspaceSubTab}
              onSubTabChange={setWorkspaceSubTab}
              onPushAllToFirestore={handlePushAllToFirestore}
              onPullFromFirestore={handlePullFromFirestore}
              isCloudSyncing={isCloudSyncing}
              hasCloudAuth={Boolean(cloudAuthReady && cloudUser?.emailVerified)}
              onNotify={(msg) => pushToast(msg)}
            />
          )}
          </div>
        </main>
      </div>

      <CommandPaletteModal
        open={cmdOpen}
        items={cmdItems}
        onClose={() => setCmdOpen(false)}
        onSelect={handleCommandSelect}
      />

      <UnificacaoCadastrosModal
        open={unificacaoOpen}
        state={stateWithLivingManuals}
        activeDocPreview={activeDocPreview}
        onClose={() => setUnificacaoOpen(false)}
        onApplyUnification={(nextState, summary) =>
          commitState(
            () => nextState,
            `Unificação (${summary.origem}): +${summary.docentesAdicionados + summary.salasAdicionadas + summary.disciplinasAdicionadas} cadastros · Grade (${summary.alocacoesPreservadas}) preservada.`
          )
        }
      />

      <PrototypeTestLabModal
        open={testLabOpen}
        state={stateWithLivingManuals}
        onClose={() => setTestLabOpen(false)}
        onCommitState={commitState}
        onOpenUnificacaoModal={() => setUnificacaoOpen(true)}
        onSwitchRouteMode={switchRouteMode}
        onResetDemoState={() => {
          localStorage.removeItem(STORAGE_KEY);
          setState(INITIAL_STATE);
          setPastStates([]);
          pushToast('Estado inicial oficial restaurado.');
        }}
      />

      <ConfirmMutationDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        affectedItems={confirmState.affectedItems}
        isBusy={confirmState.isBusy}
        onConfirm={handleConfirmedWorkspaceWrite}
        onCancel={() => setConfirmState((p) => ({ ...p, open: false }))}
      />

      {accessModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Perfil e Chaves de Acesso"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#0F2E12] text-white flex items-center justify-between">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#D4A017]" />
                  <span>Governança de Perfis &amp; Chaves de Acesso</span>
                </h3>
                <p className="text-[11px] text-[#DCE9DC] mt-0.5">
                  Chaves protegidas por hash SHA-256 + salt aleatório (nenhuma senha em texto claro).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccessModalOpen(false)}
                aria-label="Fechar"
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider font-bold text-[var(--ink-2)]">
                      Sessão Ativa
                    </div>
                    <div className="font-semibold text-sm text-[var(--ink-0)]">
                      {ACCESS_ROLE_LABELS[roleCapabilities.role]} · {accessControl.activeLabel || 'Padrão'}
                    </div>
                  </div>
                  <div className="text-[11px] text-[var(--ink-2)] space-y-0.5 text-right">
                    <div>
                      Afastamentos: {roleCapabilities.canEditAfastamentos ? 'Editável' : 'Bloqueado'}
                    </div>
                    <div>
                      SIAPE em DTS: {roleCapabilities.canViewSiapeInDts ? 'Visível' : 'Oculto'}
                    </div>
                    <div>
                      Fila Optativas (giro): {roleCapabilities.canRotateOptativas ? 'Liberado' : 'Bloqueado'}
                    </div>
                  </div>
                </div>
                {roleCapabilities.windowExpired && (
                  <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-800 font-semibold">
                    Chave temporária de Banca fora da janela do certame. Solicite renovação ao Departamento.
                  </div>
                )}
              </div>

              {/* Alternância de perfil para simulação quando nenhuma chave de chefia bloqueia ou quando já em Departamento */}
              {(roleCapabilities.role === 'departamento' ||
                !accessControl.keys.some((k) => !k.revoked && k.role === 'departamento')) && (
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-2">
                  <div className="font-semibold text-[var(--ink-0)]">
                    Alternância de Perfil (Acesso do Sistema Integrado)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        'departamento',
                        'comissao_planejamento',
                        'docente_respondente',
                        'banca_temporaria',
                      ] as AccessRole[]
                    ).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          if (r === 'docente_respondente') {
                            setAccessModalOpen(false);
                            switchRouteMode('form', { respondent: true });
                            pushToast(
                              'Visualização aberta em modo Docente Respondente (use Voltar do navegador para retornar ao Departamento).'
                            );
                            return;
                          }
                          commitState(
                            (prev) => ({
                              ...prev,
                              accessControl: {
                                ...(prev.accessControl || DEFAULT_ACCESS_CONTROL_STATE),
                                activeRole: r,
                                activeKeyId: undefined,
                                activeLabel: `Modo ${ACCESS_ROLE_LABELS[r]}`,
                              },
                            }),
                            `Perfil alternado para ${ACCESS_ROLE_LABELS[r]}.`
                          );
                          if (r === 'banca_temporaria' && !BANCA_ALLOWED_MODULES.includes(activeModule)) {
                            setActiveModule('concursos');
                          } else if (
                            r === 'comissao_planejamento' &&
                            !COMISSAO_ALLOWED_MODULES.includes(activeModule)
                          ) {
                            setActiveModule('planejamento');
                          }
                        }}
                        className={`rounded-lg border px-3 py-1.5 font-semibold cursor-pointer ${
                          roleCapabilities.role === r
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--accent-text)]'
                            : 'border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-1)]'
                        }`}
                      >
                        {ACCESS_ROLE_LABELS[r]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Autenticar via chave de acesso */}
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-2">
                <label htmlFor="access-key-unlock-input" className="block font-semibold text-[var(--ink-0)]">
                  Entrar com Chave de Acesso (e-mail @id.uff.br quando vinculado)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="access-email-unlock-input"
                    type="email"
                    value={accessEmailInput}
                    onChange={(e) => setAccessEmailInput(e.target.value)}
                    placeholder="docente@id.uff.br (se exigido)"
                    className="flex-1 min-w-[180px] rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5 text-xs"
                  />
                  <input
                    id="access-key-unlock-input"
                    type="password"
                    value={accessKeyInput}
                    onChange={(e) => setAccessKeyInput(e.target.value)}
                    placeholder="Digite sua chave de acesso..."
                    className="flex-1 min-w-[180px] rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAuthenticateAccessKey}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3.5 py-1.5 font-semibold cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Validar Chave</span>
                  </button>
                </div>
                {accessAuthError && (
                  <p className="text-red-700 font-semibold">{accessAuthError}</p>
                )}
              </div>

              {/* Emissão de novas chaves (somente Departamento / Chefia) */}
              {roleCapabilities.canManageAccessKeys && (
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[var(--ink-0)]">
                      Emitir Nova Chave de Acesso (SHA-256 + Salt)
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--ink-2)]">
                      Comissão ativa:{' '}
                      {accessControl.keys.filter((k) => !k.revoked && k.role === 'comissao_planejamento').length}
                      /{COMISSAO_EXTRA_MAX}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={newKeyLabel}
                      onChange={(e) => setNewKeyLabel(e.target.value)}
                      placeholder="Identificação (ex.: Banca Edital 112)"
                      className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5"
                    />
                    <select
                      aria-label="Perfil da nova chave"
                      value={newKeyRole}
                      onChange={(e) => setNewKeyRole(e.target.value as AccessRole)}
                      className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5"
                    >
                      <option value="comissao_planejamento">Comissão de Planejamento (máx. +{COMISSAO_EXTRA_MAX})</option>
                      <option value="docente_respondente">Docente Respondente (Formulário)</option>
                      <option value="banca_temporaria">Banca Temporária (janela certame)</option>
                      <option value="departamento">Departamento / Chefia</option>
                    </select>
                    <input
                      type="password"
                      value={newKeySecret}
                      onChange={(e) => setNewKeySecret(e.target.value)}
                      placeholder="Definir código secreto..."
                      className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5"
                    />
                  </div>

                  {(newKeyRole === 'banca_temporaria' || newKeyRole === 'comissao_planejamento') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        value={newKeyDocenteNome}
                        onChange={(e) => setNewKeyDocenteNome(e.target.value)}
                        placeholder="Nome completo do docente liberado *"
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5"
                      />
                      <input
                        type="email"
                        value={newKeyEmail}
                        onChange={(e) => setNewKeyEmail(e.target.value)}
                        placeholder="E-mail institucional @id.uff.br *"
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5"
                      />
                    </div>
                  )}

                  {newKeyRole === 'banca_temporaria' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        aria-label="Vincular certame à chave temporária"
                        value={newKeyCertameId}
                        onChange={(e) => {
                          const cid = e.target.value;
                          setNewKeyCertameId(cid);
                          const c = (state.concursosCertames || []).find((x) => x.id === cid);
                          if (c) {
                            if (c.dataInicio) setNewKeyFrom(c.dataInicio.slice(0, 10));
                            if (c.dataFim) setNewKeyTo(c.dataFim.slice(0, 10));
                          }
                        }}
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5"
                      >
                        <option value="">— Certame vinculado —</option>
                        {(state.concursosCertames || []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.edital} — {c.area}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        aria-label="Início da validade da chave"
                        value={newKeyFrom}
                        onChange={(e) => setNewKeyFrom(e.target.value)}
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5"
                      />
                      <input
                        type="date"
                        aria-label="Fim da validade da chave"
                        value={newKeyTo}
                        onChange={(e) => setNewKeyTo(e.target.value)}
                        className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleCreateNewAccessKey}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--gold)] hover:opacity-90 text-[#0C1A10] px-3.5 py-1.5 font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Liberar Perfil e Gerar Hash</span>
                  </button>

                  {accessControl.keys.length > 0 && (
                    <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)] pt-2">
                      {accessControl.keys.map((k) => {
                        const win = resolveEffectiveKeyWindow(k, state.concursosCertames);
                        return (
                          <div
                            key={k.id}
                            className="py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-semibold">
                                {k.docenteNome ? `${k.docenteNome} · ` : ''}{k.label} · {ACCESS_ROLE_LABELS[k.role]}{' '}
                                {k.revoked && <span className="text-red-700">(Revogada)</span>}
                              </div>
                              <div className="text-[11px] text-[var(--ink-2)] font-mono-code">
                                {k.email ? `${k.email} · ` : ''}Hash SHA-256: {k.hashHex.slice(0, 12)}…
                                {k.role === 'banca_temporaria' &&
                                  ` · Janela: ${win.validFrom || '—'} a ${win.validTo || '—'}`}
                              </div>
                            </div>
                            {!k.revoked && (
                              <button
                                type="button"
                                onClick={() =>
                                  commitState(
                                    (prev) => ({
                                      ...prev,
                                      accessControl: {
                                        ...(prev.accessControl || DEFAULT_ACCESS_CONTROL_STATE),
                                        keys: (prev.accessControl?.keys || []).map((item) =>
                                          item.id === k.id ? { ...item, revoked: true } : item
                                        ),
                                      },
                                    }),
                                    `Chave "${k.label}" revogada.`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" /> Revogar
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {liberatedAccessNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmação de liberação de perfil"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4"
        >
          <div className="animate-modal-settle w-full max-w-md rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[var(--deep-moss)] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-serif-editorial text-base font-bold">
                <CheckCircle2 className="w-5 h-5 text-[var(--tea-green)]" />
                <span>Perfil Liberado com Sucesso</span>
              </div>
              <button
                type="button"
                onClick={() => setLiberatedAccessNotice(null)}
                aria-label="Fechar aviso"
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-[var(--ink-1)]">
              <p className="text-sm font-semibold text-[var(--ink-0)]">
                {ACCESS_ROLE_LABELS[liberatedAccessNotice.role]}
              </p>
              {liberatedAccessNotice.docenteNome && (
                <div>
                  <strong>Docente:</strong> {liberatedAccessNotice.docenteNome}
                </div>
              )}
              {liberatedAccessNotice.email && (
                <div>
                  <strong>Chave e-mail (@id.uff.br):</strong>{' '}
                  <span className="font-mono-code">{liberatedAccessNotice.email}</span>
                </div>
              )}
              {liberatedAccessNotice.role === 'banca_temporaria' && (
                <div>
                  <strong>Período autorizado do certame:</strong>{' '}
                  {liberatedAccessNotice.validFrom || '—'} a {liberatedAccessNotice.validTo || '—'}
                </div>
              )}
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-2.5 space-y-1">
                <div className="text-[11px] font-semibold text-[var(--ink-2)]">
                  Link direto para enviar ao docente (restrito a este perfil):
                </div>
                <div className="font-mono-code text-[11px] break-all text-[var(--ink-0)]">
                  {liberatedAccessNotice.shareUrl}
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(liberatedAccessNotice.shareUrl);
                      pushToast('Link direto do perfil copiado.');
                    } catch {
                      pushToast('Copie o link exibido na caixa.');
                    }
                  }}
                  className="rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3.5 py-2 font-semibold cursor-pointer"
                >
                  Copiar Link do Perfil
                </button>
                <button
                  type="button"
                  onClick={() => setLiberatedAccessNotice(null)}
                  className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3.5 py-2 font-semibold text-[var(--ink-0)] cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <FlexiblePrintModal
        open={overviewPrintOpen}
        onClose={() => setOverviewPrintOpen(false)}
        title={`Relatório Executivo — Departamento SSN Integrado · ${state.semestreAtivo}`}
        targetElementId="ssn-overview-print"
        initialOrientation="landscape"
        onNotify={(msg) => pushToast(msg)}
      />

      <ToastStack toasts={toasts} onUndo={handleUndo} />
    </div>
  );
}

const ToastStack: React.FC<{ toasts: ToastMessage[]; onUndo: () => void }> = ({
  toasts,
  onUndo,
}) => {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="animate-toast-enter flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-white/10 bg-[var(--deep-moss)] text-white px-4 py-3 text-xs shadow-lg"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[var(--tea-green)] shrink-0" />
            <span className="truncate">{t.text}</span>
          </div>
          {t.canUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="shrink-0 font-semibold text-[#F4CB56] hover:underline cursor-pointer"
            >
              Desfazer
            </button>
          )}
        </div>
      ))}
    </div>
  );
};
