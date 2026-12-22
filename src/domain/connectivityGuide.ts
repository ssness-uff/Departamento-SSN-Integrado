import { SheetIdsConfig } from './types';

export const RECOMMENDED_PENDING_SHEET_KEYS = [
  'baseId',
  'scdpId',
  'plenariasId',
  'ementasId',
  'funcionalId',
] as const;

export type RecommendedPendingSheetKey = (typeof RECOMMENDED_PENDING_SHEET_KEYS)[number];

export interface StandardSheetSpec {
  key: keyof SheetIdsConfig;
  label: string;
  tabs: string[];
  headers: string[];
  recommended?: boolean;
}

/**
 * Espelho canônico de `SSN_LINKED_SHEET_SPECS_` em `gas_app/Database.gs`.
 * Mantém abas e cabeçalhos padronizados entre a app React e o Apps Script.
 */
export const STANDARD_SHEET_SPECS: StandardSheetSpec[] = [
  {
    key: 'mapaId',
    label: 'Mapa de Produção Docente',
    tabs: [
      'Identificacao',
      'Disciplinas',
      'Optativas',
      'Orientacao',
      'Pesquisa',
      'Extensao',
      'Licencas',
      'Sugestoes',
      'Validacoes',
    ],
    headers: ['Timestamp', 'Semestre', 'Docente', 'Cargo', 'LicencaProxSemestre'],
  },
  {
    key: 'cadId',
    label: 'Cadastros Mestres SSN',
    tabs: ['Docentes'],
    headers: ['Nome', 'Vinculo', 'Ativo', 'Observacao'],
  },
  {
    key: 'gedocDocentesId',
    label: 'Docentes GEDOC',
    tabs: ['Docentes'],
    headers: ['Nome', 'Vinculo', 'Ativo'],
  },
  {
    key: 'baseId',
    label: 'Planejamento Base (Grade)',
    tabs: ['Aulas', 'Salas', 'Semestres'],
    headers: [
      'Semestre',
      'Docente',
      'Codigo',
      'Disciplina',
      'Turma',
      'Dia',
      'Horario',
      'Turno',
      'Sala',
      'Ch',
      'Alunos',
    ],
    recommended: true,
  },
  {
    key: 'filaId',
    label: 'Fila de Optativas',
    tabs: ['Fila'],
    headers: [
      'Ordem',
      'Docente',
      'Disciplina',
      'Turno',
      'Semestre',
      'Status',
      'Historico',
      'Observacao',
    ],
  },
  {
    key: 'afastId',
    label: 'Afastamentos Docentes',
    tabs: ['Afastamentos'],
    headers: ['Docente', 'Ano', 'Tipo', 'Inicio', 'Termino', 'Instituicao', 'Status', 'Plenaria'],
  },
  {
    key: 'seiId',
    label: 'Processos SEI',
    tabs: ['Processos'],
    headers: [
      'Numero',
      'Assunto',
      'Interessado',
      'DataEntrada',
      'Unidade',
      'Situacao',
      'Pendencia',
      'Observacoes',
      'Arquivado',
    ],
  },
  {
    key: 'scdpId',
    label: 'SCDP Diárias & Passagens',
    tabs: ['SCDP'],
    headers: [
      'PCDP',
      'Docente',
      'Tipo',
      'Local',
      'Instituicao',
      'Inicio',
      'Termino',
      'Pendencia',
      'Status',
    ],
    recommended: true,
  },
  {
    key: 'dtsId',
    label: 'DTS & Comissões',
    tabs: ['DTS'],
    headers: ['DTS', 'Numero', 'Assunto', 'Interessado', 'Membros', 'Controle', 'Tipo', 'Data'],
  },
  {
    key: 'patrimonioId',
    label: 'Patrimônio & Compras',
    tabs: ['Patrimonio'],
    headers: [
      'Tipo',
      'Descricao',
      'Tombamento',
      'Local',
      'Ano',
      'Conservacao',
      'Qtd',
      'Status',
      'Observacao',
    ],
  },
  {
    key: 'plenariasId',
    label: 'Plenárias Departamentais',
    tabs: ['Plenarias'],
    headers: ['Ano', 'Data', 'Tipo', 'Docente', 'Presenca', 'Observacao'],
    recommended: true,
  },
  {
    key: 'ementasId',
    label: 'Ementas & Planos',
    tabs: ['Ementas'],
    headers: ['Semestre', 'Docente', 'Turma', 'Codigo', 'Disciplina', 'Enviou', 'Modelo'],
    recommended: true,
  },
  {
    key: 'funcionalId',
    label: 'Funcional & Progressões',
    tabs: ['Funcional'],
    headers: [
      'Docente',
      'NivelAtual',
      'ProximoNivel',
      'UltimaProgr',
      'ProximaProgr',
      'Vencimento',
    ],
    recommended: true,
  },
];

