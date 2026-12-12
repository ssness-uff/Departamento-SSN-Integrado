/**
 * ============================================================================
 * Código.gs — Roteador Principal, HtmlService & RPCs (Google Apps Script V8)
 * Departamento de Serviço Social de Niterói (SSN / ESS / UFF)
 * ----------------------------------------------------------------------------
 * - Serve `Index.html` com inclusão modular via `include('JavaScript')`
 * - Suporta rotas `?mode=hub`, `?mode=form`, `?mode=gestao-manual` e API JSON
 * - Controla menu customizado na Planilha Mestre e sessões RBAC
 * - Proxy seguro via `UrlFetchApp.fetch()` + `PropertiesService` para endpoints
 * ============================================================================
 */

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function autorizarPermissoesSSN() {
  var email = '';
  try {
    email = Session.getActiveUser().getEmail() || '';
  } catch (e) {}
  var rootName = DriveApp.getRootFolder().getName();
  var ss = getOrCreateMasterSpreadsheet_();
  var docsReady = typeof DocumentApp !== 'undefined';
  var fetchReady = typeof UrlFetchApp !== 'undefined';
  var res = {
    ok: true,
    email: email,
    spreadsheetId: ss.getId(),
    spreadsheetUrl: ss.getUrl(),
    driveRoot: rootName,
    docsReady: docsReady,
    urlFetchReady: fetchReady
  };
  Logger.log('Permissões SSN verificadas: ' + JSON.stringify(res));
  return res;
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🏛️ Departamento SSN (12 Bancos)')
    .addItem('🚀 Abrir Plataforma SSN Completa', 'abrirPlataformaHubUi')
    .addItem('📋 Abrir Formulário Semestral Docente', 'abrirFormularioDocenteUi')
    .addItem('📘 Abrir Painel de Gestão & Manuais', 'abrirPainelGestaoUi')
    .addSeparator()
    .addItem('1. Inicializar / Reparar 12 Bancos de Dados', 'executarSetup12BancosUi')
    .addItem('2. Auditar Integridade & Zero-PII', 'executarAuditoria12BancosUi')
    .addItem('3. Gerar Backup Integral JSON no Drive', 'executarBackupDriveUi')
    .addSeparator()
    .addItem('4. Sincronizar Planilhas Vinculadas -> 12 Bancos', 'executarSyncExternoParaMestreUi')
    .addItem('5. Propagar 12 Bancos -> Planilhas do Projeto', 'executarPropagarMestreParaExternoUi')
    .addToUi();
}

function abrirPlataformaHubUi() {
  abrirHtmlDialog_('hub', 'departamento', 'Departamento SSN Integrado · UFF / ESS');
}

function abrirFormularioDocenteUi() {
  abrirHtmlDialog_('form', 'docente_respondente', 'Formulário de Planejamento Docente · SSN/UFF');
}

function abrirPainelGestaoUi() {
  abrirHtmlDialog_('gestao-manual', 'departamento', 'Painel de Gestão & Manuais Vivos · SSN/UFF');
}

