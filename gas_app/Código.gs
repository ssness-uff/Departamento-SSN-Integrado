// ============================================================================
// Código.gs — Roteador Principal, HtmlService & RPCs (Google Apps Script V8)
// Departamento de Serviço Social de Niterói (SSN / ESS / UFF)
// ----------------------------------------------------------------------------
// - Serve `Index.html` com o bundle 1:1 compilado do App AI Studio
//   (`AppAssets`, `AppStyles`, `AppBundle`) — zero divergência visual/funcional
// - Suporta rotas `?mode=hub|form|gestao-manual`, `?modulo=...` e API JSON
// - Controla menu customizado na Planilha Mestre, sessões RBAC e Firestore
// - Proxy seguro via `UrlFetchApp.fetch()` + `PropertiesService` para endpoints
// ============================================================================

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function autorizarPermissoesSSN() {
  var email = '';
  var effectiveEmail = '';
  try {
    email = Session.getActiveUser().getEmail() || '';
  } catch (e) { Logger.log('Aviso getActiveUser: ' + e); }
  try {
    effectiveEmail = Session.getEffectiveUser().getEmail() || '';
  } catch (e2) { Logger.log('Aviso getEffectiveUser: ' + e2); }
  var rootName = DriveApp.getRootFolder().getName();
  var ss = getOrCreateMasterSpreadsheet_();
  var docsReady = typeof DocumentApp !== 'undefined';
  var fetchReady = typeof UrlFetchApp !== 'undefined';
  var rt = typeof getRuntimeConfig_ === 'function' ? getRuntimeConfig_() : { adminEmails: SSN_BOOTSTRAP_CONFIG.ADMIN_EMAILS || [] };
  var res = {
    ok: true,
    email: email,
    effectiveEmail: effectiveEmail,
    isSameUserMode: Boolean(email && effectiveEmail && email.toLowerCase() === effectiveEmail.toLowerCase()),
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    driveRoot: rootName,
    docsReady: docsReady,
    urlFetchReady: fetchReady,
    adminCount: (rt.adminEmails || []).length,
    webAppUrl: getSafeWebAppUrl_(),
    checkedAt: new Date().toISOString()
  };
  Logger.log('Permissões SSN verificadas: ' + JSON.stringify(res));
  return res;
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🏛️ Sistema Integrado SSN')
    .addItem('🚀 Abrir Sistema Integrado Completo', 'abrirPlataformaHubUi')
    .addItem('📋 Abrir Formulário Semestral Docente', 'abrirFormularioDocenteUi')
    .addItem('📘 Abrir Painel de Gestão & Manuais', 'abrirPainelGestaoUi')
    .addSeparator()
    .addItem('1. Inicializar / Reparar 12 Bancos de Dados', 'executarSetup12BancosUi')
    .addItem('2. Auditar Integridade & Zero-PII', 'executarAuditoria12BancosUi')
    .addItem('3. Gerar Backup Integral JSON no Drive', 'executarBackupDriveUi')
    .addSeparator()
    .addItem('4. Planilha → Sistema (Dashboard & Mestre)', 'executarSyncExternoParaMestreUi')
    .addItem('5. Dashboard → Planilhas (Espelho Seguro)', 'executarPropagarMestreParaExternoUi')
    .addSeparator()
    .addItem('🔄 Tridirecional (Planilhas ↔ GAS ↔ Firestore)', 'executarSyncTridirecionalUi')
    .addItem('☁️ Puxar Cloud Firestore → GAS (12 Bancos)', 'executarPullFirestoreUi')
    .addItem('🧪 Testar Conectividade Cloud Firestore', 'executarTesteFirestoreUi')
    .addSeparator()
    .addItem('6. Ativar Sincronização Automática (30 min)', 'ativarSyncAutomatico30MinUi')
    .addItem('7. Desativar Sincronização Automática', 'desativarSyncAutomaticoUi')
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
  return JSON.stringify(obj)
    .replace(/<\//g, '<\\/')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function abrirHtmlDialog_(mode, role, title, initialModule) {
  var tmpl = HtmlService.createTemplateFromFile('Index');
  tmpl.INITIAL_MODE = mode || 'hub';
  tmpl.INITIAL_ROLE = role || 'departamento';
  tmpl.INITIAL_MODULE = initialModule || 'overview';
  tmpl.SESSION_JSON = safeJsonForHtml_(getSessionContext());
  tmpl.BOOTSTRAP_JSON = 'null';
  tmpl.DOGET_MS = 0;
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
  SpreadsheetApp.getUi().alert(
    'Planilha → Sistema (Dashboard & Planilha Mestre)\n\n' +
    'Semestre ativo: ' + (res.semestreAtivo || '-') + '\n' +
    'Testes filtrados/ignorados: ' + (res.skippedTestRows || 0) + '\n' +
    'Resumo: ' + ((res.importedSummaries || []).join(' | ') || 'Nenhum dado novo') + '\n\n' +
    'Bancos atualizados na Mestre: ' + ((res.syncedDbs || []).join(', ') || '-')
  );
}

function executarPropagarMestreParaExternoUi() {
  var res = push12DbsToExternalSheets_();
  var okCount = (res.results || []).filter(function (r) { return r.ok; }).length;
  var failCount = (res.results || []).filter(function (r) { return r.ok === false; }).length;
  SpreadsheetApp.getUi().alert(
    'Dashboard → Planilhas Vinculadas (Espelho Seguro)\n\n' +
    'Atualizadas: ' + okCount + ' · Falhas: ' + failCount + '\n\n' +
    JSON.stringify(res.results, null, 2)
  );
}

function executarSyncTridirecionalUi() {
  var res = syncTridirectionalGas();
  var sh = res.sheetsSync || {};
  var fs = res.firestoreSync || {};
  SpreadsheetApp.getUi().alert(
    'Sincronização Tridirecional (Planilhas ↔ GAS ↔ Firestore)\n\n' +
    '1. Planilhas → 12 Bancos: ' + ((sh.importedSummaries || []).join(' | ') || 'OK') + '\n' +
    '2. Testes filtrados: ' + (sh.skippedTestRows || 0) + '\n' +
    '3. 12 Bancos → Firestore: ' + (fs.ok ? fs.message : (fs.error || fs.message || 'Falha')) + '\n'
  );
}

function executarPullFirestoreUi() {
  var res = pullFromFirestoreGas();
  SpreadsheetApp.getUi().alert(
    'Cloud Firestore → Apps Script (12 Bancos)\n\n' +
    (res.ok ? res.message : (res.error || res.message || 'Falha ao puxar do Firestore.'))
  );
}

function executarTesteFirestoreUi() {
  var res = testFirestoreConnectivityGas();
  SpreadsheetApp.getUi().alert(
    'Diagnóstico Cloud Firestore REST v1\n\n' +
    'Projeto: ' + (res.projectId || '-') + '\n' +
    'Database: ' + (res.databaseId || '-') + '\n' +
    'HTTP: ' + (res.statusCode || '-') + '\n' +
    'Status: ' + (res.message || res.error || '-')
  );
}

function escapeHtmlGas_(val) {
  return String(val === null || val === undefined ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSessionContext() {
  var email = '';
  try {
    email = Session.getActiveUser().getEmail() || '';
  } catch (e) { Logger.log('Aviso getSessionContext getActiveUser: ' + e); }
  var rt = typeof getRuntimeConfig_ === 'function'
    ? getRuntimeConfig_()
    : { semestreAtivo: SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO, qtdOptativasPlanejada: SSN_BOOTSTRAP_CONFIG.QTD_OPTATIVAS_PLANEJADA, adminEmails: SSN_BOOTSTRAP_CONFIG.ADMIN_EMAILS || ['ssn.ess@id.uff.br'] };
  var lowerEmail = email.toLowerCase().trim();
  var isMasterAdmin = (rt.adminEmails || []).some(function (a) {
    return String(a || '').toLowerCase().trim() === lowerEmail && lowerEmail !== '';
  });
  var roleInfo = (lowerEmail && typeof evaluateGoogleLoginRole_ === 'function')
    ? evaluateGoogleLoginRole_(lowerEmail)
    : { role: 'docente_respondente', label: 'Visitante / Formulário Público', allowedCertameIds: [] };
  return {
    email: email,
    isAuthenticated: Boolean(lowerEmail),
    isInstitutional: /@id\.uff\.br$/i.test(email),
    isMasterAdmin: isMasterAdmin,
    role: isMasterAdmin ? 'departamento' : (roleInfo.role || 'docente_respondente'),
    roleLabel: isMasterAdmin ? 'Departamento SSN (Acesso Pleno)' : (roleInfo.label || 'Docente Respondente'),
    allowedCertameIds: isMasterAdmin ? ['*'] : (roleInfo.allowedCertameIds || []),
    semestreAtivo: rt.semestreAtivo || SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO,
    qtdOptativasPlanejada: Number(rt.qtdOptativasPlanejada) || 7,
    webAppUrl: getSafeWebAppUrl_(),
    timestamp: new Date().toISOString()
  };
}

/**
 * Guarda central fail-closed de autorização no servidor Apps Script.
 * Sem e-mail verificado, apenas o formulário público (submitFormularioDocente) pode operar.
 */
function requireRoleGas_(allowedRoles, opts) {
  var sess = getSessionContext();
  var allowed = Array.isArray(allowedRoles) && allowedRoles.length ? allowedRoles : ['departamento'];
  var email = String(sess.email || '').toLowerCase().trim();

  if (!email) {
    if (opts && opts.allowOwnerEditor) {
      var eff = '';
      try { eff = Session.getEffectiveUser().getEmail() || ''; } catch (e) { eff = ''; }
      if (eff) {
        var rtEff = typeof getRuntimeConfig_ === 'function' ? getRuntimeConfig_() : {};
        var isEffAdmin = (rtEff.adminEmails || []).some(function (a) {
          return String(a || '').toLowerCase().trim() === eff.toLowerCase().trim();
        });
        if (isEffAdmin && allowed.indexOf('departamento') !== -1) {
          return { ok: true, session: sess, email: eff.toLowerCase().trim(), role: 'departamento', viaEditor: true };
        }
      }
    }
    return {
      ok: false,
      forbidden: true,
      error: 'Acesso restrito: entre com sua conta institucional @id.uff.br autorizada para continuar.'
    };
  }

  var role = sess.isMasterAdmin ? 'departamento' : String(sess.role || 'docente_respondente');
  if (allowed.indexOf(role) === -1 && !(sess.isMasterAdmin && allowed.indexOf('departamento') !== -1)) {
    return {
      ok: false,
      forbidden: true,
      error: 'Permissão insuficiente para o perfil "' + (sess.roleLabel || role) + '".'
    };
  }
  return { ok: true, session: sess, email: email, role: role };
}

function isAllowedWebhookToken_(suppliedToken) {
  var supplied = String(suppliedToken || '').trim();
  var expected = PropertiesService.getScriptProperties().getProperty('SSN_WEBHOOK_TOKEN') || '';
  return Boolean(expected && supplied && constantTimeEquals_(supplied, expected));
}

function getAllowedDbKeysForRole_(role) {
  if (role === 'departamento') return null; // acesso pleno DB01..DB12
  if (role === 'comissao_planejamento') return ['DB03', 'DB05'];
  if (role === 'banca_temporaria') return ['DB09', 'DB10'];
  return [];
}

function getReadableDbKeysForRole_(role) {
  if (role === 'departamento') return null;
  if (role === 'comissao_planejamento') return ['DB01', 'DB02', 'DB03', 'DB05', 'DB12'];
  if (role === 'banca_temporaria') return ['DB01', 'DB09', 'DB10', 'DB12'];
  return [];
}

function getPublicFormCatalogGas_(forceRefresh) {
  var t0 = new Date().getTime();
  var rt = typeof getRuntimeConfig_ === 'function'
    ? getRuntimeConfig_()
    : { semestreAtivo: SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO, qtdOptativasPlanejada: SSN_BOOTSTRAP_CONFIG.QTD_OPTATIVAS_PLANEJADA };
  var subset = null;
  try {
    subset = dbReadSubsetDatabases(['DB01', 'DB02'], Boolean(forceRefresh));
  } catch (e) {
    Logger.log('Aviso getPublicFormCatalogGas_: ' + e);
  }
  var st = (subset && subset.state) ? subset.state : {};
  var docentesPublicos = (Array.isArray(st.docentes) ? st.docentes : [])
    .filter(function (d) { return d && d.ativo !== false && d.nome; })
    .map(function (d) { return { id: String(d.id || ''), nome: String(d.nome || ''), ativo: true }; });
  var discPublicas = (Array.isArray(st.disciplinasCatalogo) ? st.disciplinasCatalogo : [])
    .filter(function (d) { return d && d.codigo; });
  return {
    ok: true,
    publicOnly: true,
    fromCache: Boolean(subset && subset.fromCache),
    readSheets: subset ? (subset.readSheets || 0) : 0,
    loadedDbs: ['DB01', 'DB02'],
    serverMs: new Date().getTime() - t0,
    semestreAtivo: rt.semestreAtivo || st.semestreAtivo || SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO,
    loadedAt: new Date().toISOString(),
    counts: subset && subset.counts ? subset.counts : {},
    state: {
      semestreAtivo: rt.semestreAtivo || st.semestreAtivo || SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO,
      qtdOptativasPlanejada: Number(rt.qtdOptativasPlanejada) || 7,
      docentes: docentesPublicos,
      disciplinasCatalogo: discPublicas,
      salas: [],
      alocacoesGrade: [],
      respostasFormulario: [],
      sei: [],
      scdp: [],
      afastamentos: [],
      dtsPublicacoes: [],
      plenariaPreparacoes: [],
      concursosCertames: [],
      gedocDocumentos: [],
      patrimonioBens: [],
      patrimonioCompras: [],
      ementas: [],
      funcional: [],
      checklists: []
    }
  };
}

function getInitialDbsForModule_(modulo, role) {
  var mod = String(modulo || 'overview').toLowerCase().trim();
  if (mod === 'form') return ['DB01', 'DB02'];
  if (role === 'comissao_planejamento') {
    if (mod === 'mapa-form') return ['DB01', 'DB02', 'DB05', 'DB06'];
    return ['DB01', 'DB02', 'DB03', 'DB04', 'DB05'];
  }
  if (role === 'banca_temporaria') {
    return ['DB01', 'DB02', 'DB09', 'DB10'];
  }
  var map = {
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
    'gestao-manual': ['DB01', 'DB02', 'DB03', 'DB07', 'DB12']
  };
  return map[mod] || ['DB01', 'DB02', 'DB03', 'DB06', 'DB07', 'DB09', 'DB12'];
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
      var rtStatus = typeof getRuntimeConfig_ === 'function' ? getRuntimeConfig_() : { semestreAtivo: SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO };
      return jsonOut_({
        ok: true,
        service: 'Departamento SSN Integrado',
        semestreAtivo: rtStatus.semestreAtivo
      });
    }
    if (action === 'snapshot' || action === 'exportStateJson' || action === 'db') {
      if (!isAllowedWebhookToken_(params.token)) {
        return jsonOut_({
          ok: false,
          forbidden: true,
          error: 'Acesso negado: informe um token de integração válido (SSN_WEBHOOK_TOKEN).'
        });
      }
      if (action === 'db' && params.key) {
        return jsonOut_(dbRead(String(params.key), {}));
      }
      if (action === 'snapshot') {
        return jsonOut_(dbReadAll12Databases(params.refresh === '1' || params.refresh === 'true', true));
      }
      var fullSnap = dbReadAll12Databases(true, false);
      return jsonOut_({
        ok: true,
        exportedAt: new Date().toISOString(),
        state: fullSnap.state || {},
        spreadsheetId: fullSnap.spreadsheetId || ''
      });
    }

    var tStart = new Date().getTime();
    var mode = params.mode
      ? String(params.mode)
      : (params.page === 'form' ? 'form' : (params.page === 'dashboard' ? 'gestao-manual' : 'hub'));
    if (params.perfil === 'respondente') mode = 'form';
    mode = String(mode).replace(/[^a-z0-9_-]/gi, '') || 'hub';

    var role = mode === 'form' && params.perfil === 'respondente'
      ? 'docente_respondente'
      : (params.role ? String(params.role) : 'departamento');
    role = String(role).replace(/[^a-z0-9_-]/gi, '') || 'departamento';
    var initialModule = String(params.modulo || 'overview').replace(/[^a-z0-9_-]/gi, '') || 'overview';

    // doGet rápido: devolve APENAS a estrutura HTML, sem ler nenhuma planilha.
    // Os dados iniciais chegam via chamada única google.script.run.obterDadosIniciais().
    var email = '';
    try { email = Session.getActiveUser().getEmail() || ''; } catch (eAct) { email = ''; }
    var lowerEmail = email.toLowerCase().trim();
    var isPublicForm = mode === 'form';
    var shellSession = {
      email: email,
      isAuthenticated: Boolean(lowerEmail),
      isInstitutional: /@id\.uff\.br$/i.test(email),
      timestamp: new Date().toISOString()
    };

    var tmpl = HtmlService.createTemplateFromFile('Index');
    tmpl.INITIAL_MODE = mode;
    tmpl.INITIAL_ROLE = isPublicForm ? 'docente_respondente' : role;
    tmpl.INITIAL_MODULE = initialModule;
    tmpl.SESSION_JSON = safeJsonForHtml_(shellSession);
    tmpl.BOOTSTRAP_JSON = 'null';
    tmpl.DOGET_MS = new Date().getTime() - tStart;

    return tmpl.evaluate()
      .setTitle('Departamento SSN Integrado · UFF / ESS')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  } catch (err) {
    return HtmlService.createHtmlOutput(
      '<h3>Erro ao carregar Departamento SSN Integrado</h3><p>' + escapeHtmlGas_(err) + '</p>' +
      '<p>Verifique a configuração inicial no editor do Apps Script.</p>'
    );
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return jsonOut_({ ok: false, busy: true, error: 'Sistema ocupado por outra gravação. Tente novamente em instantes.' });
  }
  try {
    var rawContents = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '{}';
    if (rawContents.length > 900000) {
      return jsonOut_({ ok: false, error: 'Payload acima do limite permitido (900 KB).' });
    }
    var body = JSON.parse(rawContents);
    var action = String(body.action || 'ping');

    if (action === 'ping') return jsonOut_({ ok: true, pong: new Date().toISOString() });

    // Formulário público: única rota de escrita aberta sem token (apenas cria submissão)
    if (action === 'submitFormularioDocente') {
      return jsonOut_(submitFormularioDocente(body.data || {}));
    }

    // Demais ações exigem token de integração válido (fail-closed)
    var supplied = String((body && body.token) || (e && e.parameter && e.parameter.token) || '').trim();
    if (!isAllowedWebhookToken_(supplied)) {
      return jsonOut_({
        ok: false,
        forbidden: true,
        error: 'Acesso negado: token de integração inválido ou não configurado em ScriptProperties (SSN_WEBHOOK_TOKEN).'
      });
    }

    if (action === 'create') return jsonOut_(dbCreate(body.dbKey, body.record));
    if (action === 'read') return jsonOut_(dbRead(body.dbKey, body.filter));
    if (action === 'update') return jsonOut_(dbUpdate(body.dbKey, body.id, body.patch));
    if (action === 'delete') return jsonOut_(dbDelete(body.dbKey, body.id, Boolean(body.logicalOnly)));
    if (action === 'syncDomains') return jsonOut_(dbSyncDomains(body.state || {}, body.dirtyDbs || [], body.opts || {}));
    if (action === 'syncFullState') return jsonOut_(dbSyncFullState(body.state || {}));
    if (action === 'importStateFromAiStudio') {
      if (!body.state || typeof body.state !== 'object') {
        return jsonOut_({ ok: false, error: 'Payload "state" ausente ou inválido.' });
      }
      var impRes = dbSyncFullState(body.state);
      if (typeof invalidateBootCache_ === 'function') invalidateBootCache_();
      return jsonOut_({
        ok: true,
        action: 'importStateFromAiStudio',
        importedAt: new Date().toISOString(),
        result: impRes
      });
    }
    if (action === 'webhook_sync') {
      var sRes = syncExternalSheetsTo12Dbs_();
      return jsonOut_({
        ok: true,
        semestreAtivo: sRes.semestreAtivo,
        importedSummaries: sRes.importedSummaries,
        skippedTestRows: sRes.skippedTestRows,
        syncedDbs: sRes.syncedDbs,
        syncedAt: sRes.syncedAt
      });
    }
    if (action === 'webhook_ingest') {
      return jsonOut_(ingestWebhookRecordZeroPii_(body));
    }

    return jsonOut_({ ok: false, error: 'Ação desconhecida: ' + sanitizePlainTextGas_(action) });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (eRel) { Logger.log('releaseLock aviso doPost: ' + eRel); }
  }
}

// ---------------------------------------------------------------------------
// FUNÇÕES RPC PÚBLICAS EXPOSTAS AO FRONTEND VIA google.script.run
// ---------------------------------------------------------------------------

function obterDadosIniciais(moduloInicial, forceRefresh) {
  var t0 = new Date().getTime();
  var mod = String(moduloInicial || 'overview').replace(/[^a-z0-9_-]/gi, '') || 'overview';
  var sess = getSessionContext();

  if (mod === 'form') {
    var formDb = getPublicFormCatalogGas_(Boolean(forceRefresh));
    var formBytes = 0;
    try { formBytes = JSON.stringify(formDb.state || {}).length; } catch (eB1) { formBytes = 0; }
    return {
      ok: true,
      restricted: true,
      session: sess,
      database: formDb,
      audit: null,
      metrics: {
        serverMs: new Date().getTime() - t0,
        cacheHit: Boolean(formDb.fromCache),
        readSheets: formDb.readSheets || 0,
        bytes: formBytes,
        loadedDbs: formDb.loadedDbs || ['DB01', 'DB02'],
        mode: 'form'
      }
    };
  }

  var auth = requireRoleGas_(['departamento', 'comissao_planejamento', 'banca_temporaria']);
  if (!auth.ok) {
    var pubDb = getPublicFormCatalogGas_(Boolean(forceRefresh));
    var pubBytes = 0;
    try { pubBytes = JSON.stringify(pubDb.state || {}).length; } catch (eB2) { pubBytes = 0; }
    return {
      ok: true,
      restricted: true,
      session: sess,
      database: pubDb,
      audit: null,
      metrics: {
        serverMs: new Date().getTime() - t0,
        cacheHit: Boolean(pubDb.fromCache),
        readSheets: pubDb.readSheets || 0,
        bytes: pubBytes,
        loadedDbs: pubDb.loadedDbs || ['DB01', 'DB02'],
        mode: 'public_restricted'
      }
    };
  }

  var targetDbs = getInitialDbsForModule_(mod, auth.role);
  var dbPayload = dbReadSubsetDatabases(targetDbs, Boolean(forceRefresh));
  var dbBytes = 0;
  try { dbBytes = JSON.stringify(dbPayload.state || {}).length; } catch (eB3) { dbBytes = 0; }

  return {
    ok: true,
    session: sess,
    database: dbPayload,
    audit: null,
    metrics: {
      serverMs: new Date().getTime() - t0,
      cacheHit: Boolean(dbPayload.fromCache),
      readSheets: dbPayload.readSheets || 0,
      bytes: dbBytes,
      loadedDbs: dbPayload.loadedDbs || targetDbs,
      mode: mod
    }
  };
}

function obterDadosModulo(dbKeys, forceRefresh) {
  var t0 = new Date().getTime();
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento', 'banca_temporaria']);
  if (!auth.ok) return auth;
  var reqKeys = Array.isArray(dbKeys) ? dbKeys : (typeof dbKeys === 'string' ? safeJsonParseGas_(dbKeys, []) : []);
  var readable = getReadableDbKeysForRole_(auth.role);
  var allowedKeys = reqKeys
    .map(function (k) { return String(k || '').trim().toUpperCase(); })
    .filter(function (k) { return k && (readable === null || readable.indexOf(k) !== -1); });
  if (allowedKeys.length === 0) {
    return {
      ok: true,
      database: { ok: true, fromCache: false, loadedDbs: [], readSheets: 0, state: {}, counts: {}, loadedAt: new Date().toISOString() },
      metrics: { serverMs: new Date().getTime() - t0, cacheHit: false, readSheets: 0, bytes: 0, loadedDbs: [] }
    };
  }
  var dbPayload = dbReadSubsetDatabases(allowedKeys, Boolean(forceRefresh));
  var bytes = 0;
  try { bytes = JSON.stringify(dbPayload.state || {}).length; } catch (eBm) { bytes = 0; }
  return {
    ok: true,
    database: dbPayload,
    metrics: {
      serverMs: new Date().getTime() - t0,
      cacheHit: Boolean(dbPayload.fromCache),
      readSheets: dbPayload.readSheets || 0,
      bytes: bytes,
      loadedDbs: dbPayload.loadedDbs || allowedKeys
    }
  };
}

function getBootstrapData(forceRefresh, includeAudit) {
  var sess = getSessionContext();
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento', 'banca_temporaria']);
  if (!auth.ok) {
    return {
      ok: true,
      restricted: true,
      session: sess,
      database: getPublicFormCatalogGas_(Boolean(forceRefresh)),
      audit: null
    };
  }
  return {
    ok: true,
    session: sess,
    database: dbReadAll12Databases(Boolean(forceRefresh), false),
    audit: (Boolean(includeAudit) && auth.role === 'departamento') ? auditar12BancosDeDados() : null
  };
}

function saveDirtyDomainsTo12Dbs(stateJsonOrObj, dirtyDbKeys) {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento', 'banca_temporaria']);
  if (!auth.ok) return auth;
  var obj = typeof stateJsonOrObj === 'string' ? JSON.parse(stateJsonOrObj) : stateJsonOrObj;
  var keys = typeof dirtyDbKeys === 'string' ? JSON.parse(dirtyDbKeys) : dirtyDbKeys;
  var allowed = getAllowedDbKeysForRole_(auth.role);
  if (allowed !== null) {
    var denied = (Array.isArray(keys) ? keys : []).filter(function (k) { return allowed.indexOf(String(k)) === -1; });
    if (denied.length > 0) {
      return { ok: false, forbidden: true, error: 'Perfil sem permissão para gravar em: ' + denied.join(', ') };
    }
  }
  return dbSyncDomains(obj, keys);
}

function saveFullStateTo12Dbs(stateJsonOrObj) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var obj = typeof stateJsonOrObj === 'string' ? JSON.parse(stateJsonOrObj) : stateJsonOrObj;
  return dbSyncFullState(obj);
}

