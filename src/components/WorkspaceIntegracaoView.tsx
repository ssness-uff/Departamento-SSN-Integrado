import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  FlaskConical,
  FolderOpen,
  GitMerge,
  RefreshCw,
  ShieldCheck,
  Table,
  UploadCloud,
} from 'lucide-react';
import JSZip from 'jszip';
import promptHydrogenMdRaw from '../../PROMPT_MESTRE_HYDROGEN.md?raw';
import geminiMdRaw from '../../GEMINI.md?raw';
import modulosDadosMdRaw from '../../MODULOS_E_DADOS.md?raw';
import designUxMdRaw from '../../DESIGN_UX.md?raw';
import agentsMdRaw from '../../AGENTS.md?raw';
import envExampleRaw from '../../.env.example?raw';
import firestoreRulesRaw from '../../firestore.rules?raw';
import firebaseBlueprintRaw from '../../firebase-blueprint.json?raw';
import firebaseConfigRaw from '../../firebase-applet-config.json?raw';
import {
  ChecklistItem,
  DriveWorkspaceFile,
  GoogleDocPreview,
  LivingManualSection,
  ModuloHubId,
  RouteMode,
  SheetIdsConfig,
  UnifiedOperationsState,
} from '../domain/types';
import {
  buildMasterAppsScriptCode,
  UNIFIED_APPS_SCRIPT_CODE,
} from '../domain/appsScriptTemplates';
import {
  buildMasterSpreadsheetSchemaExport,
  MASTER_SCHEMA_DICTIONARY,
  MASTER_SHEET_TABS,
  serializeMasterDatabaseTabs,
  SYSTEM_DECISIONS_CATALOG,
} from '../domain/masterSpreadsheet';
import { APPS_SCRIPT_REGISTRY } from '../domain/legacyModules';
import {
  buildGoogleResourceUrl,
  extractGoogleResourceId,
  getWorkspaceResourceKind,
  WorkspaceResourceKind,
} from '../domain/workspaceSheetsParsers';
import { LinkedSheetSyncReportItem } from '../services/googleWorkspaceSync';
import { GasWebAppUpdaterPanel } from './GasWebAppUpdaterPanel';
import {
  buildSatelliteWebhookClientSnippet,
  evaluateSheetConnectivityChecklist,
  RECOMMENDED_PENDING_SHEET_KEYS,
  STANDARD_SHEET_SPECS,
} from '../domain/connectivityGuide';
import { escapeCsvCell, sanitizeHttpUrl } from '../utils/security';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ManuaisVivosView } from './ManuaisVivosView';

interface WorkspaceIntegracaoViewProps {
  state: UnifiedOperationsState;
  userEmail?: string | null;
  userName?: string | null;
  hasToken: boolean;
  isAuthLoading: boolean;
  isSyncingSheets?: boolean;
  lastSyncAt?: string | null;
  lastSyncReport?: LinkedSheetSyncReportItem[];
  driveFiles: DriveWorkspaceFile[];
  isDriveLoading: boolean;
  syncStatusMessage: string | null;
  activeDocPreview: GoogleDocPreview | null;
  isDocLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshDrive: () => void;
  onSyncSheets: () => void;
  onUpdateSheetId: (key: keyof SheetIdsConfig, value: string) => void;
  onRequestWriteChecklists: () => void;
  onRequestCreateBaseSheet: () => void;
  onRequestPushPlanejamento?: () => void;
  onRequestPushPatrimonio?: () => void;
  onRequestPushSei?: () => void;
  onRequestPushDts?: () => void;
  onRequestPushScdp?: () => void;
  onRequestPushPlenarias?: () => void;
  onRequestPushEmentas?: () => void;
  onRequestPushFuncional?: () => void;
  onRequestPushMapa?: () => void;
  onRequestCreateMasterSheet?: () => void;
  onRequestPushMasterSheet?: () => void;
  onRequestPullMasterSheet?: () => void;
  onRequestIntegrateAllToMaster?: () => void;
  onRequestDistributeMasterToLinked?: () => void;
  onReadGoogleDoc: (documentId: string) => void;
  onRequestCreateGoogleDoc: (title: string, bodyText: string) => void;
  onRequestAppendGoogleDoc: (documentId: string, docTitle: string, textToAppend: string) => void;
  onOpenUnificacaoModal?: () => void;
  onOpenTestLab?: () => void;
  onToggleChecklist: (id: string) => void;
  onNavigateModule: (mod: ModuloHubId) => void;
  onSwitchRouteMode: (mode: RouteMode) => void;
  onExportManualToDoc: (manual: LivingManualSection, itens: ChecklistItem[]) => void;
  activeSubTab?: 'workspace' | 'manuais';
  onSubTabChange?: (tab: 'workspace' | 'manuais') => void;
  onPushAllToFirestore?: () => void;
  onPullFromFirestore?: () => void;
  isCloudSyncing?: boolean;
  hasCloudAuth?: boolean;
  onNotify: (msg: string) => void;
}

const SHEET_FIELDS: Array<{
  key: keyof SheetIdsConfig;
  label: string;
  desc: string;
  kind: WorkspaceResourceKind;
}> = [
  { key: 'masterId', label: 'Planilha Google Mestre Única (38 Abas · Centro SSN)', desc: 'Banco de dados relacional completo, regras/decisões, backup integral e backend Apps Script', kind: 'sheet' },
  { key: 'mapaId', label: 'Mapa de Produção Docente (Projeto 1)', desc: 'Respostas do formulário (46 entregues / pendentes), disciplinas, optativas e extensão', kind: 'sheet' },
  { key: 'baseId', label: 'Base Integrada do Planejamento (Projeto 2)', desc: 'Grade horária (Aulas), Semestres, Salas e ChecklistOperacional', kind: 'sheet' },
  { key: 'filaId', label: 'Fila de Interesse em Optativas (Planejamento)', desc: 'Ordem da fila rotativa de optativas e histórico por docente', kind: 'sheet' },
  { key: 'afastId', label: 'Afastamentos Docentes (Planejamento)', desc: 'Licenças e afastamentos integrados ao Mapa e Planejamento', kind: 'sheet' },
  { key: 'cadId', label: 'Cadastro de Docentes (Planejamento)', desc: 'Planilha auxiliar de docentes vinculados ao Planejamento', kind: 'sheet' },
  { key: 'patrimonioId', label: 'Planilha Patrimônio & Compras', desc: 'Inventário (Sala 516 e Sala da Chefia SSN) e lista anual de compras', kind: 'sheet' },
  { key: 'seiId', label: 'Acompanhamento SEI', desc: 'Planilha Base de processos SEI em tramitação e encaminhados', kind: 'sheet' },
  { key: 'dtsId', label: 'Planilha DTSs & Comissões', desc: 'Registro de Determinações de Serviço, membros e controle de publicação', kind: 'sheet' },
  { key: 'scdpId', label: 'Controle SCDP', desc: 'Afastamentos, PCDPs e prestações de contas', kind: 'sheet' },
  { key: 'plenariasId', label: 'Presença em Plenárias', desc: 'Listas nominais por exercício anual', kind: 'sheet' },
  { key: 'ementasId', label: 'Controle de Ementas', desc: 'Envios e conformidade com modelo padrão', kind: 'sheet' },
  { key: 'funcionalId', label: 'Acompanhamento Funcional', desc: 'Progressões e interstícios dos efetivos', kind: 'sheet' },
  { key: 'gedocDocentesId', label: 'Cadastro Docentes (Gerador de Documentos)', desc: 'Planilha de docentes para listas automáticas de presença e notas', kind: 'sheet' },
  { key: 'quadroDocId', label: 'Doc Quadro de Horários (Google Docs)', desc: 'Documento oficial do Quadro Horário vinculado ao Drive', kind: 'doc' },
  { key: 'ensalamentoDocId', label: 'Doc Ensalamento & Infraestrutura (Google Docs)', desc: 'Documento oficial de Ensalamento das 18 salas ESS', kind: 'doc' },
  { key: 'gedocFolderId', label: 'Pasta Gerador de Documentos no Google Drive', desc: 'Repositório de ofícios, atas, declarações e listas', kind: 'folder' },
  { key: 'plenariasFolderId', label: 'Pasta Plenárias no Google Drive', desc: 'Diretório raiz PLENÁRIAS/{ano}', kind: 'folder' },
];