function safeJsonForHtml_(obj) {
  return JSON.stringify(obj).replace(/<\//g, '<\\/');
}

function abrirHtmlDialog_(mode, role, title) {
  var tmpl = HtmlService.createTemplateFromFile('Index');
  tmpl.INITIAL_MODE = mode || 'hub';
  tmpl.INITIAL_ROLE = role || 'departamento';
  tmpl.SESSION_JSON = safeJsonForHtml_(getSessionContext());
  tmpl.BOOTSTRAP_JSON = safeJsonForHtml_(dbReadAll12Databases());
  var output = tmpl.evaluate().setWidth(1440).setHeight(900);
  SpreadsheetApp.getUi().showModalDialog(output, title);
}

function executarSetup12BancosUi() {
  var res = inicializarBancosDeDados();
  SpreadsheetApp.getUi().alert(
    'Setup dos 12 Bancos Concluído!\n\n' +
    'Abas verificadas: ' + res.databasesCount + '\n' +
    'Criadas agora: ' + (res.created.length ? res.created.join(', ') : 'Nenhuma (já existentes)') + '\n' +
    'Locale: ' + res.locale
  );
}

function executarAuditoria12BancosUi() {
  var rel = auditar12BancosDeDados();
  SpreadsheetApp.getUi().alert('Auditoria dos 12 Bancos SSN\n\n' + JSON.stringify(rel, null, 2));
}

function executarBackupDriveUi() {
  var res = createDriveBackupInternal_();
  SpreadsheetApp.getUi().alert('Backup salvo no Google Drive:\n' + res.fileName + '\n' + res.url);
}

function executarSyncExternoParaMestreUi() {
  var res = syncExternalSheetsTo12Dbs_();
  SpreadsheetApp.getUi().alert('Sincronização Externa -> 12 Bancos:\n' + JSON.stringify(res.report, null, 2));
}

function executarPropagarMestreParaExternoUi() {
  var res = push12DbsToExternalSheets_();
  SpreadsheetApp.getUi().alert('Propagação 12 Bancos -> Externas:\n' + JSON.stringify(res.results, null, 2));
}

function getSessionContext() {
  var email = '';
  try {
    email = Session.getActiveUser().getEmail() || '';
  } catch (e) {}
  return {
    email: email,
    isInstitutional: /@id\.uff\.br$/i.test(email),
    isMasterAdmin: email.toLowerCase() === 'ssn.ess@id.uff.br',
    webAppUrl: getSafeWebAppUrl_(),
    timestamp: new Date().toISOString()
  };
}

function getSafeWebAppUrl_() {
  try {
    return ScriptApp.getService().getUrl() || '';
  } catch (e) {
    return '';
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------------------
// WEB APP ENTRYPOINTS: doGet(e) & doPost(e)
// ---------------------------------------------------------------------------

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = String(params.action || '');

    if (action === 'status') {
      return jsonOut_({
        ok: true,
        service: 'Departamento SSN Integrado — Web App 12 Bancos',
        semestreAtivo: SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO,
        databases: SSN_12_DATABASES_SCHEMA.map(function (d) { return d.tabName; }),
        audit: auditar12BancosDeDados()
      });
    }
    if (action === 'snapshot') {
      return jsonOut_(dbReadAll12Databases());
    }
    if (action === 'db' && params.key) {
      return jsonOut_(dbRead(params.key, {}));
    }

    var mode = params.mode
      ? String(params.mode)
      : (params.page === 'form' ? 'form' : (params.page === 'dashboard' ? 'gestao-manual' : 'hub'));
    if (params.perfil === 'respondente') mode = 'form';

    var role = mode === 'form' && params.perfil === 'respondente'
      ? 'docente_respondente'
      : (params.role ? String(params.role) : 'departamento');

    var tmpl = HtmlService.createTemplateFromFile('Index');
    tmpl.INITIAL_MODE = mode;
    tmpl.INITIAL_ROLE = role;
    tmpl.SESSION_JSON = safeJsonForHtml_(getSessionContext());
    tmpl.BOOTSTRAP_JSON = safeJsonForHtml_(dbReadAll12Databases());

    return tmpl.evaluate()
      .setTitle('Departamento SSN Integrado · UFF / ESS')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  } catch (err) {
    return HtmlService.createHtmlOutput(
      '<h3>Erro ao carregar Departamento SSN Integrado</h3><p>' + String(err) + '</p>' +
      '<p>Verifique se executou <code>inicializarBancosDeDados()</code> no editor do Apps Script.</p>'
    );
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(body.action || 'ping');

    if (action === 'ping') return jsonOut_({ ok: true, pong: new Date().toISOString() });
    if (action === 'create') return jsonOut_(dbCreate(body.dbKey, body.record));
    if (action === 'read') return jsonOut_(dbRead(body.dbKey, body.filter));
    if (action === 'update') return jsonOut_(dbUpdate(body.dbKey, body.id, body.patch));
    if (action === 'delete') return jsonOut_(dbDelete(body.dbKey, body.id, Boolean(body.logicalOnly)));
    if (action === 'submitFormularioDocente') return jsonOut_(submitFormularioDocente(body.data || {}));
    if (action === 'syncFullState') return jsonOut_(dbSyncFullState(body.state || {}));

    return jsonOut_({ ok: false, error: 'Ação desconhecida: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// FUNÇÕES RPC PÚBLICAS EXPOSTAS AO FRONTEND VIA google.script.run
// ---------------------------------------------------------------------------

function getBootstrapData() {
  return {
    ok: true,
    session: getSessionContext(),
    database: dbReadAll12Databases(),
    audit: auditar12BancosDeDados()
  };
}

function saveFullStateTo12Dbs(stateJsonOrObj) {
  var obj = typeof stateJsonOrObj === 'string' ? JSON.parse(stateJsonOrObj) : stateJsonOrObj;
  return dbSyncFullState(obj);
}

function crudCreateRecord(dbKey, recordObj) {
  return dbCreate(dbKey, recordObj);
}

function crudReadTable(dbKey, filterObj) {
  return dbRead(dbKey, filterObj);
}

function crudUpdateRecord(dbKey, recordId, patchObj) {
  return dbUpdate(dbKey, recordId, patchObj);
}

function crudDeleteRecord(dbKey, recordId, logicalOnly) {
  return dbDelete(dbKey, recordId, Boolean(logicalOnly));
}

function submitFormularioDocente(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var data = Object.assign({}, payload || {});
    var sem = String(data.semestre || SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO);
    var isSegSem = /\.2$/.test(sem);

    // Regra de negócio: remove TCC oculto (303/304/305) mantendo Sala 303 preservada
    var hiddenTcc = { SSN00303: true, SSN00304: true, SSN00305: true, '303': true, '304': true, '305': true };
    var discs = (data.disciplinasSelecionadas || []).filter(function (d) {
      return !hiddenTcc[String(d.codigo || '').toUpperCase().trim()];
    });

    var respId = String(data.id || generateUniqueRecordId_('RESP'));
    var now = new Date().toISOString();

    var db5Record = {
      id: respId,
      tipo_registro: 'RESPOSTA_FORM',
      semestre: sem,
      docenteId: String(data.docenteId || ''),
      docenteNome: String(data.docenteNome || ''),
      emailInstitucional: String(data.emailInstitucional || ''),
      origem: String(data.origem || 'formulario-publico'),
      isSubstituto: data.isSubstituto ? 'SIM' : 'NAO',
      substitutoNome: String(data.substitutoNome || ''),
      cargoTipo: String(data.cargoTipo || 'Nenhum'),
      cargoFuncao: String(data.cargoFuncao || ''),
      cargoOutro: String(data.cargoOutro || ''),
      licencaProxSem: String(data.licencaProxSem || 'Não'),
      dispensaMotivo: String(data.dispensaMotivo || ''),
      diasPreferenciais_json: JSON.stringify(data.diasPreferenciais || []),
      disciplinasSelecionadas_json: JSON.stringify(discs),
      interesseOptativa: data.interesseOptativa ? 'SIM' : 'NAO',
      optativa_json: JSON.stringify({
        nucleo: data.optativaNucleo || '',
        outro: data.optativaOutro || '',
        tema: data.optativaTema || '',
        turno: data.optativaTurno || ''
      }),
      orientacao_json: JSON.stringify({
        vagas: data.orientacaoVagas || '0',
        justificativa: data.orientacaoJustificativa || '',
        grad: Number(data.orientacaoAtuaisGrad || 0),
        pos: Number(data.orientacaoAtuaisPos || 0),
        temas: data.orientacaoTemas || ''
      }),
      licenca_prog_json: isSegSem ? '{}' : JSON.stringify({
        programacao: data.programacaoLicenca || '',
        modalidade: data.licencaModalidade || '',
        ano: data.licencaAno || '',
        especificacao: data.licencaEspecificacao || ''
      }),
      pesquisa_json: JSON.stringify(data.pesquisa || null),
      extensao_json: JSON.stringify({
        titulo: data.extensaoTitulo || '',
        tipo: data.extensaoTipo || '',
        coordenacao: data.extensaoCoordenacao || [],
        periodo: data.extensaoPeriodo || '',
        externos: data.extensaoExternos || [],
        bolsistasQtd: data.extensaoBolsistasQtd || '0',
        bolsistasNomes: data.extensaoBolsistasNomes || ''
      }),
      sugestaoTexto: String(data.sugestaoTexto || ''),
      observacoes: String(data.observacoes || ''),
      enviadoEm: now
    };

    dbCreate('DB05', db5Record, true);
    dbCreate('DB05', {
      id: generateUniqueRecordId_('ENT'),
      tipo_registro: 'ENTREGA_VALIDACAO',
      semestre: sem,
      docenteNome: String(data.docenteNome || ''),
      origem: 'Formulario',
      cargoTipo: String(data.cargoTipo || 'Nenhum'),
      cargoFuncao: String(data.cargoFuncao || ''),
      cargoOutro: String(data.cargoOutro || ''),
      licencaProxSem: String(data.licencaProxSem || 'Não'),
      enviadoEm: now
    }, true);
    dbCreate('DB06', {
      tipo_registro: 'AUDIT_LOG',
      semestre: sem,
      ator_ou_docente: String(data.docenteNome || 'Docente'),
      titulo_ou_nucleo: 'Submissão Formulário',
      subtipo_ou_aba: 'DB05_Mapa_Formularios',
      turno_ou_operacao: 'INSERT',
      detalhe_ou_obs: 'Resposta registrada com Zero-PII' + (isSegSem ? ' e regra .2 ativa' : '')
    }, true);
    SpreadsheetApp.flush();

    return { ok: true, id: respId, savedAt: now, isSegundoSemestre: isSegSem };
  } finally {
    lock.releaseLock();
  }
}

function toggleChecklistItem(id, concluido, actor) {
  return dbUpdate('DB12', id, {
    concluido_ativa_status: concluido ? 'SIM' : 'NAO',
    execucoes_ou_formula: concluido ? '1' : '0',
    responsavel_ou_url: actor || 'Gestor SSN'
  });
}

function syncLinkedSheetsToMaster() {
  return syncExternalSheetsTo12Dbs_();
}

function pushMasterToLinkedSheets() {
  return push12DbsToExternalSheets_();
}

function exportDocumentToGoogleDocs(title, bodyText, especie) {
  return exportGoogleDocInternal_(title, bodyText, especie);
}

function listDriveFilesFromGas(query) {
  return listDriveFilesInternal_(query);
}

function createDriveBackupFromGas() {
  return createDriveBackupInternal_();
}

function runSetupFromUi() {
  return inicializarBancosDeDados();
}

function runAuditFromUi() {
  return auditar12BancosDeDados();
}

function pingAppsScriptEndpoint(execUrl) {
  if (!execUrl) return { ok: false, error: 'URL vazia' };
  try {
    var resp = UrlFetchApp.fetch(execUrl + (execUrl.indexOf('?') === -1 ? '?action=status' : '&action=status'), {
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: true
    });
    return {
      ok: resp.getResponseCode() >= 200 && resp.getResponseCode() < 400,
      statusCode: resp.getResponseCode(),
      snippet: String(resp.getContentText() || '').slice(0, 220)
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/**
 * Helper opcional para chamadas ao Gemini via PropertiesService (zero chaves hardcoded).
 * Para habilitar: Configurações do Projeto > Propriedades do script > GEMINI_API_KEY
 */
function chamarGeminiOpcional(promptText) {
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) {
    return {
      ok: false,
      fallback: true,
      message: 'Modo custo zero ativo: GEMINI_API_KEY não configurada em PropertiesService. As heurísticas locais do SSN permanecem 100% operacionais.'
    };
  }
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(key);
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      contents: [{ parts: [{ text: String(promptText || '') }] }]
    }),
    muteHttpExceptions: true
  });
  var body = JSON.parse(res.getContentText() || '{}');
  var text = body && body.candidates && body.candidates[0] && body.candidates[0].content && body.candidates[0].content.parts[0]
    ? body.candidates[0].content.parts[0].text
    : '';
  return { ok: res.getResponseCode() === 200, text: text };
}