function getRuntimeConfigFromGas() {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento', 'banca_temporaria']);
  if (!auth.ok) return auth;
  var cfg = getRuntimeConfig_();
  if (auth.role !== 'departamento') {
    return {
      ok: true,
      runtimeConfig: {
        semestreAtivo: cfg.semestreAtivo,
        qtdOptativasPlanejada: cfg.qtdOptativasPlanejada
      }
    };
  }
  return { ok: true, runtimeConfig: cfg };
}

function saveRuntimeConfigToGas(patchJsonOrObj) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var patch = typeof patchJsonOrObj === 'string' ? JSON.parse(patchJsonOrObj) : patchJsonOrObj;
  return saveRuntimeConfig_(patch);
}

function resetRuntimeConfigFromGas() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return resetRuntimeConfigToDefaults_();
}

function createCertameDossierFromGas(certameJsonOrId) {
  var auth = requireRoleGas_(['departamento', 'banca_temporaria']);
  if (!auth.ok) return auth;
  var arg = typeof certameJsonOrId === 'string' && certameJsonOrId.charAt(0) === '{'
    ? JSON.parse(certameJsonOrId)
    : certameJsonOrId;
  return createCertameDossierInDrive_(arg);
}

function createPlenariaDossierFromGas(prepJsonOrId) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var arg = typeof prepJsonOrId === 'string' && prepJsonOrId.charAt(0) === '{'
    ? JSON.parse(prepJsonOrId)
    : prepJsonOrId;
  return createPlenariaDossierInDrive_(arg);
}