export interface SheetConnectivityChecklistItem {
  key: keyof SheetIdsConfig;
  label: string;
  connected: boolean;
  recommended: boolean;
  tabs: string[];
  headers: string[];
}

export interface SheetConnectivityChecklistSummary {
  total: number;
  connectedCount: number;
  pendingCount: number;
  recommendedTotal: number;
  recommendedConnectedCount: number;
  recommendedPendingKeys: RecommendedPendingSheetKey[];
  items: SheetConnectivityChecklistItem[];
}

export function evaluateSheetConnectivityChecklist(
  sheetIds: Partial<SheetIdsConfig> | null | undefined
): SheetConnectivityChecklistSummary {
  const ids = sheetIds || {};
  const recSet = new Set<string>(RECOMMENDED_PENDING_SHEET_KEYS);

  const items: SheetConnectivityChecklistItem[] = STANDARD_SHEET_SPECS.map((spec) => {
    const raw = String(ids[spec.key] || '').trim();
    return {
      key: spec.key,
      label: spec.label,
      connected: raw.length > 0,
      recommended: recSet.has(spec.key),
      tabs: spec.tabs,
      headers: spec.headers,
    };
  });

  const recommendedPendingKeys = RECOMMENDED_PENDING_SHEET_KEYS.filter(
    (k) => !String(ids[k] || '').trim()
  );

  const connectedCount = items.filter((i) => i.connected).length;

  return {
    total: items.length,
    connectedCount,
    pendingCount: items.length - connectedCount,
    recommendedTotal: RECOMMENDED_PENDING_SHEET_KEYS.length,
    recommendedConnectedCount: RECOMMENDED_PENDING_SHEET_KEYS.length - recommendedPendingKeys.length,
    recommendedPendingKeys,
    items,
  };
}

/**
 * Gera o código helper `WebhookClient.gs` para os projetos satélites AS-01–AS-13.
 * Não inclui nenhum segredo hardcoded: lê `SSN_MASTER_WEBAPP_URL` e `SSN_WEBHOOK_TOKEN`
 * diretamente de `PropertiesService.getScriptProperties()`.
 */
export function buildSatelliteWebhookClientSnippet(webAppUrl?: string): string {
  const safeUrl = (webAppUrl || '').trim() || 'COLE_A_URL_EXEC_DA_WEB_APP_MESTRE';
  return [
    '// WebhookClient.gs — Cole em cada Apps Script satélite (AS-01..AS-13)',
    '// Configure em: Configurações do Projeto > Propriedades do script:',
    `//   SSN_MASTER_WEBAPP_URL = ${safeUrl}`,
    '//   SSN_WEBHOOK_TOKEN     = <token gerado na aba Workspace do Sistema Integrado>',
    'function enviarRegistroParaMestreSsn(sourceId, dbKey, recordObj) {',
    '  var props = PropertiesService.getScriptProperties();',
    "  var url = props.getProperty('SSN_MASTER_WEBAPP_URL') || '';",
    "  var token = props.getProperty('SSN_WEBHOOK_TOKEN') || '';",
    '  if (!url || !token) {',
    "    throw new Error('Configure SSN_MASTER_WEBAPP_URL e SSN_WEBHOOK_TOKEN em ScriptProperties.');",
    '  }',
    '  var payload = {',
    "    action: 'webhook_ingest',",
    '    token: token,',
    "    source: String(sourceId || 'AS-SATELITE'),",
    "    dbKey: String(dbKey || ''),",
    '    record: recordObj || {}',
    '  };',
    '  var resp = UrlFetchApp.fetch(url, {',
    "    method: 'post',",
    "    contentType: 'application/json',",
    '    payload: JSON.stringify(payload),',
    '    muteHttpExceptions: true',
    '  });',
    "  return JSON.parse(resp.getContentText() || '{}');",
    '}',
    '',
    'function solicitarSyncCompletoMestreSsn() {',
    '  var props = PropertiesService.getScriptProperties();',
    "  var url = props.getProperty('SSN_MASTER_WEBAPP_URL') || '';",
    "  var token = props.getProperty('SSN_WEBHOOK_TOKEN') || '';",
    '  if (!url || !token) {',
    "    throw new Error('Configure SSN_MASTER_WEBAPP_URL e SSN_WEBHOOK_TOKEN em ScriptProperties.');",
    '  }',
    '  var resp = UrlFetchApp.fetch(url, {',
    "    method: 'post',",
    "    contentType: 'application/json',",
    "    payload: JSON.stringify({ action: 'webhook_sync', token: token }),",
    '    muteHttpExceptions: true',
    '  });',
    "  return JSON.parse(resp.getContentText() || '{}');",
    '}',
  ].join('\n');
}