export const WorkspaceIntegracaoView: React.FC<WorkspaceIntegracaoViewProps> = ({
  state,
  userEmail,
  userName,
  hasToken,
  isAuthLoading,
  isSyncingSheets,
  lastSyncAt,
  lastSyncReport = [],
  driveFiles,
  isDriveLoading,
  syncStatusMessage,
  activeDocPreview,
  isDocLoading,
  onSignIn,
  onSignOut,
  onRefreshDrive,
  onSyncSheets,
  onUpdateSheetId,
  onRequestWriteChecklists,
  onRequestCreateBaseSheet,
  onRequestPushPlanejamento,
  onRequestPushPatrimonio,
  onRequestPushSei,
  onRequestPushDts,
  onRequestPushScdp,
  onRequestPushPlenarias,
  onRequestPushEmentas,
  onRequestPushFuncional,
  onRequestPushMapa,
  onRequestCreateMasterSheet,
  onRequestPushMasterSheet,
  onRequestPullMasterSheet,
  onRequestIntegrateAllToMaster,
  onRequestDistributeMasterToLinked,
  onReadGoogleDoc,
  onRequestCreateGoogleDoc,
  onRequestAppendGoogleDoc,
  onOpenUnificacaoModal,
  onOpenTestLab,
  onToggleChecklist,
  onNavigateModule,
  onSwitchRouteMode,
  onExportManualToDoc,
  activeSubTab,
  onSubTabChange,
  onPushAllToFirestore,
  onPullFromFirestore,
  isCloudSyncing = false,
  hasCloudAuth = false,
  onNotify,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<'workspace' | 'manuais'>('workspace');
  const currentSubTab = activeSubTab ?? internalSubTab;
  const setCurrentSubTab = (t: 'workspace' | 'manuais') => {
    setInternalSubTab(t);
    onSubTabChange?.(t);
  };
  const [linkTargetKey, setLinkTargetKey] = useState<keyof SheetIdsConfig>('masterId');
  const [docIdInput, setDocIdInput] = useState('');
  const [appendText, setAppendText] = useState('');
  const [showMasterSchema, setShowMasterSchema] = useState(false);
  const [showStdHeaders, setShowStdHeaders] = useState(false);

  const appOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://departamento-ssn-integrado.uff.br';

  const targetKind = getWorkspaceResourceKind(linkTargetKey);
  const masterCodeGs = React.useMemo(() => buildMasterAppsScriptCode(state), [state]);
  const masterMatrices = React.useMemo(() => serializeMasterDatabaseTabs(state), [state]);
  const connectivityChecklist = React.useMemo(
    () => evaluateSheetConnectivityChecklist(state.sheetIds),
    [state.sheetIds]
  );
  const masterWebAppUrl =
    APPS_SCRIPT_REGISTRY.find((a) => a.id === 'AS-01')?.execUrl || '';
  const webhookClientSnippet = React.useMemo(
    () => buildSatelliteWebhookClientSnippet(masterWebAppUrl),
    [masterWebAppUrl]
  );
  const handleCopyWebhookClient = async () => {
    try {
      await navigator.clipboard.writeText(webhookClientSnippet);
      onNotify('WebhookClient.gs copiado! Configure SSN_MASTER_WEBAPP_URL e SSN_WEBHOOK_TOKEN em ScriptProperties nos satélites AS-01–AS-13.');
    } catch {
      onNotify('Não foi possível copiar automaticamente. Selecione o bloco abaixo.');
    }
  };

  const handleCopyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(UNIFIED_APPS_SCRIPT_CODE);
      onNotify('Código Apps Script (Code.gs) copiado para a área de transferência.');
    } catch {
      onNotify('Não foi possível copiar automaticamente. Selecione o bloco abaixo.');
    }
  };

  const handleCopyMasterAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(masterCodeGs);
      onNotify('Backend Apps Script Mestre (MasterCode.gs) copiado para a área de transferência.');
    } catch {
      onNotify('Não foi possível copiar automaticamente.');
    }
  };

  const triggerZipBlobDownload = (blob: Blob, filename: string) => {
    const zipBlob = new Blob([blob], { type: 'application/zip' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 2000);
  };

  const handleExportBundleZip = async () => {
    const zip = new JSZip();
    zip.file('PROMPT_MESTRE_HYDROGEN.md', promptHydrogenMdRaw);
    zip.file('Code.gs', UNIFIED_APPS_SCRIPT_CODE);
    zip.file('MasterCode.gs', masterCodeGs);
    zip.file('schema_planilha_mestre.json', JSON.stringify(buildMasterSpreadsheetSchemaExport(state), null, 2));
    zip.file('departamento_ssn_estado.json', JSON.stringify(state, null, 2));
    const docsFolder = zip.folder('documentacao_transposicao');
    if (docsFolder) {
      docsFolder.file('GEMINI.md', geminiMdRaw);
      docsFolder.file('MODULOS_E_DADOS.md', modulosDadosMdRaw);
      docsFolder.file('DESIGN_UX.md', designUxMdRaw);
      docsFolder.file('AGENTS.md', agentsMdRaw);
      docsFolder.file('.env.example', envExampleRaw);
    }
    const cloudFolder = zip.folder('firestore_nuvem_compartilhada');
    if (cloudFolder) {
      cloudFolder.file('firestore.rules', firestoreRulesRaw);
      cloudFolder.file('firebase-blueprint.json', firebaseBlueprintRaw);
      cloudFolder.file('firebase-applet-config.json', firebaseConfigRaw);
    }
    const folder = zip.folder('planilha_mestre_abas');
    if (folder) {
      for (const tabName of MASTER_SHEET_TABS) {
        const rows = masterMatrices[tabName] || [];
        const csvBody = rows
          .map((row) => row.map((cell) => escapeCsvCell(cell)).join(';'))
          .join('\r\n');
        folder.file(`${tabName}.csv`, `\uFEFF${csvBody}`);
      }
    }
    const blob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });
    triggerZipBlobDownload(blob, `departamento_ssn_planilha_mestre_${state.semestreAtivo}.zip`);
    onNotify(`Pacote Mestre Hydrogen exportado (${MASTER_SHEET_TABS.length} abas CSV, MasterCode.gs, Firestore e Prompt Mestre).`);
  };

  const handleExportAntigravityDocsZip = async () => {
    try {
      const zip = new JSZip();
      zip.file('PROMPT_MESTRE_HYDROGEN.md', promptHydrogenMdRaw);
      zip.file('GEMINI.md', geminiMdRaw);
      zip.file('MODULOS_E_DADOS.md', modulosDadosMdRaw);
      zip.file('DESIGN_UX.md', designUxMdRaw);
      zip.file('AGENTS.md', agentsMdRaw);
      zip.file('.env.example', envExampleRaw);
      zip.file('firestore.rules', firestoreRulesRaw);
      zip.file('firebase-blueprint.json', firebaseBlueprintRaw);
      const blob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 9 },
      });
      triggerZipBlobDownload(blob, 'documentacao_tecnica_ssn.zip');
      onNotify('Pacote de documentação técnica baixado com sucesso.');
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `Falha ao gerar ZIP: ${err.message}`
          : 'Falha ao gerar o arquivo ZIP da documentação.'
      );
    }
  };

  const handleDownloadGas12BancosZip = async () => {
    try {
      const resp = await fetch('/gas_app_12bancos_ssn.zip');
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const blob = await resp.blob();
      triggerZipBlobDownload(blob, 'gas_app_12bancos_ssn.zip');
      onNotify('Pacote gas_app_12bancos_ssn.zip (10 arquivos: appsscript.json, Código.gs, Setup.gs, Database.gs, FirestoreSync.gs, Splash.html, Index.html, AppAssets.html, AppStyles.html, AppBundle.html) baixado com sucesso.');
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `Falha ao baixar Web App GAS 12 Bancos (.zip): ${err.message}`
          : 'Falha ao baixar gas_app_12bancos_ssn.zip.'
      );
    }
  };

  const handleCreateOperationalSummaryDoc = () => {
    const pendentes = state.checklists.filter((c) => !c.concluido);
    const seiAbertos = state.sei.filter((s) => s.situacao !== 'Concluído' && !s.arquivado);
    const summaryText = [
      `RELATÓRIO OPERACIONAL SSN/ESS (UFF) — ${state.semestreAtivo}`,
      `Gerado em: ${new Date().toLocaleDateString('pt-BR')}`,
      '',
      `RESUMO DE INDICADORES`,
      `- Docentes ativos: ${state.docentes.filter((d) => d.ativo).length}`,
      `- Turmas na grade: ${state.alocacoesGrade.length}`,
      `- Processos SEI em aberto: ${seiAbertos.length}`,
      `- Checklists concluídos: ${state.checklists.filter((c) => c.concluido).length}/${state.checklists.length}`,
      '',
      `PENDÊNCIAS PRIORITÁRIAS DO CHECKLIST`,
      ...pendentes
        .slice(0, 8)
        .map((c) => `- [${c.prioridade.toUpperCase()}] ${c.titulo} (${c.setor} · Prazo ${c.prazo})`),
    ].join('\n');

    onRequestCreateGoogleDoc(
      `Departamento SSN Integrado (UFF) — Relatório Executivo (${state.semestreAtivo})`,
      summaryText
    );
  };

  const getSuggestedTargetForMime = (kindLabel: string): keyof SheetIdsConfig | null => {
    if (kindLabel === 'Google Docs') return 'quadroDocId';
    if (kindLabel === 'Pasta Drive') return 'gedocFolderId';
    if (kindLabel === 'Google Sheets') return 'baseId';
    return null;
  };

  const isFileCompatibleWithTarget = (kindLabel: string): boolean => {
    if (targetKind === 'sheet') return kindLabel === 'Google Sheets';
    if (targetKind === 'doc') return kindLabel === 'Google Docs';
    if (targetKind === 'folder') return kindLabel === 'Pasta Drive';
    return false;
  };

  const formatFieldLabelShort = (key: keyof SheetIdsConfig): string => {
    const map: Partial<Record<keyof SheetIdsConfig, string>> = {
      masterId: 'Planilha Mestre (38 Abas)',
      mapaId: 'Planilha Mapa',
      baseId: 'Planilha Base',
      filaId: 'Planilha Fila Optativas',
      afastId: 'Planilha Afastamentos',
      cadId: 'Planilha Cadastro',
      patrimonioId: 'Planilha Patrimônio',
      seiId: 'Planilha SEI',
      dtsId: 'Planilha DTS',
      scdpId: 'Planilha SCDP',
      plenariasId: 'Planilha Plenárias',
      ementasId: 'Planilha Ementas',
      funcionalId: 'Planilha Funcional',
      quadroDocId: 'Doc Quadro',
      ensalamentoDocId: 'Doc Ensalamento',
      gedocFolderId: 'Pasta GEDOC',
      gedocDocentesId: 'Planilha Docentes GEDOC',
      plenariasFolderId: 'Pasta Plenárias',
    };
    return map[key] || String(key);
  };

  return (
    <div className="space-y-6">
      {/* Top Sub-tab Switcher: Google Workspace & Manuais Vivos */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)]">
          <button
            type="button"
            onClick={() => setCurrentSubTab('workspace')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              currentSubTab === 'workspace' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Google Workspace, Drive &amp; Apps Script</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentSubTab('manuais')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              currentSubTab === 'manuais' ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Manuais Vivos ({state.manuaisVivos.length})</span>
          </button>
        </div>

        <div className="text-xs text-[var(--ink-2)] tabular-nums">
          Checklists vivos:{' '}
          <strong className="text-[var(--ink-0)]">
            {state.checklists.filter((c) => c.concluido).length}/{state.checklists.length}
          </strong>{' '}
          concluídos
        </div>
      </div>

      {currentSubTab === 'manuais' ? (
        <ManuaisVivosView
          state={state}
          onToggleChecklist={onToggleChecklist}
          onNavigateModule={onNavigateModule}
          onSwitchRouteMode={onSwitchRouteMode}
          onExportManualToDoc={onExportManualToDoc}
        />
      ) : (
        <>
          {/* Account & Bidirectional Sync Panel (Planilhas <-> Plataforma <-> Planilhas) */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
                  Fluxo Bidirecional Google Workspace · Planilhas ↔ Plataforma ↔ Planilhas
                </h2>
                <p className="text-xs text-[var(--ink-2)] mt-0.5">
                  Conecte sua conta institucional <span className="font-semibold">@id.uff.br</span> para importar dados reais de todas as planilhas vinculadas e gravar alterações de volta no Google Sheets com confirmação prévia.
                </p>
                {syncStatusMessage && (
                  <div
                    className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold ${
                      /^erro/i.test(syncStatusMessage.trim())
                        ? 'text-red-700 dark:text-red-300'
                        : 'text-[var(--accent-text)] dark:text-[var(--accent-text)]'
                    }`}
                  >
                    {/^erro/i.test(syncStatusMessage.trim()) ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{syncStatusMessage}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <GoogleSignInButton
                  userEmail={userEmail}
                  userName={userName}
                  hasToken={hasToken}
                  isLoading={isAuthLoading}
                  onSignIn={onSignIn}
                  onSignOut={onSignOut}
                />
                {hasToken && (
                  <>
                    <button
                      type="button"
                      onClick={onRequestIntegrateAllToMaster || onSyncSheets}
                      disabled={isSyncingSheets}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] disabled:opacity-60 cursor-pointer"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                      <span>{isSyncingSheets ? 'Lendo Planilhas...' : 'Planilha → Sistema'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onRefreshDrive}
                      disabled={isDriveLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{isDriveLoading ? 'Listando Drive...' : 'Listar Drive'}</span>
                    </button>
                  </>
                )}
                {onOpenUnificacaoModal && (
                  <button
                    type="button"
                    onClick={onOpenUnificacaoModal}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--brand)] text-[var(--accent-text)] dark:text-[var(--accent-text)] hover:bg-[var(--paper-0)] cursor-pointer"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    <span>Unificar Cadastros</span>
                  </button>
                )}
                {onOpenTestLab && (
                  <button
                    type="button"
                    onClick={onOpenTestLab}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-[#D4A017]" />
                    <span>Diagnóstico</span>
                  </button>
                )}
              </div>
            </div>

            {!hasToken ? (
              <div className="rounded-lg border border-[var(--gold)]/50 bg-[var(--gold-soft)]/80 dark:bg-[var(--gold)]/10 p-3.5 flex items-start gap-2.5 text-xs">
                <AlertTriangle className="w-4 h-4 text-[var(--gold-ink)] dark:text-[var(--gold-ink)] shrink-0 mt-0.5" />
                <div className="space-y-1 text-[var(--gold-ink)] dark:text-[var(--gold-ink)]">
                  <div className="font-semibold">
                    Sessão Google Drive/Sheets ainda não autenticada nesta aba do navegador
                  </div>
                  <div>
                    Por segurança OAuth, as planilhas privadas do domínio <strong>@id.uff.br</strong> não ficam armazenadas sem seu token ativo. Clique em <strong>Conectar Google</strong> para autenticar; a plataforma importará automaticamente o Mapa real (ex.: respostas de <strong>2027.1</strong>), Fila de Optativas, Afastamentos, Patrimônio, SEI e DTS.
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--ink-0)] flex items-center gap-1.5">
                    <ArrowUpFromLine className="w-3.5 h-3.5 text-[#D4A017]" />
                    <span>2. Enviar Alterações da Plataforma de Volta para as Planilhas (com confirmação)</span>
                  </span>
                  {lastSyncAt && (
                    <span className="text-[11px] text-[var(--ink-2)] tabular-nums">
                      Última leitura real: {new Date(lastSyncAt).toLocaleString('pt-BR')}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {onRequestPushMapa && (
                    <button
                      type="button"
                      onClick={onRequestPushMapa}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Salvar Mapa (Validações)</span>
                    </button>
                  )}
                  {onRequestPushPlanejamento && (
                    <button
                      type="button"
                      onClick={onRequestPushPlanejamento}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Salvar Planejamento (Base + Fila)</span>
                    </button>
                  )}
                  {onRequestPushPatrimonio && (
                    <button
                      type="button"
                      onClick={onRequestPushPatrimonio}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Salvar Patrimônio &amp; Compras</span>
                    </button>
                  )}
                  {onRequestPushSei && (
                    <button
                      type="button"
                      onClick={onRequestPushSei}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Salvar Processos SEI</span>
                    </button>
                  )}
                  {onRequestPushDts && (
                    <button
                      type="button"
                      onClick={onRequestPushDts}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Salvar DTSs &amp; Comissões</span>
                    </button>
                  )}
                  {onRequestPushScdp && (
                    <button
                      type="button"
                      onClick={onRequestPushScdp}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Salvar SCDP</span>
                    </button>
                  )}
                  {onRequestPushPlenarias && (
                    <button
                      type="button"
                      onClick={onRequestPushPlenarias}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Salvar Plenárias</span>
                    </button>
                  )}
                  {onRequestPushEmentas && (
                    <button
                      type="button"
                      onClick={onRequestPushEmentas}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Salvar Ementas</span>
                    </button>
                  )}
                  {onRequestPushFuncional && (
                    <button
                      type="button"
                      onClick={onRequestPushFuncional}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Salvar Funcional</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRequestWriteChecklists}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Gravar Checklists</span>
                  </button>
                </div>

                {lastSyncReport.length > 0 && (
                  <div className="pt-2 border-t border-[var(--hairline)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {lastSyncReport.map((item) => (
                      <div
                        key={item.key}
                        className={`rounded-md border px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 ${
                          item.ok
                            ? 'border-[var(--brand)]/30 bg-[var(--brand-soft)]/60 dark:bg-[var(--brand-soft)] text-[#111D13] dark:text-[var(--ink-1)]'
                            : 'border-red-300 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300'
                        }`}
                      >
                        <span className="font-semibold truncate">{item.label}</span>
                        <span className="shrink-0 font-mono-code text-[10px]">
                          {item.ok ? `${item.rowsCount ?? 0} lin.` : 'Erro acesso'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Cloud Firestore Multi-User Sync Actions */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                Nuvem Compartilhada · Firebase Firestore
              </h3>
              <p className="text-xs text-[var(--ink-2)] mt-0.5">
                Sincronize os 10 domínios operacionais entre dispositivos da chefia, comissão e bancas autenticadas com conta Google verificada.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onPushAllToFirestore && (
                <button
                  type="button"
                  onClick={onPushAllToFirestore}
                  disabled={isCloudSyncing || !hasCloudAuth}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] disabled:opacity-50 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>{isCloudSyncing ? 'Sincronizando...' : 'Publicar Base no Firestore'}</span>
                </button>
              )}
              {onPullFromFirestore && (
                <button
                  type="button"
                  onClick={onPullFromFirestore}
                  disabled={isCloudSyncing || !hasCloudAuth}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCloudSyncing ? 'animate-spin' : ''}`} />
                  <span>Baixar do Firestore</span>
                </button>
              )}
            </div>
          </div>

          <GasWebAppUpdaterPanel
            onNotify={onNotify}
            onDownloadFullZip={handleDownloadGas12BancosZip}
          />

          {/* Planilha Google Mestre Única (38 Abas Relacionais · Centro de Informações SSN & Apps Script) */}
          <div className="rounded-xl border-2 border-[var(--brand)]/40 bg-[var(--paper-1)] p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  <Database className="w-3.5 h-3.5" />
                  <span>Base Integrada do Departamento · Proteção de Dados</span>
                </div>
                <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
                  Planilha Google Mestre do Projeto ({MASTER_SHEET_TABS.length} Abas &amp; {SYSTEM_DECISIONS_CATALOG.length} Regras de Sistema)
                </h3>
                <p className="text-xs text-[var(--ink-2)] max-w-3xl">
                  Reúne todas as abas operacionais, perfis de acesso, cadastros unificados, grade, Mapa, SEI, SCDP, DTS, Plenárias, Concursos, GEDOC e Patrimônio em uma única Planilha Google pronta para backup integral e uso no Apps Script (<code className="font-mono-code">MasterCode.gs</code>).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyMasterAppsScript}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar MasterCode.gs</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportBundleZip}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#111D13] text-white hover:opacity-90 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar Pacote Mestre (.zip)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportAntigravityDocsZip}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Documentação Técnica (.zip)</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadGas12BancosZip}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:opacity-90 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Web App Apps Script (.zip)</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
              <input
                type="text"
                aria-label="ID ou URL da Planilha Google Mestre"
                value={state.sheetIds.masterId || ''}
                onChange={(e) => onUpdateSheetId('masterId', e.target.value)}
                placeholder="Cole aqui o ID ou URL da Planilha Mestre Única ou crie automaticamente no seu Drive..."
                className="flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs font-mono-code text-[var(--ink-0)]"
              />
              {extractGoogleResourceId(state.sheetIds.masterId || '') && (
                <a
                  href={sanitizeHttpUrl(
                    buildGoogleResourceUrl('masterId', state.sheetIds.masterId || ''),
                    '#'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)]/70 dark:bg-[var(--brand-soft)] text-[#111D13] dark:text-[var(--ink-1)] hover:underline whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir Planilha Mestre</span>
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {onRequestIntegrateAllToMaster && (
                  <button
                    type="button"
                    onClick={onRequestIntegrateAllToMaster}
                    disabled={!hasToken || isSyncingSheets}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--brand-2)] text-[#F7ECC8] border border-[var(--gold)]/60 hover:bg-[#193B16] disabled:opacity-50 cursor-pointer"
                  >
                    <GitMerge className="w-3.5 h-3.5 text-[#D4A017]" />
                    <span>Planilha → Sistema &amp; Mestre (sem testes)</span>
                  </button>
                )}
                {onRequestDistributeMasterToLinked && (
                  <button
                    type="button"
                    onClick={onRequestDistributeMasterToLinked}
                    disabled={!hasToken || isSyncingSheets}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--brand)] bg-[var(--paper-0)] text-[var(--accent-text)] dark:text-[var(--accent-text)] hover:bg-[var(--paper-2)] disabled:opacity-50 cursor-pointer"
                  >
                    <ArrowUpFromLine className="w-3.5 h-3.5" />
                    <span>Dashboard → Planilhas do Projeto</span>
                  </button>
                )}
                {onRequestCreateMasterSheet && (
                  <button
                    type="button"
                    onClick={onRequestCreateMasterSheet}
                    disabled={!hasToken}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] disabled:opacity-50 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Criar Planilha Mestre no Drive (38 Abas)</span>
                  </button>
                )}
                {onRequestPushMasterSheet && (
                  <button
                    type="button"
                    onClick={onRequestPushMasterSheet}
                    disabled={!hasToken || !extractGoogleResourceId(state.sheetIds.masterId || '')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Atualizar Planilha Mestre</span>
                  </button>
                )}
                {onRequestPullMasterSheet && (
                  <button
                    type="button"
                    onClick={onRequestPullMasterSheet}
                    disabled={!hasToken || !extractGoogleResourceId(state.sheetIds.masterId || '')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] disabled:opacity-50 cursor-pointer"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    <span>Restaurar da Planilha Mestre</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowMasterSchema((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] cursor-pointer"
              >
                <Table className="w-3.5 h-3.5" />
                <span>
                  {showMasterSchema
                    ? 'Ocultar Dicionário das 38 Abas'
                    : `Inspecionar Esquema Relacional (${MASTER_SCHEMA_DICTIONARY.length} Abas)`}
                </span>
              </button>
            </div>

            {showMasterSchema && (
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 space-y-2">
                <div className="text-[11px] font-semibold text-[var(--ink-1)]">
                  Mapa Linha por Linha &amp; Coluna por Coluna · 1 Entidade por Aba ({MASTER_SCHEMA_DICTIONARY.length} Tabelas)
                </div>
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-[11px] tabular-nums">
                    <thead>
                      <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                        <th className="py-1.5 pr-2 font-semibold">Aba Google Sheets</th>
                        <th className="py-1.5 pr-2 font-semibold">PK / FKs</th>
                        <th className="py-1.5 pr-2 font-semibold">Domínio Firestore</th>
                        <th className="py-1.5 pr-2 font-semibold text-right">Cols</th>
                        <th className="py-1.5 font-semibold text-right">Registros</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hairline)]">
                      {MASTER_SCHEMA_DICTIONARY.map((spec) => {
                        const rowCount = Math.max(0, (masterMatrices[spec.tabName]?.length || 1) - 1);
                        return (
                          <tr key={spec.tabName} className="hover:bg-[var(--paper-1)]">
                            <td className="py-1.5 pr-2 font-mono-code font-semibold text-[var(--ink-0)]">
                              {spec.tabName}
                              <div className="font-sans font-normal text-[10px] text-[var(--ink-2)] truncate max-w-xs">
                                {spec.entidadeTs}
                              </div>
                            </td>
                            <td className="py-1.5 pr-2 text-[var(--ink-2)]">
                              <span className="font-mono-code text-[10px] text-[var(--ink-0)]">PK: {spec.chavePrimaria}</span>
                              {spec.chavesEstrangeiras !== '—' && (
                                <div className="text-[10px] truncate max-w-[220px]" title={spec.chavesEstrangeiras}>
                                  FK: {spec.chavesEstrangeiras}
                                </div>
                              )}
                            </td>
                            <td className="py-1.5 pr-2 font-mono-code text-[10px] text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                              {spec.dominioFirestore}
                            </td>
                            <td className="py-1.5 pr-2 text-right font-mono-code">{spec.colunas.length}</td>
                            <td className="py-1.5 text-right font-mono-code font-semibold">{rowCount}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>


          {/* Bidirectional Workspace Sync Protection Summary */}
          <div className="rounded-xl border border-[var(--brand)]/35 bg-[var(--brand-soft)]/60 dark:bg-[var(--brand-soft)] p-4 flex flex-col sm:flex-row sm:items-start gap-3 text-xs">
            <ShieldCheck className="w-5 h-5 text-[var(--accent-text)] dark:text-[var(--accent-text)] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-[#111D13] dark:text-[#F7ECC8]">
                Proteção da Sincronização Bidirecional (Drive / Sheets / Docs)
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-[var(--ink-1)]">
                <li>
                  <strong>Proteção de dados pessoais no Mapa e Ementas:</strong> colunas <code>SIAPE</code>, <code>Email</code> e <code>CPF</code> são bloqueadas na importação do Mapa, mantendo apenas nomes canônicos e respostas operacionais.
                </li>
                <li>
                  <strong>Extração automática de IDs:</strong> você pode colar o link completo do Google Sheets, Google Docs ou Pasta do Google Drive — a plataforma extrai o ID oficial automaticamente e abre sempre no tipo correto.
                </li>
                <li>
                  <strong>Gravação com confirmação explícita:</strong> nenhuma alteração da plataforma sobrescreve suas planilhas no Drive sem sua revisão e aprovação no diálogo de confirmação.
                </li>
              </ul>
            </div>
          </div>

          {/* Checklist de Conectividade: 5 IDs pendentes, Trigger 30 min, Cabeçalhos Padrão & Webhook AS-01–AS-13 */}
          <div className="rounded-xl border border-[var(--gold)]/45 bg-[var(--paper-1)] p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Conectividade &amp; Padronização · {connectivityChecklist.connectedCount}/{connectivityChecklist.total} Planilhas Vinculadas
                  </span>
                </div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Checklist dos 5 IDs Pendentes, Trigger Automático &amp; Webhook (AS-01–AS-13)
                </h3>
                <p className="text-xs text-[var(--ink-2)] max-w-3xl">
                  Na Web App Apps Script (pacote <code className="font-mono-code">gas_app_12bancos_ssn.zip</code>), você conta com criação em 1 clique das planilhas ausentes no Drive, trigger automático (<strong>30 min / 1h / 6h</strong>), diagnóstico de permissões de edição (<code className="font-mono-code">ssn.ess@id.uff.br</code>) e webhook autenticado <code className="font-mono-code">doPost</code>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowStdHeaders((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] cursor-pointer"
                >
                  <Table className="w-3.5 h-3.5" />
                  <span>{showStdHeaders ? 'Ocultar Cabeçalhos Padrão' : 'Ver Cabeçalhos Padrão (13)'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyWebhookClient}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar WebhookClient.gs</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--ink-0)]">
                  5 planilhas recomendadas ({connectivityChecklist.recommendedConnectedCount}/{connectivityChecklist.recommendedTotal} conectadas)
                </span>
                {connectivityChecklist.recommendedPendingKeys.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-[var(--gold-ink)]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{connectivityChecklist.recommendedPendingKeys.length} pendente(s) — clique para vincular</span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {RECOMMENDED_PENDING_SHEET_KEYS.map((recKey) => {
                  const item = connectivityChecklist.items.find((i) => i.key === recKey);
                  const connected = Boolean(item?.connected);
                  const shortLabel = (item?.label || recKey).replace(/\s*\([^)]*\)/g, '');
                  return (
                    <button
                      key={recKey}
                      type="button"
                      onClick={() => {
                        setLinkTargetKey(recKey);
                        const el = document.getElementById(`sheet-${recKey}`);
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          el.focus();
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                        connected
                          ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                          : 'border-amber-300 bg-[var(--gold-soft)]/60 dark:bg-amber-950/30 text-[#111D13] dark:text-[var(--gold-ink)] hover:bg-[var(--gold-soft)]'
                      }`}
                    >
                      <span>{shortLabel}</span>
                      <span className="font-mono-code text-[10px]">
                        · {connected ? 'Conectado' : 'Falta vincular'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {showStdHeaders && (
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                      <th className="py-1.5 pr-3 font-semibold">Planilha</th>
                      <th className="py-1.5 pr-3 font-semibold">Status</th>
                      <th className="py-1.5 pr-3 font-semibold">Abas Esperadas</th>
                      <th className="py-1.5 font-semibold">Cabeçalhos Padrão (Linha 1)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {STANDARD_SHEET_SPECS.map((spec) => {
                      const linked = Boolean((state.sheetIds[spec.key] || '').trim());
                      return (
                        <tr key={spec.key}>
                          <td className="py-1.5 pr-3 font-semibold text-[var(--ink-0)] whitespace-nowrap">
                            {spec.label}
                          </td>
                          <td className="py-1.5 pr-3 whitespace-nowrap">
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                linked
                                  ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-[var(--paper-2)] text-[var(--ink-2)]'
                              }`}
                            >
                              {linked ? 'Conectado' : 'Falta vincular'}
                            </span>
                          </td>
                          <td className="py-1.5 pr-3 font-mono-code text-[10px] text-[var(--ink-1)]">
                            {spec.tabs.join(', ')}
                          </td>
                          <td className="py-1.5 font-mono-code text-[10px] text-[var(--ink-2)]">
                            {spec.headers.join(' | ')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="space-y-1.5 pt-1 border-t border-[var(--hairline)]">
              <div className="text-[11px] font-semibold text-[var(--ink-1)]">
                Snippet <code className="font-mono-code">WebhookClient.gs</code> para projetos satélites (<code className="font-mono-code">AS-01–AS-13</code>) · Zero segredos no código (lê <code className="font-mono-code">SSN_WEBHOOK_TOKEN</code> de <code className="font-mono-code">ScriptProperties</code>)
              </div>
              <pre className="max-h-44 overflow-auto rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 text-[10px] font-mono-code text-[var(--ink-1)] leading-relaxed">
                {webhookClientSnippet}
              </pre>
            </div>
          </div>

          {/* Drive Explorer + Linked Spreadsheet IDs */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-6 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Planilhas, Docs &amp; Pastas Integradas ({SHEET_FIELDS.filter((f) => Boolean((state.sheetIds[f.key] || '').trim())).length}/{SHEET_FIELDS.length})
                  </h3>
                  <div className="text-xs text-[var(--ink-2)]">
                    Cole o ID ou a URL completa do Google Drive/Sheets/Docs para vincular cada módulo.
                  </div>
                </div>
                {hasToken && (
                  <button
                    type="button"
                    onClick={onRequestCreateBaseSheet}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--brand)] text-[var(--accent-text)] dark:text-[var(--accent-text)] hover:bg-[var(--paper-0)] cursor-pointer whitespace-nowrap"
                  >
                    + Criar Planilha Base
                  </button>
                )}
              </div>

              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                {SHEET_FIELDS.map((field) => {
                  const currentVal = state.sheetIds[field.key] || '';
                  const resourceUrl = buildGoogleResourceUrl(field.key, currentVal);
                  return (
                    <div key={field.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`sheet-${field.key}`}
                          className="block text-xs font-semibold text-[var(--ink-0)]"
                        >
                          {field.label}
                        </label>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              currentVal.trim()
                                ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                                : (RECOMMENDED_PENDING_SHEET_KEYS as readonly string[]).includes(field.key)
                                ? 'bg-[var(--gold-soft)] dark:bg-amber-950/40 text-[#111D13] dark:text-[var(--gold-ink)]'
                                : 'bg-[var(--paper-2)] text-[var(--ink-2)]'
                            }`}
                          >
                            {currentVal.trim() ? 'Conectado' : 'Falta vincular'}
                          </span>
                          <span className="text-[10px] font-mono-code uppercase text-[var(--ink-2)]">
                            {field.kind === 'folder' ? 'Pasta Drive' : field.kind === 'doc' ? 'Google Docs' : 'Google Sheets'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          id={`sheet-${field.key}`}
                          type="text"
                          value={currentVal}
                          onChange={(e) =>
                            onUpdateSheetId(field.key, extractGoogleResourceId(e.target.value))
                          }
                          placeholder={
                            field.kind === 'folder'
                              ? 'Cole o ID ou URL da pasta no Google Drive...'
                              : field.kind === 'doc'
                              ? 'Cole o ID ou URL do Google Docs...'
                              : 'Cole o ID ou URL da planilha do Google Sheets...'
                          }
                          className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs font-mono-code text-[var(--ink-0)]"
                        />
                        {resourceUrl && (
                          <a
                            href={sanitizeHttpUrl(resourceUrl, '#')}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Abrir ${field.label}`}
                            className="p-2 rounded-lg border border-[var(--hairline)] text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--ink-2)]">{field.desc}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="xl:col-span-6 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Explorador do Google Drive &amp; Apps Script
                  </h3>
                  <div className="text-xs text-[var(--ink-2)]">
                    Escolha o destino compatível e clique em "Vincular" (Planilha → Sheet, Doc → Docs, Pasta → Drive).
                  </div>
                </div>
                <select
                  aria-label="Módulo de destino para vincular recurso do Drive"
                  value={linkTargetKey}
                  onChange={(e) => setLinkTargetKey(e.target.value as keyof SheetIdsConfig)}
                  className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs text-[var(--ink-0)] max-w-full"
                >
                  {SHEET_FIELDS.map((f) => (
                    <option key={f.key} value={f.key}>
                      Destino ({f.kind === 'folder' ? 'Pasta' : f.kind === 'doc' ? 'Doc' : 'Planilha'}): {f.label}
                    </option>
                  ))}
                </select>
              </div>

              {!hasToken ? (
                <div className="rounded-lg border border-dashed border-[var(--hairline)] bg-[var(--paper-0)] p-6 text-center">
                  <div className="text-sm font-semibold text-[var(--ink-0)]">
                    Conta Google Workspace não conectada nesta sessão
                  </div>
                  <p className="text-xs text-[var(--ink-2)] mt-1 mb-4">
                    Entre com sua conta Google para navegar em tempo real pelas planilhas, documentos, pastas e projetos Apps Script do seu Drive.
                  </p>
                  <GoogleSignInButton
                    userEmail={userEmail}
                    userName={userName}
                    hasToken={hasToken}
                    isLoading={isAuthLoading}
                    onSignIn={onSignIn}
                    onSignOut={onSignOut}
                  />
                </div>
              ) : driveFiles.length === 0 ? (
                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-6 text-center text-xs text-[var(--ink-2)]">
                  Clique em "Listar Drive" acima para carregar planilhas, documentos e pastas do seu Google Drive.
                </div>
              ) : (
                <div className="max-h-[480px] overflow-y-auto divide-y divide-[var(--hairline)]">
                  {driveFiles.map((file) => {
                    const compatible = isFileCompatibleWithTarget(file.kindLabel);
                    const suggestedKey = getSuggestedTargetForMime(file.kindLabel);
                    return (
                      <div
                        key={file.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--ink-0)] truncate">
                            {file.name}
                          </div>
                          <div className="text-[11px] text-[var(--ink-2)] tabular-nums">
                            {file.kindLabel} · Modificado em{' '}
                            {new Date(file.modifiedTime).toLocaleDateString('pt-BR')}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {suggestedKey && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!compatible) {
                                  setLinkTargetKey(suggestedKey);
                                  onNotify(
                                    `Destino ajustado para ${formatFieldLabelShort(suggestedKey)} (${file.kindLabel}). Clique novamente em Vincular para confirmar ou altere o destino acima.`
                                  );
                                  return;
                                }
                                onUpdateSheetId(linkTargetKey, file.id);
                                onNotify(`"${file.name}" vinculado em ${formatFieldLabelShort(linkTargetKey)}.`);
                              }}
                              title={
                                compatible
                                  ? `Vincular em ${formatFieldLabelShort(linkTargetKey)}`
                                  : `Tipo incompatível com ${formatFieldLabelShort(linkTargetKey)} — clique para selecionar destino compatível`
                              }
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                                compatible
                                  ? 'bg-[var(--brand)] text-white hover:bg-[var(--brand-2)]'
                                  : 'border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-2)] hover:bg-[var(--paper-2)]'
                              }`}
                            >
                              {compatible ? 'Vincular' : 'Selecionar destino'}
                            </button>
                          )}
                          {file.kindLabel === 'Google Docs' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDocIdInput(file.id);
                                onReadGoogleDoc(file.id);
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#111D13] text-white hover:opacity-90 cursor-pointer"
                            >
                              Ler Doc
                            </button>
                          )}
                          {file.webViewLink && sanitizeHttpUrl(file.webViewLink) && (
                            <a
                              href={sanitizeHttpUrl(file.webViewLink, '#')}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 text-[11px] font-semibold rounded-md border border-[var(--hairline)] text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
                            >
                              Abrir
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Google Docs Operacionais · Leitura, Exportação & Atualização */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Google Docs Operacionais · Atas, Relatórios &amp; Manuais Vivos
                </h3>
                <div className="text-xs text-[var(--ink-2)]">
                  Leia documentos do Google Docs pelo ID ou direto do Drive, crie relatórios executivos e anexe registros com confirmação prévia.
                </div>
              </div>
              <button
                type="button"
                onClick={handleCreateOperationalSummaryDoc}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Gerar Relatório no Google Docs</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                aria-label="ID do documento Google Docs"
                value={docIdInput}
                onChange={(e) => setDocIdInput(extractGoogleResourceId(e.target.value))}
                placeholder="Cole o ID ou URL de um Google Docs ou clique em 'Ler Doc' na lista do Drive..."
                className="flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs font-mono-code text-[var(--ink-0)]"
              />
              <button
                type="button"
                onClick={() => onReadGoogleDoc(docIdInput)}
                disabled={isDocLoading || !docIdInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{isDocLoading ? 'Lendo Doc...' : 'Ler Google Doc'}</span>
              </button>
            </div>

            {activeDocPreview && (
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--ink-0)]">
                      {activeDocPreview.title}
                    </div>
                    <div className="text-[11px] text-[var(--ink-2)] tabular-nums">
                      ID: {activeDocPreview.documentId} · {activeDocPreview.wordCount} palavras
                      {activeDocPreview.headings.length > 0
                        ? ` · Seções: ${activeDocPreview.headings.slice(0, 3).join(' / ')}`
                        : ''}
                    </div>
                  </div>
                  <a
                    href={sanitizeHttpUrl(activeDocPreview.documentUrl, '#')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-[var(--hairline)] text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Abrir no Docs</span>
                  </a>
                </div>

                <pre className="max-h-48 overflow-auto rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] p-3 text-xs text-[var(--ink-1)] whitespace-pre-wrap leading-relaxed">
                  {activeDocPreview.contentText || '(Documento vazio)'}
                </pre>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    aria-label="Texto para anexar ao Google Docs"
                    value={appendText}
                    onChange={(e) => setAppendText(e.target.value)}
                    placeholder="Digite um registro ou despacho para anexar ao final deste documento..."
                    className="flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs text-[var(--ink-0)]"
                  />
                  <button
                    type="button"
                    disabled={!appendText.trim()}
                    onClick={() => {
                      onRequestAppendGoogleDoc(
                        activeDocPreview.documentId,
                        activeDocPreview.title,
                        appendText
                      );
                      setAppendText('');
                    }}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    Anexar ao Doc
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Publicação, Links Oficiais & Incorporação no Google Sites */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Publicação, Links Oficiais &amp; Incorporação no Google Sites
                </h3>
                <div className="text-xs text-[var(--ink-2)]">
                  Endereços dinâmicos do ambiente ativo para operacionalização departamental e código HTML pronto para incorporar no Google Sites (Inserir → Incorporar → Incorporar código).
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const snippet = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    html,body{margin:0;padding:0;height:100%;font-family:system-ui,-apple-system,sans-serif;background:#F8FAF8;}
    .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:10px 14px;background:#0F2E12;color:#fff;font-size:13px;}
    .bar a{color:#111D13;background:#D4A017;padding:6px 12px;border-radius:6px;font-weight:700;text-decoration:none;}
    iframe{width:100%;height:calc(100vh - 52px);min-height:820px;border:0;display:block;}
  </style>
</head>
<body>
  <div class="bar">
    <span><strong>Departamento SSN Integrado · UFF</strong></span>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <a href="${appOrigin}/?mode=form" target="_blank" rel="noopener">Abrir Formulário Docente</a>
      <a href="${appOrigin}/?mode=gestao-manual" target="_blank" rel="noopener">Painel Gestores</a>
      <a href="${appOrigin}/" target="_blank" rel="noopener">Abrir em Tela Cheia</a>
    </div>
  </div>
  <iframe src="${appOrigin}/" allow="clipboard-read; clipboard-write" loading="lazy"></iframe>
</body>
</html>`;
                  try {
                    await navigator.clipboard.writeText(snippet);
                    onNotify('Código HTML para Google Sites copiado.');
                  } catch {
                    onNotify('Copie manualmente o bloco HTML de incorporação abaixo.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar HTML para Google Sites</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {[
                {
                  title: '1. Hub Completo (Chefia / Secretaria)',
                  url: `${appOrigin}/`,
                  desc: 'Acesso integral a Planejamento, SEI, DTS, Plenárias, Concursos, Documentos e Patrimônio.',
                },
                {
                  title: '2. Formulário Docente (Público)',
                  url: `${appOrigin}/?mode=form`,
                  desc: 'Link isolado para envio aos docentes por e-mail institucional ou página aberta do Site.',
                },
                {
                  title: '3. Painel Gestores & Manuais',
                  url: `${appOrigin}/?mode=gestao-manual`,
                  desc: 'Visão consolidada de checklists, prazos críticos e conformidade dos manuais vivos.',
                },
              ].map((item) => (
                <div
                  key={item.url}
                  className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 space-y-1.5"
                >
                  <div className="font-semibold text-[var(--ink-0)]">{item.title}</div>
                  <div className="text-[11px] text-[var(--ink-2)]">{item.desc}</div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="truncate font-mono-code text-[10px] text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                      {item.url}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(item.url);
                          onNotify(`Link copiado: ${item.title}`);
                        } catch {
                          onNotify(item.url);
                        }
                      }}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--hairline)] bg-[var(--paper-1)] hover:bg-[var(--paper-2)] cursor-pointer text-[11px] font-semibold"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copiar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <pre className="max-h-44 overflow-auto rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 text-[11px] font-mono-code text-[var(--ink-1)] leading-relaxed">{`<!-- Google Sites: Inserir -> Incorporar -> Incorporar código -->
<iframe src="${appOrigin}/" style="width:100%;height:860px;border:0;" allow="clipboard-read; clipboard-write"></iframe>`}</pre>
          </div>

          {/* Registro dos 13 Projetos Google Apps Script Internalizados */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3">
            <div>
              <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                13 Projetos Google Apps Script Internalizados (`/exec`) &amp; Planilhas Vinculadas
              </h3>
              <div className="text-xs text-[var(--ink-2)]">
                Cada linha conecta o aplicativo web legado (`/exec`) às suas planilhas, documentos ou pastas reais no Google Drive.
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                    <th className="py-2 pr-3 font-semibold">Projeto / Módulo</th>
                    <th className="py-2 pr-3 font-semibold">Escopo Operacionalizado</th>
                    <th className="py-2 pr-3 font-semibold">Planilha / Recurso Drive</th>
                    <th className="py-2 text-right font-semibold">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {APPS_SCRIPT_REGISTRY.map((ep) => {
                    const keysToShow = ep.relatedSheetKeys?.length
                      ? ep.relatedSheetKeys
                      : ep.sheetIdKey
                      ? [ep.sheetIdKey]
                      : [];
                    const linkedLinks = keysToShow
                      .map((k) => {
                        const rawVal = (state.sheetIds[k] || (k === ep.sheetIdKey ? ep.sheetIdValor : '') || '').trim();
                        if (!rawVal) return null;
                        return {
                          key: k,
                          label: formatFieldLabelShort(k),
                          url: buildGoogleResourceUrl(k, rawVal),
                        };
                      })
                      .filter((x): x is { key: keyof SheetIdsConfig; label: string; url: string } => Boolean(x && x.url));

                    return (
                      <tr key={ep.id} className="hover:bg-[var(--paper-0)]">
                        <td className="py-2.5 pr-3 font-semibold text-[var(--ink-0)]">
                          <span className="font-mono-code text-[10px] text-[var(--ink-2)] mr-1.5">
                            {ep.id}
                          </span>
                          {ep.nome}
                          <div className="text-[10px] font-mono-code text-[var(--accent-text)] dark:text-[var(--accent-text)] mt-0.5">
                            Módulo: {ep.modulo}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--ink-2)]">{ep.escopo}</td>
                        <td className="py-2.5 pr-3">
                          {linkedLinks.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {linkedLinks.map((lnk) => (
                                <a
                                  key={lnk.key}
                                  href={sanitizeHttpUrl(lnk.url, '#')}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--brand)]/35 bg-[var(--brand-soft)]/70 dark:bg-[var(--brand-soft)] text-[11px] font-semibold text-[#111D13] dark:text-[var(--ink-1)] hover:underline"
                                >
                                  <ExternalLink className="w-2.5 h-2.5" />
                                  <span>{lnk.label}</span>
                                </a>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-[var(--ink-2)]">
                              {ep.sheetIdKey ? `ID pendente (${formatFieldLabelShort(ep.sheetIdKey)})` : 'Módulo local'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onNavigateModule(ep.modulo)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer text-[11px] font-semibold"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Módulo</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(ep.execUrl);
                                  onNotify(`URL ${ep.id} copiada.`);
                                } catch {
                                  onNotify(ep.execUrl);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              <span>Copiar</span>
                            </button>
                            <a
                              href={sanitizeHttpUrl(ep.execUrl, '#')}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--brand)] text-white hover:bg-[var(--brand-2)]"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Apps Script</span>
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Unified Apps Script Code.gs */}
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Roteador Google Apps Script Unificado (`Code.gs`)
                </h3>
                <div className="text-xs text-[var(--ink-2)]">
                  Conecta os web apps legados do Google Apps Script diretamente às planilhas e pastas oficiais no seu Drive.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAppsScript}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Code.gs</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportBundleZip}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar ZIP</span>
                </button>
              </div>
            </div>

            <pre className="max-h-60 overflow-auto rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-4 text-[11px] font-mono-code text-[var(--ink-1)] leading-relaxed">
              {UNIFIED_APPS_SCRIPT_CODE}
            </pre>
          </div>
        </>
      )}
    </div>
  );
};