function crudCreateRecord(dbKey, recordObj) {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento', 'banca_temporaria']);
  if (!auth.ok) return auth;
  var allowed = getAllowedDbKeysForRole_(auth.role);
  if (allowed !== null && allowed.indexOf(String(dbKey)) === -1) {
    return { ok: false, forbidden: true, error: 'Perfil sem permissão para criar registros em ' + dbKey + '.' };
  }
  return dbCreate(dbKey, recordObj);
}

function crudReadTable(dbKey, filterObj) {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento', 'banca_temporaria']);
  if (!auth.ok) return auth;
  var readable = getReadableDbKeysForRole_(auth.role);
  if (readable !== null && readable.indexOf(String(dbKey)) === -1) {
    return { ok: false, forbidden: true, error: 'Perfil sem permissão para ler ' + dbKey + '.' };
  }
  return dbRead(dbKey, filterObj);
}

function crudUpdateRecord(dbKey, recordId, patchObj) {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento', 'banca_temporaria']);
  if (!auth.ok) return auth;
  var allowed = getAllowedDbKeysForRole_(auth.role);
  if (allowed !== null && allowed.indexOf(String(dbKey)) === -1) {
    return { ok: false, forbidden: true, error: 'Perfil sem permissão para atualizar ' + dbKey + '.' };
  }
  return dbUpdate(dbKey, recordId, patchObj);
}

function crudDeleteRecord(dbKey, recordId, logicalOnly) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return dbDelete(dbKey, recordId, Boolean(logicalOnly));
}

function submitFormularioDocente(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var data = Object.assign({}, payload || {});
    var rtSem = typeof getRuntimeConfig_ === 'function' ? getRuntimeConfig_().semestreAtivo : SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO;
    var sem = String(data.semestre || rtSem || '2026.2');
    var isSegSem = /\.2$/.test(sem);

    // Regra de negócio: remove TCC oculto (303/304/305) mantendo Sala 303 preservada
    var hiddenTcc = { SSN00303: true, SSN00304: true, SSN00305: true, '303': true, '304': true, '305': true };
    var discsRaw = Array.isArray(data.disciplinasSelecionadas) ? data.disciplinasSelecionadas : [];
    var discSeen = {};
    var discs = [];
    discsRaw.forEach(function (d) {
      if (!d || !d.codigo) return;
      var rawCod = String(d.codigo || '').toUpperCase().trim();
      if (hiddenTcc[rawCod] || rawCod === 'DISPENSADO') return;
      var fullCod = typeof toCodCompletoGas_ === 'function' ? toCodCompletoGas_(rawCod) : rawCod;
      if (hiddenTcc[fullCod]) return;
      var tn = d.turno === 'Noite' ? 'Noite' : 'Tarde';
      var key = fullCod + '|' + tn;
      if (discSeen[key]) return;
      discSeen[key] = true;
      discs.push({
        codigo: fullCod,
        nome: String(d.nome || fullCod).trim(),
        turno: tn,
        diaPreferido: typeof normDiaGas_ === 'function' ? (normDiaGas_(d.diaPreferido || 'Seg') || 'Seg') : (d.diaPreferido || 'Seg'),
        horarioPreferido: d.horarioPreferido || (tn === 'Noite' ? '18:00–22:00' : '14:00–18:00')
      });
    });

    var canonDoc = typeof canonicalDocNameGas_ === 'function' ? canonicalDocNameGas_(data.docenteNome || '', {}) : String(data.docenteNome || '').trim();
    var docKey = typeof normAlphaGas_ === 'function' ? normAlphaGas_(canonDoc) : canonDoc.toLowerCase();
    var safeSlug = docKey.replace(/[^a-z0-9]+/g, '').slice(0, 18) || String(Date.now());
    var respId = String(data.id || ('RESP-' + sem.replace('.', '') + '-' + safeSlug));
    var entId = 'ENT-' + sem.replace('.', '') + '-' + safeSlug;
    var now = new Date().toISOString();
    var pesquisasArr = Array.isArray(data.pesquisas) ? data.pesquisas : (data.pesquisa ? [data.pesquisa] : []);
    var extensoesArr = Array.isArray(data.extensoes) ? data.extensoes : (data.extensaoTitulo ? [{
      titulo: data.extensaoTitulo,
      tipo: data.extensaoTipo || 'Projeto',
      coordenacao: data.extensaoCoordenacao || [],
      periodo: data.extensaoPeriodo || sem,
      externos: data.extensaoExternos || [],
      bolsistasQtd: data.extensaoBolsistasQtd || '0',
      bolsistasNomes: data.extensaoBolsistasNomes || '',
      naoBolsistasQtd: data.extensaoNaoBolsistasQtd || '0',
      naoBolsistasNomes: data.extensaoNaoBolsistasNomes || ''
    }] : []);
    var primaryExt = extensoesArr[0] || {};

    var db5Record = {
      id: respId,
      tipo_registro: 'RESPOSTA_FORM',
      semestre: sem,
      docenteId: String(data.docenteId || ''),
      docenteNome: canonDoc,
      emailInstitucional: '',
      origem: String(data.origem || 'formulario-publico'),
      isSubstituto: data.isSubstituto ? 'SIM' : 'NAO',
      substitutoNome: String(data.substitutoNome || ''),
      cargoTipo: String(data.cargoTipo || 'Nenhum'),
      cargoFuncao: String(data.cargoFuncao || ''),
      cargoOutro: String(data.cargoOutro || ''),
      licencaProxSem: String(data.licencaProxSem || 'Não'),
      dispensaMotivo: String(data.dispensaMotivo || ''),
      diasPreferenciais_json: JSON.stringify((data.diasPreferenciais || []).map(function (d) { return typeof normDiaGas_ === 'function' ? normDiaGas_(d) : d; }).filter(Boolean)),
      disciplinasSelecionadas_json: JSON.stringify(discs),
      interesseOptativa: data.interesseOptativa ? 'SIM' : 'NAO',
      optativa_json: JSON.stringify({
        nucleo: data.optativaNucleo || '',
        outro: data.optativaOutro || '',
        tema: data.optativaTema || '',
        turno: data.optativaTurno || '',
        optDias: data.optDias || [],
        optConfirmed: Boolean(data.optConfirmed),
        nivel: data.nivel || '',
        dispensadoChefia: Boolean(data.dispensadoChefia),
        dispensadoLicenca: Boolean(data.dispensadoLicenca),
        submissaoTardia: Boolean(data.submissaoTardia),
        irregularidadeEmail: data.irregularidadeEmail || ''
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
      pesquisa_json: JSON.stringify({
        primary: pesquisasArr[0] || null,
        items: pesquisasArr
      }),
      extensao_json: JSON.stringify({
        primary: primaryExt,
        items: extensoesArr
      }),
      sugestaoTexto: String(data.sugestaoTexto || ''),
      observacoes: String(data.observacoes || ''),
      enviadoEm: now
    };

    // Upsert estrito em DB05 (evita nomes duplicados em re-envio do formulário)
    var existingDb5 = dbReadAll12Databases().state;
    var matchedRespId = '';
    var matchedEntId = '';
    (existingDb5.respostasFormulario || []).forEach(function (rp) {
      var rk = typeof normAlphaGas_ === 'function' ? normAlphaGas_(rp.docenteNome) : String(rp.docenteNome || '').toLowerCase();
      if (rp.semestre === sem && rk === docKey && rp.id) matchedRespId = rp.id;
    });
    (existingDb5.mapaEntregas || []).forEach(function (en) {
      var ek = typeof normAlphaGas_ === 'function' ? normAlphaGas_(en.docenteNome) : String(en.docenteNome || '').toLowerCase();
      if (en.semestre === sem && ek === docKey && en.id) matchedEntId = en.id;
    });

    if (matchedRespId) {
      db5Record.id = matchedRespId;
      dbUpdate('DB05', matchedRespId, db5Record, true);
    } else {
      dbCreate('DB05', db5Record, true);
    }
    var entRecord = {
      id: matchedEntId || entId,
      tipo_registro: 'ENTREGA_VALIDACAO',
      semestre: sem,
      docenteNome: canonDoc,
      origem: 'Formulario',
      cargoTipo: String(data.cargoTipo || 'Nenhum'),
      cargoFuncao: String(data.cargoFuncao || ''),
      cargoOutro: String(data.cargoOutro || ''),
      licencaProxSem: String(data.licencaProxSem || 'Não'),
      enviadoEm: now
    };
    if (matchedEntId) {
      dbUpdate('DB05', matchedEntId, entRecord, true);
    } else {
      dbCreate('DB05', entRecord, true);
    }

    if (data.interesseOptativa) {
      dbCreate('DB06', {
        id: generateUniqueRecordId_('MOP'),
        tipo_registro: 'MAPA_OPTATIVA',
        semestre: sem,
        ator_ou_docente: String(data.docenteNome || ''),
        titulo_ou_nucleo: String(data.optativaTema || 'Tema a definir'),
        subtipo_ou_aba: String(data.optativaNucleo || 'Optativa SSN'),
        turno_ou_operacao: String(data.optativaTurno || 'Vespertino'),
        status_ou_bolsistas: 'Não',
        dados_json: JSON.stringify({ outro: data.optativaOutro || '' })
      }, true);
    }

    if (data.orientacaoVagas !== undefined) {
      dbCreate('DB06', {
        id: generateUniqueRecordId_('MOR'),
        tipo_registro: 'MAPA_ORIENTACAO',
        semestre: sem,
        ator_ou_docente: String(data.docenteNome || ''),
        titulo_ou_nucleo: String(data.orientacaoTemas || ''),
        subtipo_ou_aba: 'Orientação',
        status_ou_bolsistas: String(data.orientacaoVagas || '0'),
        dados_json: JSON.stringify({
          orientandosGraduacao: Number(data.orientacaoAtuaisGrad || 0),
          orientandosPos: Number(data.orientacaoAtuaisPos || 0)
        }),
        detalhe_ou_obs: String(data.orientacaoJustificativa || '')
      }, true);
    }

    pesquisasArr.forEach(function (pq) {
      if (pq && String(pq.titulo || '').trim()) {
        dbCreate('DB06', {
          id: generateUniqueRecordId_('MPQ'),
          tipo_registro: 'MAPA_PESQUISA',
          semestre: sem,
          ator_ou_docente: (pq.pesquisadores || [data.docenteNome]).join('; '),
          titulo_ou_nucleo: String(pq.titulo).trim(),
          subtipo_ou_aba: pq.modalidade === 'Projeto Isolado' ? 'Projeto Isolado' : 'Grupo / Núcleo',
          status_ou_bolsistas: pq.bolsistasQtd && pq.bolsistasQtd !== '0' ? 'Sim' : 'Não',
          dados_json: JSON.stringify({
            pesquisadores: pq.pesquisadores || [data.docenteNome],
            docentesExternos: pq.docentesExternos || [],
            tipoBolsa: pq.bolsistasNomes ? (pq.bolsistasQtd + ' (' + pq.bolsistasNomes + ')') : ''
          }),
          detalhe_ou_obs: String(pq.linhasPesquisa || '')
        }, true);
      }
    });

    extensoesArr.forEach(function (ex) {
      if (ex && String(ex.titulo || '').trim()) {
        dbCreate('DB06', {
          id: generateUniqueRecordId_('MEX'),
          tipo_registro: 'MAPA_EXTENSAO',
          semestre: sem,
          ator_ou_docente: (ex.coordenacao || [data.docenteNome]).join('; '),
          titulo_ou_nucleo: String(ex.titulo).trim(),
          subtipo_ou_aba: String(ex.tipo || 'Projeto'),
          status_ou_bolsistas: ex.bolsistasQtd && ex.bolsistasQtd !== '0' ? 'Sim' : 'Não',
          dados_json: JSON.stringify({
            coordenacao: ex.coordenacao || [data.docenteNome],
            docentesExternos: ex.externos || [],
            tipoBolsa: ex.bolsistasNomes || ''
          }),
          detalhe_ou_obs: String(ex.periodo || sem)
        }, true);
      }
    });

    if (!isSegSem && (data.licencaModalidade || data.programacaoLicenca)) {
      dbCreate('DB06', {
        id: generateUniqueRecordId_('MLC'),
        tipo_registro: 'MAPA_LICENCA',
        semestre: sem,
        ator_ou_docente: String(data.docenteNome || ''),
        titulo_ou_nucleo: String(data.licencaEspecificacao || data.programacaoLicenca || ''),
        subtipo_ou_aba: String(data.licencaModalidade || 'Licença / Afastamento'),
        turno_ou_operacao: String(data.licencaAno || sem.split('.')[0]),
        detalhe_ou_obs: String(data.licencaEspecificacao || data.programacaoLicenca || '')
      }, true);
    }

    if (String(data.sugestaoTexto || '').trim()) {
      dbCreate('DB06', {
        id: generateUniqueRecordId_('MSU'),
        tipo_registro: 'MAPA_SUGESTAO',
        semestre: sem,
        ator_ou_docente: String(data.docenteNome || ''),
        titulo_ou_nucleo: 'Sugestão',
        detalhe_ou_obs: String(data.sugestaoTexto).trim()
      }, true);
    }

    dbCreate('DB06', {
      tipo_registro: 'AUDIT_LOG',
      semestre: sem,
      ator_ou_docente: String(data.docenteNome || 'Docente'),
      titulo_ou_nucleo: data.submissaoTardia ? 'Formulário Tardio' : 'Submissão Formulário',
      subtipo_ou_aba: 'DB05_Mapa_Formularios',
      turno_ou_operacao: 'INSERT',
      detalhe_ou_obs: 'Resposta registrada com Zero-PII' + (isSegSem ? ' e regra .2 ativa' : '')
    }, true);
    SpreadsheetApp.flush();
    if (typeof invalidateBootCache_ === 'function') invalidateBootCache_();

    return { ok: true, id: respId, savedAt: now, isSegundoSemestre: isSegSem };
  } finally {
    lock.releaseLock();
  }
}

function toggleChecklistItem(id, concluido, actor) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var res = dbUpdate('DB12', id, {
    concluido_ativa_status: concluido ? 'SIM' : 'NAO',
    execucoes_ou_formula: concluido ? '1' : '0',
    responsavel_ou_url: auth.email || actor || 'Gestor SSN'
  });
  return res;
}

function addChecklistItemFromGas(itemObj) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var item = itemObj || {};
  var rec = dbCreate('DB12', {
    id: item.id || generateUniqueRecordId_('CHK'),
    tipo_registro: 'CHECKLIST',
    titulo_ou_chave: sanitizePlainTextGas_(item.titulo || item.titulo_ou_chave || 'Nova tarefa operacional'),
    setor_ou_categoria: sanitizePlainTextGas_(item.setor || item.setor_ou_categoria || 'Secretaria'),
    concluido_ativa_status: item.concluido ? 'SIM' : 'NAO',
    execucoes_ou_formula: item.concluido ? '1' : '0',
    responsavel_ou_url: auth.email || 'Gestor SSN',
    detalhe_ou_descricao: sanitizePlainTextGas_(item.periodicidade || item.detalhe_ou_descricao || 'Semestral'),
    ordem_ou_prioridade: Number(item.ordem || 99)
  });
  if (typeof invalidateBootCache_ === 'function') invalidateBootCache_();
  return rec;
}

function syncLinkedSheetsToMaster() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var res = syncExternalSheetsTo12Dbs_();
  if (typeof invalidateBootCache_ === 'function') invalidateBootCache_();
  return res;
}

function pushMasterToLinkedSheets() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var res = push12DbsToExternalSheets_();
  if (typeof invalidateBootCache_ === 'function') invalidateBootCache_();
  return res;
}

function exportDocumentToGoogleDocs(title, bodyText, especie, meta) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return exportGoogleDocInternal_(title, bodyText, especie, meta);
}

function readGoogleDocFromGas(docId) {
  var auth = requireRoleGas_(['departamento', 'banca_temporaria']);
  if (!auth.ok) return auth;
  return readGoogleDocInternal_(docId);
}

function appendGoogleDocFromGas(docId, text) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return appendGoogleDocInternal_(docId, text);
}

function listDriveFilesFromGas(query) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return listDriveFilesInternal_(query);
}

function createDriveBackupFromGas() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return createDriveBackupInternal_();
}

function runSetupFromUi() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return inicializarBancosDeDados();
}

function runAuditFromUi() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return auditar12BancosDeDados();
}

function pingAppsScriptEndpoint(execUrl) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var raw = String(execUrl || '').trim();
  if (!raw) return { ok: false, error: 'URL vazia' };
  if (!/^https:\/\/(script\.google\.com|script\.googleusercontent\.com)\//i.test(raw)) {
    return { ok: false, error: 'Endereço não permitido: informe um endpoint oficial script.google.com.' };
  }
  try {
    var resp = UrlFetchApp.fetch(raw + (raw.indexOf('?') === -1 ? '?action=status' : '&action=status'), {
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: true
    });
    return {
      ok: resp.getResponseCode() >= 200 && resp.getResponseCode() < 400,
      statusCode: resp.getResponseCode(),
      snippet: sanitizePlainTextGas_(String(resp.getContentText() || '')).slice(0, 220)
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
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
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

// ---------------------------------------------------------------------------
// CONECTIVIDADE AVANÇADA: TRIGGER AUTOMÁTICO, WEBHOOK & PROVISIONAMENTO
// ---------------------------------------------------------------------------

function constantTimeEquals_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var maxLen = Math.max(sa.length, sb.length);
  var diff = sa.length ^ sb.length;
  for (var i = 0; i < maxLen; i++) {
    var ca = i < sa.length ? sa.charCodeAt(i) : 0;
    var cb = i < sb.length ? sb.charCodeAt(i) : 0;
    diff |= (ca ^ cb);
  }
  return diff === 0 && maxLen > 0;
}

function getOrCreateWebhookToken_(rotate) {
  var props = PropertiesService.getScriptProperties();
  var tok = props.getProperty('SSN_WEBHOOK_TOKEN') || '';
  if (!tok || rotate) {
    tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('SSN_WEBHOOK_TOKEN', tok);
  }
  return tok;
}

function getWebhookStatusFromGas(includeSecret) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var props = PropertiesService.getScriptProperties();
  var tok = props.getProperty('SSN_WEBHOOK_TOKEN') || '';
  var masked = tok ? (tok.slice(0, 6) + '••••••••' + tok.slice(-4)) : '';
  return {
    ok: true,
    configured: Boolean(tok),
    maskedToken: masked,
    token: (includeSecret && auth.role === 'departamento' && tok) ? tok : '',
    webAppUrl: getSafeWebAppUrl_(),
    isMasterAdmin: auth.role === 'departamento'
  };
}

function rotateWebhookTokenFromGas() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var tok = getOrCreateWebhookToken_(true);
  return {
    ok: true,
    configured: true,
    maskedToken: tok.slice(0, 6) + '••••••••' + tok.slice(-4),
    token: tok,
    webAppUrl: getSafeWebAppUrl_()
  };
}

function getAutoSyncTriggerStatus() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var triggers = ScriptApp.getProjectTriggers();
  var matched = triggers.filter(function (t) {
    return t.getHandlerFunction() === 'syncLinkedSheetsToMaster';
  });
  var props = PropertiesService.getScriptProperties();
  return {
    ok: true,
    active: matched.length > 0,
    triggerCount: matched.length,
    intervalMinutes: Number(props.getProperty('SSN_AUTO_SYNC_INTERVAL_MIN') || '0') || 0,
    lastAutoSyncAt: props.getProperty('SSN_LAST_AUTO_SYNC_AT') || '',
    lastAutoSyncSummary: props.getProperty('SSN_LAST_AUTO_SYNC_SUMMARY') || ''
  };
}

function configureAutoSyncTrigger(intervalMinutes) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var mins = Number(intervalMinutes) || 0;
  var triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function (t) {
    if (t.getHandlerFunction() === 'syncLinkedSheetsToMaster') {
      ScriptApp.deleteTrigger(t);
    }
  });
  var props = PropertiesService.getScriptProperties();
  if (mins <= 0) {
    props.setProperty('SSN_AUTO_SYNC_INTERVAL_MIN', '0');
    return getAutoSyncTriggerStatus();
  }
  var builder = ScriptApp.newTrigger('syncLinkedSheetsToMaster').timeBased();
  if (mins <= 30) {
    var allowed = mins <= 10 ? 10 : (mins <= 15 ? 15 : 30);
    builder.everyMinutes(allowed).create();
    props.setProperty('SSN_AUTO_SYNC_INTERVAL_MIN', String(allowed));
  } else if (mins <= 60) {
    builder.everyHours(1).create();
    props.setProperty('SSN_AUTO_SYNC_INTERVAL_MIN', '60');
  } else {
    builder.everyHours(6).create();
    props.setProperty('SSN_AUTO_SYNC_INTERVAL_MIN', '360');
  }
  return getAutoSyncTriggerStatus();
}

function ativarSyncAutomatico30MinUi() {
  var res = configureAutoSyncTrigger(30);
  SpreadsheetApp.getUi().alert(
    'Sincronização Automática Ativada!\n\n' +
    'Intervalo: ' + res.intervalMinutes + ' minutos\n' +
    'Função executada: syncLinkedSheetsToMaster\n' +
    'Os dados reais (sem testes) serão atualizados automaticamente na Planilha Mestre.'
  );
}

function desativarSyncAutomaticoUi() {
  configureAutoSyncTrigger(0);
  SpreadsheetApp.getUi().alert('Sincronização automática desativada.');
}

function checkLinkedSheetsConnectivity() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return checkLinkedSheetsConnectivity_();
}

function createMissingLinkedSheetsFromGas(keysJsonOrArr) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var keys = typeof keysJsonOrArr === 'string' ? JSON.parse(keysJsonOrArr) : keysJsonOrArr;
  return createMissingLinkedSheets_(keys);
}

// ============================================================================
// SUGESTÃO 2 — ADMIN SCRIPTPROPERTIES, CLOUD UNDO (CTRL+Z) & AUDITORIA RBAC
// ============================================================================

function configurarAdminsScriptProperties(adminEmailsInput, comissaoEmailsInput) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var admins = parseEmailListProp_(Array.isArray(adminEmailsInput) ? adminEmailsInput.join(',') : adminEmailsInput, 5);
  var comissao = parseEmailListProp_(Array.isArray(comissaoEmailsInput) ? comissaoEmailsInput.join(',') : comissaoEmailsInput, 7)
    .filter(function (e) { return admins.indexOf(e) === -1; });
  persistDedicatedAdminProps_(admins, comissao);
  var res = saveRuntimeConfig_({ adminEmails: admins, comissaoEmails: comissao });
  logAccessAudit_({
    email: auth.email || 'editor_gas',
    role: 'departamento',
    action: 'ADMIN_PROPS_UPDATE',
    target: 'ScriptProperties',
    detail: 'Admins: ' + admins.length + ' · Comissão: ' + comissao.length
  });
  return { ok: true, adminEmails: admins, comissaoEmails: comissao, config: res && res.config ? res.config : null };
}

function saveCloudUndoSnapshot(label, dirtyDbsJsonOrArr, stateJson) {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento']);
  if (!auth.ok) return auth;
  var dirty = Array.isArray(dirtyDbsJsonOrArr)
    ? dirtyDbsJsonOrArr
    : (typeof dirtyDbsJsonOrArr === 'string' ? safeJsonParseGas_(dirtyDbsJsonOrArr, []) : []);
  return saveCloudUndoSnapshot_(label, auth.email, dirty, stateJson);
}

function listCloudUndoSnapshots() {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento']);
  if (!auth.ok) return auth;
  return listCloudUndoSnapshots_();
}

function restoreCloudUndoSnapshot(undoId) {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento']);
  if (!auth.ok) return auth;
  return restoreCloudUndoSnapshot_(undoId, auth.email);
}

function logAccessAuditEvent(payloadJsonOrObj) {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento', 'banca_temporaria']);
  if (!auth.ok) return auth;
  var p = typeof payloadJsonOrObj === 'string' ? safeJsonParseGas_(payloadJsonOrObj, {}) : (payloadJsonOrObj || {});
  p.email = auth.email;
  p.role = auth.role;
  return logAccessAudit_(p);
}

function getAccessAuditReport() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  return getAccessAuditSummary_();
}

// ============================================================================
// ENSALAMENTO AUTOMÁTICO 2027.1 — VALIDAÇÃO & COMMIT ATÔMICO (LOCKSERVICE)
// Espelho 1:1 de src/domain/ensalamento2027.ts (capacidades, +10%, 3xx, AV<=60)
// ============================================================================

var SSN_ENSALAMENTO_CAPS_20271_ = {
  '201': 51, '203': 49, '205': 49, '207': 62, '214': 45, '216': 45, '218': 51,
  '303': 55, '310': 30, '312': 20, '313': 16, '315': 18, '317': 15, '319': 33,
  '401': 52, '410': 33, '414': 55, 'AV': 60
};

var SSN_ENSALAMENTO_EXCLUDED_ = {
  SSN00303: true, SSN00304: true, SSN00305: true,
  SSN00286: true, SSN00287: true, SSN00288: true,
  GHT00365: true, GSO00247: true, GSI00253: true
};

var SSN_ENSALAMENTO_SEM_FOLGA_ = {
  SSN00317: true, SSN00318: true, SSN00319: true,
  SSN00301: true, SSN00302: true
};

var SSN_ENSALAMENTO_ALIASES_ = {
  'gleyce lima': 'gleyce figueiredo',
  'gleyce figueiredo de lima': 'gleyce figueiredo',
  'carol vazquez': 'ana carolina brandao vazquez',
  'adrianyce sousa': 'adrianyce angelica silva de sousa',
  'jacqueline botelho': 'jacqueline aline botelho lima barboza',
  'larissa dahmer': 'larissa dahmer pereira',
  'eliane guimares': 'eliane guimaraes',
  'lucilia carvalho da silva': 'lucilia carvalho',
  'aurea cristina dias': 'aurea cristina',
  'julia paula': 'julia paula da silva',
  'ana cristina': 'ana cristina oliveira de oliveira'
};

function normEnsalDocKeyGas_(name) {
  var s = String(name || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return SSN_ENSALAMENTO_ALIASES_[s] || s;
}

function isPlaceholderDocGas_(name) {
  var k = normEnsalDocKeyGas_(name);
  return !k || k === 'a definir' || k === 'sem docente' || k.indexOf('oriunda do concurso') !== -1 || k.indexOf('professor substituto') !== -1;
}

function expandHorarioSlotsGas_(horario) {
  var h = String(horario || '').replace(/\s+/g, '').replace(/[–—]/g, '-');
  if (h === '14-18' || h === '14:00-18:00') return ['14-16', '16-18'];
  if (h === '18-22' || h === '18:00-22:00') return ['18-20', '20-22'];
  return [h || '18-20'];
}

function normSalaCodGas_(salaIdOuCod) {
  return String(salaIdOuCod || '').toUpperCase().replace(/^SALA-/, '').trim();
}

function isSala3xxGas_(cod) {
  return /^3\d{2}$/.test(normSalaCodGas_(cod));
}

function sanitizePlainTextGas_(val) {
  var s = String(val === null || val === undefined ? '' : val);
  return s.replace(/<[^>]*>/g, '').trim();
}

function calcComFolgaGas_(base, params, codigo) {
  var b = Math.max(0, Number(base) || 0);
  if (b <= 15 || SSN_ENSALAMENTO_SEM_FOLGA_[String(codigo || '').toUpperCase()]) {
    return b;
  }
  var p = (params && typeof params === 'object') ? params : { folgaPercentual: params };
  var mode = String(p.sizingMode || 'folga');
  var teto = Number(p.limiteOfertaCheia) || 65;
  if (mode === 'comparecimento') {
    var compPct = Math.min(100, Math.max(50, Number(p.comparecimentoPercentual) || 85));
    var extrasPct = Math.min(10, Math.max(5, Number(p.extrasPosComparecimentoPercentual) || 10));
    return Math.min(teto, Math.ceil(b * (compPct / 100) * (1 + extrasPct / 100)));
  }
  var pct = Math.min(15, Math.max(10, Number(p.folgaPercentual) || 15));
  return Math.min(teto, Math.ceil(b * (1 + pct / 100)));
}

function isPlaceholderDocBroadGas_(nome) {
  if (typeof isPlaceholderDocGas_ === 'function' && isPlaceholderDocGas_(nome)) return true;
  var n = String(nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return !n || n === 'a definir' || n === 'a confirmar' || n === 'sem docente' ||
    n === 'todos os docentes' || n === 'docente a definir' || n === 'equipe' ||
    n.indexOf('oriunda do concurso') !== -1 || n.indexOf('oriundo do concurso') !== -1 ||
    n.indexOf('professor substituto') !== -1;
}

function validateEnsalamentoBatchGas(alocacoesJson, paramsJson) {
  var list = typeof alocacoesJson === 'string' ? safeJsonParseGas_(alocacoesJson, []) : (alocacoesJson || []);
  var params = typeof paramsJson === 'string' ? safeJsonParseGas_(paramsJson, {}) : (paramsJson || {});
  var bloqueadas = [];
  var apertos = [];
  var extras = [];
  var excluidas = [];
  var terceiroAndarForaTerca = [];
  var conflitosSala = [];
  var conflitosDocente = [];

  var occRoom = {};
  var occDoc = {};

  for (var i = 0; i < list.length; i++) {
    var a = list[i];
    if (!a) continue;
    var cod = sanitizePlainTextGas_(a.disciplinaCodigo).toUpperCase();
    var dia = sanitizePlainTextGas_(a.dia);
    var salaCod = normSalaCodGas_(a.salaId || a.sala);
    var docNomeClean = sanitizePlainTextGas_(a.docenteNome);
    var slots = expandHorarioSlotsGas_(a.horario);

    if (SSN_ENSALAMENTO_EXCLUDED_[cod]) {
      excluidas.push({ id: a.id || '', codigo: cod, motivo: 'Código fora do ensalamento (' + cod + ')' });
    }
    if (isSala3xxGas_(salaCod) && dia !== 'Ter') {
      terceiroAndarForaTerca.push({ id: a.id || '', codigo: cod, sala: salaCod, dia: dia });
    }

    var cap = SSN_ENSALAMENTO_CAPS_20271_[salaCod];
    if (typeof cap === 'number') {
      var isAv = salaCod === 'AV';
      var base = Math.max(Number(a.previsaoBase || a.alunosPrevistos || 0), Number(a.alunosInscritosReais || 0));
      var comFolga = calcComFolgaGas_(base, params, cod);
      var max10 = isAv ? 60 : Math.floor(cap * 1.1);
      if (isAv && (base > 60 || comFolga > 60)) {
        bloqueadas.push({ id: a.id || '', codigo: cod, sala: salaCod, motivo: 'AV possui limite rígido de 60 lugares sem cadeiras extras (20 c/ mesas ou 60 cadeiras pretas).' });
      } else if (max10 < base) {
        bloqueadas.push({ id: a.id || '', codigo: cod, sala: salaCod, motivo: 'Capacidade +10% (' + max10 + ') menor que base (' + base + ').' });
      } else if (max10 < comFolga) {
        apertos.push({
          id: a.id || '',
          codigo: cod,
          sala: salaCod,
          base: base,
          comFolga: comFolga,
          cap: cap,
          max10: max10,
          deficitFolga: Math.max(0, comFolga - max10)
        });
      } else if (comFolga > cap) {
        extras.push({ id: a.id || '', codigo: cod, sala: salaCod, extras: comFolga - cap });
      }
    }

    for (var sIdx = 0; sIdx < slots.length; sIdx++) {
      var sh = slots[sIdx];
      if (salaCod && salaCod !== 'SEM-SALA') {
        var rKey = dia + '|' + sh + '|' + salaCod;
        if (occRoom[rKey]) {
          conflitosSala.push({ key: rKey, a: occRoom[rKey], b: cod });
        } else {
          occRoom[rKey] = cod;
        }
      }
      if (!isPlaceholderDocBroadGas_(docNomeClean) && !a.isEvento) {
        var dk = normEnsalDocKeyGas_(docNomeClean);
        var dKey = dia + '|' + sh + '|' + dk;
        if (occDoc[dKey]) {
          conflitosDocente.push({ key: dKey, docente: docNomeClean, a: occDoc[dKey], b: cod });
        } else {
          occDoc[dKey] = cod;
        }
      }
    }
  }

  var ok = bloqueadas.length === 0 &&
    excluidas.length === 0 &&
    terceiroAndarForaTerca.length === 0 &&
    conflitosSala.length === 0 &&
    conflitosDocente.length === 0;

  return {
    ok: ok,
    total: list.length,
    bloqueadas: bloqueadas,
    apertos: apertos,
    extras: extras,
    excluidas: excluidas,
    terceiroAndarForaTerca: terceiroAndarForaTerca,
    conflitosSala: conflitosSala,
    conflitosDocente: conflitosDocente
  };
}

function commitEnsalamentoSugestoesGas(alocacoesJson, paramsJson, expectedTotalGrade) {
  var auth = requireRoleGas_(['departamento', 'comissao_planejamento']);
  if (!auth.ok) return auth;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return { ok: false, busy: true, error: 'Outra gravação está em andamento na Planilha Mestre. Tente novamente em instantes.' };
  }
  try {
    var sess = auth.session;

    var incoming = typeof alocacoesJson === 'string' ? safeJsonParseGas_(alocacoesJson, []) : (alocacoesJson || []);
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return { ok: false, error: 'Nenhuma alocação informada para gravação.' };
    }

    var validation = validateEnsalamentoBatchGas(incoming, paramsJson);
    if (!validation.ok) {
      return {
        ok: false,
        error: 'Validação do servidor bloqueou o lote (choque, 3xx fora de terça, código excluído ou AV > 60).',
        validation: validation
      };
    }

    var currentState = dbReadAll12Databases(true, false);
    if (!currentState) {
      return { ok: false, error: 'Falha ao ler banco atual antes de gravar DB03.' };
    }

    var existentes = Array.isArray(currentState.alocacoesGrade) ? currentState.alocacoesGrade : [];
    // Aviso de edição simultânea quando expectedTotalGrade é informado
    if (typeof expectedTotalGrade === 'number' && expectedTotalGrade >= 0 && existentes.length !== expectedTotalGrade) {
      return {
        ok: false,
        conflict: true,
        error: 'Edição simultânea detectada: a grade em DB03 foi modificada (' + existentes.length + ' itens vs. ' + expectedTotalGrade + ' esperados). Recarregue antes de gravar.'
      };
    }

    // Salva Cloud Undo snapshot antes de sobrescrever DB03
    if (typeof saveCloudUndoSnapshot_ === 'function') {
      saveCloudUndoSnapshot_(
        'Ensalamento 2027.1 (' + incoming.length + ' itens)',
        sess.email || 'sessao_local',
        ['DB03'],
        currentState
      );
    }

    var existingById = {};
    for (var ei = 0; ei < existentes.length; ei++) {
      if (existentes[ei] && existentes[ei].id) existingById[existentes[ei].id] = true;
    }

    var adicionadas = 0;
    for (var ii = 0; ii < incoming.length; ii++) {
      var raw = incoming[ii];
      if (!raw || !raw.id || existingById[raw.id]) continue;
      var rec = Object.assign({}, raw, {
        disciplinaNome: sanitizePlainTextGas_(raw.disciplinaNome),
        docenteNome: sanitizePlainTextGas_(raw.docenteNome),
        observacaoEnsalamento: sanitizePlainTextGas_(raw.observacaoEnsalamento),
        isSugestao: false
      });
      existentes.push(rec);
      existingById[rec.id] = true;
      adicionadas++;
    }

    currentState.alocacoesGrade = existentes;
    var writeRes = dbSyncDomains(currentState, ['DB03']);
    if (typeof invalidateBootCache_ === 'function') {
      invalidateBootCache_();
    }

    if (typeof logAccessAudit_ === 'function') {
      logAccessAudit_({
        email: sess.email || 'sessao_local',
        role: sess.isMasterAdmin ? 'departamento' : 'comissao_planejamento',
        action: 'ENSALAMENTO_COMMIT_BATCH',
        target: 'DB03',
        detail: 'Recebidas: ' + incoming.length + ' · Adicionadas: ' + adicionadas + ' · APERTOs: ' + validation.apertos.length
      });
    }

    return {
      ok: true,
      adicionadas: adicionadas,
      totalGrade: existentes.length,
      validation: validation,
      writeRes: writeRes
    };
  } finally {
    try { lock.releaseLock(); } catch (e) { Logger.log('releaseLock aviso: ' + e); }
  }
}


