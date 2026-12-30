// ============================================================================
// Database.gs — Camada CRUD & Sincronização em Lote nos 12 Bancos (V8)
// Departamento de Serviço Social de Niterói (SSN / ESS / UFF)
// ----------------------------------------------------------------------------
// - Controle de concorrência em todas as escritas via LockService.getScriptLock()
// - Leitura e escrita em lote com getValues()/setValues()
// - Geração automática de IDs únicos e timestamps ISO (createdAt / updatedAt)
// - Proteção Zero-PII (SIAPE/CPF/CRESS/emailPessoal) e Anti-Formula Injection
// - Conectores externos via SpreadsheetApp.openById(), DocumentApp e DriveApp
// ============================================================================

var __ssnMasterSsMemo_ = null;
var __ssnMasterSsMemoId_ = '';

function getMasterSpreadsheet_() {
  if (__ssnMasterSsMemo_) return __ssnMasterSsMemo_;
  if (typeof SSN_BOOTSTRAP_CONFIG !== 'undefined' && SSN_BOOTSTRAP_CONFIG.MASTER_SHEET_ID) {
    try {
      __ssnMasterSsMemo_ = SpreadsheetApp.openById(SSN_BOOTSTRAP_CONFIG.MASTER_SHEET_ID);
      __ssnMasterSsMemoId_ = SSN_BOOTSTRAP_CONFIG.MASTER_SHEET_ID;
      return __ssnMasterSsMemo_;
    } catch (e) { Logger.log('Aviso openById MASTER_SHEET_ID: ' + e); }
  }
  try {
    var savedId = PropertiesService.getScriptProperties().getProperty('SSN_MASTER_SPREADSHEET_ID');
    if (savedId) {
      __ssnMasterSsMemo_ = SpreadsheetApp.openById(savedId);
      __ssnMasterSsMemoId_ = savedId;
      return __ssnMasterSsMemo_;
    }
  } catch (e2) { Logger.log('Aviso openById SSN_MASTER_SPREADSHEET_ID: ' + e2); }
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      __ssnMasterSsMemo_ = active;
      __ssnMasterSsMemoId_ = active.getId ? active.getId() : '';
      return __ssnMasterSsMemo_;
    }
  } catch (e3) { Logger.log('Aviso getActiveSpreadsheet: ' + e3); }
  return null;
}

function resetMasterSpreadsheetMemo_() {
  __ssnMasterSsMemo_ = null;
  __ssnMasterSsMemoId_ = '';
}

function getOrCreateMasterSpreadsheet_() {
  var existing = getMasterSpreadsheet_();
  if (existing) return existing;
  var created = SpreadsheetApp.create('Departamento SSN Integrado — 12 Bancos de Dados');
  try {
    PropertiesService.getScriptProperties().setProperty('SSN_MASTER_SPREADSHEET_ID', created.getId());
  } catch (e) { Logger.log('Aviso salvar SSN_MASTER_SPREADSHEET_ID: ' + e); }
  Logger.log('Nova Planilha Mestre criada automaticamente (script standalone): ' + created.getUrl());
  return created;
}

function getDbSpecByKeyOrName_(dbKeyOrName) {
  var target = String(dbKeyOrName || '').trim();
  for (var i = 0; i < SSN_12_DATABASES_SCHEMA.length; i++) {
    var s = SSN_12_DATABASES_SCHEMA[i];
    if (s.key === target || s.tabName === target) return s;
  }
  return null;
}

function generateUniqueRecordId_(prefix) {
  var p = String(prefix || 'REC').replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
  var rnd = Math.floor(1000 + Math.random() * 9000);
  return p + '-' + new Date().getTime() + '-' + rnd;
}

function stripPiiField_(fieldName, value) {
  var h = String(fieldName || '').toLowerCase();
  if (
    h.indexOf('siape') !== -1 ||
    h.indexOf('cpf') !== -1 ||
    h.indexOf('emailpessoal') !== -1 ||
    h.indexOf('cress') !== -1
  ) {
    return '';
  }
  return value;
}

function sanitizeCellValue_(header, val, isFormula, locale) {
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  var clean = stripPiiField_(header, val);
  var text = String(clean === null || clean === undefined ? '' : clean);
  if (text.length > 49500) {
    text = text.slice(0, 49485) + '…[truncado]';
  }
  if (isFormula && text.indexOf('=') === 0) {
    return localizeFormula_(text, locale);
  }
  if (/^[=+@]/.test(text)) {
    return "'" + text;
  }
  if (text.indexOf('-') === 0 && isNaN(Number(text))) {
    return "'" + text;
  }
  return text;
}

function safeJsonParseGas_(raw, fallback) {
  try {
    if (raw === null || raw === undefined || raw === '') return fallback;
    return JSON.parse(String(raw));
  } catch (e) {
    return fallback;
  }
}

function ensureSheetForSpec_(ss, spec) {
  var sh = ss.getSheetByName(spec.tabName);
  if (!sh) {
    sh = ss.insertSheet(spec.tabName);
    sh.getRange(1, 1, 1, spec.columns.length).setValues([spec.columns]);
    sh.setFrozenRows(1);
  } else if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, spec.columns.length).setValues([spec.columns]);
  }
  return sh;
}

// ---------------------------------------------------------------------------
// CACHE SEGMENTADO EM MEMÓRIA GAS (CacheService) & CONFIGURAÇÃO EM RUNTIME
// ---------------------------------------------------------------------------

var SSN_BOOT_CACHE_PREFIX = 'SSN_BOOT_V3_';
var SSN_BOOT_CACHE_CHUNK_SIZE = 85000;
var SSN_BOOT_CACHE_TTL_SEC = 1200;
var SSN_RUNTIME_PROP_KEY = 'SSN_RUNTIME_CONFIG_JSON';

function readBootCache_() {
  try {
    var cache = CacheService.getScriptCache();
    var metaRaw = cache.get(SSN_BOOT_CACHE_PREFIX + 'META');
    if (!metaRaw) return null;
    var meta = JSON.parse(metaRaw);
    if (!meta || !meta.chunks || meta.chunks <= 0) return null;
    var keys = [];
    for (var i = 0; i < meta.chunks; i++) {
      keys.push(SSN_BOOT_CACHE_PREFIX + 'C_' + i);
    }
    var parts = cache.getAll(keys);
    var joined = '';
    for (var j = 0; j < keys.length; j++) {
      var part = parts[keys[j]];
      if (part === undefined || part === null) return null;
      joined += part;
    }
    var parsed = JSON.parse(joined);
    if (parsed && typeof parsed === 'object') {
      parsed.fromCache = true;
      return parsed;
    }
    return null;
  } catch (e) {
    return null;
  }
}

function writeBootCache_(payload) {
  try {
    if (!payload) return;
    var cacheObj = Object.assign({}, payload);
    delete cacheObj.tabs;
    var json = JSON.stringify(cacheObj);
    if (json.length > 3500000) return;
    var chunks = [];
    for (var i = 0; i < json.length; i += SSN_BOOT_CACHE_CHUNK_SIZE) {
      chunks.push(json.slice(i, i + SSN_BOOT_CACHE_CHUNK_SIZE));
    }
    var map = {};
    for (var k = 0; k < chunks.length; k++) {
      map[SSN_BOOT_CACHE_PREFIX + 'C_' + k] = chunks[k];
    }
    map[SSN_BOOT_CACHE_PREFIX + 'META'] = JSON.stringify({
      chunks: chunks.length,
      len: json.length,
      cachedAt: new Date().toISOString()
    });
    CacheService.getScriptCache().putAll(map, SSN_BOOT_CACHE_TTL_SEC);
  } catch (e) {
    Logger.log('Aviso CacheService write: ' + e);
  }
}

var SSN_SUBSET_CACHE_INDEX_KEY = SSN_BOOT_CACHE_PREFIX + 'SUB_INDEX';

function readSubsetCache_(cacheKey) {
  try {
    var cache = CacheService.getScriptCache();
    var metaKey = SSN_BOOT_CACHE_PREFIX + 'SUB_' + cacheKey + '_META';
    var metaRaw = cache.get(metaKey);
    if (!metaRaw) return null;
    var meta = JSON.parse(metaRaw);
    if (!meta || !meta.chunks || meta.chunks <= 0) return null;
    var keys = [];
    for (var i = 0; i < meta.chunks; i++) {
      keys.push(SSN_BOOT_CACHE_PREFIX + 'SUB_' + cacheKey + '_C_' + i);
    }
    var parts = cache.getAll(keys);
    var joined = '';
    for (var j = 0; j < keys.length; j++) {
      var part = parts[keys[j]];
      if (part === undefined || part === null) return null;
      joined += part;
    }
    var parsed = JSON.parse(joined);
    if (parsed && typeof parsed === 'object') {
      parsed.fromCache = true;
      return parsed;
    }
    return null;
  } catch (e) {
    return null;
  }
}

function writeSubsetCache_(cacheKey, payload) {
  try {
    if (!payload) return;
    var json = JSON.stringify(payload);
    if (json.length > 2500000) return;
    var chunks = [];
    for (var i = 0; i < json.length; i += SSN_BOOT_CACHE_CHUNK_SIZE) {
      chunks.push(json.slice(i, i + SSN_BOOT_CACHE_CHUNK_SIZE));
    }
    var prefix = SSN_BOOT_CACHE_PREFIX + 'SUB_' + cacheKey + '_';
    var map = {};
    for (var k = 0; k < chunks.length; k++) {
      map[prefix + 'C_' + k] = chunks[k];
    }
    map[prefix + 'META'] = JSON.stringify({
      chunks: chunks.length,
      len: json.length,
      cachedAt: new Date().toISOString()
    });
    var cache = CacheService.getScriptCache();
    var idxRaw = cache.get(SSN_SUBSET_CACHE_INDEX_KEY);
    var idxList = safeJsonParseGas_(idxRaw, []);
    if (!Array.isArray(idxList)) idxList = [];
    if (idxList.indexOf(cacheKey) === -1) {
      idxList.push(cacheKey);
      if (idxList.length > 30) idxList = idxList.slice(idxList.length - 30);
    }
    map[SSN_SUBSET_CACHE_INDEX_KEY] = JSON.stringify(idxList);
    cache.putAll(map, SSN_BOOT_CACHE_TTL_SEC);
  } catch (e) {
    Logger.log('Aviso CacheService subset write: ' + e);
  }
}

function invalidateBootCache_() {
  try {
    var cache = CacheService.getScriptCache();
    var keys = [SSN_BOOT_CACHE_PREFIX + 'META', SSN_SUBSET_CACHE_INDEX_KEY];
    var metaRaw = cache.get(SSN_BOOT_CACHE_PREFIX + 'META');
    if (metaRaw) {
      var meta = safeJsonParseGas_(metaRaw, null);
      if (meta && meta.chunks) {
        for (var i = 0; i < meta.chunks; i++) {
          keys.push(SSN_BOOT_CACHE_PREFIX + 'C_' + i);
        }
      }
    }
    var idxRaw = cache.get(SSN_SUBSET_CACHE_INDEX_KEY);
    var idxList = safeJsonParseGas_(idxRaw, []);
    if (Array.isArray(idxList)) {
      var subMetaKeys = idxList.map(function (ck) {
        return SSN_BOOT_CACHE_PREFIX + 'SUB_' + ck + '_META';
      });
      var subMetas = subMetaKeys.length ? cache.getAll(subMetaKeys) : {};
      for (var s = 0; s < idxList.length; s++) {
        var ck = idxList[s];
        var mKey = SSN_BOOT_CACHE_PREFIX + 'SUB_' + ck + '_META';
        keys.push(mKey);
        var sm = safeJsonParseGas_(subMetas[mKey], null);
        if (sm && sm.chunks) {
          for (var c = 0; c < sm.chunks; c++) {
            keys.push(SSN_BOOT_CACHE_PREFIX + 'SUB_' + ck + '_C_' + c);
          }
        }
      }
    }
    // removeAll em lotes para evitar excesso de chaves
    for (var r = 0; r < keys.length; r += 50) {
      cache.removeAll(keys.slice(r, r + 50));
    }
  } catch (e) { Logger.log('Aviso cache Database.gs: ' + e); }
}

function getDefaultRuntimeConfig_() {
  return {
    semestreAtivo: SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO || '2027.1',
    qtdOptativasPlanejada: Number(SSN_BOOTSTRAP_CONFIG.QTD_OPTATIVAS_PLANEJADA) || 11,
    adminEmails: (SSN_BOOTSTRAP_CONFIG.ADMIN_EMAILS || []).slice(0, 5).map(function (e) { return String(e).toLowerCase().trim(); }),
    comissaoEmails: [],
    comissaoExtraMax: Number(SSN_BOOTSTRAP_CONFIG.COMISSAO_EXTRA_MAX) || 7,
    gedocParams: {
      unidade: 'Escola de Serviço Social de Niterói (ESS/UFF)',
      departamento: 'Departamento de Serviço Social de Niterói (SSN)',
      chefeNome: 'Marco Marques Pestana de Aguiar Guedes',
      chefeSiape: '1747952',
      subchefeNome: 'Sandra Regina Vaz da Silva',
      subchefeSiape: '2251217',
      municipioUf: 'Niterói/RJ',
      emailInstitucional: 'ssn.ess@id.uff.br',
      endereco: 'Rua Prof. Marcos Waldemar de Freitas Reis, s/nº, Bloco E, Campus do Gragoatá, São Domingos, Niterói/RJ — CEP 24210-201',
      telefone: '(21) 2629-2750',
      rodape: 'Documento oficial emitido pelo Departamento de Serviço Social de Niterói — ESS/UFF',
      classificacaoPadrao: 'Público / Administrativo',
      prefixoSei: '23069'
    },
    sheetIds: Object.assign({}, SSN_BOOTSTRAP_CONFIG.LINKED_IDS || {}),
    appsScriptUrls: Object.assign({}, SSN_BOOTSTRAP_CONFIG.APPS_SCRIPT_DEFAULTS || {})
  };
}

var SSN_ADMIN_EMAILS_PROP_KEY = 'SSN_ADMIN_EMAILS_JSON';
var SSN_COMISSAO_EMAILS_PROP_KEY = 'SSN_COMISSAO_EMAILS_JSON';
var SSN_UNDO_INDEX_PROP_KEY = 'SSN_CLOUD_UNDO_INDEX_V1';
var SSN_UNDO_SHEET_NAME = '_SSN_UNDO_HISTORY';
var SSN_UNDO_MAX_ENTRIES = 10;
var SSN_UNDO_CHUNK_SIZE = 44000;

function parseEmailListProp_(rawVal, maxLen) {
  if (!rawVal) return [];
  var arr = [];
  var txt = String(rawVal).trim();
  if (txt.charAt(0) === '[') {
    var parsed = safeJsonParseGas_(txt, []);
    if (Array.isArray(parsed)) arr = parsed;
  } else {
    arr = txt.split(/[\r\n,;]+/);
  }
  var seen = {};
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var em = String(arr[i] || '').toLowerCase().trim();
    if (!em || seen[em]) continue;
    seen[em] = true;
    out.push(em);
    if (maxLen && out.length >= maxLen) break;
  }
  return out;
}

function getRuntimeConfig_() {
  var cfg = getDefaultRuntimeConfig_();
  var loadedAdminFromDedicatedProp = false;
  var loadedComFromDedicatedProp = false;
  try {
    var props = PropertiesService.getScriptProperties();
    // 1. Prioridade máxima: ScriptProperties dedicadas (SSN_ADMIN_EMAILS_JSON / SSN_COMISSAO_EMAILS_JSON)
    var dedicatedAdmins = parseEmailListProp_(props.getProperty(SSN_ADMIN_EMAILS_PROP_KEY), 5);
    if (dedicatedAdmins.length) {
      cfg.adminEmails = dedicatedAdmins;
      loadedAdminFromDedicatedProp = true;
    }
    var dedicatedCom = parseEmailListProp_(props.getProperty(SSN_COMISSAO_EMAILS_PROP_KEY), cfg.comissaoExtraMax || 7);
    if (dedicatedCom.length) {
      cfg.comissaoEmails = dedicatedCom;
      loadedComFromDedicatedProp = true;
    }

    var rawProp = props.getProperty(SSN_RUNTIME_PROP_KEY);
    if (rawProp) {
      var propObj = safeJsonParseGas_(rawProp, null);
      if (propObj && typeof propObj === 'object') {
        if (propObj.semestreAtivo) cfg.semestreAtivo = String(propObj.semestreAtivo).trim();
        if (propObj.qtdOptativasPlanejada) cfg.qtdOptativasPlanejada = Number(propObj.qtdOptativasPlanejada) || cfg.qtdOptativasPlanejada;
        if (!loadedAdminFromDedicatedProp && Array.isArray(propObj.adminEmails) && propObj.adminEmails.length) {
          cfg.adminEmails = propObj.adminEmails.map(function (x) { return String(x).toLowerCase().trim(); }).filter(Boolean).slice(0, 5);
        }
        if (!loadedComFromDedicatedProp && Array.isArray(propObj.comissaoEmails)) {
          cfg.comissaoEmails = propObj.comissaoEmails.map(function (x) { return String(x).toLowerCase().trim(); }).filter(Boolean).slice(0, cfg.comissaoExtraMax || 7);
        }
        if (propObj.gedocParams && typeof propObj.gedocParams === 'object') {
          cfg.gedocParams = Object.assign({}, cfg.gedocParams, propObj.gedocParams);
        }
        if (propObj.sheetIds && typeof propObj.sheetIds === 'object') {
          cfg.sheetIds = Object.assign({}, cfg.sheetIds, propObj.sheetIds);
        }
        if (propObj.appsScriptUrls && typeof propObj.appsScriptUrls === 'object') {
          cfg.appsScriptUrls = Object.assign({}, cfg.appsScriptUrls, propObj.appsScriptUrls);
        }
        return cfg;
      }
    }
  } catch (e) { Logger.log('Aviso operação Database.gs L289: ' + e); }

  try {
    var ss = getMasterSpreadsheet_();
    var sh01 = ss ? ss.getSheetByName('DB01_Config_Acessos') : null;
    if (sh01 && sh01.getLastRow() > 1) {
      var rows = sh01.getDataRange().getDisplayValues().slice(1);
      var admList = [];
      var comList = [];
      rows.forEach(function (r) {
        if (r[1] === 'CONFIG') {
          if (r[2] === 'semestreAtivo' && r[3]) cfg.semestreAtivo = r[3];
          if (r[2] === 'qtdOptativasPlanejada' && r[3]) cfg.qtdOptativasPlanejada = Number(r[3]) || cfg.qtdOptativasPlanejada;
          if (r[2] === 'gedocParams' && r[3]) {
            var gp = safeJsonParseGas_(r[3], null);
            if (gp && typeof gp === 'object') cfg.gedocParams = Object.assign({}, cfg.gedocParams, gp);
          }
        } else if (r[1] === 'SHEET_ID' && r[2]) {
          cfg.sheetIds[r[2]] = r[3] || '';
        } else if (r[1] === 'ADMIN_EMAIL' && r[2] && String(r[10]).toUpperCase() !== 'SIM') {
          if (String(r[3] || '').trim() === 'comissao_planejamento') {
            comList.push(String(r[2]).toLowerCase().trim());
          } else {
            admList.push(String(r[2]).toLowerCase().trim());
          }
        } else if (r[1] === 'APPS_SCRIPT_URL' && r[2] && r[3]) {
          cfg.appsScriptUrls[r[2]] = r[3];
        }
      });
      if (!loadedAdminFromDedicatedProp && admList.length) cfg.adminEmails = admList.slice(0, 5);
      if (!loadedComFromDedicatedProp && comList.length) cfg.comissaoEmails = comList.slice(0, cfg.comissaoExtraMax || 7);
    }
  } catch (e2) { Logger.log('Aviso operação Database.gs L321: ' + e2); }

  return cfg;
}

function persistDedicatedAdminProps_(adminEmails, comissaoEmails) {
  try {
    var props = PropertiesService.getScriptProperties();
    if (Array.isArray(adminEmails) && adminEmails.length) {
      props.setProperty(SSN_ADMIN_EMAILS_PROP_KEY, JSON.stringify(adminEmails.slice(0, 5)));
    }
    if (Array.isArray(comissaoEmails)) {
      props.setProperty(SSN_COMISSAO_EMAILS_PROP_KEY, JSON.stringify(comissaoEmails.slice(0, 7)));
    }
  } catch (e) { Logger.log('Aviso operação Database.gs L335: ' + e); }
}

function evaluateGoogleLoginRole_(emailRaw, referenceIso) {
  var email = String(emailRaw || '').toLowerCase().trim();
  var cfg = getRuntimeConfig_();
  var deptEmails = (cfg.adminEmails || []).map(function (x) { return String(x || '').toLowerCase().trim(); }).filter(Boolean).slice(0, 5);
  var comExtra = (cfg.comissaoEmails || []).map(function (x) { return String(x || '').toLowerCase().trim(); }).filter(function (x) {
    return x && deptEmails.indexOf(x) === -1;
  }).slice(0, cfg.comissaoExtraMax || 7);

  if (email && deptEmails.indexOf(email) !== -1) {
    return { ok: true, email: email, role: 'departamento', label: 'Departamento SSN (Acesso Pleno)', allowedCertameIds: ['*'], matchedBy: 'dept_5' };
  }
  if (email && comExtra.indexOf(email) !== -1) {
    return { ok: true, email: email, role: 'comissao_planejamento', label: 'Comissão de Planejamento', allowedCertameIds: [], matchedBy: 'comissao_extra_7' };
  }

  var today = String(referenceIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  var allowedCerts = [];
  if (email) {
    try {
      var all = dbReadAll12Databases(false, false);
      var certs = (all && all.state && Array.isArray(all.state.concursos)) ? all.state.concursos : [];
      certs.forEach(function (c) {
        if (!c || !Array.isArray(c.bancaEmails) || !c.bancaEmails.length) return;
        var normEmails = c.bancaEmails.map(function (b) { return String(b || '').toLowerCase().trim(); }).filter(Boolean);
        if (normEmails.length !== 3 && normEmails.length !== 5) return;
        var startOk = !c.bancaDataInicio || today >= String(c.bancaDataInicio).slice(0, 10);
        var endOk = !c.bancaDataFim || today <= String(c.bancaDataFim).slice(0, 10);
        if (startOk && endOk && normEmails.indexOf(email) !== -1) {
          allowedCerts.push(String(c.id || ''));
        }
      });
    } catch (e3) { Logger.log('Aviso operação Database.gs L369: ' + e3); }
  }
  if (allowedCerts.length) {
    return { ok: true, email: email, role: 'banca_temporaria', label: 'Banca Temporária (Concursos)', allowedCertameIds: allowedCerts, matchedBy: 'banca_window' };
  }
  return { ok: true, email: email, role: 'docente_respondente', label: 'Docente Respondente (Apenas Formulário)', allowedCertameIds: [], matchedBy: 'public_form' };
}

function saveRuntimeConfig_(patch) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var current = getRuntimeConfig_();
    var p = patch || {};
    var defCfg = getDefaultRuntimeConfig_();
    var nextAdmin = Array.isArray(p.adminEmails)
      ? p.adminEmails.map(function (x) { return String(x).toLowerCase().trim(); }).filter(Boolean)
      : current.adminEmails;
    if (nextAdmin.length > 5) nextAdmin = nextAdmin.slice(0, 5);
    if (!nextAdmin.length) nextAdmin = defCfg.adminEmails;

    var seenAdmin = {};
    nextAdmin = nextAdmin.filter(function (x) { if (seenAdmin[x]) return false; seenAdmin[x] = true; return true; });

    var maxCom = Number(defCfg.comissaoExtraMax || 7);
    var nextCom = Array.isArray(p.comissaoEmails)
      ? p.comissaoEmails.map(function (x) { return String(x).toLowerCase().trim(); }).filter(function (x) { return x && !seenAdmin[x]; })
      : (current.comissaoEmails || []).filter(function (x) { return x && !seenAdmin[x]; });
    var seenCom = {};
    nextCom = nextCom.filter(function (x) { if (seenCom[x]) return false; seenCom[x] = true; return true; }).slice(0, maxCom);

    var next = {
      semestreAtivo: p.semestreAtivo ? String(p.semestreAtivo).trim() : current.semestreAtivo,
      qtdOptativasPlanejada: p.qtdOptativasPlanejada !== undefined ? (Number(p.qtdOptativasPlanejada) || 11) : current.qtdOptativasPlanejada,
      adminEmails: nextAdmin,
      comissaoEmails: nextCom,
      comissaoExtraMax: maxCom,
      gedocParams: p.gedocParams && typeof p.gedocParams === 'object'
        ? Object.assign({}, current.gedocParams || defCfg.gedocParams, p.gedocParams)
        : (current.gedocParams || defCfg.gedocParams),
      sheetIds: p.sheetIds && typeof p.sheetIds === 'object'
        ? Object.assign({}, current.sheetIds, p.sheetIds)
        : current.sheetIds,
      appsScriptUrls: p.appsScriptUrls && typeof p.appsScriptUrls === 'object'
        ? Object.assign({}, current.appsScriptUrls, p.appsScriptUrls)
        : current.appsScriptUrls
    };

    PropertiesService.getScriptProperties().setProperty(SSN_RUNTIME_PROP_KEY, JSON.stringify(next));
    persistDedicatedAdminProps_(nextAdmin, nextCom);

    var ss = getMasterSpreadsheet_();
    if (ss) {
      var locale = ss.getSpreadsheetLocale() || 'pt_BR';
      var now = new Date().toISOString();
      var sh01 = ensureSheetForSpec_(ss, getDbSpecByKeyOrName_('DB01'));
      var existing01 = sh01.getDataRange().getDisplayValues();
      var preserved = existing01.slice(1).filter(function (r) {
        var t = r[1];
        var k = r[2];
        if (t === 'CONFIG' && (k === 'semestreAtivo' || k === 'qtdOptativasPlanejada' || k === 'gedocParams' || k === 'comissaoExtraMax')) return false;
        if (t === 'SHEET_ID' || t === 'ADMIN_EMAIL' || t === 'APPS_SCRIPT_URL') return false;
        return Boolean(r[0] || t);
      });
      var newRows01 = [
        ['CFG-SEMESTRE', 'CONFIG', 'semestreAtivo', next.semestreAtivo, 'string', '', '', '', '', '', 'NAO', now, now],
        ['CFG-QTD-OPT', 'CONFIG', 'qtdOptativasPlanejada', String(next.qtdOptativasPlanejada), 'number', '', '', '', '', '', 'NAO', now, now],
        ['CFG-COM-MAX', 'CONFIG', 'comissaoExtraMax', String(maxCom), 'number', '', '', '', '', '', 'NAO', now, now],
        ['CFG-GEDOC-PARAMS', 'CONFIG', 'gedocParams', JSON.stringify(next.gedocParams), 'json', '', '', '', '', '', 'NAO', now, now]
      ];
      Object.keys(next.sheetIds).forEach(function (k) {
        newRows01.push(['SID-' + k, 'SHEET_ID', k, String(next.sheetIds[k] || ''), 'string', '', '', '', '', '', 'NAO', now, now]);
      });
      next.adminEmails.forEach(function (adm, idx) {
        newRows01.push(['ADM-' + (idx + 1), 'ADMIN_EMAIL', adm, 'departamento', 'master', '', '', '', '', '', 'NAO', now, now]);
      });
      next.comissaoEmails.forEach(function (cm, idx) {
        newRows01.push(['COM-' + (idx + 1), 'ADMIN_EMAIL', cm, 'comissao_planejamento', 'extra', '', '', '', '', '', 'NAO', now, now]);
      });
      Object.keys(next.appsScriptUrls).forEach(function (asId) {
        newRows01.push(['ASU-' + asId, 'APPS_SCRIPT_URL', asId, String(next.appsScriptUrls[asId] || ''), 'url', '', '', '', '', '', 'NAO', now, now]);
      });
      var final01 = [SSN_12_DATABASES_SCHEMA[0].columns].concat(preserved).concat(newRows01).map(function (row, rIdx) {
        if (rIdx === 0) return row;
        return SSN_12_DATABASES_SCHEMA[0].columns.map(function (col, cIdx) {
          return sanitizeCellValue_(col, cIdx < row.length ? row[cIdx] : '', false, locale);
        });
      });
      sh01.clearContents();
      sh01.getRange(1, 1, final01.length, SSN_12_DATABASES_SCHEMA[0].columns.length).setValues(final01);

      var sh12 = ss.getSheetByName('DB12_Gov_Manuais_Links');
      if (sh12 && sh12.getLastRow() > 1) {
        var m12 = sh12.getDataRange().getValues();
        var touched12 = false;
        for (var i = 1; i < m12.length; i++) {
          if (m12[i][1] === 'APPS_SCRIPT' && next.appsScriptUrls[m12[i][0]]) {
            m12[i][6] = next.appsScriptUrls[m12[i][0]];
            m12[i][13] = now;
            touched12 = true;
          }
        }
        if (touched12) sh12.getRange(1, 1, m12.length, m12[0].length).setValues(m12);
      }
      SpreadsheetApp.flush();
    }

    invalidateBootCache_();
    return { ok: true, runtimeConfig: next, savedAt: new Date().toISOString() };
  } finally {
    lock.releaseLock();
  }
}

function resetRuntimeConfigToDefaults_() {
  try {
    PropertiesService.getScriptProperties().deleteProperty(SSN_RUNTIME_PROP_KEY);
  } catch (e) { Logger.log('Aviso operação Database.gs L486: ' + e); }
  return saveRuntimeConfig_(getDefaultRuntimeConfig_());
}

// ---------------------------------------------------------------------------
// OPERAÇÕES CRUD GENÉRICAS NOS 12 BANCOS (Create, Read, Update, Delete)
// ---------------------------------------------------------------------------

function dbRead(dbKeyOrName, filterObj) {
  var ss = getMasterSpreadsheet_();
  var spec = getDbSpecByKeyOrName_(dbKeyOrName);
  if (!ss || !spec) throw new Error('Banco de dados não encontrado: ' + dbKeyOrName);

  var sh = ss.getSheetByName(spec.tabName);
  if (!sh || sh.getLastRow() <= 1) {
    return { ok: true, dbKey: spec.key, tabName: spec.tabName, columns: spec.columns, rows: [] };
  }

  var matrix = sh.getDataRange().getDisplayValues();
  var headers = matrix[0] || spec.columns;
  var rows = [];
  var filters = filterObj || {};

  for (var r = 1; r < matrix.length; r++) {
    var line = matrix[r];
    var hasContent = false;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var colName = String(headers[c] || spec.columns[c] || ('col_' + c));
      var val = c < line.length ? line[c] : '';
      if (String(val).trim() !== '') hasContent = true;
      obj[colName] = stripPiiField_(colName, val);
    }
    if (!hasContent) continue;

    var match = true;
    Object.keys(filters).forEach(function (fk) {
      if (filters[fk] !== undefined && filters[fk] !== '' && String(obj[fk] || '') !== String(filters[fk])) {
        match = false;
      }
    });
    if (match) rows.push(obj);
  }

  return { ok: true, dbKey: spec.key, tabName: spec.tabName, columns: headers, rows: rows };
}

function dbCreate(dbKeyOrName, recordObj, skipLock) {
  var lock = skipLock ? null : LockService.getScriptLock();
  if (lock) lock.waitLock(20000);
  try {
    var ss = getMasterSpreadsheet_();
    var spec = getDbSpecByKeyOrName_(dbKeyOrName);
    if (!ss || !spec) throw new Error('Banco inválido: ' + dbKeyOrName);

    var sh = ensureSheetForSpec_(ss, spec);
    var locale = ss.getSpreadsheetLocale() || 'pt_BR';
    var now = new Date().toISOString();
    var input = Object.assign({}, recordObj || {});

    if (!input.id) input.id = generateUniqueRecordId_(spec.key);
    if (!input.createdAt) input.createdAt = now;
    input.updatedAt = now;

    var rowArr = spec.columns.map(function (col) {
      var isFormulaCol = col.indexOf('_formula') !== -1 || col === 'execucoes_ou_formula';
      var val = input[col] !== undefined ? input[col] : '';
      if (typeof val === 'object' && val !== null) val = JSON.stringify(val);
      return sanitizeCellValue_(col, val, isFormulaCol, locale);
    });

    var targetRow = Math.max(2, sh.getLastRow() + 1);
    sh.getRange(targetRow, 1, 1, spec.columns.length).setValues([rowArr]);
    if (!skipLock) {
      SpreadsheetApp.flush();
      invalidateBootCache_();
    }

    return { ok: true, dbKey: spec.key, tabName: spec.tabName, id: input.id, row: targetRow, record: input };
  } finally {
    if (lock) lock.releaseLock();
  }
}

function dbUpdate(dbKeyOrName, recordId, patchObj) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getMasterSpreadsheet_();
    var spec = getDbSpecByKeyOrName_(dbKeyOrName);
    if (!ss || !spec) throw new Error('Banco inválido: ' + dbKeyOrName);
    var pk = String(recordId || '').trim();
    if (!pk) throw new Error('ID do registro é obrigatório para atualização.');

    var sh = ss.getSheetByName(spec.tabName);
    if (!sh || sh.getLastRow() <= 1) return { ok: false, error: 'Registro não encontrado: ' + pk };

    var locale = ss.getSpreadsheetLocale() || 'pt_BR';
    var matrix = sh.getDataRange().getValues();
    var headers = matrix[0] || spec.columns;
    var now = new Date().toISOString();

    for (var r = 1; r < matrix.length; r++) {
      if (String(matrix[r][0] || '').trim() === pk) {
        var merged = {};
        for (var c = 0; c < headers.length; c++) {
          merged[headers[c]] = matrix[r][c];
        }
        Object.keys(patchObj || {}).forEach(function (k) {
          merged[k] = patchObj[k];
        });
        merged.id = pk;
        merged.updatedAt = now;

        var outRow = headers.map(function (col) {
          var isFormulaCol = String(col).indexOf('_formula') !== -1 || col === 'execucoes_ou_formula';
          var val = merged[col] !== undefined ? merged[col] : '';
          if (typeof val === 'object' && val !== null) val = JSON.stringify(val);
          return sanitizeCellValue_(col, val, isFormulaCol, locale);
        });

        sh.getRange(r + 1, 1, 1, headers.length).setValues([outRow]);
        SpreadsheetApp.flush();
        invalidateBootCache_();
        return { ok: true, dbKey: spec.key, tabName: spec.tabName, id: pk, row: r + 1, updatedAt: now };
      }
    }

    return { ok: false, error: 'ID não localizado em ' + spec.tabName + ': ' + pk };
  } finally {
    lock.releaseLock();
  }
}

function dbDelete(dbKeyOrName, recordId, logicalOnly) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getMasterSpreadsheet_();
    var spec = getDbSpecByKeyOrName_(dbKeyOrName);
    if (!ss || !spec) throw new Error('Banco inválido: ' + dbKeyOrName);
    var pk = String(recordId || '').trim();
    if (!pk) throw new Error('ID obrigatório para exclusão.');

    var sh = ss.getSheetByName(spec.tabName);
    if (!sh || sh.getLastRow() <= 1) return { ok: false, error: 'Registro não localizado.' };

    var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === pk) {
        if (logicalOnly && spec.key === 'DB07') {
          var rowSlice07 = sh.getRange(i + 2, 13, 1, 5).getValues();
          rowSlice07[0][0] = 'SIM';
          rowSlice07[0][4] = new Date().toISOString();
          sh.getRange(i + 2, 13, 1, 5).setValues(rowSlice07);
          SpreadsheetApp.flush();
          invalidateBootCache_();
          return { ok: true, mode: 'logical_archive', id: pk };
        }
        sh.deleteRow(i + 2);
        SpreadsheetApp.flush();
        invalidateBootCache_();
        return { ok: true, mode: 'deleted', id: pk };
      }
    }
    return { ok: false, error: 'ID não encontrado para exclusão: ' + pk };
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// LEITURA & HIDRATAÇÃO UNIFICADA DOS 12 BANCOS -> ESTADO DA PLATAFORMA
// ---------------------------------------------------------------------------

function dbReadSubsetDatabases(dbKeys, forceRefresh) {
  var t0 = new Date().getTime();
  var normalized = [];
  var seen = {};
  (Array.isArray(dbKeys) ? dbKeys : []).forEach(function (k) {
    var key = String(k || '').trim().toUpperCase();
    if (!key || seen[key]) return;
    if (getDbSpecByKeyOrName_(key)) {
      seen[key] = true;
      normalized.push(key);
    }
  });
  normalized.sort();
  if (normalized.length === 0) {
    return {
      ok: true,
      fromCache: false,
      loadedDbs: [],
      readSheets: 0,
      serverMs: new Date().getTime() - t0,
      counts: {},
      state: {},
      loadedAt: new Date().toISOString()
    };
  }
  if (normalized.length >= SSN_12_DATABASES_SCHEMA.length) {
    var full = dbReadAll12Databases(Boolean(forceRefresh), false);
    full.loadedDbs = SSN_12_DATABASES_SCHEMA.map(function (s) { return s.key; });
    full.readSheets = full.fromCache ? 0 : SSN_12_DATABASES_SCHEMA.length;
    full.serverMs = new Date().getTime() - t0;
    return full;
  }

  var cacheKey = normalized.join('_');
  if (!forceRefresh) {
    var subCached = readSubsetCache_(cacheKey);
    if (subCached && subCached.state) {
      subCached.serverMs = new Date().getTime() - t0;
      subCached.readSheets = 0;
      subCached.fromCache = true;
      return subCached;
    }
    // Aproveita cache completo se já estiver quente (0 leituras de planilha)
    var fullCached = readBootCache_();
    if (fullCached && fullCached.state) {
      return {
        ok: true,
        fromCache: true,
        cacheSource: 'full_boot',
        spreadsheetId: fullCached.spreadsheetId || '',
        spreadsheetName: fullCached.spreadsheetName || '',
        spreadsheetUrl: fullCached.spreadsheetUrl || '',
        locale: fullCached.locale || 'pt_BR',
        loadedDbs: SSN_12_DATABASES_SCHEMA.map(function (s) { return s.key; }),
        readSheets: 0,
        serverMs: new Date().getTime() - t0,
        counts: fullCached.counts || {},
        runtimeConfig: fullCached.runtimeConfig,
        state: fullCached.state,
        loadedAt: fullCached.loadedAt || new Date().toISOString()
      };
    }
  }

  var ss = getMasterSpreadsheet_();
  var counts = {};
  var rawTabs = {};
  var readSheets = 0;
  for (var i = 0; i < normalized.length; i++) {
    var spec = getDbSpecByKeyOrName_(normalized[i]);
    if (!spec) continue;
    var sh = ss ? ss.getSheetByName(spec.tabName) : null;
    if (!sh || sh.getLastRow() === 0) {
      rawTabs[spec.key] = [spec.columns];
      counts[spec.key] = 0;
    } else {
      var vals = sh.getDataRange().getDisplayValues();
      rawTabs[spec.key] = vals;
      counts[spec.key] = Math.max(0, vals.length - 1);
      readSheets++;
    }
  }

  var rtCfg = getRuntimeConfig_();
  var payload = {
    ok: true,
    fromCache: false,
    cacheSource: 'subset',
    spreadsheetId: ss ? ss.getId() : '',
    spreadsheetName: ss ? ss.getName() : 'Modo Offline',
    spreadsheetUrl: ss ? ss.getUrl() : '',
    locale: ss ? ss.getSpreadsheetLocale() : 'pt_BR',
    loadedDbs: normalized,
    readSheets: readSheets,
    counts: counts,
    runtimeConfig: rtCfg,
    state: hydrateUnifiedStateFrom12Dbs_(rawTabs, rtCfg),
    loadedAt: new Date().toISOString()
  };

  writeSubsetCache_(cacheKey, payload);
  payload.serverMs = new Date().getTime() - t0;
  return payload;
}

function dbReadAll12Databases(forceRefresh, includeRawTabs) {
  var t0 = new Date().getTime();
  if (!forceRefresh && !includeRawTabs) {
    var cached = readBootCache_();
    if (cached && cached.state) {
      cached.serverMs = new Date().getTime() - t0;
      cached.readSheets = 0;
      cached.loadedDbs = SSN_12_DATABASES_SCHEMA.map(function (s) { return s.key; });
      return cached;
    }
  }

  var ss = getMasterSpreadsheet_();
  var counts = {};
  var rawTabs = {};
  var readSheets = 0;

  for (var i = 0; i < SSN_12_DATABASES_SCHEMA.length; i++) {
    var spec = SSN_12_DATABASES_SCHEMA[i];
    var sh = ss ? ss.getSheetByName(spec.tabName) : null;
    if (!sh || sh.getLastRow() === 0) {
      rawTabs[spec.key] = [spec.columns];
      counts[spec.key] = 0;
    } else {
      var vals = sh.getDataRange().getDisplayValues();
      rawTabs[spec.key] = vals;
      counts[spec.key] = Math.max(0, vals.length - 1);
      readSheets++;
    }
  }

  var rtCfg = getRuntimeConfig_();
  var payload = {
    ok: true,
    fromCache: false,
    cacheSource: 'sheets',
    spreadsheetId: ss ? ss.getId() : '',
    spreadsheetName: ss ? ss.getName() : 'Modo Offline',
    spreadsheetUrl: ss ? ss.getUrl() : '',
    locale: ss ? ss.getSpreadsheetLocale() : 'pt_BR',
    loadedDbs: SSN_12_DATABASES_SCHEMA.map(function (s) { return s.key; }),
    readSheets: readSheets,
    counts: counts,
    runtimeConfig: rtCfg,
    state: hydrateUnifiedStateFrom12Dbs_(rawTabs, rtCfg),
    loadedAt: new Date().toISOString()
  };

  writeBootCache_(payload);
  payload.serverMs = new Date().getTime() - t0;
  if (includeRawTabs) {
    payload.tabs = rawTabs;
  }
  return payload;
}

function hydrateUnifiedStateFrom12Dbs_(tabs, runtimeCfg) {
  var isTrue = function (v) { return /^(sim|true|1|yes|s)$/i.test(String(v || '').trim()); };
  var rt = runtimeCfg || getRuntimeConfig_();

  var state = {
    semestreAtivo: rt.semestreAtivo || SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO,
    qtdOptativasPlanejada: Number(rt.qtdOptativasPlanejada) || SSN_BOOTSTRAP_CONFIG.QTD_OPTATIVAS_PLANEJADA,
    adminEmails: (rt.adminEmails || []).slice(),
    semestreStatus: {},
    docentesOcultosSemestre: {},
    docenteAliasMap: {},
    docentesExcluidos: [],
    salasExcluidas: [],
    disciplinasExcluidas: [],
    docentes: [],
    disciplinasCatalogo: [],
    salas: [],
    regrasCH: [],
    membrosNaoDocentes: [],
    alocacoesGrade: [],
    projecoes: [],
    filaOptativas: [],
    criteriosOptativas: [],
    afastamentos: [],
    respostasFormulario: [],
    mapaEntregas: [],
    mapaOptativas: [],
    mapaOrientacoes: [],
    mapaPesquisas: [],
    mapaExtensoes: [],
    mapaLicencas: [],
    mapaSugestoes: [],
    auditoriaMapa: [],
    atividadesRecentes: [],
    sei: [],
    scdp: [],
    dtsPublicacoes: [],
    plenarias: {},
    plenariaPreparacoes: [],
    ementas: [],
    funcional: [],
    concursosCertames: [],
    gedocDocumentos: [],
    patrimonioBens: [],
    patrimonioCompras: [],
    checklists: [],
    manuaisVivos: [],
    automacoes: [],
    sistemasUffLinks: [],
    appsScriptsRegistry: [],
    sheetIds: Object.assign({}, rt.sheetIds || SSN_BOOTSTRAP_CONFIG.LINKED_IDS),
    alertasConferidos: [],
    accessControl: { activeRole: 'departamento', activeLabel: 'Departamento SSN (Acesso Pleno)', activeKeyId: '', keys: [] }
  };

  var db01AdminEmails = [];
  var db01AsUrlMap = {};

  // DB01
  (tabs.DB01 || []).slice(1).forEach(function (r) {
    var tipo = r[1];
    if (tipo === 'CONFIG') {
      if (r[2] === 'semestreAtivo' && r[3]) state.semestreAtivo = r[3];
      if (r[2] === 'qtdOptativasPlanejada' && r[3]) state.qtdOptativasPlanejada = Number(r[3]) || 7;
      if (r[2] === 'accessControl_activeRole' && r[3]) state.accessControl.activeRole = r[3];
      if (r[2] === 'accessControl_activeLabel' && r[3]) state.accessControl.activeLabel = r[3];
      if (r[2] === 'accessControl_activeKeyId' && r[3]) state.accessControl.activeKeyId = r[3];
    } else if (tipo === 'SHEET_ID') {
      state.sheetIds[r[2]] = r[3] || '';
    } else if (tipo === 'ADMIN_EMAIL') {
      if (r[2] && !isTrue(r[10])) db01AdminEmails.push(String(r[2]).toLowerCase().trim());
    } else if (tipo === 'APPS_SCRIPT_URL') {
      if (r[2] && r[3]) db01AsUrlMap[r[2]] = r[3];
    } else if (tipo === 'ALIAS_DOCENTE') {
      state.docenteAliasMap[r[2]] = r[3];
    } else if (tipo === 'EXCLUSAO_DOCENTE') {
      state.docentesExcluidos.push(r[2]);
    } else if (tipo === 'EXCLUSAO_SALA') {
      state.salasExcluidas.push(r[2]);
    } else if (tipo === 'EXCLUSAO_DISC') {
      state.disciplinasExcluidas.push(r[2]);
    } else if (tipo === 'SEMESTRE_STATUS') {
      state.semestreStatus[r[2]] = r[3] === 'confirmado' ? 'confirmado' : 'rascunho';
    } else if (tipo === 'DOC_OCULTO_SEM') {
      state.docentesOcultosSemestre[r[2]] = safeJsonParseGas_(r[3], []);
    } else if (tipo === 'ALERTA_CONFERIDO') {
      if (r[2] && state.alertasConferidos.indexOf(r[2]) === -1) state.alertasConferidos.push(r[2]);
    } else if (tipo === 'RBAC_KEY') {
      state.accessControl.keys.push({
        id: r[0], label: r[2], role: r[4], salt: r[5], hashHex: r[6],
        certameId: r[7], validFrom: r[8], validTo: r[9], revoked: isTrue(r[10]),
        createdAt: r[11]
      });
    }
  });
  if (db01AdminEmails.length && (!rt.adminEmails || !rt.adminEmails.length)) {
    state.adminEmails = db01AdminEmails;
  }
  if (rt.sheetIds) {
    state.sheetIds = Object.assign({}, state.sheetIds, rt.sheetIds);
  }

  // DB02
  (tabs.DB02 || []).slice(1).forEach(function (r) {
    var ent = r[1];
    var extra = safeJsonParseGas_(r[10], {});
    if (ent === 'DOCENTE') {
      state.docentes.push({
        id: r[0], nome: r[2], cargoDescricao: r[3] || '',
        vinculo: r[4] === 'substituto' ? 'substituto' : 'efetivo',
        cargoGestao: r[5] || 'nenhum', depto: extra.depto || 'Serviço Social - SSN',
        ativo: isTrue(r[7]), inativoEm: r[8] || '', motivoInativacao: r[9] || '',
        siape: extra.siape || '',
        cpf: extra.cpf || '',
        cress: extra.cress || '',
        nivel: extra.nivel || '',
        email: extra.email || '',
        apelidos: Array.isArray(extra.apelidos) ? extra.apelidos : [],
        codigosTurma: Array.isArray(extra.codigosTurma) ? extra.codigosTurma.slice(0, 2) : [],
        cargoFuncao: extra.cargoFuncao || '',
        foraDaListaCanonica: Boolean(extra.foraDaListaCanonica),
        quarentenaMotivo: extra.quarentenaMotivo || ''
      });
    } else if (ent === 'DISCIPLINA') {
      state.disciplinasCatalogo.push({
        codigo: r[2] || r[0], nome: r[3], tipo: r[4] || 'obrigatoria',
        periodoSugerido: r[5] ? Number(r[5]) : undefined, chSemanal: Number(r[6]) === 2 ? 2 : 4
      });
    } else if (ent === 'SALA') {
      state.salas.push({
        id: r[0], codigo: r[2], nome: r[3], bloco: r[5],
        capacidade: Number(r[6]) || 45, infraResumo: r[7],
        arCondicionado: extra.arCondicionado !== false,
        datashowSemHdmi: Boolean(extra.datashowSemHdmi),
        datashowSom: extra.datashowSom !== false,
        caixaSom: extra.caixaSom !== false,
        modulacaoEspacoAvancado: extra.modulacaoEspacoAvancado
      });
    } else if (ent === 'REGRA_CH') {
      state.regrasCH.push({ id: r[0], cargo: r[2], chMaxima: Number(r[6]) || 12, descricao: r[7] });
    } else if (ent === 'MEMBRO_NAO_DOCENTE') {
      state.membrosNaoDocentes.push({
        id: r[0], nome: r[2], funcaoPadrao: r[3], categoria: r[4], orgao: r[5],
        siape: extra.siape || '',
        email: extra.email || '',
        cargo: extra.cargo || r[3] || ''
      });
    }
  });

  // DB03
  (tabs.DB03 || []).slice(1).forEach(function (r) {
    if (r[1] === 'ALOCACAO') {
      var perCod = r[18] || '';
      var codDisc = String(r[5] || '').toUpperCase();
      state.alocacoesGrade.push({
        id: r[0], semestre: r[2], docenteId: r[3], docenteNome: r[4],
        disciplinaCodigo: r[5], disciplinaNome: r[6], turma: r[7], dia: r[8],
        horario: r[9], turno: r[10] === 'Noite' ? 'Noite' : 'Tarde',
        chSemanal: Number(r[11]) === 2 ? 2 : 4, salaId: r[12],
        alunosPrevistos: Number(r[13]) || 0, isOptativa: isTrue(r[17]),
        isEvento: perCod.toUpperCase() === 'EV' || codDisc === 'EV',
        periodoCodigo: perCod, enfase: r[19] || ''
      });
    } else if (r[1] === 'PROJECAO') {
      state.projecoes.push({
        id: r[0], semestre: r[2], disciplinaCodigo: r[5], disciplinaNome: r[6],
        turno: r[10] === 'Noite' ? 'Noite' : 'Tarde',
        alunosEstimados: Number(r[13]) || 0, turmasPlanejadas: Number(r[14]) || 1
      });
    }
  });

  // DB04
  (tabs.DB04 || []).slice(1).forEach(function (r) {
    if (r[1] === 'FILA_OPTATIVA') {
      state.filaOptativas.push({
        id: r[0], ordem: Number(r[2]) || 1, docenteNome: r[3], disciplinaNome: r[4],
        turnoPreferencial: r[5] === 'Noite' ? 'Noite' : 'Tarde', semestreAlvo: r[6],
        turmaCodigo: r[7], status: r[8] || 'na_fila', historicoPrioridade: r[9], observacao: r[10]
      });
    } else if (r[1] === 'CRITERIO_OPTATIVA') {
      state.criteriosOptativas.push({
        id: r[0], codigo: r[3], titulo: r[4], categoria: r[5] || 'Vigente',
        descricao: r[10], ativo: isTrue(r[11])
      });
    } else if (r[1] === 'AFASTAMENTO') {
      state.afastamentos.push({
        id: r[0], ano: Number(r[2]) || 2026, docenteNome: r[3], tipo: r[4],
        inicio: r[5], termino: r[6], instituicao: r[7], status: r[8] || 'Ativo', plenaria: r[9]
      });
    }
  });

  // DB05 (com deduplicação estrita por semestre + docente canônico)
  var docMapLoaded = {};
  (state.docentes || []).forEach(function (d) {
    var dk = normAlphaGas_(d.nome);
    if (dk) docMapLoaded[dk] = d;
  });
  var excludedDocKeysLoaded = {};
  (state.docentesExcluidos || []).forEach(function (x) {
    var exk = normAlphaGas_(x);
    if (exk) excludedDocKeysLoaded[exk] = true;
  });
  var respDedupMap = {};
  var entDedupMap = {};

  (tabs.DB05 || []).slice(1).forEach(function (r) {
    if (r[1] === 'RESPOSTA_FORM') {
      var semR = normalizeMapaSemestreGas_(r[2] || state.semestreAtivo);
      var canonR = canonicalDocNameGas_(r[4], state.docenteAliasMap, docMapLoaded);
      var docKeyR = normAlphaGas_(canonR);
      if (!semR || !docKeyR || excludedDocKeysLoaded[docKeyR]) return;
      var opt = safeJsonParseGas_(r[17], {});
      var ori = safeJsonParseGas_(r[18], {});
      var lic = safeJsonParseGas_(r[19], {});
      var pesRaw = safeJsonParseGas_(r[20], null);
      var extRaw = safeJsonParseGas_(r[21], {});
      var pesPrimary = pesRaw && pesRaw.primary !== undefined ? pesRaw.primary : pesRaw;
      var pesList = pesRaw && Array.isArray(pesRaw.items) ? pesRaw.items : (pesPrimary ? [pesPrimary] : []);
      var extPrimary = extRaw && extRaw.primary ? extRaw.primary : extRaw;
      var extList = extRaw && Array.isArray(extRaw.items) ? extRaw.items : (extPrimary && extPrimary.titulo ? [extPrimary] : []);
      var rawDiscs = safeJsonParseGas_(r[15], []);
      var discDedup = {};
      var discsNorm = [];
      (Array.isArray(rawDiscs) ? rawDiscs : []).forEach(function (dc) {
        if (!dc || !dc.codigo) return;
        var fullCod = toCodCompletoGas_(dc.codigo);
        if (!fullCod || fullCod === 'DISPENSADO') return;
        var tn = normTurnoFormGas_(dc.turno || 'Tarde');
        var dKey = fullCod + '|' + tn;
        if (discDedup[dKey]) return;
        discDedup[dKey] = true;
        discsNorm.push({
          codigo: fullCod,
          nome: String(dc.nome || fullCod).trim(),
          turno: tn,
          diaPreferido: normDiaGas_(dc.diaPreferido || 'Seg'),
          horarioPreferido: dc.horarioPreferido || (tn === 'Noite' ? '18:00–22:00' : '14:00–18:00')
        });
      });
      var matchedDocR = docMapLoaded[docKeyR];
      var candidateResp = {
        id: r[0], semestre: semR, docenteId: (matchedDocR && matchedDocR.id) || r[3], docenteNome: canonR,
        emailInstitucional: '', origem: r[6] || 'formulario-publico',
        isSubstituto: isTrue(r[7]) || Boolean(matchedDocR && matchedDocR.vinculo === 'substituto'), substitutoNome: r[8],
        cargoTipo: r[9], cargoFuncao: r[10], cargoOutro: r[11],
        licencaProxSem: r[12], dispensaMotivo: r[13],
        diasPreferenciais: (safeJsonParseGas_(r[14], []) || []).map(normDiaGas_).filter(Boolean),
        disciplinasSelecionadas: discsNorm,
        interesseOptativa: isTrue(r[16]),
        optativaNucleo: opt.nucleo || '', optativaOutro: opt.outro || '', optativaTema: opt.tema || '', optativaTurno: opt.turno || '',
        optDias: opt.optDias || [], optConfirmed: Boolean(opt.optConfirmed),
        nivel: opt.nivel || '', dispensadoChefia: Boolean(opt.dispensadoChefia), dispensadoLicenca: Boolean(opt.dispensadoLicenca),
        submissaoTardia: Boolean(opt.submissaoTardia), irregularidadeEmail: opt.irregularidadeEmail || '',
        orientacaoVagas: ori.vagas || '0', orientacaoJustificativa: ori.justificativa || '', orientacaoAtuaisGrad: ori.grad || 0, orientacaoAtuaisPos: ori.pos || 0, orientacaoTemas: ori.temas || '',
        programacaoLicenca: lic.programacao || '', licencaModalidade: lic.modalidade || '', licencaAno: lic.ano || '', licencaEspecificacao: lic.especificacao || '',
        pesquisa: pesPrimary, pesquisas: pesList,
        extensaoTitulo: extPrimary.titulo || '', extensaoTipo: extPrimary.tipo || '', extensaoCoordenacao: extPrimary.coordenacao || [], extensaoPeriodo: extPrimary.periodo || '', extensaoExternos: extPrimary.externos || [], extensaoBolsistasQtd: extPrimary.bolsistasQtd || '0', extensaoBolsistasNomes: extPrimary.bolsistasNomes || '', extensaoNaoBolsistasQtd: extPrimary.naoBolsistasQtd || '0', extensaoNaoBolsistasNomes: extPrimary.naoBolsistasNomes || '', extensoes: extList,
        sugestaoTexto: r[22], observacoes: r[23], enviadoEm: r[24] || r[25] || ''
      };
      var rKey = semR + '::' + docKeyR;
      var prevR = respDedupMap[rKey];
      if (!prevR) {
        respDedupMap[rKey] = candidateResp;
      } else {
        var prevTs = String(prevR.enviadoEm || '');
        var curTs = String(candidateResp.enviadoEm || '');
        if (curTs >= prevTs) {
          if (!candidateResp.disciplinasSelecionadas.length && prevR.disciplinasSelecionadas.length) {
            candidateResp.disciplinasSelecionadas = prevR.disciplinasSelecionadas;
          }
          respDedupMap[rKey] = candidateResp;
        }
      }
    } else if (r[1] === 'ENTREGA_VALIDACAO') {
      var semE = normalizeMapaSemestreGas_(r[2] || state.semestreAtivo);
      var canonE = canonicalDocNameGas_(r[4], state.docenteAliasMap, docMapLoaded);
      var docKeyE = normAlphaGas_(canonE);
      if (!semE || !docKeyE || excludedDocKeysLoaded[docKeyE]) return;
      var candidateEnt = {
        id: r[0], semestre: semE, docenteNome: canonE, origem: r[6] || 'Formulario',
        cargo: r[9] || 'Nenhum', cargoFuncao: r[10] || '', cargoOutro: r[11] || '',
        licencaProxSemestre: r[12] || 'Não', dataRegistro: r[24] || r[25] || ''
      };
      var eKey = semE + '::' + docKeyE;
      var prevE = entDedupMap[eKey];
      if (!prevE) {
        entDedupMap[eKey] = candidateEnt;
      } else {
        var prevMan = /manual/i.test(String(prevE.origem || ''));
        var curMan = /manual/i.test(String(candidateEnt.origem || ''));
        if ((curMan && !prevMan) || (curMan === prevMan && String(candidateEnt.dataRegistro || '') >= String(prevE.dataRegistro || ''))) {
          entDedupMap[eKey] = candidateEnt;
        }
      }
    }
  });
  state.respostasFormulario = Object.keys(respDedupMap).map(function (k) { return respDedupMap[k]; });
  state.mapaEntregas = Object.keys(entDedupMap).map(function (k) { return entDedupMap[k]; });

  // DB06
  (tabs.DB06 || []).slice(1).forEach(function (r) {
    var t = r[1];
    var d = safeJsonParseGas_(r[8], {});
    if (t === 'MAPA_OPTATIVA') state.mapaOptativas.push(Object.assign({ id: r[0], semestre: r[2], docente: r[3], disciplinaOptativa: r[4], nucleo: r[5], turno: r[6], confirmado: r[7] }, d));
    else if (t === 'MAPA_ORIENTACAO') state.mapaOrientacoes.push(Object.assign({ id: r[0], semestre: r[2], docente: r[3], temas: r[4], vagasProximoPeriodo: r[7], justificativa: r[9] }, d));
    else if (t === 'MAPA_PESQUISA') state.mapaPesquisas.push(Object.assign({ id: r[0], semestre: r[2], nucleoGrupo: r[4], modalidade: r[5], possuiBolsistas: r[7] }, d));
    else if (t === 'MAPA_EXTENSAO') state.mapaExtensoes.push(Object.assign({ id: r[0], semestre: r[2], tituloAcao: r[4], tipo: r[5], possuiBolsistas: r[7] }, d));
    else if (t === 'MAPA_LICENCA') state.mapaLicencas.push(Object.assign({ id: r[0], semestre: r[2], docente: r[3], modalidade: r[5], ano: r[6], especificacao: r[9] }, d));
    else if (t === 'MAPA_SUGESTAO') state.mapaSugestoes.push({ id: r[0], semestre: r[2], docente: r[3], sugestao: r[9] });
    else if (t === 'AUDIT_LOG') state.auditoriaMapa.push(Object.assign({ id: r[0], timestamp: r[10], usuario: r[3], aba: r[5], operacao: r[6], valorNovo: r[9] }, d));
    else if (t === 'ACTIVITY_LOG') state.atividadesRecentes.push({ id: r[0], timestamp: r[10], ator: r[3], regra: r[4], modulo: r[5], detalhe: r[9] });
  });

  // DB07
  (tabs.DB07 || []).slice(1).forEach(function (r) {
    var flags = safeJsonParseGas_(r[11], {});
    if (r[1] === 'SEI') {
      state.sei.push({
        id: Number(r[0]) || r[0], numero: r[2], assunto: r[4], interessado: r[5],
        dataEntrada: r[6], dataEncaminhamento: r[7] || flags.dataEncaminhamento || '',
        unidade: r[8], situacao: r[9] || 'Em andamento', pendencia: r[10],
        vistoSSN: Boolean(flags.vistoSSN), cienciaChefia: Boolean(flags.cienciaChefia),
        cienciaInteressado: Boolean(flags.cienciaInteressado), encaminhado: Boolean(flags.encaminhado),
        unidadeEncaminhar: flags.unidadeEncaminhar || '', unidadeOrigem: flags.unidadeOrigem || '',
        arquivado: isTrue(r[12]), observacoes: r[13], historico: safeJsonParseGas_(r[14], [])
      });
    } else if (r[1] === 'SCDP') {
      state.scdp.push({
        id: r[0], pcdp: r[2], tipo: r[3] || 'afastamento', docenteNome: r[4],
        local: r[5], inicio: r[6], termino: r[7], instituicao: r[8],
        status: r[9] || 'Pendente', pendencia: r[10],
        enviarDoc: Boolean(flags.enviarDoc), docForaPadrao: Boolean(flags.docForaPadrao),
        docForaPadraoMotivo: flags.docForaPadraoMotivo || '', numeroSei: flags.numeroSei || '',
        prazo: flags.prazo || '', prazoProrrogacao: flags.prazoProrrogacao || '',
        usufruida: isTrue(r[12]), observacoes: r[13]
      });
    }
  });

  // DB08
  var docMapDb08 = {};
  (state.docentes || []).forEach(function (d) {
    var k = normAlphaGas_(d.nome);
    if (k && !docMapDb08[k]) docMapDb08[k] = d;
  });
  (tabs.DB08 || []).slice(1).forEach(function (r) {
    if (!r[0]) return;
    var rawMembros = String(r[4] || '').trim();
    var rawDts = String(r[1] || '').trim();
    var metaDts = parseEpigrafeDtsMetaGas_(rawDts);
    state.dtsPublicacoes.push({
      id: r[0],
      dts: rawDts,
      assunto: r[2],
      interessado: r[3],
      membros: rawMembros,
      controle: normDtsControleGas_(r[5]),
      tipo: r[6] || (rawMembros ? 'comissao' : 'docente'),
      numero: String(r[7] || metaDts.numero || '').trim(),
      data: normIsoDateGas_(r[8] || metaDts.data || ''),
      ordemRegistro: Number(r[9]) || (state.dtsPublicacoes.length + 1)
    });
  });

  // DB09
  (tabs.DB09 || []).slice(1).forEach(function (r) {
    var t = r[1];
    if (t === 'PLENARIA_ANO') {
      state.plenarias[r[2]] = {
        ano: r[2],
        datas: safeJsonParseGas_(r[11], []),
        docentes: safeJsonParseGas_(r[10], [])
      };
    } else if (t === 'PLENARIA_PREP') {
      var prepLinks = safeJsonParseGas_(r[8], {});
      state.plenariaPreparacoes.push({
        id: r[0], ano: r[2], tipo: r[4] || 'Ordinária', numero: r[5], dataIso: r[6],
        chamadaTipo: r[7] || '1a_chamada', pautaTexto: r[11],
        driveFolderUrl: (prepLinks && prepLinks.driveFolderUrl) || '',
        pautaDocUrl: (prepLinks && prepLinks.pautaDocUrl) || '',
        documentosAnexos: safeJsonParseGas_(r[10], [])
      });
    } else if (t === 'EMENTA') {
      var emDoc = canonicalDocNameGas_(r[3] || '', state.docenteAliasMap, docMapDb08);
      var emSem = normalizeMapaSemestreGas_(r[2] || state.semestreAtivo);
      var emNorm = normalizeEmentaRecordGas_(r[5], r[6], r[4], state.disciplinasCatalogo, state.alocacoesGrade);
      var emCod = emNorm.coddisc;
      var emTurma = emNorm.turma;
      var emNomeRes = emNorm.nomedisc;
      var emEnv = /^sim$/i.test(String(r[7] || '').trim()) ? 'Sim' : 'Não';
      var emMod = emEnv === 'Sim' && /^sim$/i.test(String(r[8] || '').trim()) ? 'Sim' : 'Não';
      var emKey = emSem + '|' + emTurma.toUpperCase() + '|' + normAlphaGas_(emDoc) + '|' + emCod;
      var exEmIdx = state.ementas.findIndex(function (x) {
        return (x.semestre + '|' + String(x.turma || '').toUpperCase() + '|' + normAlphaGas_(x.docente) + '|' + toCodCompletoGas_(x.coddisc)) === emKey;
      });
      if (exEmIdx !== -1) {
        if (emEnv === 'Sim') {
          state.ementas[exEmIdx].enviou = 'Sim';
          if (emMod === 'Sim') state.ementas[exEmIdx].modelo = 'Sim';
        }
        if (emNomeRes && !isDiscCodeGas_(emNomeRes) && !isTurmaCodeGas_(emNomeRes)) {
          state.ementas[exEmIdx].nomedisc = emNomeRes;
        }
      } else {
        state.ementas.push({
          id: r[0], semestre: emSem, docente: emDoc, turma: emTurma, coddisc: emCod,
          nomedisc: emNomeRes, enviou: emEnv, modelo: emMod
        });
      }
    } else if (t === 'FUNCIONAL') {
      var fnNome = canonicalDocNameGas_(r[3] || '', state.docenteAliasMap, docMapDb08);
      state.funcional.push({
        id: r[0],
        nome: fnNome,
        nivelAtual: String(r[5] || '').trim(),
        proximoNivel: String(r[6] || '').trim(),
        ultimaProgr: normalizarMesAnoGas_(r[7] || ''),
        proximaProgr: normalizarMesAnoGas_(r[8] || ''),
        vencimento: normFuncionalVencimentoGas_(r[9] || '', r[5] || '')
      });
    }
  });

  // DB10
  var certMap = {};
  (tabs.DB10 || []).slice(1).forEach(function (r) {
    var tipo = r[2];
    var cid = r[1] || r[0];
    var det = safeJsonParseGas_(r[13], {});
    if (tipo === 'CERTAME') {
      certMap[cid] = Object.assign({
        id: cid, edital: r[3], processoSei: r[4], modalidade: r[5] || 'substituto',
        vagas: Number(r[7]) || 1, pesoPe: Number(r[8]) || 4, pesoDi: Number(r[9]) || 3, pesoTi: Number(r[10]) || 3,
        parametersConfirmed: isTrue(r[12]), fases: [], candidatos: [], barema: [], ocorrencias: [],
        documentosChecklist: {}, driveFolderUrl: '', dossieDocUrl: '',
        atualizadoEm: r[15]
      }, det);
    }
  });
  (tabs.DB10 || []).slice(1).forEach(function (r) {
    var tipo = r[2];
    var cert = certMap[r[1]];
    if (!cert) return;
    var det = safeJsonParseGas_(r[13], {});
    if (tipo === 'FASE_ITEM') {
      var fid = r[5];
      var fObj = cert.fases.find(function (x) { return x.id === fid; });
      if (!fObj) {
        fObj = Object.assign({ id: fid, ordem: Number(r[7]) || 1, titulo: det.faseTitulo || fid, subtitulo: det.faseSubtitulo || '', descricao: '', waived: Boolean(det.waived), explainer: det.explainer || {}, itens: [] });
        cert.fases.push(fObj);
      }
      fObj.itens.push({ id: r[4], titulo: r[3], papel: r[6] || 'Secretaria', concluido: isTrue(r[12]), detalhe: det.detalhe || '', prazo: det.prazo || '', obs: det.obs || '' });
    } else if (tipo === 'CANDIDATO_BAREMA') {
      cert.candidatos.push({
        id: r[0], nome: r[3], inscricao: r[4], situacao: r[12] || 'Presente',
        nPe: det.nPe !== undefined ? Number(det.nPe) : undefined,
        nDi: det.nDi !== undefined ? Number(det.nDi) : undefined,
        nTi: det.nTi !== undefined ? Number(det.nTi) : undefined,
        recursoPe: Boolean(det.recursoPe), obs: det.obs || ''
      });
      cert.barema.push({
        candidatoId: r[0], g1: Number(r[7]) || 0, g2: Number(r[8]) || 0, g3: Number(r[9]) || 0, g4: Number(r[10]) || 0
      });
    } else if (tipo === 'OCORRENCIA') {
      cert.ocorrencias.push({ id: r[0], fase: r[5], dataHora: r[4], responsavel: r[6], descricao: r[3] });
    }
  });
  Object.keys(certMap).forEach(function (k) {
    certMap[k].fases.sort(function (a, b) { return a.ordem - b.ordem; });
    state.concursosCertames.push(certMap[k]);
  });

  // DB11
  (tabs.DB11 || []).slice(1).forEach(function (r) {
    var t = r[1];
    var p = safeJsonParseGas_(r[10], {});
    if (t === 'PATRIMONIO_BEM') {
      var loc = /chefia/i.test(r[5]) ? 'Sala da Chefia SSN' : 'Sala 516';
      state.patrimonioBens.push({ id: r[0], tombamento: r[2], descricao: r[3], local: loc, estadoConservacao: r[6] || 'Normal', observacao: p.observacao || '' });
    } else if (t === 'PATRIMONIO_COMPRA') {
      state.patrimonioCompras.push({ id: r[0], ano: r[2], item: r[3], unidade: r[4], statusEntrega: r[6] || 'Pendente', qtdSolicitada: Number(r[7]) || 0, qtdRecebida: Number(r[8]) || 0, observacao: p.observacao || '' });
    } else if (t === 'GEDOC_DOC') {
      state.gedocDocumentos.push(Object.assign({ id: r[0], especie: r[2], numero: r[3], data: r[4], assunto: r[5], orientacao: r[9] || 'portrait', atualizadoEm: r[12] }, p));
    }
  });

  // DB12
  (tabs.DB12 || []).slice(1).forEach(function (r) {
    var t = r[1];
    var p = safeJsonParseGas_(r[11], {});
    if (t === 'CHECKLIST') {
      state.checklists.push({ id: r[0], manualId: r[2], titulo: r[3], moduloDestino: r[4], setor: r[5], responsavel: r[6], prazo: r[7], prioridade: r[8] || 'media', concluido: isTrue(r[9]), descricao: p.descricao || '' });
    } else if (t === 'AUTOMACAO') {
      state.automacoes.push({ id: r[0], nome: r[3], moduloDestino: r[4], gatilho: r[5], moduloOrigem: r[7], ativa: isTrue(r[9]), execucoes: Number(r[10]) || 0, acaoAutomatica: p.acaoAutomatica || '' });
    } else if (t === 'APPS_SCRIPT') {
      var resolvedUrl = (rt.appsScriptUrls && rt.appsScriptUrls[r[0]]) || db01AsUrlMap[r[0]] || r[6];
      state.appsScriptsRegistry.push({ id: r[0], nome: r[3], modulo: r[4], freq: r[5], execUrl: resolvedUrl, sheetIdKey: r[7], versao: r[8] });
    } else if (t === 'SISTEMA_UFF') {
      state.sistemasUffLinks.push({ id: r[0], cat: r[2], titulo: r[3], freq: r[5], link: r[6], status: r[9] || 'on', desc: p.desc || '' });
    } else if (t === 'MANUAL_VIVO') {
      state.manuaisVivos.push(Object.assign({ id: r[0], codigo: r[2], titulo: r[3], moduloDestino: r[4], resumo: p.resumo || '', passos: p.passos || [] }, p));
    }
  });

  // Normalização global + deduplicação automática de nomes completos e ementas
  deduplicateDocentesAndNormalizeStateGas_(state);
  (state.ementas || []).forEach(function (em) {
    if (!em) return;
    var repaired = normalizeEmentaRecordGas_(em.coddisc, em.nomedisc, em.turma, state.disciplinasCatalogo, state.alocacoesGrade);
    em.coddisc = repaired.coddisc;
    em.turma = repaired.turma;
    em.nomedisc = repaired.nomedisc;
  });

  return state;
}

// ---------------------------------------------------------------------------
// GRAVAÇÃO DELTA & COMPLETA EM LOTE NOS 12 BANCOS (getValues/setValues + LockService)
// ---------------------------------------------------------------------------

var SSN_DB_HASH_PROP_KEY = 'SSN_DB_HASH_MAP_V1';
var SSN_DB_HASH_CACHE_PREFIX = 'SSN_DBH_V1_';

function computeRowsHashGas_(dbKey, matrixRows) {
  var hash = 2166136261;
  var totalLen = 0;
  var startIdx = 1; // Ignora cabeçalho fixo
  var sKey = String(dbKey || '');
  for (var k = 0; k < sKey.length; k++) {
    hash ^= sKey.charCodeAt(k);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  for (var r = startIdx; r < matrixRows.length; r++) {
    var row = matrixRows[r];
    // Exclui as duas últimas colunas voláteis de timestamp (created_at / updated_at)
    var endCol = Math.max(0, row.length - 2);
    for (var c = 0; c < endCol; c++) {
      var cell = String(row[c] === null || row[c] === undefined ? '' : row[c]);
      totalLen += cell.length;
      for (var i = 0; i < cell.length; i++) {
        hash ^= cell.charCodeAt(i);
        hash = Math.imul(hash, 16777619) >>> 0;
      }
      hash ^= 31;
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    hash ^= 10;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return ('00000000' + (hash >>> 0).toString(16)).slice(-8) + '_' + (matrixRows.length - 1) + '_' + totalLen;
}

function readDomainHashMap_() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(SSN_DB_HASH_PROP_KEY);
    var parsed = safeJsonParseGas_(raw, {});
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}

function writeDomainHashMap_(hashMap) {
  try {
    var safe = hashMap && typeof hashMap === 'object' ? hashMap : {};
    PropertiesService.getScriptProperties().setProperty(SSN_DB_HASH_PROP_KEY, JSON.stringify(safe));
    var cache = CacheService.getScriptCache();
    var entries = {};
    Object.keys(safe).forEach(function (k) {
      entries[SSN_DB_HASH_CACHE_PREFIX + k] = String(safe[k]);
    });
    if (Object.keys(entries).length > 0) {
      cache.putAll(entries, SSN_BOOT_CACHE_TTL_SEC);
    }
  } catch (e) {
    Logger.log('Aviso salvar SSN_DB_HASH_MAP_V1: ' + e);
  }
}

function writeSingleDomainTab_(ss, s, dbKey, locale, now, opts) {
  var spec = getDbSpecByKeyOrName_(dbKey);
  if (!spec) return { count: 0, written: false, hash: '' };
  var sh = ensureSheetForSpec_(ss, spec);
  var rows = [];

  if (dbKey === 'DB01') {
    rows = [
      ['CFG-SEMESTRE', 'CONFIG', 'semestreAtivo', s.semestreAtivo || '2026.2', 'string', '', '', '', '', '', 'NAO', now, now],
      ['CFG-QTD-OPT', 'CONFIG', 'qtdOptativasPlanejada', String(s.qtdOptativasPlanejada || 7), 'number', '', '', '', '', '', 'NAO', now, now],
      ['CFG-ROLE', 'CONFIG', 'accessControl_activeRole', (s.accessControl && s.accessControl.activeRole) || 'departamento', 'string', '', '', '', '', '', 'NAO', now, now],
      ['CFG-ROLE-LBL', 'CONFIG', 'accessControl_activeLabel', (s.accessControl && s.accessControl.activeLabel) || 'Departamento SSN', 'string', '', '', '', '', '', 'NAO', now, now],
      ['CFG-ROLE-KEY', 'CONFIG', 'accessControl_activeKeyId', (s.accessControl && s.accessControl.activeKeyId) || '', 'string', '', '', '', '', '', 'NAO', now, now]
    ];
    Object.keys(s.sheetIds || {}).forEach(function (k) {
      rows.push(['SID-' + k, 'SHEET_ID', k, String(s.sheetIds[k] || ''), 'string', '', '', '', '', '', 'NAO', now, now]);
    });
    var adminsList = Array.isArray(s.adminEmails) && s.adminEmails.length ? s.adminEmails : (getRuntimeConfig_().adminEmails || []);
    adminsList.forEach(function (adm, idx) {
      rows.push(['ADM-' + (idx + 1), 'ADMIN_EMAIL', String(adm).toLowerCase().trim(), 'departamento', 'master', '', '', '', '', '', 'NAO', now, now]);
    });
    (s.appsScriptsRegistry || []).forEach(function (as) {
      if (as && as.id && as.execUrl) {
        rows.push(['ASU-' + as.id, 'APPS_SCRIPT_URL', as.id, as.execUrl, 'url', '', '', '', '', '', 'NAO', now, now]);
      }
    });
    Object.keys(s.docenteAliasMap || {}).forEach(function (k, idx) {
      rows.push(['AL-' + (idx + 1), 'ALIAS_DOCENTE', k, s.docenteAliasMap[k], 'canonical', '', '', '', '', '', 'NAO', now, now]);
    });
    (s.docentesExcluidos || []).forEach(function (n, idx) {
      rows.push(['EXD-' + (idx + 1), 'EXCLUSAO_DOCENTE', n, 'EXCLUIDO', '', '', '', '', '', '', 'NAO', now, now]);
    });
    (s.salasExcluidas || []).forEach(function (n, idx) {
      rows.push(['EXS-' + (idx + 1), 'EXCLUSAO_SALA', n, 'EXCLUIDO', '', '', '', '', '', '', 'NAO', now, now]);
    });
    (s.disciplinasExcluidas || []).forEach(function (n, idx) {
      rows.push(['EXDC-' + (idx + 1), 'EXCLUSAO_DISC', n, 'EXCLUIDO', '', '', '', '', '', '', 'NAO', now, now]);
    });
    Object.keys(s.semestreStatus || {}).forEach(function (sem, idx) {
      rows.push(['SS-' + (idx + 1), 'SEMESTRE_STATUS', sem, s.semestreStatus[sem] || 'rascunho', 'status', '', '', '', '', '', 'NAO', now, now]);
    });
    Object.keys(s.docentesOcultosSemestre || {}).forEach(function (sem, idx) {
      rows.push(['DO-' + (idx + 1), 'DOC_OCULTO_SEM', sem, JSON.stringify(s.docentesOcultosSemestre[sem] || []), 'json', '', '', '', '', '', 'NAO', now, now]);
    });
    (s.alertasConferidos || []).forEach(function (alId, idx) {
      rows.push(['ALC-' + (idx + 1), 'ALERTA_CONFERIDO', alId, 'CONFERIDO', '', '', '', '', '', '', 'NAO', now, now]);
    });
    ((s.accessControl && s.accessControl.keys) || []).forEach(function (k) {
      rows.push([k.id, 'RBAC_KEY', k.label, k.role, k.role, k.salt, k.hashHex, k.certameId || '', k.validFrom || '', k.validTo || '', k.revoked ? 'SIM' : 'NAO', k.createdAt || now, now]);
    });
  } else if (dbKey === 'DB02') {
    (s.docentes || []).forEach(function (d) {
      var docExtra = {
        depto: d.depto || 'Serviço Social - SSN',
        siape: d.siape || '',
        cpf: d.cpf || '',
        cress: d.cress || '',
        nivel: d.nivel || '',
        email: d.email || '',
        apelidos: Array.isArray(d.apelidos) ? d.apelidos : [],
        codigosTurma: Array.isArray(d.codigosTurma) ? d.codigosTurma.slice(0, 2) : [],
        cargoFuncao: d.cargoFuncao || '',
        foraDaListaCanonica: Boolean(d.foraDaListaCanonica),
        quarentenaMotivo: d.quarentenaMotivo || ''
      };
      rows.push([d.id, 'DOCENTE', d.nome, d.cargoDescricao || '', d.vinculo || 'efetivo', d.cargoGestao || 'nenhum', d.chMaximaCustom || '', d.ativo === false ? 'NAO' : 'SIM', d.inativoEm || '', d.motivoInativacao || '', JSON.stringify(docExtra), now, now]);
    });
    (s.disciplinasCatalogo || []).forEach(function (dc) {
      rows.push([dc.codigo, 'DISCIPLINA', dc.codigo, dc.nome, dc.tipo || 'obrigatoria', dc.periodoSugerido || '', dc.chSemanal || 4, 'SIM', '', '', '{}', now, now]);
    });
    (s.salas || []).forEach(function (sl) {
      rows.push([sl.id, 'SALA', sl.codigo, sl.nome, 'fisica', sl.bloco || '', sl.capacidade || 45, sl.infraResumo || '', '', '', JSON.stringify({ arCondicionado: sl.arCondicionado !== false, datashowSemHdmi: Boolean(sl.datashowSemHdmi), datashowSom: sl.datashowSom !== false, caixaSom: sl.caixaSom !== false, modulacaoEspacoAvancado: sl.modulacaoEspacoAvancado }), now, now]);
    });
    (s.regrasCH || []).forEach(function (rg) {
      rows.push([rg.id, 'REGRA_CH', rg.cargo, rg.cargo, 'regra', rg.cargo, rg.chMaxima, rg.descricao, '', '', '{}', now, now]);
    });
    (s.membrosNaoDocentes || []).forEach(function (mb) {
      var mbExtra = { siape: mb.siape || '', email: mb.email || '', cargo: mb.cargo || mb.funcaoPadrao || '' };
      rows.push([mb.id, 'MEMBRO_NAO_DOCENTE', mb.nome, mb.funcaoPadrao || '', mb.categoria || 'Servidor', mb.orgao || '', '', 'SIM', '', '', JSON.stringify(mbExtra), now, now]);
    });
  } else if (dbKey === 'DB03') {
    (s.alocacoesGrade || []).forEach(function (a) {
      rows.push([a.id, 'ALOCACAO', a.semestre, a.docenteId, a.docenteNome, a.disciplinaCodigo, a.disciplinaNome, a.turma, a.dia, a.horario, a.turno === 'Noite' ? 'Noite' : 'Tarde', a.chSemanal || 4, a.salaId, a.alunosPrevistos || 0, 1, '', '', a.isOptativa ? 'SIM' : 'NAO', a.periodoCodigo || '', a.enfase || '', now, now]);
    });
    (s.projecoes || []).forEach(function (p) {
      var rowNum = rows.length + 2;
      rows.push([p.id, 'PROJECAO', p.semestre, '', '', p.disciplinaCodigo, p.disciplinaNome, '', '', '', p.turno === 'Noite' ? 'Noite' : 'Tarde', 4, '', p.alunosEstimados || 0, p.turmasPlanejadas || 1, '=ROUND(N' + rowNum + '/MAX(1,O' + rowNum + '),0)', '=IF(P' + rowNum + '>65,"CRITICO >65/TURMA",IF(P' + rowNum + '>=60,"ATENCAO >=60","OK"))', 'NAO', '', '', now, now]);
    });
  } else if (dbKey === 'DB04') {
    (s.filaOptativas || []).forEach(function (f) {
      rows.push([f.id, 'FILA_OPTATIVA', f.ordem, f.docenteNome, f.disciplinaNome, f.turnoPreferencial || 'Tarde', f.semestreAlvo, f.turmaCodigo || '', f.status || 'na_fila', f.historicoPrioridade || '', f.observacao || '', 'SIM', now, now]);
    });
    (s.criteriosOptativas || []).forEach(function (c) {
      rows.push([c.id, 'CRITERIO_OPTATIVA', 1, c.codigo, c.titulo, c.categoria, '', '', 'Ativo', '', c.descricao, c.ativo ? 'SIM' : 'NAO', now, now]);
    });
    (s.afastamentos || []).forEach(function (af) {
      rows.push([af.id, 'AFASTAMENTO', af.ano, af.docenteNome, af.tipo, af.inicio, af.termino, af.instituicao, af.status, af.plenaria || '', '', 'SIM', now, now]);
    });
  } else if (dbKey === 'DB05') {
    var isSecond = /\.2$/.test(String(s.semestreAtivo || ''));
    (s.respostasFormulario || []).forEach(function (rp) {
      rows.push([
        rp.id, 'RESPOSTA_FORM', rp.semestre, rp.docenteId || '', rp.docenteNome,
        rp.emailInstitucional || '', rp.origem || 'formulario-publico', rp.isSubstituto ? 'SIM' : 'NAO',
        rp.substitutoNome || '', rp.cargoTipo || '', rp.cargoFuncao || '', rp.cargoOutro || '',
        rp.licencaProxSem || '', rp.dispensaMotivo || '', JSON.stringify(rp.diasPreferenciais || []),
        JSON.stringify(rp.disciplinasSelecionadas || []), rp.interesseOptativa ? 'SIM' : 'NAO',
        JSON.stringify({ nucleo: rp.optativaNucleo, outro: rp.optativaOutro, tema: rp.optativaTema, turno: rp.optativaTurno, optDias: rp.optDias || [], optConfirmed: Boolean(rp.optConfirmed), nivel: rp.nivel || '', dispensadoChefia: Boolean(rp.dispensadoChefia), dispensadoLicenca: Boolean(rp.dispensadoLicenca), submissaoTardia: Boolean(rp.submissaoTardia), irregularidadeEmail: rp.irregularidadeEmail || '' }),
        JSON.stringify({ vagas: rp.orientacaoVagas, justificativa: rp.orientacaoJustificativa, grad: rp.orientacaoAtuaisGrad, pos: rp.orientacaoAtuaisPos, temas: rp.orientacaoTemas }),
        isSecond ? '{}' : JSON.stringify({ programacao: rp.programacaoLicenca, modalidade: rp.licencaModalidade, ano: rp.licencaAno, especificacao: rp.licencaEspecificacao }),
        JSON.stringify({ primary: rp.pesquisa || null, items: rp.pesquisas || (rp.pesquisa ? [rp.pesquisa] : []) }),
        JSON.stringify({ primary: { titulo: rp.extensaoTitulo, tipo: rp.extensaoTipo, coordenacao: rp.extensaoCoordenacao, periodo: rp.extensaoPeriodo, externos: rp.extensaoExternos, bolsistasQtd: rp.extensaoBolsistasQtd, bolsistasNomes: rp.extensaoBolsistasNomes, naoBolsistasQtd: rp.extensaoNaoBolsistasQtd || '0', naoBolsistasNomes: rp.extensaoNaoBolsistasNomes || '' }, items: rp.extensoes || [] }),
        rp.sugestaoTexto || '', rp.observacoes || '', rp.enviadoEm || now, now, now
      ]);
    });
    (s.mapaEntregas || []).forEach(function (me) {
      rows.push([me.id, 'ENTREGA_VALIDACAO', me.semestre, '', me.docenteNome, '', me.origem, 'NAO', '', me.cargo, me.cargoFuncao || '', me.cargoOutro || '', me.licencaProxSemestre || 'Não', '', '[]', '[]', 'NAO', '{}', '{}', '{}', '{}', '{}', '', '', me.dataRegistro || now, now, now]);
    });
  } else if (dbKey === 'DB06') {
    (s.mapaOptativas || []).forEach(function (x) { rows.push([x.id, 'MAPA_OPTATIVA', x.semestre, x.docente, x.disciplinaOptativa, x.nucleo, x.turno, x.confirmado, JSON.stringify(x), '', now, now]); });
    (s.mapaOrientacoes || []).forEach(function (x) { rows.push([x.id, 'MAPA_ORIENTACAO', x.semestre, x.docente, x.temas, 'Orientação', '', x.vagasProximoPeriodo, JSON.stringify(x), x.justificativa || '', now, now]); });
    (s.mapaPesquisas || []).forEach(function (x) { rows.push([x.id, 'MAPA_PESQUISA', x.semestre, (x.pesquisadores || []).join('; '), x.nucleoGrupo, x.modalidade || 'Grupo / Núcleo', '', x.possuiBolsistas, JSON.stringify(x), x.linhasPesquisa || '', now, now]); });
    (s.mapaExtensoes || []).forEach(function (x) { rows.push([x.id, 'MAPA_EXTENSAO', x.semestre, (x.coordenacao || []).join('; '), x.tituloAcao, x.tipo, '', x.possuiBolsistas, JSON.stringify(x), x.periodoAcao || '', now, now]); });
    (s.mapaLicencas || []).forEach(function (x) { rows.push([x.id, 'MAPA_LICENCA', x.semestre, x.docente, x.especificacao, x.modalidade, x.ano, '', JSON.stringify(x), x.especificacao, now, now]); });
    (s.mapaSugestoes || []).forEach(function (x) { rows.push([x.id, 'MAPA_SUGESTAO', x.semestre, x.docente, 'Sugestão', '', '', '', '{}', x.sugestao, now, now]); });
    (s.auditoriaMapa || []).slice(-120).forEach(function (x) { rows.push([x.id, 'AUDIT_LOG', s.semestreAtivo || '', x.usuario, x.campo || '', x.aba, x.operacao, '', JSON.stringify(x), x.valorNovo || '', x.timestamp || now, now]); });
    (s.atividadesRecentes || []).slice(-120).forEach(function (x) { rows.push([x.id, 'ACTIVITY_LOG', s.semestreAtivo || '', x.ator, x.regra, x.modulo, 'LOG', '', '{}', x.detalhe, x.timestamp || now, now]); });
  } else if (dbKey === 'DB07') {
    (s.sei || []).forEach(function (p) {
      rows.push([String(p.id), 'SEI', p.numero, p.numero, p.assunto, p.interessado, p.dataEntrada, p.dataEncaminhamento || '', p.unidade || 'SSN', p.situacao || 'Em andamento', p.pendencia || '', JSON.stringify({ vistoSSN: p.vistoSSN, cienciaChefia: p.cienciaChefia, cienciaInteressado: p.cienciaInteressado, encaminhado: p.encaminhado, unidadeEncaminhar: p.unidadeEncaminhar, unidadeOrigem: p.unidadeOrigem, dataEncaminhamento: p.dataEncaminhamento || '' }), p.arquivado ? 'SIM' : 'NAO', p.observacoes || '', JSON.stringify(p.historico || []), now, now]);
    });
    (s.scdp || []).forEach(function (sc) {
      rows.push([sc.id, 'SCDP', sc.pcdp, sc.tipo, sc.docenteNome, sc.local, sc.inicio, sc.termino, sc.instituicao, sc.status, sc.pendencia || '', JSON.stringify({ enviarDoc: sc.enviarDoc, docForaPadrao: sc.docForaPadrao, docForaPadraoMotivo: sc.docForaPadraoMotivo || '', numeroSei: sc.numeroSei || '', prazo: sc.prazo, prazoProrrogacao: sc.prazoProrrogacao }), sc.usufruida ? 'SIM' : 'NAO', sc.observacoes || '', '[]', now, now]);
    });
  } else if (dbKey === 'DB08') {
    rows = (s.dtsPublicacoes || []).map(function (d) {
      return [d.id, d.dts, d.assunto, d.interessado || 'SSN', d.membros || '', d.controle || 'EM CONSTRUÇÃO', d.tipo || 'comissao', d.numero || '', d.data || '', d.ordemRegistro || 0, now, now];
    });
  } else if (dbKey === 'DB09') {
    Object.keys(s.plenarias || {}).forEach(function (ano) {
      var pl = s.plenarias[ano];
      rows.push(['PL-' + ano, 'PLENARIA_ANO', ano, 'Plenárias SSN ' + ano, '', '', '', '', '', 'Ativo', JSON.stringify(pl.docentes || []), JSON.stringify(pl.datas || []), now, now]);
    });
    (s.plenariaPreparacoes || []).forEach(function (pr) {
      var linksJson = JSON.stringify({ driveFolderUrl: pr.driveFolderUrl || '', pautaDocUrl: pr.pautaDocUrl || '' });
      rows.push([pr.id, 'PLENARIA_PREP', pr.ano, pr.tipo + ' ' + pr.numero, pr.tipo, pr.numero, pr.dataIso, pr.chamadaTipo, linksJson, 'Preparada', JSON.stringify(pr.documentosAnexos || []), pr.pautaTexto || '', now, now]);
    });
    (s.ementas || []).forEach(function (em) {
      rows.push([em.id, 'EMENTA', em.semestre, em.docente, em.turma, em.coddisc, em.nomedisc, em.enviou, em.modelo, em.enviou === 'Sim' && em.modelo === 'Sim' ? 'Conforme' : 'Pendente', '{}', '', now, now]);
    });
    (s.funcional || []).forEach(function (fn) {
      rows.push([fn.id, 'FUNCIONAL', s.semestreAtivo || '2026', fn.nome, '', fn.nivelAtual, fn.proximoNivel, fn.ultimaProgr, fn.proximaProgr, fn.vencimento, '{}', '', now, now]);
    });
  } else if (dbKey === 'DB10') {
    (s.concursosCertames || []).forEach(function (c) {
      rows.push([c.id, c.id, 'CERTAME', c.edital, c.processoSei, c.modalidade, (c.pesoPe || 4) + '/' + (c.pesoDi || 3) + '/' + (c.pesoTi || 3), c.vagas || 1, c.pesoPe || 4, c.pesoDi || 3, c.pesoTi || 3, '', c.parametersConfirmed ? 'SIM' : 'NAO', JSON.stringify({
        area: c.area, unidade: c.unidade, dataInicio: c.dataInicio || '', dataFim: c.dataFim || '',
        datasPeriodo: c.datasPeriodo || '', localGeral: c.localGeral || '', salaEscrita: c.salaEscrita,
        salaDidatica: c.salaDidatica, salaBanca: c.salaBanca, emailSsn: c.emailSsn || 'ssn.ess@id.uff.br',
        emailCpd: c.emailCpd || 'professorsubstituto.dgld.cpd@id.uff.br', noOccurrences: Boolean(c.noOccurrences),
        bancaMembros: c.bancaMembros || [], pesoTiG1: c.pesoTiG1 || 4, pesoTiG2: c.pesoTiG2 || 3,
        pesoTiG3: c.pesoTiG3 || 2, pesoTiG4: c.pesoTiG4 || 1,
        documentosChecklist: c.documentosChecklist || {},
        driveFolderUrl: c.driveFolderUrl || '',
        dossieDocUrl: c.dossieDocUrl || ''
      }), now, now]);
      (c.fases || []).forEach(function (f) {
        (f.itens || []).forEach(function (it) {
          rows.push([c.id + '::' + f.id + '::' + it.id, c.id, 'FASE_ITEM', it.titulo, it.id, f.id, it.papel, f.ordem, '', '', '', '', it.concluido ? 'SIM' : 'NAO', JSON.stringify({ faseTitulo: f.titulo, faseSubtitulo: f.subtitulo, waived: Boolean(f.waived), explainer: f.explainer || {}, detalhe: it.detalhe, prazo: it.prazo, obs: it.obs }), now, now]);
        });
      });
      (c.candidatos || []).forEach(function (cd) {
        var bm = (c.barema || []).find(function (b) { return b.candidatoId === cd.id; }) || { g1: 0, g2: 0, g3: 0, g4: 0 };
        var wSum = (Number(c.pesoPe) || 4) + (Number(c.pesoDi) || 3) + (Number(c.pesoTi) || 3);
        rows.push([cd.id, c.id, 'CANDIDATO_BAREMA', cd.nome, cd.inscricao, cd.situacao || 'Presente', '', bm.g1 || 0, bm.g2 || 0, bm.g3 || 0, bm.g4 || 0, '=ROUND((' + (cd.nPe || 0) + '*' + (c.pesoPe || 4) + '+' + (cd.nDi || 0) + '*' + (c.pesoDi || 3) + '+' + (cd.nTi || 0) + '*' + (c.pesoTi || 3) + ')/' + Math.max(1, wSum) + ',2)', cd.situacao || 'Presente', JSON.stringify({ nPe: cd.nPe, nDi: cd.nDi, nTi: cd.nTi, g1: bm.g1, g2: bm.g2, g3: bm.g3, g4: bm.g4, recursoPe: cd.recursoPe, obs: cd.obs }), now, now]);
      });
      (c.ocorrencias || []).forEach(function (oc) {
        rows.push([oc.id, c.id, 'OCORRENCIA', oc.descricao, oc.dataHora, oc.fase, oc.responsavel, '', '', '', '', '', 'REGISTRADA', '{}', now, now]);
      });
    });
  } else if (dbKey === 'DB11') {
    (s.patrimonioBens || []).forEach(function (b) {
      var loc = /chefia/i.test(String(b.local || '')) ? 'Sala da Chefia SSN' : 'Sala 516';
      rows.push([b.id, 'PATRIMONIO_BEM', b.tombamento, b.descricao, '', loc, b.estadoConservacao || 'Normal', 1, 1, '', JSON.stringify({ observacao: b.observacao || '' }), now, now]);
    });
    (s.patrimonioCompras || []).forEach(function (cp) {
      rows.push([cp.id, 'PATRIMONIO_COMPRA', cp.ano, cp.item, cp.unidade, 'Sala 516', cp.statusEntrega || 'Pendente', cp.qtdSolicitada || 0, cp.qtdRecebida || 0, '', JSON.stringify({ observacao: cp.observacao || '' }), now, now]);
    });
    (s.gedocDocumentos || []).forEach(function (gd) {
      rows.push([gd.id, 'GEDOC_DOC', gd.especie, gd.numero, gd.data, gd.assunto, 'Salvo', 0, 0, gd.orientacao || 'portrait', JSON.stringify(gd), now, now]);
    });
  } else if (dbKey === 'DB12') {
    rows = [
      ['KPI-DOC', 'KPI_FORMULA', 'KPI', 'Docentes Ativos', 'planejamento', 'DB02', 'Automático', '', 'info', 'ATIVO', '=COUNTIFS(DB02_Cadastros_Mestres!B2:B,"DOCENTE",DB02_Cadastros_Mestres!H2:H,"SIM")', '{}', now, now],
      ['KPI-GRADE', 'KPI_FORMULA', 'KPI', 'Alocações na Grade', 'planejamento', 'DB03', 'Automático', '', 'info', 'ATIVO', '=COUNTIF(DB03_Planejamento_Grade!B2:B,"ALOCACAO")', '{}', now, now],
      ['KPI-SEI', 'KPI_FORMULA', 'KPI', 'Processos SEI Abertos', 'sei-scdp', 'DB07', 'Automático', '', 'alta', 'ATIVO', '=COUNTIFS(DB07_SEI_SCDP!B2:B,"SEI",DB07_SEI_SCDP!M2:M,"NAO")', '{}', now, now]
    ];
    (s.checklists || []).forEach(function (c) {
      rows.push([c.id, 'CHECKLIST', c.manualId, c.titulo, c.moduloDestino, c.setor, c.responsavel, c.prazo, c.prioridade, c.concluido ? 'SIM' : 'NAO', c.concluido ? '1' : '0', JSON.stringify({ descricao: c.descricao || '' }), now, now]);
    });
    (s.automacoes || []).forEach(function (au) {
      rows.push([au.id, 'AUTOMACAO', 'AUTO', au.nome, au.moduloDestino, au.gatilho, 'Sistema SSN', au.moduloOrigem, 'alta', au.ativa ? 'SIM' : 'NAO', au.execucoes || 0, JSON.stringify({ acaoAutomatica: au.acaoAutomatica }), now, now]);
    });
    (s.appsScriptsRegistry || []).forEach(function (as) {
      rows.push([as.id, 'APPS_SCRIPT', as.id, as.nome, as.modulo, as.freq || 'Contínuo', as.execUrl, as.sheetIdKey || '', as.versao || 'v2', 'on', '0', '{}', now, now]);
    });
    (s.sistemasUffLinks || []).forEach(function (uf) {
      rows.push([uf.id, 'SISTEMA_UFF', uf.cat, uf.titulo, 'sistemas-uff', uf.freq, uf.link, '', uf.status, uf.status, '0', JSON.stringify({ desc: uf.desc }), now, now]);
    });
    (s.manuaisVivos || []).forEach(function (mv) {
      rows.push([mv.id, 'MANUAL_VIVO', mv.codigo, mv.titulo, mv.moduloDestino, 'Gestão & Docentes', 'SSN/ESS', '', mv.versao || s.semestreAtivo || '2026.2', 'ATIVO', '0', JSON.stringify(mv), now, now]);
    });
  }

  var matrix = [spec.columns];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var out = [];
    for (var c = 0; c < spec.columns.length; c++) {
      var col = spec.columns[c];
      var isF = col.indexOf('_formula') !== -1 || col === 'execucoes_ou_formula';
      out.push(sanitizeCellValue_(col, c < r.length ? r[c] : '', isF, locale));
    }
    matrix.push(out);
  }
  var nextHash = computeRowsHashGas_(dbKey, matrix);
  var skipIfUnchanged = !opts || opts.skipIfUnchanged !== false;
  var prevHash = opts && opts.prevHashes ? opts.prevHashes[dbKey] : '';
  if (skipIfUnchanged && prevHash && prevHash === nextHash && sh.getLastRow() >= matrix.length) {
    return { count: matrix.length - 1, written: false, hash: nextHash };
  }
  sh.clearContents();
  sh.getRange(1, 1, matrix.length, spec.columns.length).setValues(matrix);
  return { count: matrix.length - 1, written: true, hash: nextHash };
}

function dbSyncDomains(stateObj, dirtyDbKeys, opts) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(28000);
  } catch (lockErr) {
    return {
      ok: false,
      busy: true,
      error: 'A Planilha Mestre está sendo gravada por outra pessoa agora. Aguarde alguns segundos e tente novamente.'
    };
  }
  try {
    var ss = getMasterSpreadsheet_();
    if (!ss) throw new Error('Planilha Mestre indisponível.');
    var locale = ss.getSpreadsheetLocale() || 'pt_BR';
    var now = new Date().toISOString();
    var s = stateObj || {};
    var validKeys = {};
    SSN_12_DATABASES_SCHEMA.forEach(function (d) { validKeys[d.key] = true; });

    var targetKeys = [];
    if (Array.isArray(dirtyDbKeys) && dirtyDbKeys.length > 0) {
      var seen = {};
      dirtyDbKeys.forEach(function (k) {
        var norm = String(k || '').toUpperCase().trim();
        if (validKeys[norm] && !seen[norm]) {
          seen[norm] = true;
          targetKeys.push(norm);
        }
      });
    }
    if (!targetKeys.length) {
      targetKeys = SSN_12_DATABASES_SCHEMA.map(function (d) { return d.key; });
    }

    var hashMap = readDomainHashMap_();
    var options = opts && typeof opts === 'object' ? opts : {};

    // Checagem otimista de edição simultânea (opcional via opts.expectedHashes)
    if (options.expectedHashes && typeof options.expectedHashes === 'object') {
      var conflictedDbs = [];
      targetKeys.forEach(function (dbKey) {
        var expected = options.expectedHashes[dbKey];
        var current = hashMap[dbKey];
        if (expected && current && expected !== current) {
          conflictedDbs.push(dbKey);
        }
      });
      if (conflictedDbs.length > 0) {
        return {
          ok: false,
          conflict: true,
          conflictedDbs: conflictedDbs,
          hashes: hashMap,
          error: 'Edição simultânea detectada em ' + conflictedDbs.join(', ') + '. Recarregue os dados antes de salvar novamente.'
        };
      }
    }

    var counts = {};
    var syncedDbs = [];
    var skippedDbs = [];
    var writeOpts = {
      prevHashes: hashMap,
      skipIfUnchanged: options.force !== true
    };
    targetKeys.forEach(function (dbKey) {
      var res = writeSingleDomainTab_(ss, s, dbKey, locale, now, writeOpts);
      counts[dbKey] = res.count;
      if (res.hash) hashMap[dbKey] = res.hash;
      if (res.written) {
        syncedDbs.push(dbKey);
      } else {
        skippedDbs.push(dbKey);
      }
    });

    if (syncedDbs.length > 0) {
      writeDomainHashMap_(hashMap);
      SpreadsheetApp.flush();
      invalidateBootCache_();
    }
    return {
      ok: true,
      mode: targetKeys.length < SSN_12_DATABASES_SCHEMA.length ? 'delta' : 'full',
      syncedDbs: syncedDbs,
      skippedDbs: skippedDbs,
      counts: counts,
      hashes: hashMap,
      savedAt: now
    };
  } finally {
    lock.releaseLock();
  }
}

function dbSyncFullState(stateObj) {
  return dbSyncDomains(stateObj, SSN_12_DATABASES_SCHEMA.map(function (d) { return d.key; }));
}

// ---------------------------------------------------------------------------
// CONECTORES COM PLANILHAS EXTERNAS, GOOGLE DOCS & BACKUP DRIVE
// ---------------------------------------------------------------------------

var SSN_TEST_IDENTITY_RE_ =
  /(?:^|[\s[\](){}<>,.;:/\\|_\-])(teste|testes|test|demo|mock|dummy|fulano|beltrano|sicrano|fictici[oa]|prot[oó]tipo|sandbox|lorem\s+ipsum|apagar\s+depois|registro\s+de\s+teste|envio\s+de\s+teste|simula[cç][aã]o\s+prot[oó]tipo|simulador[-_\s]interno|exemplo\s+de\s+teste|docente\s+exemplo|aluno\s+exemplo)(?:$|[\s[\](){}<>,.;:/\\|_\-])/i;
var SSN_TEST_EMAIL_RE_ =
  /\b(teste?|test|demo|mock|fake|dummy|noreply|no-reply|exemplo|example)@|@example\.(com|org|net)|@mailinator\.com|@teste?\./i;
var SSN_TEST_FREETEXT_RE_ =
  /(\[\s*(?:teste|test|tst|demo|mock)\s*\]|simula[cç][aã]o\s+prot[oó]tipo|envio\s+simulado\s+pelo\s+laborat[oó]rio|simulador[-_\s]interno|registro\s+de\s+teste|envio\s+de\s+teste|processo\s+teste|apagar\s+depois|lorem\s+ipsum|\b(?:fulano|beltrano|sicrano)\b)/i;
var SSN_TEST_DUMMY_RE_ = /^\s*(aaa+|xxx+|zzz+|asdf+|qwerty+|123456+|000000+)\s*$/i;
var SSN_TEST_IDENTITY_HDR_RE_ =
  /(docente|nome|professor|interessado|solicitante|servidor|autor|email|e-mail|origem|numero|n[uú]mero|processo|sei|codigo|c[oó]digo|tombamento|item|disciplina\s+proposta|optativa)/i;

var SSN_PII_BLOCKED_HEADERS_ = {
  siape: true,
  email: true,
  'e-mail': true,
  'e-mail institucional': true,
  'e-mail pessoal': true,
  'email institucional': true,
  'email pessoal': true,
  'substituto - siape': true,
  'cress-rj': true,
  cress: true,
  cpf: true,
  rg: true,
  telefone: true,
  celular: true
};

function sanitizeInvisibleCharsGas_(raw) {
  return String(raw === null || raw === undefined ? '' : raw)
    .replace(/[\u00a0\u200b-\u200d\ufeff\r]/g, ' ')
    .replace(/[ \t]+/g, ' ');
}

function parseFiniteNumberGas_(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  var n = typeof raw === 'number' ? raw : Number(sanitizeInvisibleCharsGas_(raw).trim().replace(',', '.'));
  return (typeof n === 'number' && isFinite(n)) ? n : fallback;
}

function isSubtotalOrFooterRowGas_(row) {
  if (!Array.isArray(row) || !row.length) return true;
  var nonEmpty = [];
  for (var i = 0; i < row.length; i++) {
    var s = sanitizeInvisibleCharsGas_(row[i]).trim();
    if (s) nonEmpty.push(s);
  }
  if (!nonEmpty.length) return true;
  var first = nonEmpty[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^(total|sub[\s\-]?total|soma|media\s+geral|resumo|legenda|observac[ao]es?|fonte|gerado\s+em|assinatura|coordenacao\s+geral)(?:\s|:|$)/.test(first)) {
    return true;
  }
  return false;
}

function normKeyGas_(raw) {
  return sanitizeInvisibleCharsGas_(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normAlphaGas_(raw) {
  return normKeyGas_(raw).replace(/[^a-z0-9]+/g, ' ').trim();
}

function isTestRowForSheetGas_(headers, row) {
  if (!Array.isArray(row) || !row.length) return false;
  for (var c = 0; c < row.length; c++) {
    var val = String(row[c] === null || row[c] === undefined ? '' : row[c]).trim();
    if (!val) continue;
    var hdr = String(headers[c] || '').trim();
    if (SSN_TEST_DUMMY_RE_.test(val) || SSN_TEST_EMAIL_RE_.test(val)) return true;
    if (SSN_TEST_IDENTITY_HDR_RE_.test(hdr) || !hdr) {
      if (SSN_TEST_IDENTITY_RE_.test(val)) return true;
    } else if (SSN_TEST_FREETEXT_RE_.test(val)) {
      return true;
    }
  }
  return false;
}

function normalizeMapaSemestreGas_(raw) {
  var s = String(raw || '').trim().replace(/\//g, '.');
  if (!s) return '';
  var exact = s.match(/^(\d{4})[.\-_\s]?([12])$/);
  if (exact) return exact[1] + '.' + exact[2];
  var iso = s.match(/^(\d{4})-0?([12])-\d{2}$/);
  if (iso) return iso[1] + '.' + iso[2];
  var inline = s.match(/\b(\d{4})[.\-/]([12])\b/);
  return inline ? (inline[1] + '.' + inline[2]) : s;
}

function stripSiapeSuffixGas_(raw) {
  return String(raw || '').replace(/\s*\(?\s*SIAPE\s*[:\-]?\s*\d+\s*\)?/gi, '').trim();
}

function cleanDocenteNameGas_(raw) {
  return stripSiapeSuffixGas_(sanitizeInvisibleCharsGas_(raw).replace(/\s*\(substituto\/a\)\s*$/i, '').trim());
}

function toCodCompletoGas_(raw) {
  var s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return '';
  if (s === 'DISPENSADO' || s === 'EVENTO' || s === 'ESPAVUFF') return s;
  if (/^SSN\d{5}$/.test(s)) return s;
  var mSsn = s.match(/^SSN(\d{1,5})$/);
  if (mSsn) return 'SSN' + ('00000' + mSsn[1]).slice(-5);
  if (/^\d{1,5}$/.test(s)) return 'SSN' + ('00000' + s).slice(-5);
  return s;
}

var SSN_BUILTIN_DISC_NAMES_ = {
  SSN00143: 'Cidadania, Direitos Sociais e Espaços Sócio-Políticos',
  SSN00280: 'Tópicos Variáveis da Vida Social e da Formação Social Brasileira',
  SSN00281: 'Tópicos Variáveis em Fundamentos do Serviço Social',
  SSN00282: 'Tópicos Variáveis em Políticas Sociais e Serviço Social',
  SSN00284: 'Acumulação Capitalista e Questão Social-A',
  SSN00285: 'Direitos Humanos e Legislação Social',
  SSN00289: 'Famílias, Políticas Sociais e Serviço Social no Brasil',
  SSN00290: 'Formação Social Brasileira',
  SSN00291: 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A',
  SSN00292: 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social II-A',
  SSN00293: 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social III-A',
  SSN00294: 'Fundamentos Históricos Teóricos e Metodológicos do Serviço Social - IV',
  SSN00295: 'Fundamentos Ontológicos da Ética e Ética Profissional',
  SSN00296: 'Introdução à Crítica da Economia Política',
  SSN00298: 'Introdução ao Serviço Social-A',
  SSN00299: 'Introdução aos Estudos Filosóficos - A',
  SSN00300: 'Movimentos Sociais e Serviço Social',
  SSN00301: 'Oficina Teórico-Prática do Serviço Social I-A',
  SSN00302: 'Oficina Teórico-Prática do Serviço Social II-A',
  SSN00303: 'Orientação de Trabalho de Conclusão de Curso (TCC)',
  SSN00304: 'Orientação de Trabalho de Conclusão de Curso I - A',
  SSN00305: 'Orientação de Trabalho de Conclusão de Curso II - A',
  SSN00306: 'Pensamento Social I-A',
  SSN00307: 'Pesquisa Social e Serviço Social',
  SSN00308: 'Planejamento Social e Serviço Social',
  SSN00309: 'Política Social I - A',
  SSN00310: 'Política Social II - A',
  SSN00311: 'Pensamento Social II - A',
  SSN00313: 'Questão Étnico-Racial no Brasil e Serviço Social',
  SSN00314: 'Questão Urbana, Agrária e Ambiental',
  SSN00315: 'Relações Sociais de Gênero, Questão Social e Serviço Social',
  SSN00316: 'Serviço Social e os Espaços Sócio-Ocupacionais',
  SSN00317: 'Supervisão Acadêmica de Estágio I-A',
  SSN00318: 'Supervisão Acadêmica de Estágio II - A',
  SSN00319: 'Supervisão Acadêmica de Estágio III - A',
  SSN00320: 'Teoria Política',
  SSN00321: 'Universidade e Produção do Conhecimento',
  SSN00322: 'Oficina de Supervisão de Estágio em Serviço Social',
  SSN00323: 'Oficina de Supervisão de Estágio II',
  GHT00365: 'História Social Contemporânea (Externa)',
  GSO00247: 'Sociologia Geral (Externa)'
};

function isDiscCodeGas_(raw) {
  var s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return false;
  return /^(?:[A-Z]{2,4}\d{3,5}|\d{3,5})$/.test(s);
}

function isTurmaCodeGas_(raw) {
  var s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return false;
  return /^(?:[A-Z]\d{1,2}|VAG|SUB|EXT|TCC)$/.test(s);
}

function resolveDisciplinaNomeGas_(cod, fallback, cat, alocs) {
  var rawCod = String(cod || '').trim().toUpperCase();
  var normCod = toCodCompletoGas_(rawCod);
  var f = String(fallback || '').trim();
  var fUp = f.toUpperCase().replace(/\s+/g, '');
  var fIsBad = !f || fUp === rawCod || fUp === normCod || isDiscCodeGas_(f) || isTurmaCodeGas_(f);
  if (!fIsBad) return f;
  var lookupCod = isDiscCodeGas_(normCod) ? normCod : (isDiscCodeGas_(fUp) ? toCodCompletoGas_(fUp) : normCod);
  if (Array.isArray(cat)) {
    var catHit = cat.find(function (dc) {
      var cc = toCodCompletoGas_(dc && dc.codigo || '');
      var nm = String(dc && dc.nome || '').trim();
      return cc === lookupCod && nm && !isDiscCodeGas_(nm) && !isTurmaCodeGas_(nm);
    });
    if (catHit) return String(catHit.nome).trim();
  }
  if (Array.isArray(alocs)) {
    var alHit = alocs.find(function (al) {
      var ac = toCodCompletoGas_(al && al.disciplinaCodigo || '');
      var nm = String(al && al.disciplinaNome || '').trim();
      return ac === lookupCod && nm && !isDiscCodeGas_(nm) && !isTurmaCodeGas_(nm);
    });
    if (alHit) return String(alHit.disciplinaNome).trim();
  }
  return SSN_BUILTIN_DISC_NAMES_[lookupCod] || SSN_BUILTIN_DISC_NAMES_[rawCod] || f || lookupCod || 'Disciplina não informada';
}

function normalizeEmentaRecordGas_(rawCod, rawNome, rawTurma, cat, alocs) {
  var cod = String(rawCod || '').trim().toUpperCase();
  var nome = String(rawNome || '').trim();
  var turma = String(rawTurma || '').trim();
  // Auto-reparo quando a planilha importou Turma na coluna de Código e Código SSN na coluna de Nome
  if (!isDiscCodeGas_(cod) && isDiscCodeGas_(nome)) {
    if (!turma && isTurmaCodeGas_(cod)) turma = cod;
    cod = toCodCompletoGas_(nome);
    nome = '';
  } else {
    cod = toCodCompletoGas_(cod);
  }
  if (!turma && isTurmaCodeGas_(nome)) {
    turma = nome.toUpperCase();
    nome = '';
  }
  var resolvedNome = resolveDisciplinaNomeGas_(cod, nome, cat, alocs);
  return { coddisc: cod, turma: turma || 'A1', nomedisc: resolvedNome };
}

function capitalizarPtBrGas_(texto) {
  if (!texto) return '';
  var preps = { de: 1, da: 1, do: 1, dos: 1, das: 1, e: 1, em: 1, para: 1, com: 1, por: 1, della: 1, del: 1, di: 1 };
  return String(texto).trim().replace(/\s+/g, ' ').split(' ').map(function (word, idx) {
    var lower = word.toLowerCase();
    if (idx > 0 && preps[lower]) return lower === 'della' ? 'Della' : lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join(' ');
}

function normDiaGas_(raw) {
  var s = normAlphaGas_(raw);
  if (!s) return '';
  if (s.indexOf('seg') === 0 || s === '2' || s.indexOf('2a') === 0 || s.indexOf('2 feira') !== -1) return 'Seg';
  if (s.indexOf('ter') === 0 || s === '3' || s.indexOf('3a') === 0 || s.indexOf('3 feira') !== -1) return 'Ter';
  if (s.indexOf('qua') === 0 || s === '4' || s.indexOf('4a') === 0 || s.indexOf('4 feira') !== -1) return 'Qua';
  if (s.indexOf('qui') === 0 || s === '5' || s.indexOf('5a') === 0 || s.indexOf('5 feira') !== -1) return 'Qui';
  if (s.indexOf('sex') === 0 || s === '6' || s.indexOf('6a') === 0 || s.indexOf('6 feira') !== -1) return 'Sex';
  return String(raw || '').trim();
}

function normalizeSalaIdGas_(raw, salas) {
  var s = String(raw || '').trim();
  if (!s) return 'SALA-201';
  var upper = s.toUpperCase().replace(/\s+/g, ' ');
  var cleanCode = upper.replace(/^SALA[\s\-]*/i, '').trim();
  if (Array.isArray(salas)) {
    for (var i = 0; i < salas.length; i++) {
      var sl = salas[i];
      if (!sl) continue;
      if (String(sl.id || '').toUpperCase() === upper || String(sl.codigo || '').toUpperCase() === upper || String(sl.codigo || '').toUpperCase() === cleanCode) {
        return sl.id;
      }
    }
  }
  if (/^\d{3}[A-Z]?$/.test(cleanCode)) return 'SALA-' + cleanCode;
  if (cleanCode === 'AV' || upper.indexOf('AVANCAD') !== -1 || upper.indexOf('AVANÇAD') !== -1) return 'SALA-AV';
  return s;
}

// Lista Canônica Oficial — Fonte Única da Verdade (56 Docentes)
var SSN_CANONICAL_DOCENTES_56_ = [
  'Adriana Ramos',
  'Adriana Soares Dutra',
  'Adrianyce Angélica Silva de Sousa',
  'Ana Carolina Brandão Vazquez',
  'Ana Cristina Oliveira de Oliveira',
  'Ana Lívia Adriano',
  'Ana Paula Ornellas Mauriel',
  'André Augusto Pereira Brandão',
  'Andréa Araújo do Vale',
  'Ângela Magalhães Vasconcelos',
  'Antonio Cesar Pimentel Caldeira',
  'Ariana Kelly dos Santos',
  'Áurea Cristina Santos Dias',
  'Camila Carduz Rocha',
  'Carolina Gilaberte Barbosa de Oliveira',
  'Douglas Ribeiro Barboza',
  'Ebe Campinha dos Santos',
  'Eblin Joseph Farage',
  'Eliane Martins de Souza Guimarães',
  'Emilie Faedo Della Giustina',
  'Ethiene da Purificação dos Anjos Santos',
  'Fabio do Nascimento Simas',
  'Francine Helfreich Coutinho dos Santos',
  'Francisco Henrique da Costa Rozendo',
  'Gleyce Figueiredo de Lima',
  'Gustavo França Gomes',
  'Ivan Ducatti',
  'Jacqueline Aline Botelho Lima',
  'Janaína Albuquerque de Camargo',
  'Javier Blank',
  'João Bosco Hora Gois',
  'Júlia Aparecida Soares de Paula',
  'Juliano Zancanelo Rezende',
  'Jussara Francisca de Assis dos Santos',
  'Katia Regina de Souza Lima',
  'Larissa Dahmer Pereira',
  'Lenaura de Vasconcelos Costa Lobato',
  'Letícia Batista da Silva',
  'Luci Faria Pinheiro',
  'Lúcia Maria da Silva Soares',
  'Lucília Carvalho da Silva',
  'Luiz Marcos de Lima Jorge',
  'Luzia Helena Galaxe de Lima',
  'Marco Marques Pestana de Aguiar Guedes',
  'Maria Cristina Paulo Rodrigues',
  'Monica de Castro Maia Senna',
  'Paula dos Santos Kropf',
  'Priscila Keiko Cossual Sakurada',
  'Robson Roberto Da Silva',
  'Rodrigo Silva Lima',
  'Sandra Regina Vaz da Silva',
  'Sulamita Bezerra de Lima',
  'Tathiana Meyre da Silva Gomes',
  'Tatiana Dahmer Pereira',
  'Tatiana Rangel Reis',
  'Valéria Rosa Bicudo'
];

var SSN_CANONICAL_DOCENTES_MAP_ = (function () {
  var m = {};
  for (var i = 0; i < SSN_CANONICAL_DOCENTES_56_.length; i++) {
    var nm = SSN_CANONICAL_DOCENTES_56_[i];
    m[normAlphaGas_(nm)] = nm;
  }
  return m;
})();

var SSN_DEPRECATED_DOCENTE_TARGETS_ = {
  'jacqueline aline botelho lima barboza': 'Jacqueline Aline Botelho Lima',
  'luzia helena galaxe de lima tavares': 'Luzia Helena Galaxe de Lima'
};

var SSN_DOCENTE_ALIASES_ = {
  'lenaura de vasconcelos costa lobato': 'Lenaura de Vasconcelos Costa Lobato',
  'lenaua de vasconcelos costa lobato': 'Lenaura de Vasconcelos Costa Lobato',
  'jacqueline aline botelho lima': 'Jacqueline Aline Botelho Lima',
  'jacqueline aline botelho lima barboza': 'Jacqueline Aline Botelho Lima',
  'jacqueline botelho': 'Jacqueline Aline Botelho Lima',
  'jaqueline botelho': 'Jacqueline Aline Botelho Lima',
  'luzia helena galaxe de lima': 'Luzia Helena Galaxe de Lima',
  'luzia helena galaxe de lima tavares': 'Luzia Helena Galaxe de Lima',
  'luzia galaxe': 'Luzia Helena Galaxe de Lima',
  'katia lima': 'Katia Regina de Souza Lima',
  'katia regina de souza lima': 'Katia Regina de Souza Lima',
  'fabio simas': 'Fabio do Nascimento Simas',
  'fabio do nascimento simas': 'Fabio do Nascimento Simas',
  'monica senna': 'Monica de Castro Maia Senna',
  'monica de castro maia senna': 'Monica de Castro Maia Senna',
  'andrea vale': 'Andréa Araújo do Vale',
  'andrea araujo do vale': 'Andréa Araújo do Vale',
  'andre augusto pereira brandao': 'André Augusto Pereira Brandão',
  'angela vasconcelos': 'Ângela Magalhães Vasconcelos',
  'angela magalhaes vasconcelos': 'Ângela Magalhães Vasconcelos',
  'ethiene santos': 'Ethiene da Purificação dos Anjos Santos',
  'ethiene da purificacao dos anjos santos': 'Ethiene da Purificação dos Anjos Santos',
  'henrique rozendo': 'Francisco Henrique da Costa Rozendo',
  'ana carolina vazquez': 'Ana Carolina Brandão Vazquez',
  'carol vazquez': 'Ana Carolina Brandão Vazquez',
  'carol brandao vazquez': 'Ana Carolina Brandão Vazquez',
  'ana carolina brandao vazquez': 'Ana Carolina Brandão Vazquez',
  'ana cristina': 'Ana Cristina Oliveira de Oliveira',
  'ana cristina oliveira': 'Ana Cristina Oliveira de Oliveira',
  'ana livia adriano': 'Ana Lívia Adriano',
  'carolina gilaberte': 'Carolina Gilaberte Barbosa de Oliveira',
  'carolina gilaberte barbosa de oliveira': 'Carolina Gilaberte Barbosa de Oliveira',
  'priscila keiko': 'Priscila Keiko Cossual Sakurada',
  'keiko sakurada': 'Priscila Keiko Cossual Sakurada',
  'juliano zancanelo': 'Juliano Zancanelo Rezende',
  'jussara assis': 'Jussara Francisca de Assis dos Santos',
  'tatiana reis': 'Tatiana Rangel Reis',
  'tatiana dahmer': 'Tatiana Dahmer Pereira',
  'adrianyce angelica': 'Adrianyce Angélica Silva de Sousa',
  'adrianyce angelica silva de sousa': 'Adrianyce Angélica Silva de Sousa',
  'adrianyce sousa': 'Adrianyce Angélica Silva de Sousa',
  'douglas barboza': 'Douglas Ribeiro Barboza',
  'gustavo gomes': 'Gustavo França Gomes',
  'gustavo franca gomes': 'Gustavo França Gomes',
  'lucia soares': 'Lúcia Maria da Silva Soares',
  'lucia maria da silva soares': 'Lúcia Maria da Silva Soares',
  'lucilia carvalho': 'Lucília Carvalho da Silva',
  'lucilia carvalho da silva': 'Lucília Carvalho da Silva',
  'luiz marcos': 'Luiz Marcos de Lima Jorge',
  'paula kropf': 'Paula dos Santos Kropf',
  'robson roberto': 'Robson Roberto Da Silva',
  'robson roberto da silva': 'Robson Roberto Da Silva',
  'sandra vaz': 'Sandra Regina Vaz da Silva',
  'sulamita bezerra': 'Sulamita Bezerra de Lima',
  'valeria bicudo': 'Valéria Rosa Bicudo',
  'valeria rosa bicudo': 'Valéria Rosa Bicudo',
  'aurea dias': 'Áurea Cristina Santos Dias',
  'aurea cristina santos dias': 'Áurea Cristina Santos Dias',
  'camila carduz': 'Camila Carduz Rocha',
  'janaina camargo': 'Janaína Albuquerque de Camargo',
  'janaina albuquerque de camargo': 'Janaína Albuquerque de Camargo',
  'julia de paula': 'Júlia Aparecida Soares de Paula',
  'julia aparecida soares de paula': 'Júlia Aparecida Soares de Paula',
  'luci faria': 'Luci Faria Pinheiro',
  'ebe campinha': 'Ebe Campinha dos Santos',
  'eliane guimaraes': 'Eliane Martins de Souza Guimarães',
  'eliane guimares': 'Eliane Martins de Souza Guimarães',
  'eliane martins de souza guimaraes': 'Eliane Martins de Souza Guimarães',
  'francine helfreich': 'Francine Helfreich Coutinho dos Santos',
  'leticia batista': 'Letícia Batista da Silva',
  'leticia batista da silva': 'Letícia Batista da Silva',
  'joao bosco': 'João Bosco Hora Gois',
  'joao bosco hora gois': 'João Bosco Hora Gois',
  'cesar caldeira': 'Antonio Cesar Pimentel Caldeira',
  'antonio cesar pimentel caldeira': 'Antonio Cesar Pimentel Caldeira',
  'marco marques': 'Marco Marques Pestana de Aguiar Guedes',
  'larissa dahmer': 'Larissa Dahmer Pereira',
  'gleyce lima': 'Gleyce Figueiredo de Lima',
  'ana livia': 'Ana Lívia Adriano',
  'ana paula mauriel': 'Ana Paula Ornellas Mauriel',
  'ana paula ornellas mauriel': 'Ana Paula Ornellas Mauriel',
  'adriana soares dutra': 'Adriana Soares Dutra',
  'camila carduz rocha': 'Camila Carduz Rocha',
  'douglas ribeiro barboza': 'Douglas Ribeiro Barboza',
  'ebe campinha dos santos': 'Ebe Campinha dos Santos',
  'eblin farage': 'Eblin Joseph Farage',
  'eblin joseph farage': 'Eblin Joseph Farage',
  'emilie faedo': 'Emilie Faedo Della Giustina',
  'emilie faedo della giustina': 'Emilie Faedo Della Giustina',
  'erika schreider': 'Érika Schreider',
  'francine': 'Francine Helfreich Coutinho dos Santos',
  'francine helfreich coutinho dos santos': 'Francine Helfreich Coutinho dos Santos',
  'ivan ducatti': 'Ivan Ducatti',
  'janaina albuquerque': 'Janaína Albuquerque de Camargo',
  'julia aparecida de paula': 'Júlia Aparecida Soares de Paula',
  'marco marques pestana de aguiar guedes': 'Marco Marques Pestana de Aguiar Guedes',
  'marco guedes': 'Marco Marques Pestana de Aguiar Guedes',
  'gleyce figueiredo': 'Gleyce Figueiredo de Lima',
  'emilie giustina': 'Emilie Faedo Della Giustina',
  'emilie della giustina': 'Emilie Faedo Della Giustina',
  'ebe santos': 'Ebe Campinha dos Santos',
  'luci pinheiro': 'Luci Faria Pinheiro',
  'lenaura lobato': 'Lenaura de Vasconcelos Costa Lobato',
  'tathiana gomes': 'Tathiana Meyre da Silva Gomes',
  'tathiana meyre': 'Tathiana Meyre da Silva Gomes',
  'joao gois': 'João Bosco Hora Gois',
  'joao bosco gois': 'João Bosco Hora Gois',
  'maria cristina paulo': 'Maria Cristina Paulo Rodrigues',
  'maria cristina rodrigues': 'Maria Cristina Paulo Rodrigues',
  'douglas ribeiro': 'Douglas Ribeiro Barboza',
  'lucia maria': 'Lúcia Maria da Silva Soares',
  'lucia maria soares': 'Lúcia Maria da Silva Soares',
  'valeria rosa': 'Valéria Rosa Bicudo',
  'monica maia senna': 'Monica de Castro Maia Senna',
  'andrea araujo': 'Andréa Araújo do Vale',
  'fabio nascimento simas': 'Fabio do Nascimento Simas'
};

function nextSemestreGas_(sem) {
  var m = String(sem || '').match(/^(\d{4})\.([12])$/);
  if (!m) return '2027.1';
  var y = parseInt(m[1], 10);
  var p = parseInt(m[2], 10);
  return p === 1 ? (y + '.2') : ((y + 1) + '.1');
}

function detectSemestreFromContextGas_(texts, fallbackSem) {
  for (var i = 0; i < texts.length; i++) {
    var t = String(texts[i] || '');
    var m = t.match(/\b(20\d{2})\s*[.\-\/]\s*([12])\b/);
    if (m) return m[1] + '.' + m[2];
  }
  return fallbackSem || '2027.1';
}

function canonicalDocNameGas_(raw, aliasMap, docMap) {
  var clean = cleanDocenteNameGas_(raw).replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  var norm = normAlphaGas_(clean);
  if (SSN_DEPRECATED_DOCENTE_TARGETS_[norm]) {
    return SSN_DEPRECATED_DOCENTE_TARGETS_[norm];
  }
  if (aliasMap) {
    var keys = Object.keys(aliasMap);
    for (var i = 0; i < keys.length; i++) {
      if (normAlphaGas_(keys[i]) === norm) {
        var val = String(aliasMap[keys[i]] || clean).trim();
        var vNorm = normAlphaGas_(val);
        if (SSN_DEPRECATED_DOCENTE_TARGETS_[vNorm]) return SSN_DEPRECATED_DOCENTE_TARGETS_[vNorm];
        if (SSN_CANONICAL_DOCENTES_MAP_[vNorm]) return SSN_CANONICAL_DOCENTES_MAP_[vNorm];
        return val;
      }
    }
  }
  if (SSN_CANONICAL_DOCENTES_MAP_[norm]) {
    return SSN_CANONICAL_DOCENTES_MAP_[norm];
  }
  if (SSN_DOCENTE_ALIASES_[norm]) {
    var mapped = SSN_DOCENTE_ALIASES_[norm];
    var mappedNorm = normAlphaGas_(mapped);
    if (SSN_CANONICAL_DOCENTES_MAP_[mappedNorm]) return SSN_CANONICAL_DOCENTES_MAP_[mappedNorm];
    if (docMap && docMap[mappedNorm] && docMap[mappedNorm].nome) return String(docMap[mappedNorm].nome).trim();
    return mapped;
  }
  if (docMap && docMap[norm] && docMap[norm].nome) return String(docMap[norm].nome).trim();
  // Fallback por subsequência ordenada única (>= 2 tokens, mesmo primeiro nome) contra lista canônica e docMap
  var shortToks = tokenizeDocNameGas_(clean);
  if (shortToks.length >= 2) {
    var candMap = {};
    SSN_CANONICAL_DOCENTES_56_.forEach(function (nm) {
      candMap[normAlphaGas_(nm)] = nm;
    });
    if (docMap) {
      Object.keys(docMap).forEach(function (dk) {
        if (docMap[dk] && docMap[dk].nome) candMap[dk] = String(docMap[dk].nome).trim();
      });
    }
    var subMatches = [];
    Object.keys(candMap).forEach(function (ck) {
      var longToks = tokenizeDocNameGas_(ck);
      if (isOrderedSubseqGas_(shortToks, longToks)) subMatches.push(candMap[ck]);
    });
    if (subMatches.length === 1) return subMatches[0];
  }
  if (clean === clean.toUpperCase() && /[A-ZÁÀÂÃÉÈÊÍÏÓÔÕÖÚÇÑ]{2}/.test(clean)) {
    return capitalizarPtBrGas_(clean);
  }
  return clean;
}

function tokenizeDocNameGas_(raw) {
  var stop = { de: 1, da: 1, do: 1, dos: 1, das: 1, e: 1 };
  return normAlphaGas_(raw).split(' ').filter(function (t) { return t && !stop[t]; });
}

function isOrderedSubseqGas_(shortToks, longToks) {
  if (!shortToks.length || shortToks.length >= longToks.length) return false;
  if (shortToks[0] !== longToks[0]) return false;
  var j = 0;
  for (var i = 0; i < shortToks.length; i++) {
    while (j < longToks.length && longToks[j] !== shortToks[i]) j++;
    if (j >= longToks.length) return false;
    j++;
  }
  return true;
}

function deduplicateDocentesAndNormalizeStateGas_(state) {
  if (!state) return;
  state.docenteAliasMap = state.docenteAliasMap || {};
  // Passo 0: Higieniza entradas antigas de docenteAliasMap que apontam para sobrenomes obsoletos (Barboza/Tavares) ou grafia não-canônica
  var scrubbedAliasMap = {};
  Object.keys(state.docenteAliasMap).forEach(function (ak) {
    var av = String(state.docenteAliasMap[ak] || '').trim();
    var kn = normAlphaGas_(ak);
    var vn = normAlphaGas_(av);
    if (!kn || !vn) return;
    if (SSN_DEPRECATED_DOCENTE_TARGETS_[vn]) {
      av = SSN_DEPRECATED_DOCENTE_TARGETS_[vn];
      vn = normAlphaGas_(av);
    }
    if (SSN_CANONICAL_DOCENTES_MAP_[vn]) av = SSN_CANONICAL_DOCENTES_MAP_[vn];
    // Se a própria chave já é um nome canônico oficial e aponta para um alvo obsoleto/diferente, descarta o loop
    if (SSN_CANONICAL_DOCENTES_MAP_[kn] && kn !== vn) return;
    if (kn === vn) return;
    scrubbedAliasMap[ak] = av;
  });
  state.docenteAliasMap = scrubbedAliasMap;

  var rawDocs = Array.isArray(state.docentes) ? state.docentes : [];
  // Passo 1: canonicaliza cada docente e detecta aliases por subsequência ordenada única
  var step1 = rawDocs.map(function (d) {
    var nome = d && d.nome ? canonicalDocNameGas_(d.nome, state.docenteAliasMap, null) : '';
    return Object.assign({}, d, { nome: nome });
  }).filter(function (d) { return Boolean(d.nome); });

  var uniqueNorms = [];
  var seenN = {};
  step1.forEach(function (d) {
    var k = normAlphaGas_(d.nome);
    if (!seenN[k]) { seenN[k] = d.nome; uniqueNorms.push(k); }
  });
  var autoMap = {};
  uniqueNorms.forEach(function (sk) {
    if (SSN_CANONICAL_DOCENTES_MAP_[sk]) return; // nunca absorver nome canônico oficial como sub-alias
    var sToks = tokenizeDocNameGas_(sk);
    if (sToks.length < 1) return;
    var matches = uniqueNorms.filter(function (lk) {
      if (lk === sk) return false;
      var lToks = tokenizeDocNameGas_(lk);
      return sToks.length === 1 ? (lToks[0] === sToks[0] && lToks.length >= 2) : isOrderedSubseqGas_(sToks, lToks);
    });
    if (matches.length === 1) {
      autoMap[sk] = seenN[matches[0]];
      state.docenteAliasMap[seenN[sk]] = seenN[matches[0]];
    }
  });
  var resolveKeyName = function (raw) {
    var c = canonicalDocNameGas_(raw, state.docenteAliasMap, null);
    var k = normAlphaGas_(c);
    var hops = 0;
    while (autoMap[k] && hops < 4) {
      c = autoMap[k];
      k = normAlphaGas_(c);
      hops++;
    }
    return SSN_CANONICAL_DOCENTES_MAP_[k] || c;
  };

  // Passo 2: mescla duplicatas em state.docentes preservando o registro mais completo (e inativação/quarentena explícita)
  var mergedMap = {};
  var mergedOrder = [];
  step1.forEach(function (d) {
    var canonNome = resolveKeyName(d.nome);
    var k = normAlphaGas_(canonNome);
    var isCanonical = Boolean(SSN_CANONICAL_DOCENTES_MAP_[k]);
    if (!mergedMap[k]) {
      mergedMap[k] = Object.assign({}, d, {
        nome: canonNome,
        apelidos: Array.isArray(d.apelidos) ? d.apelidos.slice() : [],
        foraDaListaCanonica: !isCanonical,
        quarentenaMotivo: !isCanonical ? (d.quarentenaMotivo || 'Fora da lista canônica oficial (56 docentes)') : ''
      });
      if (k === 'ivan ducatti' || !isCanonical) {
        mergedMap[k].ativo = false;
      }
      mergedOrder.push(k);
    } else {
      var cur = mergedMap[k];
      var incomingExplicitInactive = d.ativo === false && Boolean(d.motivoInativacao || d.inativoEm);
      var curExplicitInactive = cur.ativo === false && Boolean(cur.motivoInativacao || cur.inativoEm);
      if (SSN_CANONICAL_DOCENTES_MAP_[k]) {
        cur.nome = SSN_CANONICAL_DOCENTES_MAP_[k];
        cur.foraDaListaCanonica = false;
        cur.quarentenaMotivo = '';
      } else if (cur.nome !== canonNome && canonNome.length > cur.nome.length) {
        cur.nome = canonNome;
      }
      if (cur.cargoGestao === 'nenhum' && d.cargoGestao && d.cargoGestao !== 'nenhum') cur.cargoGestao = d.cargoGestao;
      if (!cur.cargoDescricao && d.cargoDescricao) cur.cargoDescricao = d.cargoDescricao;
      if (!cur.siape && d.siape) cur.siape = d.siape;
      if (!cur.cpf && d.cpf) cur.cpf = d.cpf;
      if (!cur.cress && d.cress) cur.cress = d.cress;
      if (!cur.email && d.email) cur.email = d.email;
      if (!cur.nivel && d.nivel) cur.nivel = d.nivel;
      if (incomingExplicitInactive || curExplicitInactive || k === 'ivan ducatti' || !isCanonical) {
        cur.ativo = false;
        if (!cur.motivoInativacao && d.motivoInativacao) cur.motivoInativacao = d.motivoInativacao;
        if (!cur.inativoEm && d.inativoEm) cur.inativoEm = d.inativoEm;
      }
      var aps = cur.apelidos || [];
      if (normAlphaGas_(d.nome) !== k && aps.indexOf(d.nome) === -1) aps.push(d.nome);
      (Array.isArray(d.apelidos) ? d.apelidos : []).forEach(function (ap) {
        if (ap && aps.indexOf(ap) === -1) aps.push(ap);
      });
      cur.apelidos = aps;
    }
  });
  state.docentes = mergedOrder.map(function (k) { return mergedMap[k]; }).sort(function (a, b) {
    return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR');
  });
  state.docentesQuarentena = state.docentes.filter(function (d) {
    return Boolean(d.foraDaListaCanonica);
  }).map(function (d) {
    return { id: d.id, nome: d.nome, motivo: d.quarentenaMotivo || 'Fora da lista canônica oficial (56 docentes)' };
  });

  var normRef = function (nm) {
    if (!nm || /sem docente|a definir/i.test(String(nm))) return nm;
    var parts = String(nm).split(/\s*\/\s*/).map(function (p) { return resolveKeyName(p); }).filter(Boolean);
    return parts.length ? parts.join(' / ') : String(nm).trim();
  };
  (state.alocacoesGrade || []).forEach(function (a) { if (a && a.docenteNome) a.docenteNome = normRef(a.docenteNome); });
  (state.filaOptativas || []).forEach(function (f) { if (f && f.docenteNome) f.docenteNome = normRef(f.docenteNome); });
  (state.afastamentos || []).forEach(function (af) { if (af && af.docenteNome) af.docenteNome = normRef(af.docenteNome); });
  (state.respostasFormulario || []).forEach(function (r) { if (r && r.docenteNome) r.docenteNome = normRef(r.docenteNome); });
  (state.mapaEntregas || []).forEach(function (e) { if (e && e.docenteNome) e.docenteNome = normRef(e.docenteNome); });
  (state.mapaOptativas || []).forEach(function (x) { if (x && x.docente) x.docente = normRef(x.docente); });
  (state.mapaOrientacoes || []).forEach(function (x) { if (x && x.docente) x.docente = normRef(x.docente); });
  (state.mapaPesquisas || []).forEach(function (x) { if (x && Array.isArray(x.pesquisadores)) x.pesquisadores = x.pesquisadores.map(normRef); });
  (state.mapaExtensoes || []).forEach(function (x) { if (x && Array.isArray(x.coordenacao)) x.coordenacao = x.coordenacao.map(normRef); });
  (state.mapaLicencas || []).forEach(function (x) { if (x && x.docente) x.docente = normRef(x.docente); });
  (state.mapaSugestoes || []).forEach(function (x) { if (x && x.docente) x.docente = normRef(x.docente); });
  (state.ementas || []).forEach(function (em) { if (em && em.docente) em.docente = normRef(em.docente); });
  (state.funcional || []).forEach(function (fn) { if (fn && fn.nome) fn.nome = normRef(fn.nome); });
  (state.scdp || []).forEach(function (sc) { if (sc && sc.docenteNome) sc.docenteNome = normRef(sc.docenteNome); });
  Object.keys(state.plenarias || {}).forEach(function (yr) {
    var pl = state.plenarias[yr];
    if (!pl || !Array.isArray(pl.docentes)) return;
    var pMap = {};
    var pOrder = [];
    pl.docentes.forEach(function (pd) {
      if (!pd || !pd.nome) return;
      var canonPd = normRef(stripSiapeGas_(pd.nome));
      var pk = normAlphaGas_(canonPd);
      var pres = Object.assign({}, pd.presencas || {});
      if (pd.registros && typeof pd.registros === 'object') {
        Object.keys(pd.registros).forEach(function (dt) {
          if (!pres[dt]) {
            var code = String(pd.registros[dt] || '').toUpperCase().trim();
            if (code === 'P') pres[dt] = 'PRESENTE';
            else if (code === 'F') pres[dt] = 'AUSENTE';
            else if (code === 'J') pres[dt] = 'FALTA JUSTIFICADA POR EMAIL';
          }
        });
      }
      if (!pMap[pk]) {
        pMap[pk] = Object.assign({}, pd, { nome: canonPd, presencas: pres });
        pOrder.push(pk);
      } else {
        pMap[pk].presencas = Object.assign({}, pres, pMap[pk].presencas);
      }
    });
    pl.docentes = pOrder.map(function (pk) { return pMap[pk]; });
  });
}

function findSheetByAliasesGas_(extSs, aliases) {
  var sheets = extSs.getSheets();
  for (var a = 0; a < aliases.length; a++) {
    var target = normAlphaGas_(aliases[a]);
    for (var i = 0; i < sheets.length; i++) {
      if (normAlphaGas_(sheets[i].getName()) === target) return sheets[i];
    }
  }
  for (var b = 0; b < aliases.length; b++) {
    var sub = normAlphaGas_(aliases[b]);
    for (var j = 0; j < sheets.length; j++) {
      if (sub && normAlphaGas_(sheets[j].getName()).indexOf(sub) !== -1) return sheets[j];
    }
  }
  return null;
}

function findHeaderRowGas_(rows, expectedKeys, maxScan) {
  var limit = Math.min(maxScan || 10, rows.length);
  var bestIdx = 0;
  var bestScore = -1;
  for (var i = 0; i < limit; i++) {
    var row = rows[i] || [];
    var score = 0;
    for (var c = 0; c < row.length; c++) {
      var k = normKeyGas_(row[c]);
      if (k && expectedKeys[k]) score++;
    }
    if (score > bestScore) { bestScore = score; bestIdx = i; }
  }
  return bestScore > 0 ? bestIdx : 0;
}

function matrixToObjsZeroPiiGas_(rows, colAliases, smartHeader) {
  if (!rows || rows.length < 2) return { items: [], skippedTestRows: 0, headerRow: [] };
  var headerIdx = smartHeader && colAliases ? findHeaderRowGas_(rows, colAliases, 10) : 0;
  var headers = rows[headerIdx] || [];
  var mapped = headers.map(function (h) {
    var k = normKeyGas_(h);
    if (SSN_PII_BLOCKED_HEADERS_[k]) return '__PII__';
    return (colAliases && colAliases[k]) || String(h || '').trim();
  });
  var items = [];
  var skipped = 0;
  var skippedSubtotals = 0;
  for (var i = headerIdx + 1; i < rows.length; i++) {
    var row = rows[i] || [];
    if (isSubtotalOrFooterRowGas_(row)) {
      var hasAnyText = row.some(function (cell) { return sanitizeInvisibleCharsGas_(cell).trim() !== ''; });
      if (hasAnyText) skippedSubtotals++;
      continue;
    }
    // Filtra linhas de teste antes de descartar colunas PII (e-mail de teste)
    if (isTestRowForSheetGas_(headers, row)) {
      skipped++;
      continue;
    }
    var obj = {};
    for (var c = 0; c < mapped.length; c++) {
      if (!mapped[c] || mapped[c] === '__PII__') continue;
      var rawCell = row[c];
      if (typeof rawCell === 'number' && !isFinite(rawCell)) {
        obj[mapped[c]] = '';
      } else {
        obj[mapped[c]] = sanitizeInvisibleCharsGas_(rawCell).trim();
      }
    }
    items.push(obj);
  }
  return { items: items, skippedTestRows: skipped, skippedSubtotalRows: skippedSubtotals, headerRow: headers, headerIdx: headerIdx };
}

function normTurnoFormGas_(raw) {
  var n = normAlphaGas_(raw);
  if (n.indexOf('noturn') !== -1 || n.indexOf('noit') !== -1) return 'Noite';
  if (n.indexOf('ambas') !== -1) return 'Ambas';
  if (n.indexOf('criterio') !== -1) return 'A critério da Comissão de Planejamento';
  return 'Tarde';
}

function normTurnoOptGas_(raw) {
  var n = normAlphaGas_(raw);
  if (n.indexOf('noturn') !== -1 || n.indexOf('noit') !== -1) return 'Noturno';
  if (n.indexOf('ambas') !== -1) return 'Ambas';
  if (n.indexOf('criterio') !== -1) return 'A critério da Comissão de Planejamento';
  return 'Vespertino';
}

function splitListGas_(raw) {
  return String(raw || '').split(/[;\n,]+/).map(function (x) { return x.trim(); }).filter(Boolean);
}

function normIsoDateGas_(raw) {
  var s = sanitizeInvisibleCharsGas_(raw).trim();
  if (!s) return '';
  var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (iso) {
    var y = parseInt(iso[1], 10);
    var m = parseInt(iso[2], 10);
    var d = parseInt(iso[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100) {
      return iso[1] + '-' + iso[2] + '-' + iso[3];
    }
    return '';
  }
  var br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+.*)?$/);
  if (br) {
    var bd = parseInt(br[1], 10);
    var bm = parseInt(br[2], 10);
    var by = parseInt(br[3], 10);
    if (bm >= 1 && bm <= 12 && bd >= 1 && bd <= 31 && by >= 1900 && by <= 2100) {
      return by + '-' + ('0' + bm).slice(-2) + '-' + ('0' + bd).slice(-2);
    }
    return '';
  }
  return '';
}

function normalizarMesAnoGas_(raw) {
  var clean = sanitizeInvisibleCharsGas_(raw).trim();
  if (!clean) return '';
  var m = clean.match(/^(\d{1,2})\s*[\/\-]\s*(\d{2,4})$/);
  if (m) {
    var mes = parseInt(m[1], 10);
    if (mes < 1 || mes > 12) return '';
    var ano = parseInt(m[2], 10);
    if (ano < 100) ano += 2000;
    if (ano < 1950 || ano > 2100) return '';
    return ('0' + mes).slice(-2) + '/' + ano;
  }
  var iso = clean.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
  if (iso) {
    var iy = parseInt(iso[1], 10);
    var im = parseInt(iso[2], 10);
    if (im >= 1 && im <= 12 && iy >= 1950 && iy <= 2100) return iso[2] + '/' + iso[1];
    return '';
  }
  return clean;
}

function stripSiapeGas_(text) {
  return String(text || '')
    .replace(/\s*[-–]?\s*\b(?:siape|matr[ií]cula|cpf)\s*[:\-]?\s*[\d.\-]{4,14}/gi, '')
    .replace(/\(\s*\d{6,11}\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,;)])/g, '$1')
    .trim();
}

function normDtsControleGas_(raw) {
  var n = normAlphaGas_(raw);
  if (n.indexOf('public') !== -1) return 'PUBLICADA';
  if (n.indexOf('enviad') !== -1) return 'ENVIADA';
  return 'EM CONSTRUÇÃO';
}

function normFuncionalVencimentoGas_(raw, nivelAtual) {
  var n = String(raw || '').trim().toUpperCase();
  if (n.indexOf('VENCID') !== -1) return 'VENCIDA';
  if (n.indexOf('TETO') !== -1 || /TITULAR/i.test(String(nivelAtual || ''))) return 'TETO';
  return 'EM ANDAMENTO';
}

function parseAfastamentosSheetTabsGas_(rawTabs, aliasMap, docMap) {
  var results = [];
  var seen = {};
  var skipped = 0;
  var mapTipo = function (raw) {
    var n = normAlphaGas_(raw);
    if (n.indexOf('pos-dout') !== -1 || n.indexOf('pos dout') !== -1 || n.indexOf('posdout') !== -1) return 'Pós-Doutorado';
    if (n.indexOf('dout') !== -1) return 'Doutorado';
    if (n.indexOf('capacita') !== -1) return 'Licença Capacitação';
    if (n.indexOf('premio') !== -1) return 'Licença Prêmio';
    if (n.indexOf('saude') !== -1) return 'Licença Saúde';
    if (n.indexOf('medic') !== -1) return 'Licença Médica';
    if (n.indexOf('conjug') !== -1) return 'Licença Cônjuge';
    if (n.indexOf('aposent') !== -1) return 'Aposentadoria';
    if (n.indexOf('miss') !== -1 || n.indexOf('event') !== -1) return 'Missão / Evento';
    return 'Capacitação';
  };
  var mapStatus = function (raw) {
    var n = normAlphaGas_(raw);
    if (n.indexOf('conclu') !== -1 || n.indexOf('encerr') !== -1 || n.indexOf('retorn') !== -1) return 'Concluído';
    if (n.indexOf('cancel') !== -1) return 'Cancelado';
    if (n.indexOf('prog') !== -1 || n.indexOf('futur') !== -1) return 'Programado';
    return 'Ativo';
  };

  Object.keys(rawTabs || {}).forEach(function (tabName) {
    if (/mestre[_\s-]*sync/i.test(String(tabName || ''))) return;
    var rows = rawTabs[tabName] || [];
    if (rows.length < 2) return;
    var headerIdx = -1;
    for (var hi = 0; hi < Math.min(5, rows.length); hi++) {
      var joined = (rows[hi] || []).map(normAlphaGas_).join(' ');
      if (
        (joined.indexOf('docente') !== -1 || joined.indexOf('professor') !== -1 || joined.indexOf('nome') !== -1) &&
        (joined.indexOf('tipo') !== -1 || joined.indexOf('afast') !== -1 || joined.indexOf('licenc') !== -1 || joined.indexOf('inicio') !== -1)
      ) {
        headerIdx = hi;
        break;
      }
    }
    if (headerIdx < 0) headerIdx = 0;
    var headers = (rows[headerIdx] || []).map(normAlphaGas_);
    var idxDoc = headers.findIndex(function (h) { return h.indexOf('docente') !== -1 || h.indexOf('professor') !== -1 || h === 'nome' || h.indexOf('servidor') !== -1; });
    if (idxDoc < 0) return;

    var idxTipo = headers.findIndex(function (h) { return h.indexOf('tipo') !== -1 || h.indexOf('modalidade') !== -1 || h.indexOf('afast') !== -1; });
    var idxInicio = headers.findIndex(function (h) { return h.indexOf('inicio') !== -1; });
    var idxTermino = headers.findIndex(function (h) { return h.indexOf('termin') !== -1 || h === 'fim'; });
    var idxInst = headers.findIndex(function (h) { return h.indexOf('institui') !== -1 || h.indexOf('local') !== -1 || h.indexOf('destino') !== -1; });
    var idxStatus = headers.findIndex(function (h) { return h.indexOf('status') !== -1 || h.indexOf('situac') !== -1; });
    var idxPlen = headers.findIndex(function (h) { return h.indexOf('plenar') !== -1 || h.indexOf('ata') !== -1 || h.indexOf('processo') !== -1 || h.indexOf('sei') !== -1; });
    var idxAno = headers.findIndex(function (h) { return h === 'ano'; });
    var tabYrMatch = String(tabName || '').match(/20\d{2}/);
    var tabYr = tabYrMatch ? tabYrMatch[0] : '';

    for (var r = headerIdx + 1; r < rows.length; r++) {
      var row = rows[r] || [];
      if (isTestRowForSheetGas_(rows[headerIdx] || [], row)) { skipped++; continue; }
      var docRaw = stripSiapeSuffixGas_(String(row[idxDoc] || '').trim());
      if (!docRaw) continue;
      var docCanon = canonicalDocNameGas_(docRaw, aliasMap, docMap);
      var tipoStr = idxTipo >= 0 ? String(row[idxTipo] || '') : tabName;
      var inicio = idxInicio >= 0 ? normIsoDateGas_(String(row[idxInicio] || '')) : '';
      var termino = idxTermino >= 0 ? normIsoDateGas_(String(row[idxTermino] || '')) : '';
      var anoNum = parseInt(String((idxAno >= 0 ? row[idxAno] : '') || inicio.slice(0, 4) || tabYr || new Date().getFullYear()), 10) || new Date().getFullYear();

      var dedupKey = normAlphaGas_(docCanon) + '|' + inicio + '|' + termino + '|' + normAlphaGas_(tipoStr);
      if (seen[dedupKey]) continue;
      seen[dedupKey] = true;

      results.push({
        id: 'AF-WS-' + (results.length + 1),
        docenteNome: docCanon,
        ano: anoNum,
        tipo: mapTipo(tipoStr),
        inicio: inicio || (anoNum + '-03-01'),
        termino: termino || (anoNum + '-12-31'),
        plenaria: idxPlen >= 0 ? (String(row[idxPlen] || '').trim() || '') : '',
        instituicao: idxInst >= 0 ? (String(row[idxInst] || '').trim() || 'UFF / Externa') : 'UFF / Externa',
        status: mapStatus(idxStatus >= 0 ? String(row[idxStatus] || '') : '')
      });
    }
  });
  return { items: results, skippedTestRows: skipped };
}

function parseSeiSheetMatrixGas_(rows) {
  if (!rows || rows.length < 2) return { items: [], skippedTestRows: 0 };
  var headers = (rows[0] || []).map(normAlphaGas_);
  var idxNum = headers.findIndex(function (h) { return h.indexOf('processo') !== -1 || h.indexOf('numero') !== -1; });
  var idxTipo = headers.findIndex(function (h) { return h.indexOf('tipo') !== -1 || h.indexOf('assunto') !== -1; });
  var idxInter = headers.findIndex(function (h) { return h.indexOf('interessad') !== -1; });
  var idxData = headers.findIndex(function (h) { return h === 'data' || h === 'dataentrada' || h.indexOf('data entrada') !== -1; });
  var idxUni = headers.findIndex(function (h) { return h === 'unidade'; });
  var idxDesc = headers.findIndex(function (h) { return h.indexOf('descri') !== -1 || h.indexOf('encaminhamento/') !== -1; });
  var idxSit = headers.findIndex(function (h) { return h.indexOf('situac') !== -1 || h === 'status'; });
  var idxPend = headers.findIndex(function (h) { return h.indexOf('pend') !== -1; });
  var idxUniEnc = headers.findIndex(function (h) { return h.indexOf('unidadeencaminhar') !== -1 || h.indexOf('unidade encaminhar') !== -1; });
  var idxVisto = headers.findIndex(function (h) { return h.indexOf('vistossn') !== -1 || h.indexOf('visto ssn') !== -1; });
  var idxCienciaCh = headers.findIndex(function (h) { return h.indexOf('cienciachefia') !== -1 || h.indexOf('ciencia chefia') !== -1; });
  var idxCienciaInt = headers.findIndex(function (h) { return h.indexOf('cienciainteressado') !== -1 || h.indexOf('ciencia interessado') !== -1; });
  var idxEnc = headers.findIndex(function (h) { return h === 'encaminhado'; });
  var idxDataEnc = headers.findIndex(function (h) { return h.indexOf('dataencaminhamento') !== -1 || h.indexOf('data encaminhamento') !== -1; });
  var idxUniOrig = headers.findIndex(function (h) { return h.indexOf('unidadeorigem') !== -1 || h.indexOf('unidade origem') !== -1; });
  var idxArq = headers.findIndex(function (h) { return h.indexOf('arquiv') !== -1; });
  var idxHist = headers.findIndex(function (h) { return h.indexOf('historicojson') !== -1 || h === 'historico'; });
  var isTrue = function (v) { return /^(true|sim|1|x)$/i.test(String(v || '').trim()); };

  var out = [];
  var skipped = 0;
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i] || [];
    if (isTestRowForSheetGas_(rows[0] || [], r)) { skipped++; continue; }
    var numero = String(r[idxNum >= 0 ? idxNum : 0] || '').trim();
    if (!numero) continue;

    var sitRaw = normAlphaGas_(idxSit >= 0 ? r[idxSit] : '');
    var situacao = (sitRaw.indexOf('concluido') !== -1 || sitRaw.indexOf('concluir') !== -1)
      ? (sitRaw.indexOf('ciencia') !== -1 ? 'Concluir após ciência do Interessado' : 'Concluído')
      : (sitRaw.indexOf('encaminhar') !== -1 ? 'Para encaminhar' : 'Em andamento');

    var historico = [];
    if (idxHist >= 0 && r[idxHist]) {
      try {
        var parsedH = JSON.parse(r[idxHist]);
        if (Array.isArray(parsedH)) historico = parsedH;
      } catch (e) { /* ignore invalid json */ }
    }

    out.push({
      id: i,
      numero: numero,
      assunto: String(r[idxTipo >= 0 ? idxTipo : 1] || 'Processo Administrativo').trim(),
      interessado: String(r[idxInter >= 0 ? idxInter : 2] || 'SSN/UFF').trim(),
      dataEntrada: normIsoDateGas_(String(r[idxData >= 0 ? idxData : 3] || '')),
      unidade: String(r[idxUni >= 0 ? idxUni : 4] || 'SSN').trim(),
      descricao: String(r[idxDesc >= 0 ? idxDesc : 6] || '').trim(),
      situacao: situacao,
      pendencia: String(r[idxPend >= 0 ? idxPend : 8] || 'Nenhuma').trim() || 'Nenhuma',
      unidadeEncaminhar: String(r[idxUniEnc >= 0 ? idxUniEnc : 9] || '').trim(),
      unidadeOrigem: String(r[idxUniOrig >= 0 ? idxUniOrig : 16] || 'SSN').trim(),
      vistoSSN: idxVisto >= 0 ? isTrue(r[idxVisto]) : false,
      cienciaChefia: idxCienciaCh >= 0 ? isTrue(r[idxCienciaCh]) : false,
      cienciaInteressado: idxCienciaInt >= 0 ? isTrue(r[idxCienciaInt]) : false,
      encaminhado: idxEnc >= 0 ? isTrue(r[idxEnc]) : false,
      dataEncaminhamento: idxDataEnc >= 0 ? normIsoDateGas_(r[idxDataEnc] || '') : '',
      arquivado: idxArq >= 0 ? isTrue(r[idxArq]) : false,
      observacoes: '',
      historico: historico
    });
  }
  return { items: out, skippedTestRows: skipped };
}

function parseScdpSheetTabsGas_(rawTabs, aliasMap, docMap) {
  var preferred = ['ATG1', 'Processos', 'Afastamentos', 'Processos Docentes'];
  var entries = Object.keys(rawTabs || {}).filter(function (k) {
    return !/mestre[_\s-]*sync/i.test(String(k || ''));
  });
  var ordered = entries.filter(function (k) {
    return preferred.some(function (p) { return normAlphaGas_(k) === normAlphaGas_(p); });
  }).concat(entries.filter(function (k) {
    return !preferred.some(function (p) { return normAlphaGas_(k) === normAlphaGas_(p); });
  }));

  for (var t = 0; t < ordered.length; t++) {
    var rows = rawTabs[ordered[t]] || [];
    if (rows.length < 2) continue;
    var headerIdx = -1;
    for (var hi = 0; hi < Math.min(5, rows.length); hi++) {
      if ((rows[hi] || []).some(function (c) { return normAlphaGas_(c) === 'pcdp'; })) {
        headerIdx = hi;
        break;
      }
    }
    if (headerIdx < 0) continue;

    var headers = (rows[headerIdx] || []).map(normAlphaGas_);
    var idxNome = headers.findIndex(function (h) { return h.indexOf('servidor') !== -1 || h === 'nome' || h.indexOf('docente') !== -1; });
    var idxPcdp = headers.findIndex(function (h) { return h === 'pcdp'; });
    var idxProc = headers.findIndex(function (h) { return h.indexOf('processo') !== -1 && h.indexOf('pcdp') === -1; });
    var idxPend = headers.findIndex(function (h) { return h.indexOf('pend') !== -1 || h.indexOf('conclus') !== -1 || h.indexOf('observa') !== -1; });
    var idxPrazo = headers.findIndex(function (h) { return h === 'prazo'; });
    var idxLocal = headers.findIndex(function (h) { return h === 'local'; });
    var idxInst = headers.findIndex(function (h) { return h.indexOf('institui') !== -1; });
    var idxInicio = headers.findIndex(function (h) { return h === 'inicio'; });
    var idxTerm = headers.findIndex(function (h) { return h === 'termino'; });
    var idxTipo = headers.findIndex(function (h) { return h === 'tipo'; });
    if (idxNome < 0 || idxPcdp < 0) continue;

    var out = [];
    var skipped = 0;
    for (var i = headerIdx + 1; i < rows.length; i++) {
      var r = rows[i] || [];
      if (isTestRowForSheetGas_(rows[headerIdx] || [], r)) { skipped++; continue; }
      var doc = canonicalDocNameGas_(stripSiapeSuffixGas_(String(r[idxNome] || '').trim()), aliasMap, docMap);
      var pcdp = String(r[idxPcdp] || '').trim();
      if (!doc || !pcdp) continue;
      var pend = idxPend >= 0 ? String(r[idxPend] || '').trim() : '';
      var status = /conclu/i.test(pend) ? 'Concluído' : (/cancel/i.test(pend) ? 'Cancelado' : (pend ? 'Pendente' : 'Em análise'));
      var tipoRaw = idxTipo >= 0 ? normAlphaGas_(r[idxTipo]) : '';
      var tipo = tipoRaw.indexOf('prorrog') !== -1 ? 'prorrogacao' : (tipoRaw.indexOf('feria') !== -1 ? 'ferias' : (tipoRaw.indexOf('diari') !== -1 ? 'diaria' : 'afastamento'));
      out.push({
        id: 'SCDP-WS-' + (out.length + 1),
        docenteNome: doc,
        tipo: tipo,
        inicio: idxInicio >= 0 ? normIsoDateGas_(r[idxInicio] || '') : '',
        termino: idxTerm >= 0 ? normIsoDateGas_(r[idxTerm] || '') : '',
        pcdp: pcdp,
        numeroSei: idxProc >= 0 ? String(r[idxProc] || '').trim() : '',
        local: idxLocal >= 0 ? String(r[idxLocal] || '').trim() : '',
        instituicao: idxInst >= 0 ? String(r[idxInst] || '').trim() : '',
        pendencia: pend || 'Em acompanhamento',
        status: status,
        enviarDoc: false,
        usufruida: status === 'Concluído',
        observacoes: '',
        prazo: idxPrazo >= 0 ? (normIsoDateGas_(r[idxPrazo] || '') || String(r[idxPrazo] || '').trim()) : '',
        docForaPadrao: false
      });
    }
    return { items: out, skippedTestRows: skipped };
  }
  return { items: [], skippedTestRows: 0 };
}

function parsePlenariasSheetTabsGas_(rawTabs, aliasMap, docMap) {
  var result = {};
  var summaryCols = {
    'PRESENÇAS': true, 'PRESENCAS': true, 'PRESENCA': true,
    'FALTAS': true, 'FALTA': true,
    'JUSTIFICADA': true, 'JUSTIFICADAS': true,
    'AUSENCIA JUSTIFICADA': true, 'AUSÊNCIA JUSTIFICADA': true,
    'FALTAS TOTAIS': true,
    'OBSERVACAO': true, 'OBSERVAÇÃO': true, 'OBS': true,
    'TOTAL': true,
    'FREQ': true, 'FREQUENCIA': true, 'FREQUÊNCIA': true
  };
  var isSummaryDocRow = function (up) {
    return /^(PRESEN[ÇC]AS?|FALTAS|AUS[ÊE]NCIA\s+JUSTIFICADA|FALTAS\s+TOTAIS|TOTAL|LEGENDA)\b/.test(up);
  };
  var detectMotivoCell = function (val) {
    var up = String(val || '').trim().toUpperCase();
    if (up === 'APOSENTADORIA') return 'Aposentadoria';
    if (up === 'REMOÇÃO' || up === 'REMOCAO') return 'Remoção';
    if (up === 'FIM DE CONTRATO') return 'Fim de Contrato';
    return '';
  };

  var tabNames = Object.keys(rawTabs || {});
  for (var t = 0; t < tabNames.length; t++) {
    var tabName = tabNames[t];
    var rows = rawTabs[tabName] || [];
    if (rows.length < 2) continue;

    var headerIdx = -1;
    for (var hi = 0; hi < Math.min(10, rows.length); hi++) {
      var c0 = normAlphaGas_((rows[hi] && rows[hi][0]) || '');
      if (c0 === 'docente' || c0.indexOf('docente ') === 0 || c0.indexOf('professor') !== -1 || c0 === 'nome') {
        headerIdx = hi;
        break;
      }
    }
    if (headerIdx < 0) continue;

    var header = rows[headerIdx] || [];
    var datas = [];
    var dateCols = [];
    var ymTab = String(tabName || '').trim().match(/\b(20\d{2})\b/);
    var yearMatch = ymTab ? ymTab[1] : '';

    for (var c = 1; c < header.length; c++) {
      var label = String(header[c] || '').replace(/\s+/g, ' ').trim();
      if (!label) continue;
      var up = label.toUpperCase();
      if (summaryCols[up]) break;
      if (!yearMatch) {
        var yCol = label.match(/\b(20\d{2})\b/);
        if (yCol) yearMatch = yCol[1];
      }
      datas.push(label);
      dateCols.push({ label: label, col: c });
    }
    if (dateCols.length === 0) continue;

    var anoKey = yearMatch || String(new Date().getFullYear());
    var docentes = [];
    var seenDoc = {};
    var substituto = false;

    for (var r = headerIdx + 1; r < rows.length; r++) {
      var row = rows[r] || [];
      var rawNome = String(row[0] || '').trim();
      if (!rawNome) continue;
      var upNome = rawNome.toUpperCase();
      if (isSummaryDocRow(upNome)) continue;
      if (/^SUBSTITUT[OA]S?\b/.test(upNome)) {
        substituto = true;
        continue;
      }
      var cleaned = stripSiapeSuffixGas_(rawNome);
      if (!cleaned) continue;
      var canonical = canonicalDocNameGas_(cleaned, aliasMap, docMap) || capitalizarPtBrGas_(cleaned);
      var dedupKey = (substituto ? 'S' : 'E') + '|' + normAlphaGas_(canonical);
      if (seenDoc[dedupKey]) continue;
      seenDoc[dedupKey] = true;

      var presencas = {};
      var motivoInativacao = '';
      var inativoDesdeData = '';
      for (var dci = 0; dci < dateCols.length; dci++) {
        var dc = dateCols[dci];
        var cellVal = String(row[dc.col] || '').trim();
        if (cellVal) {
          presencas[dc.label] = cellVal;
          var motivoFound = detectMotivoCell(cellVal);
          if (motivoFound && !motivoInativacao) {
            motivoInativacao = motivoFound;
            inativoDesdeData = dc.label;
          }
        }
      }
      var entry = {
        nome: canonical,
        substituto: substituto,
        presencas: presencas
      };
      if (motivoInativacao) {
        entry.motivoInativacao = motivoInativacao;
        entry.inativoDesdeData = inativoDesdeData;
      }
      docentes.push(entry);
    }

    if (docentes.length === 0) continue;

    var existing = result[anoKey];
    if (existing) {
      var dateSeen = {};
      var mergedDatas = [];
      existing.datas.concat(datas).forEach(function (dt) {
        if (!dateSeen[dt]) { dateSeen[dt] = true; mergedDatas.push(dt); }
      });
      var byKey = {};
      var orderKeys = [];
      existing.docentes.concat(docentes).forEach(function (d) {
        var k = (d.substituto ? 'S' : 'E') + '|' + normAlphaGas_(d.nome);
        if (!byKey[k]) {
          byKey[k] = d;
          orderKeys.push(k);
        } else {
          byKey[k] = {
            nome: byKey[k].nome,
            substituto: byKey[k].substituto,
            inativoEm: d.inativoEm || byKey[k].inativoEm || '',
            inativoDesdeData: d.inativoDesdeData || byKey[k].inativoDesdeData || '',
            motivoInativacao: d.motivoInativacao || byKey[k].motivoInativacao || '',
            presencas: Object.assign({}, byKey[k].presencas || {}, d.presencas || {})
          };
        }
      });
      result[anoKey] = {
        ano: anoKey,
        datas: mergedDatas,
        docentes: orderKeys.map(function (k) { return byKey[k]; })
      };
    } else {
      result[anoKey] = {
        ano: anoKey,
        datas: datas,
        docentes: docentes
      };
    }
  }
  return result;
}

function parseEpigrafeDtsMetaGas_(dtsStr) {
  var s = String(dtsStr || '').trim();
  var numMatch = s.match(/(?:n[º°o]?\s*)(\d{1,4})/i) || s.match(/\b(\d{1,4})\s*\/\s*\d{4}\b/);
  var data = '';
  var meses = {
    janeiro: '01', fevereiro: '02', marco: '03', abril: '04', maio: '05', junho: '06',
    julho: '07', agosto: '08', setembro: '09', outubro: '10', novembro: '11', dezembro: '12'
  };
  var mExt = s.match(/(\d{1,2})[º°]?\s+de\s+([a-zçã]+)\s+de\s+(\d{4})/i);
  if (mExt) {
    var mKey = normAlphaGas_(mExt[2]);
    var mm = meses[mKey];
    if (mm) data = mExt[3] + '-' + mm + '-' + ('0' + mExt[1]).slice(-2);
  }
  if (!data) {
    var br = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (br) data = br[3] + '-' + ('0' + br[2]).slice(-2) + '-' + ('0' + br[1]).slice(-2);
  }
  return { numero: numMatch ? numMatch[1] : '', data: data };
}

function mergeDocenteZeroPiiGas_(docMap, rawName, tipoRaw, ativoRaw, aliasMap, excludedKeys) {
  var canon = canonicalDocNameGas_(rawName, aliasMap);
  var key = normAlphaGas_(canon);
  if (!key || excludedKeys[key] || excludedKeys[normAlphaGas_(rawName)]) return false;
  var isSub = /substit/i.test(String(tipoRaw || '')) || key.indexOf('ethienedapurificacao') === 0;
  var sheetAtivo = !/^(nao|não|inativ|0|false)$/i.test(String(ativoRaw || 'Sim').trim());
  var existing = docMap[key];
  if (existing) {
    existing.nome = canon;
    existing.vinculo = isSub ? 'substituto' : 'efetivo';
    // Preserva inativação manual local (ex.: aposentadoria/remoção/fim de contrato)
    existing.ativo = existing.ativo === false ? false : sheetAtivo;
  } else {
    docMap[key] = {
      id: (isSub ? 'SUB-SYNC-' : 'DOC-SYNC-') + key.replace(/\s+/g, '-').slice(0, 18),
      nome: canon,
      vinculo: isSub ? 'substituto' : 'efetivo',
      depto: 'Serviço Social - SSN',
      cargoGestao: 'nenhum',
      ativo: sheetAtivo
    };
  }
  return true;
}

function syncExternalSheetsTo12Dbs_() {
  var all = dbReadAll12Databases();
  var state = all.state;
  var ids = state.sheetIds || {};
  var aliasMap = state.docenteAliasMap || {};
  var excludedKeys = {};
  (state.docentesExcluidos || []).forEach(function (x) {
    var k = normAlphaGas_(x);
    if (k) excludedKeys[k] = true;
  });
  var excludedDisc = {};
  (state.disciplinasExcluidas || []).forEach(function (x) {
    var c = String(x || '').trim().toUpperCase();
    if (c) excludedDisc[c] = true;
  });

  var docMap = {};
  (state.docentes || []).forEach(function (d) {
    var k = normAlphaGas_(d.nome);
    if (k) docMap[k] = Object.assign({}, d);
  });

  var report = [];
  var importedSummaries = [];
  var dirtyDbs = {};
  var skippedTestTotal = 0;

  var MAPA_COLS = {
    nome: 'Docente', docentes: 'Docente', 'nome do docente': 'Docente', 'nome completo': 'Docente', professor: 'Docente', 'professor(a)': 'Docente', docente: 'Docente',
    periodo: 'Semestre', 'semestre letivo': 'Semestre', 'semestre referencia': 'Semestre', 'periodo letivo': 'Semestre', 'sem.': 'Semestre', semestre: 'Semestre',
    codigo: 'Codigo', cod: 'Codigo', 'cod disciplina': 'Codigo', disciplina: 'Disciplina', turno: 'Turno',
    nucleo: 'Nucleo', 'nucleo de fundamentacao': 'Nucleo', 'outro (especificacao)': 'Outro', outro: 'Outro',
    'disciplina proposta': 'DisciplinaOptativa', 'disciplina optativa': 'DisciplinaOptativa', confirmado: 'Confirmado',
    'possibilidades de orientacao': 'VagasProximoPeriodo', 'vagas no proximo periodo': 'VagasProximoPeriodo', 'vagas proximo periodo': 'VagasProximoPeriodo',
    justificativa: 'Justificativa', orientandos: 'OrientandosGraduacao', 'orientandos (periodo corrente)': 'OrientandosGraduacao',
    'orientandos graduacao (periodo corrente)': 'OrientandosGraduacao', 'orientandos pos-graduacao (periodo corrente)': 'OrientandosPosGraduacao',
    'orientandos pos-graduacao': 'OrientandosPosGraduacao', temas: 'Temas', 'temas de interesse': 'Temas',
    'nucleo/grupo': 'NucleoGrupo', 'nucleo / grupo': 'NucleoGrupo', 'nucleo de pesquisa': 'NucleoGrupo', 'grupo de pesquisa': 'NucleoGrupo',
    pesquisadoras: 'Pesquisadores', 'pesquisadoras/es': 'Pesquisadores', 'pesquisadores/as': 'Pesquisadores', pesquisadores: 'Pesquisadores',
    'docentes externos': 'DocentesExternos', externos: 'DocentesExternos', 'linha de pesquisa': 'LinhasPesquisa', 'linhas de pesquisa': 'LinhasPesquisa',
    'possui bolsistas': 'PossuiBolsistas', 'tipo de bolsa': 'TipoBolsa', tipo: 'Tipo', ativo: 'Ativo', enfase: 'Enfase',
    titulo: 'Titulo', 'titulo da acao': 'Titulo', 'acao de extensao': 'Titulo', 'titulo da acao de extensao': 'Titulo',
    coordenacao: 'Coordenacao', 'coordenacao / equipe': 'Coordenacao', coordenadores: 'Coordenacao', coordenador: 'Coordenacao', equipe: 'Coordenacao',
    'periodo da acao': 'PeriodoAcao', resposta: 'Modalidade', 'modalidade da licenca': 'Modalidade', modalidade: 'Modalidade',
    ano: 'Ano', 'especificacao (outro)': 'Especificacao', especificacao: 'Especificacao', sugestao: 'Sugestao', sugestoes: 'Sugestao',
    cargo: 'Cargo', 'cargo (outro)': 'CargoOutro', 'cargo/funcao': 'CargoFuncao',
    'entrara em licenca no proximo semestre?': 'LicencaProxSemestre', 'licenca proximo semestre': 'LicencaProxSemestre', 'licenca prox. semestre': 'LicencaProxSemestre',
    'substituto - nome': 'SubstitutoNome', nivel: 'Nivel', timestamp: 'Timestamp', chave: 'Chave'
  };

  function safeOpen(extId) {
    if (!extId) return null;
    var clean = String(extId).trim();
    var m = clean.match(/\/d\/([a-zA-Z0-9_-]{12,})/);
    if (m) clean = m[1];
    return SpreadsheetApp.openById(clean);
  }

  // 1. MAPA DE PRODUÇÃO DOCENTE (inclui respostas reais de 2027.1 sem testes e sem PII)
  if (ids.mapaId) {
    try {
      var mapaSs = safeOpen(ids.mapaId);
      var readMapa = function (aliases) {
        var sh = findSheetByAliasesGas_(mapaSs, aliases);
        if (!sh) return { found: false, tab: '', items: [], skippedTestRows: 0 };
        var parsed = matrixToObjsZeroPiiGas_(sh.getDataRange().getDisplayValues(), MAPA_COLS);
        skippedTestTotal += parsed.skippedTestRows;
        return { found: true, tab: sh.getName(), items: parsed.items, skippedTestRows: parsed.skippedTestRows };
      };
      var mDoc = readMapa(['Docentes', '01_CADASTRO_DOCENTES']);
      var mIdent = readMapa(['Identificacao', '03_IDENTIFICACAO', 'Identificação']);
      var mDisc = readMapa(['Disciplinas', '04_DISCIPLINAS', 'Disciplinas_Graduacao']);
      var mOpt = readMapa(['Optativas', '05_OPTATIVAS', 'Interesse_Optativas']);
      var mOri = readMapa(['Orientacao', '06_ORIENTACAO', 'Orientação']);
      var mPesq = readMapa(['Pesquisa', '08_PESQUISA', '08 - PESQUISA', 'Projetos_Pesquisa']);
      var mExt = readMapa(['Extensao', '09_EXTENSAO', '09 - EXTENSAO', 'Acoes_Extensao']);
      var mLic = readMapa(['Licencas', '11_LICENCAS', 'Programacao_Licenca']);
      var mSug = readMapa(['Sugestoes', '10_SUGESTOES', '10 - SUGESTOES']);
      var mVal = readMapa(['Validações', '13_VALIDACOES', 'Validacoes']);
      var mAlert = readMapa(['AlertasConferidos', 'Alertas_Conferidos', 'Alertas']);
      var mSem = readMapa(['Semestres', '00_CONFIG']);

      if (mDoc.items.length) {
        mDoc.items.forEach(function (r) {
          mergeDocenteZeroPiiGas_(docMap, r.Docente, r.Tipo, r.Ativo, aliasMap, excludedKeys);
        });
        dirtyDbs.DB02 = true;
      }

      if (mAlert.found && mAlert.items.length) {
        var alSet = {};
        (state.alertasConferidos || []).forEach(function (id) { if (id) alSet[String(id).trim()] = true; });
        mAlert.items.forEach(function (r) {
          var id = String(r.ID || r.Id || r.AlertaId || r.Chave || r['ID Alerta'] || '').trim();
          var statusRaw = String(r.Status || r.Conferido || 'CONFERIDO').trim();
          if (id && !/^(reabert|nao|não|false|0|pendent)/i.test(statusRaw)) {
            alSet[id] = true;
          }
        });
        state.alertasConferidos = Object.keys(alSet);
        dirtyDbs.DB01 = true;
      }

      var semSet = {};
      var semCounts = {};
      var addSemCount = function (sm) {
        if (/^\d{4}\.[12]$/.test(sm)) {
          semSet[sm] = true;
          semCounts[sm] = (semCounts[sm] || 0) + 1;
        }
      };
      mSem.items.forEach(function (r) {
        var sm = normalizeMapaSemestreGas_(r.Semestre);
        if (/^\d{4}\.[12]$/.test(sm)) semSet[sm] = true;
      });

      var respMap = {};
      var respDiscSeen = {};
      var ensureResp = function (sem, docName, ts) {
        var canon = canonicalDocNameGas_(docName, aliasMap, docMap);
        var dk = normAlphaGas_(canon);
        if (!sem || !dk || excludedKeys[dk]) return null;
        var matched = docMap[dk];
        var display = (matched && matched.nome) || canon;
        var key = sem + '::' + normAlphaGas_(display);
        if (!respMap[key]) {
          respMap[key] = {
            id: 'SHEET-RESP-' + sem + '-' + (Object.keys(respMap).length + 1),
            semestre: sem,
            docenteId: (matched && matched.id) || ('SHEET-' + normAlphaGas_(display).replace(/\s+/g, '').slice(0, 12)),
            docenteNome: display,
            isSubstituto: Boolean(matched && matched.vinculo === 'substituto'),
            diasPreferenciais: [],
            disciplinasSelecionadas: [],
            interesseOptativa: false,
            optativaNucleo: '',
            optativaTurno: '',
            optativaTema: '',
            observacoes: '',
            enviadoEm: ts || new Date().toISOString(),
            origem: 'formulario-publico'
          };
          respDiscSeen[key] = {};
          addSemCount(sem);
        } else if (ts && String(ts) > String(respMap[key].enviadoEm || '')) {
          respMap[key].enviadoEm = ts;
        }
        return respMap[key];
      };

      mIdent.items.forEach(function (r) {
        var sem = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
        var resp = ensureResp(sem, r.Docente, r.Timestamp);
        if (!resp) return;
        if (r.SubstitutoNome) { resp.isSubstituto = true; resp.substitutoNome = r.SubstitutoNome; }
        if (r.CargoFuncao || r.Cargo) resp.cargoFuncao = r.CargoFuncao || r.Cargo;
        if (r.CargoOutro) { resp.cargoOutro = r.CargoOutro; resp.observacoes = r.CargoOutro; }
        if (r.LicencaProxSemestre && !/\.2$/.test(sem)) resp.programacaoLicenca = r.LicencaProxSemestre;
        if (r.Nivel) resp.nivel = r.Nivel;
      });

      var hiddenTccMapa = { SSN00303: true, SSN00304: true, SSN00305: true };
      mDisc.items.forEach(function (r) {
        var sem = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
        var cod = toCodCompletoGas_(r.Codigo || '');
        if (!cod || cod === 'DISPENSADO' || hiddenTccMapa[cod] || excludedDisc[cod]) return;
        var resp = ensureResp(sem, r.Docente, r.Timestamp);
        if (!resp) return;
        var tn = normTurnoFormGas_(r.Turno || 'Vespertino');
        var respKey = sem + '::' + normAlphaGas_(resp.docenteNome);
        var pairKey = cod + '|' + tn;
        if (respDiscSeen[respKey] && respDiscSeen[respKey][pairKey]) return;
        if (respDiscSeen[respKey]) respDiscSeen[respKey][pairKey] = true;
        var diaPref = normDiaGas_(r.Dia || r.DiaPreferido || 'Seg') || 'Seg';
        if (resp.diasPreferenciais.indexOf(diaPref) === -1 && /^(Seg|Ter|Qua|Qui|Sex)$/.test(diaPref)) {
          resp.diasPreferenciais.push(diaPref);
        }
        resp.disciplinasSelecionadas.push({
          codigo: cod,
          nome: String(r.Disciplina || cod).trim(),
          turno: tn,
          diaPreferido: diaPref,
          horarioPreferido: tn === 'Noite' ? '18:00–22:00' : '14:00–18:00'
        });
      });

      var mapaOpt = [];
      mOpt.items.forEach(function (r, idx) {
        var sem = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
        var doc = canonicalDocNameGas_(r.Docente, aliasMap, docMap);
        if (!sem || !doc || excludedKeys[normAlphaGas_(doc)]) return;
        semSet[sem] = true;
        var rec = {
          id: 'SHEET-MOP-' + (idx + 1),
          semestre: sem,
          docente: doc,
          nucleo: r.Nucleo || 'Não tenho interesse',
          outro: r.Outro || '',
          disciplinaOptativa: r.DisciplinaOptativa || r.Disciplina || '',
          turno: normTurnoOptGas_(r.Turno || 'Vespertino'),
          confirmado: /^(sim|true|1)$/i.test(String(r.Confirmado || '').trim()) ? 'Sim' : 'Não'
        };
        mapaOpt.push(rec);
        var resp = respMap[sem + '::' + normAlphaGas_(doc)];
        if (resp && normAlphaGas_(rec.nucleo).indexOf('nao tenho interesse') === -1) {
          resp.interesseOptativa = true;
          resp.optativaNucleo = rec.nucleo;
          resp.optativaTurno = rec.turno;
          resp.optativaTema = rec.disciplinaOptativa || rec.nucleo;
          resp.optativaOutro = rec.outro || '';
        }
      });

      var mapaOri = [];
      mOri.items.forEach(function (r, idx) {
        var sem = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
        var doc = canonicalDocNameGas_(r.Docente, aliasMap, docMap);
        if (!sem || !doc || excludedKeys[normAlphaGas_(doc)]) return;
        semSet[sem] = true;
        mapaOri.push({
          id: 'SHEET-MOR-' + (idx + 1),
          semestre: sem,
          docente: doc,
          vagasProximoPeriodo: r.VagasProximoPeriodo || '0',
          orientandosGraduacao: parseInt(r.OrientandosGraduacao || '0', 10) || 0,
          orientandosPos: parseInt(r.OrientandosPosGraduacao || '0', 10) || 0,
          temas: r.Temas || '',
          justificativa: r.Justificativa || ''
        });
      });

      var mapaPesq = [];
      mPesq.items.forEach(function (r, idx) {
        var sem = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
        var doc = canonicalDocNameGas_(r.Docente, aliasMap, docMap);
        if (!sem || (!doc && !r.NucleoGrupo)) return;
        semSet[sem] = true;
        var pesquisadores = splitListGas_(r.Pesquisadores || doc).map(function (p) { return canonicalDocNameGas_(p, aliasMap, docMap); });
        mapaPesq.push({
          id: 'SHEET-MPQ-' + (idx + 1),
          semestre: sem,
          nucleoGrupo: r.NucleoGrupo || 'Projeto de Pesquisa',
          pesquisadores: pesquisadores.length ? pesquisadores : (doc ? [doc] : []),
          docentesExternos: splitListGas_(r.DocentesExternos || ''),
          linhasPesquisa: r.LinhasPesquisa || '',
          possuiBolsistas: /^sim$/i.test(String(r.PossuiBolsistas || '').trim()) ? 'Sim' : 'Não',
          tipoBolsa: r.TipoBolsa || ''
        });
      });

      var mapaExt = [];
      mExt.items.forEach(function (r, idx) {
        var sem = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
        var doc = canonicalDocNameGas_(r.Docente, aliasMap, docMap);
        if (!sem || (!doc && !r.Titulo)) return;
        semSet[sem] = true;
        var tNorm = normAlphaGas_(r.Tipo || '');
        var coord = splitListGas_(r.Coordenacao || doc).map(function (p) { return canonicalDocNameGas_(p, aliasMap, docMap); });
        mapaExt.push({
          id: 'SHEET-MEX-' + (idx + 1),
          semestre: sem,
          tipo: tNorm.indexOf('programa') !== -1 ? 'Programa' : (tNorm.indexOf('curso') !== -1 ? 'Curso' : 'Projeto'),
          tituloAcao: r.Titulo || 'Ação de Extensão',
          coordenacao: coord.length ? coord : (doc ? [doc] : []),
          docentesExternos: splitListGas_(r.DocentesExternos || ''),
          periodoAcao: r.PeriodoAcao || '',
          possuiBolsistas: /^sim$/i.test(String(r.PossuiBolsistas || '').trim()) ? 'Sim' : 'Não',
          tipoBolsa: r.TipoBolsa || ''
        });
      });

      var mapaLic = [];
      mLic.items.forEach(function (r, idx) {
        var sem = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
        var doc = canonicalDocNameGas_(r.Docente, aliasMap, docMap);
        if (!sem || !doc || excludedKeys[normAlphaGas_(doc)]) return;
        semSet[sem] = true;
        mapaLic.push({
          id: 'SHEET-MLI-' + (idx + 1),
          semestre: sem,
          docente: doc,
          modalidade: r.Modalidade || 'Não informado',
          ano: r.Ano || sem.slice(0, 4),
          especificacao: r.Especificacao || ''
        });
      });

      var mapaSug = [];
      mSug.items.forEach(function (r, idx) {
        var sem = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
        var doc = canonicalDocNameGas_(r.Docente, aliasMap, docMap);
        var txt = String(r.Sugestao || '').trim();
        if (!sem || !doc || !txt || excludedKeys[normAlphaGas_(doc)]) return;
        semSet[sem] = true;
        mapaSug.push({ id: 'SHEET-MSU-' + (idx + 1), semestre: sem, docente: doc, sugestao: txt });
      });

      var isPlaceholderGas_ = function (nm) {
        var nk = normAlphaGas_(nm || '');
        return !nk || nk === 'adefinir' || nk === 'semdocente' || nk === 'semprofessor' || nk === 'naoinformado';
      };
      var entMap = {};
      Object.keys(respMap).forEach(function (k) {
        var rp = respMap[k];
        if (!rp || isPlaceholderGas_(rp.docenteNome)) return;
        entMap[k] = {
          id: 'SHEET-ENT-F-' + (Object.keys(entMap).length + 1),
          semestre: rp.semestre,
          docenteNome: rp.docenteNome,
          origem: 'Formulario',
          cargo: rp.cargoFuncao || 'Não exercendo cargo',
          cargoFuncao: rp.cargoFuncao || '',
          licencaProxSemestre: rp.programacaoLicenca || 'Não',
          dataRegistro: String(rp.enviadoEm || '').slice(0, 10)
        };
      });
      mVal.items.forEach(function (r) {
        var sem = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
        var doc = canonicalDocNameGas_(r.Docente, aliasMap, docMap);
        var dk = normAlphaGas_(doc);
        if (!sem || !dk || isPlaceholderGas_(doc) || excludedKeys[dk]) return;
        addSemCount(sem);
        var eKey = sem + '::' + dk;
        var existingEnt = entMap[eKey];
        entMap[eKey] = {
          id: (existingEnt && existingEnt.id) || ('SHEET-ENT-V-' + (Object.keys(entMap).length + 1)),
          semestre: sem,
          docenteNome: doc,
          origem: existingEnt && existingEnt.origem === 'Formulario' ? 'Formulario' : 'Validacao Manual',
          cargo: r.Cargo || (existingEnt && existingEnt.cargo) || 'Validado manualmente',
          cargoOutro: r.CargoOutro || (existingEnt && existingEnt.cargoOutro) || '',
          cargoFuncao: r.CargoFuncao || (existingEnt && existingEnt.cargoFuncao) || '',
          licencaProxSemestre: (existingEnt && existingEnt.licencaProxSemestre) || 'Não',
          dataRegistro: (existingEnt && existingEnt.dataRegistro) || new Date().toISOString().slice(0, 10)
        };
      });

      if (mIdent.found || mDisc.found) {
        state.respostasFormulario = Object.keys(respMap).map(function (k) { return respMap[k]; });
        dirtyDbs.DB05 = true;
      }
      if (mIdent.found || mVal.found) {
        state.mapaEntregas = Object.keys(entMap).map(function (k) { return entMap[k]; });
        dirtyDbs.DB05 = true;
      }
      if (mOpt.found) { state.mapaOptativas = mapaOpt; dirtyDbs.DB06 = true; }
      if (mOri.found) { state.mapaOrientacoes = mapaOri; dirtyDbs.DB06 = true; }
      if (mPesq.found) { state.mapaPesquisas = mapaPesq; dirtyDbs.DB06 = true; }
      if (mExt.found) { state.mapaExtensoes = mapaExt; dirtyDbs.DB06 = true; }
      if (mLic.found) { state.mapaLicencas = mapaLic; dirtyDbs.DB06 = true; }
      if (mSug.found) { state.mapaSugestoes = mapaSug; dirtyDbs.DB06 = true; }

      state.semestreStatus = state.semestreStatus || {};
      Object.keys(semSet).forEach(function (sm) {
        if (!state.semestreStatus[sm]) state.semestreStatus[sm] = 'rascunho';
      });
      var semsComEnvios = Object.keys(semCounts).sort();
      if (semsComEnvios.length > 0) {
        var semRec = semsComEnvios[semsComEnvios.length - 1];
        state.semestreAtivo = semRec;
        dirtyDbs.DB01 = true;
      }

      var respTotal = (state.respostasFormulario || []).length;
      var skippedMapa = mDoc.skippedTestRows + mIdent.skippedTestRows + mDisc.skippedTestRows + mOpt.skippedTestRows + mOri.skippedTestRows + mPesq.skippedTestRows + mExt.skippedTestRows + mLic.skippedTestRows + mSug.skippedTestRows + mVal.skippedTestRows;
      var mapaSum = 'Mapa (' + respTotal + ' resp., sem. ' + state.semestreAtivo + (skippedMapa ? ', ' + skippedMapa + ' teste(s) ignorado(s)' : '') + ')';
      importedSummaries.push(mapaSum);
      report.push({ key: 'mapaId', label: 'Mapa de Produção Docente', ok: true, rowsRead: respTotal, skippedTestRows: skippedMapa, semestreAtivo: state.semestreAtivo, source: mapaSs.getName(), url: mapaSs.getUrl() });
    } catch (err) {
      report.push({ key: 'mapaId', label: 'Mapa de Produção Docente', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'mapaId', label: 'Mapa de Produção Docente', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  // 2. CADASTROS MESTRES & GEDOC DOCENTES (Zero-PII)
  [['cadId', 'Cadastros Mestres SSN'], ['gedocDocentesId', 'Docentes GEDOC']].forEach(function (pair) {
    var key = pair[0];
    var lbl = pair[1];
    if (!ids[key]) {
      report.push({ key: key, label: lbl, ok: false, skipped: true, detail: 'ID não configurado' });
      return;
    }
    try {
      var cSs = safeOpen(ids[key]);
      var cSh = findSheetByAliasesGas_(cSs, ['Docentes', 'Cadastros', '01_CADASTRO_DOCENTES']) || cSs.getSheets()[0];
      var cParsed = matrixToObjsZeroPiiGas_(cSh ? cSh.getDataRange().getDisplayValues() : [], MAPA_COLS);
      skippedTestTotal += cParsed.skippedTestRows;
      var added = 0;
      cParsed.items.forEach(function (r) {
        var nm = r.Docente || r.Nome || r.Professor || '';
        if (mergeDocenteZeroPiiGas_(docMap, nm, r.Tipo || r.Vinculo, r.Ativo || r.Status, aliasMap, excludedKeys)) added++;
      });
      if (added > 0) dirtyDbs.DB02 = true;
      importedSummaries.push(lbl + ' (' + added + ' doc.)');
      report.push({ key: key, label: lbl, ok: true, rowsRead: added, skippedTestRows: cParsed.skippedTestRows, source: cSs.getName(), url: cSs.getUrl() });
    } catch (err) {
      report.push({ key: key, label: lbl, ok: false, detail: String(err) });
    }
  });
  if (dirtyDbs.DB02) {
    state.docentes = Object.keys(docMap).map(function (k) { return docMap[k]; }).sort(function (a, b) {
      return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR');
    });
  }

  // 3. FILA DE OPTATIVAS & CRITÉRIOS
  if (ids.filaId) {
    try {
      var fSs = safeOpen(ids.filaId);
      var fSh = findSheetByAliasesGas_(fSs, ['Fila de Optativas', 'Fila_Optativas', 'Fila', 'Optativas', 'Lista', 'Página1', 'Pagina1']) || fSs.getSheets()[0];
      var fRawVals = fSh ? fSh.getDataRange().getDisplayValues() : [];
      var fColAliases = {
        ordem: 'Ordem', posicao: 'Ordem', 'posição': 'Ordem', pos: 'Ordem', '#': 'Ordem', 'nº': 'Ordem',
        docente: 'Docente', nome: 'Docente', 'nome do docente': 'Docente', professor: 'Docente', 'docente / nome': 'Docente',
        disciplina: 'Disciplina', 'disciplina proposta': 'Disciplina', 'nome da disciplina': 'Disciplina', optativa: 'Disciplina', 'titulo': 'Disciplina', 'tema': 'Disciplina',
        turno: 'Turno', 'turno preferencial': 'Turno',
        semestre: 'Semestre', 'semestre alvo': 'Semestre', periodo: 'Semestre',
        turma: 'Turma', codigo: 'Turma', 'código': 'Turma',
        status: 'Status', situacao: 'Status', 'situação': 'Status',
        observacao: 'Observacao', 'observação': 'Observacao', observacoes: 'Observacao', 'observações': 'Observacao', obs: 'Observacao',
        historico: 'Historico', 'histórico': 'Historico', prioridade: 'Historico', 'historico / prioridade': 'Historico', 'histórico / prioridade': 'Historico'
      };
      var fParsed = matrixToObjsZeroPiiGas_(fRawVals, fColAliases, true);
      skippedTestTotal += fParsed.skippedTestRows;
      var semDefaultFila = detectSemestreFromContextGas_([fSs.getName(), fSh ? fSh.getName() : ''].concat(fRawVals[0] || []), nextSemestreGas_(state.semestreAtivo));
      var filaClean = fParsed.items.filter(function (r) { return Boolean(r.Docente || r.Disciplina); }).map(function (r, idx) {
        return {
          id: 'FILA-WS-' + (idx + 1),
          ordem: parseInt(String(r.Ordem || (idx + 1)).replace(/\D+/g, ''), 10) || (idx + 1),
          docenteNome: canonicalDocNameGas_(r.Docente || '', aliasMap, docMap),
          disciplinaNome: r.Disciplina || '',
          turnoPreferencial: /noit|noturn/i.test(String(r.Turno || '')) ? 'Noite' : 'Tarde',
          semestreAlvo: normalizeMapaSemestreGas_(r.Semestre || semDefaultFila),
          turmaCodigo: r.Turma || '',
          status: r.Status || 'na_fila',
          historicoPrioridade: r.Historico || '',
          observacao: r.Observacao || ''
        };
      });
      if (filaClean.length) {
        filaClean.sort(function (a, b) { return a.ordem - b.ordem; });
        state.filaOptativas = filaClean;
        dirtyDbs.DB04 = true;
      }
      var cShCrit = findSheetByAliasesGas_(fSs, ['Critérios', 'Criterios', 'Regras']);
      var critCount = 0;
      if (cShCrit) {
        var cParsedCrit = matrixToObjsZeroPiiGas_(cShCrit.getDataRange().getDisplayValues(), {
          codigo: 'Codigo', 'código': 'Codigo', ordem: 'Codigo',
          titulo: 'Titulo', 'título': 'Titulo', regra: 'Titulo', criterio: 'Titulo', 'critério': 'Titulo',
          categoria: 'Categoria', tipo: 'Categoria',
          descricao: 'Descricao', 'descrição': 'Descricao', detalhe: 'Descricao',
          ativo: 'Ativo', status: 'Ativo'
        }, true);
        var critList = cParsedCrit.items.filter(function (cr) { return Boolean(cr.Titulo || cr.Descricao); }).map(function (cr, idx) {
          return {
            id: 'CRIT-WS-' + (idx + 1),
            codigo: cr.Codigo || ('C' + (idx + 1)),
            titulo: cr.Titulo || ('Critério ' + (idx + 1)),
            categoria: cr.Categoria || 'Vigente',
            descricao: cr.Descricao || '',
            ativo: !/^(nao|não|inativ|0|false)$/i.test(String(cr.Ativo || 'SIM').trim())
          };
        });
        if (critList.length) { state.criteriosOptativas = critList; critCount = critList.length; dirtyDbs.DB04 = true; }
      }
      importedSummaries.push('Fila (' + filaClean.length + (critCount ? ', ' + critCount + ' crit.' : '') + ')');
      report.push({ key: 'filaId', label: 'Fila de Optativas', ok: true, rowsRead: filaClean.length + critCount, skippedTestRows: fParsed.skippedTestRows, source: fSs.getName(), url: fSs.getUrl() });
    } catch (err) {
      report.push({ key: 'filaId', label: 'Fila de Optativas', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'filaId', label: 'Fila de Optativas', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  // 4. AFASTAMENTOS (1:1 com parseAfastamentosSheetTabs — lê TODAS as abas e equaliza nomes completos)
  if (ids.afastId) {
    try {
      var aSs = safeOpen(ids.afastId);
      var aRawTabs = {};
      aSs.getSheets().forEach(function (sh) {
        var nm = sh.getName();
        if (nm === 'Afastamentos_Mestre_Sync') return;
        aRawTabs[nm] = sh.getDataRange().getDisplayValues();
      });
      var aParsed = parseAfastamentosSheetTabsGas_(aRawTabs, aliasMap, docMap);
      skippedTestTotal += aParsed.skippedTestRows;
      if (aParsed.items.length) { state.afastamentos = aParsed.items; dirtyDbs.DB04 = true; }
      importedSummaries.push('Afastamentos (' + aParsed.items.length + ')');
      report.push({ key: 'afastId', label: 'Afastamentos Docentes', ok: true, rowsRead: aParsed.items.length, skippedTestRows: aParsed.skippedTestRows, source: aSs.getName(), url: aSs.getUrl() });
    } catch (err) {
      report.push({ key: 'afastId', label: 'Afastamentos Docentes', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'afastId', label: 'Afastamentos Docentes', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  // 5. PROCESSOS SEI (1:1 com parseSeiSheetMatrix — preserva todas as colunas de fluxo, ciências e histórico)
  if (ids.seiId) {
    try {
      var sSs = safeOpen(ids.seiId);
      var sSh = findSheetByAliasesGas_(sSs, ['Processos', 'SEI', 'Página1', 'Pagina1']) || sSs.getSheets()[0];
      var sParsed = parseSeiSheetMatrixGas_(sSh ? sSh.getDataRange().getDisplayValues() : []);
      skippedTestTotal += sParsed.skippedTestRows;
      if (sParsed.items.length) { state.sei = sParsed.items; dirtyDbs.DB07 = true; }
      importedSummaries.push('SEI (' + sParsed.items.length + ')');
      report.push({ key: 'seiId', label: 'Processos SEI', ok: true, rowsRead: sParsed.items.length, skippedTestRows: sParsed.skippedTestRows, source: sSs.getName(), url: sSs.getUrl() });
    } catch (err) {
      report.push({ key: 'seiId', label: 'Processos SEI', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'seiId', label: 'Processos SEI', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  // 6. SCDP (1:1 com parseScdpSheetTabs — prioriza ATG1 / Processos / Afastamentos / Processos Docentes)
  if (ids.scdpId) {
    try {
      var scSs = safeOpen(ids.scdpId);
      var scRawTabs = {};
      scSs.getSheets().slice(0, 4).forEach(function (sh) {
        var nm = sh.getName();
        if (nm === 'SCDP_Mestre_Sync') return;
        scRawTabs[nm] = sh.getDataRange().getDisplayValues();
      });
      var scParsed = parseScdpSheetTabsGas_(scRawTabs, aliasMap, docMap);
      skippedTestTotal += scParsed.skippedTestRows;
      if (scParsed.items.length) { state.scdp = scParsed.items; dirtyDbs.DB07 = true; }
      importedSummaries.push('SCDP (' + scParsed.items.length + ')');
      report.push({ key: 'scdpId', label: 'SCDP Diárias & Passagens', ok: true, rowsRead: scParsed.items.length, skippedTestRows: scParsed.skippedTestRows, source: scSs.getName(), url: scSs.getUrl() });
    } catch (err) {
      report.push({ key: 'scdpId', label: 'SCDP Diárias & Passagens', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'scdpId', label: 'SCDP Diárias & Passagens', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  // 7. DTS (1:1 com parseDtsSheetTabs — varre todas as abas e remove parênteses vazios "()")
  if (ids.dtsId) {
    try {
      var dSs = safeOpen(ids.dtsId);
      var dSheets = dSs.getSheets().filter(function (sh) { return sh.getName() !== 'DTS_Mestre_Sync'; });
      var dList = [];
      var dSkipped = 0;
      for (var dsi = 0; dsi < dSheets.length; dsi++) {
        var dRows = dSheets[dsi].getDataRange().getDisplayValues() || [];
        var dHeaderIdx = -1;
        for (var dh = 0; dh < Math.min(10, dRows.length); dh++) {
          var hdrNorm = (dRows[dh] || []).map(normKeyGas_);
          var hasDtsCol = hdrNorm.some(function (h) { return h.indexOf('dts') !== -1; });
          var hasAssuntoCol = hdrNorm.some(function (h) { return h === 'assunto' || h.indexOf('assunto') !== -1; });
          if (hasDtsCol && hasAssuntoCol) { dHeaderIdx = dh; break; }
        }
        if (dHeaderIdx < 0) continue;
        var dHdrRaw = dRows[dHeaderIdx] || [];
        var dHdr = dHdrRaw.map(normKeyGas_);
        var cDts = dHdr.findIndex(function (h) { return h.indexOf('dts') !== -1 && h.indexOf('ssn') !== -1; });
        if (cDts < 0) cDts = dHdr.findIndex(function (h) { return h === 'dts' || h.indexOf('epigrafe') !== -1; });
        var cNum = dHdr.findIndex(function (h) { return h === 'numero' || h === 'num'; });
        var cAss = dHdr.findIndex(function (h) { return h === 'assunto' || h.indexOf('assunto') !== -1; });
        var cInt = dHdr.findIndex(function (h) { return h.indexOf('interessado') !== -1; });
        var cMem = dHdr.findIndex(function (h) { return h.indexOf('membro') !== -1 || h.indexOf('composic') !== -1; });
        var cCtrl = dHdr.findIndex(function (h) { return h.indexOf('controle') !== -1 || h === 'status'; });
        var cTipo = dHdr.findIndex(function (h) { return h === 'tipo'; });
        var cData = dHdr.findIndex(function (h) { return h === 'data'; });
        for (var di = dHeaderIdx + 1; di < dRows.length; di++) {
          var dr = dRows[di] || [];
          if (isTestRowForSheetGas_(dHdrRaw, dr)) { dSkipped++; continue; }
          var dtsStr = cDts >= 0 ? String(dr[cDts] || '').trim() : '';
          var assStr = cAss >= 0 ? String(dr[cAss] || '').trim() : '';
          if (!dtsStr && !assStr) continue;
          var memClean = cMem >= 0
            ? String(dr[cMem] || '').replace(/\(\s*\)/g, '').replace(/[ \t]{2,}/g, ' ').trim()
            : '';
          var metaD = parseEpigrafeDtsMetaGas_(dtsStr);
          dList.push({
            id: 'DTS-WS-' + (di + 1),
            dts: dtsStr || ('DTS SSN Nº ' + (cNum >= 0 && dr[cNum] ? dr[cNum] : (dList.length + 1))),
            numero: (cNum >= 0 && String(dr[cNum] || '').trim()) || metaD.numero || '',
            assunto: assStr,
            interessado: (cInt >= 0 && String(dr[cInt] || '').trim()) || 'Departamento de Serviço Social de Niterói (SSN)',
            membros: memClean,
            controle: normDtsControleGas_(cCtrl >= 0 ? dr[cCtrl] : ''),
            tipo: (cTipo >= 0 && String(dr[cTipo] || '').trim()) || (memClean ? 'comissao' : 'docente'),
            data: normIsoDateGas_((cData >= 0 && dr[cData]) || metaD.data || ''),
            ordemRegistro: di
          });
        }
        if (dList.length > 0) break;
      }
      skippedTestTotal += dSkipped;
      if (dList.length) { state.dtsPublicacoes = dList; dirtyDbs.DB08 = true; }
      importedSummaries.push('DTS (' + dList.length + ')');
      report.push({ key: 'dtsId', label: 'DTS & Comissões', ok: true, rowsRead: dList.length, skippedTestRows: dSkipped, source: dSs.getName(), url: dSs.getUrl() });
    } catch (err) {
      report.push({ key: 'dtsId', label: 'DTS & Comissões', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'dtsId', label: 'DTS & Comissões', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  // 8. PATRIMÔNIO & COMPRAS (restrito a Sala 516 e Sala da Chefia SSN)
  if (ids.patrimonioId) {
    try {
      var pSs = safeOpen(ids.patrimonioId);
      var pSh = findSheetByAliasesGas_(pSs, ['Patrim', 'Bens', 'Página1', 'Pagina1']) || pSs.getSheets()[0];
      var pParsed = matrixToObjsZeroPiiGas_(pSh ? pSh.getDataRange().getDisplayValues() : [], {
        tipo: 'Tipo', descricao: 'Descricao', item: 'Descricao', tombamento: 'Tombamento',
        local: 'Local', sala: 'Local', ano: 'Ano', conservacao: 'Conservacao', status: 'Status',
        entrega: 'Status', observacao: 'Observacao', quantidade: 'Qtd', qtd: 'Qtd'
      });
      skippedTestTotal += pParsed.skippedTestRows;
      var bens = [];
      var compras = [];
      pParsed.items.forEach(function (r, idx) {
        var isCompra = /compra/i.test(String(r.Tipo || '')) || (!r.Tombamento && !r.Local && r.Ano && r.Descricao);
        if (isCompra) {
          compras.push({
            id: 'CMP-WS-' + (idx + 1),
            ano: r.Ano || String(new Date().getFullYear()),
            item: r.Descricao || 'Item',
            unidade: 'Unid.',
            qtdSolicitada: parseInt(r.Qtd || '1', 10) || 1,
            qtdRecebida: 0,
            statusEntrega: r.Status || 'Pendente',
            observacao: r.Observacao || ''
          });
        } else if (r.Descricao || r.Tombamento) {
          var loc = /chefia/i.test(String(r.Local || '')) ? 'Sala da Chefia SSN' : 'Sala 516';
          bens.push({
            id: 'PAT-WS-' + (idx + 1),
            tombamento: r.Tombamento || ('S/T-' + (idx + 1)),
            descricao: r.Descricao || 'Bem patrimonial',
            local: loc,
            estadoConservacao: r.Conservacao || 'Normal',
            observacao: r.Observacao || ''
          });
        }
      });
      if (bens.length) { state.patrimonioBens = bens; dirtyDbs.DB11 = true; }
      if (compras.length) { state.patrimonioCompras = compras; dirtyDbs.DB11 = true; }
      importedSummaries.push('Patrimônio (' + bens.length + ' bens, ' + compras.length + ' compras)');
      report.push({ key: 'patrimonioId', label: 'Patrimônio & Compras', ok: true, rowsRead: bens.length + compras.length, skippedTestRows: pParsed.skippedTestRows, source: pSs.getName(), url: pSs.getUrl() });
    } catch (err) {
      report.push({ key: 'patrimonioId', label: 'Patrimônio & Compras', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'patrimonioId', label: 'Patrimônio & Compras', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  // 9. BASE INTEGRADA (Aulas/Grade), EMENTAS, FUNCIONAL, PLENÁRIAS (somente quando IDs estiverem preenchidos)
  if (ids.baseId) {
    try {
      var bSs = safeOpen(ids.baseId);
      var bSh = findSheetByAliasesGas_(bSs, ['Aulas', 'Grade', 'Alocacoes']);
      if (bSh) {
        var bParsed = matrixToObjsZeroPiiGas_(bSh.getDataRange().getDisplayValues(), {
          semestre: 'Semestre', docente: 'Docente', codigo: 'Codigo', disciplina: 'Disciplina',
          turma: 'Turma', dia: 'Dia', horario: 'Horario', turno: 'Turno', sala: 'Sala', ch: 'Ch', alunos: 'Alunos'
        });
        skippedTestTotal += bParsed.skippedTestRows;
        var gradeList = [];
        var gradeSeen = {};
        bParsed.items.forEach(function (r, idx) {
          if (!r.Codigo && !r.Disciplina) return;
          var semG = normalizeMapaSemestreGas_(r.Semestre || state.semestreAtivo);
          var codG = toCodCompletoGas_(r.Codigo || '');
          var docCanonG = canonicalDocNameGas_(r.Docente || '', aliasMap, docMap);
          var docKeyG = normAlphaGas_(docCanonG);
          var matchedDocG = docMap[docKeyG];
          var diaG = normDiaGas_(r.Dia || 'Seg') || 'Seg';
          var turno = /noit|noturn/i.test(String(r.Turno || r.Horario || '')) ? 'Noite' : 'Tarde';
          var horG = String(r.Horario || (turno === 'Noite' ? '18-22' : '14-18')).trim();
          var turmaG = String(r.Turma || 'A1').trim();
          var dedupKeyG = [semG, codG, turmaG, diaG, horG, docKeyG].join('|');
          if (gradeSeen[dedupKeyG]) return;
          gradeSeen[dedupKeyG] = true;
          var salaRawG = String(r.Sala || '').trim();
          var salaNormG = normAlphaGas_(salaRawG);
          var isSemSalaG = !salaRawG || salaRawG === '-' || salaNormG === 'sem sala' || salaNormG === 'semsala' || salaNormG === 'a definir' || salaNormG === 'virtual' || salaNormG === 'sala virtual';
          gradeList.push({
            id: 'AL-WS-' + (idx + 1),
            semestre: semG,
            docenteId: (matchedDocG && matchedDocG.id) || '',
            docenteNome: docCanonG,
            disciplinaCodigo: codG || String(r.Codigo || '').toUpperCase(),
            disciplinaNome: r.Disciplina || codG || r.Codigo,
            turma: turmaG,
            dia: diaG,
            horario: horG,
            turno: turno,
            chSemanal: parseInt(r.Ch || '4', 10) || 4,
            salaId: isSemSalaG ? 'SEM-SALA' : normalizeSalaIdGas_(salaRawG, state.salas),
            alunosPrevistos: parseInt(r.Alunos || '0', 10) || 0,
            isOptativa: /^opt/i.test(String(r.Tipo || ''))
          });
        });
        if (gradeList.length) { state.alocacoesGrade = gradeList; dirtyDbs.DB03 = true; }
        importedSummaries.push('Base/Grade (' + gradeList.length + ' aulas)');
        report.push({ key: 'baseId', label: 'Planejamento Base (Grade)', ok: true, rowsRead: gradeList.length, skippedTestRows: bParsed.skippedTestRows, source: bSs.getName(), url: bSs.getUrl() });
      } else {
        report.push({ key: 'baseId', label: 'Planejamento Base (Grade)', ok: true, rowsRead: 0, detail: 'Aba Aulas/Grade não encontrada', source: bSs.getName() });
      }
      // Projeção (auto-detecta semestre pelo nome da aba/cabeçalho ou próximo semestre)
      var pShProj = findSheetByAliasesGas_(bSs, ['Projeção', 'Projecao', 'Projecoes', 'Projeções', 'Demanda']);
      if (pShProj) {
        var projVals = pShProj.getDataRange().getDisplayValues();
        var semProjDef = detectSemestreFromContextGas_([pShProj.getName(), bSs.getName()].concat((projVals[0] || [])), nextSemestreGas_(state.semestreAtivo));
        var prParsed = matrixToObjsZeroPiiGas_(projVals, {
          semestre: 'Semestre', codigo: 'Codigo', 'código': 'Codigo', coddisc: 'Codigo',
          disciplina: 'Disciplina', 'nome da disciplina': 'Disciplina',
          turno: 'Turno', alunos: 'Alunos', 'alunos estimados': 'Alunos', demanda: 'Alunos',
          turmas: 'Turmas', 'turmas planejadas': 'Turmas'
        }, true);
        var projList = prParsed.items.filter(function (r) { return Boolean(r.Codigo || r.Disciplina); }).map(function (r, idx) {
          return {
            id: 'PRJ-WS-' + (idx + 1),
            semestre: normalizeMapaSemestreGas_(r.Semestre || semProjDef),
            disciplinaCodigo: toCodCompletoGas_(r.Codigo || ''),
            disciplinaNome: r.Disciplina || r.Codigo || '',
            turno: /noit|noturn/i.test(String(r.Turno || '')) ? 'Noite' : 'Tarde',
            alunosEstimados: parseInt(String(r.Alunos || '0').replace(/\D+/g, ''), 10) || 0,
            turmasPlanejadas: parseInt(String(r.Turmas || '1').replace(/\D+/g, ''), 10) || 1
          };
        });
        if (projList.length) {
          var existingOtherSem = (state.projecoes || []).filter(function (ex) {
            return !projList.some(function (np) { return np.semestre === ex.semestre; });
          });
          state.projecoes = existingOtherSem.concat(projList);
          dirtyDbs.DB03 = true;
          importedSummaries.push('Projeções ' + semProjDef + ' (' + projList.length + ')');
        }
      }
    } catch (err) {
      report.push({ key: 'baseId', label: 'Planejamento Base (Grade)', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'baseId', label: 'Planejamento Base (Grade)', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  if (ids.ementasId) {
    try {
      var emSs = safeOpen(ids.ementasId);
      var emSh = findSheetByAliasesGas_(emSs, ['Ementas', 'Página1', 'Pagina1']) || emSs.getSheets()[0];
      var emRows = emSh ? emSh.getDataRange().getDisplayValues() : [];
      var deliveredSet = {};
      (state.ementas || []).forEach(function (ex) {
        if (ex.enviou === 'Sim') {
          var exKey = normalizeMapaSemestreGas_(ex.semestre) + '|' + String(ex.turma || '').trim().toUpperCase() + '|' + normAlphaGas_(canonicalDocNameGas_(ex.docente, aliasMap, docMap)) + '|' + toCodCompletoGas_(ex.coddisc);
          deliveredSet[exKey] = ex.modelo === 'Sim' ? 'Sim' : 'Não';
        }
      });
      var emList = [];
      var emSeen = {};
      var emSkipped = 0;
      if (emRows.length >= 2) {
        var emHdrRaw = emRows[0] || [];
        var emHdr = emHdrRaw.map(normKeyGas_);
        var emColSem = emHdr.findIndex(function (h) { return h.indexOf('semestre') !== -1; });
        var emColTurma = emHdr.findIndex(function (h) { return h.indexOf('turma') !== -1; });
        var emColDoc = emHdr.findIndex(function (h) { return h.indexOf('docente') !== -1 || h === 'professor'; });
        var emColCod = emHdr.findIndex(function (h) { return (h.indexOf('coddisc') !== -1 || h.indexOf('cod_disc') !== -1 || (h.indexOf('cod') !== -1 && h.indexOf('turma') === -1)); });
        var emColNome = emHdr.findIndex(function (h) { return (h.indexOf('nomedisc') !== -1 || h.indexOf('nome_disc') !== -1 || (h.indexOf('disciplina') !== -1 && h.indexOf('cod') === -1)); });
        var emColEnv = emHdr.findIndex(function (h) { return h.indexOf('envi') !== -1; });
        var emColMod = emHdr.findIndex(function (h) { return h.indexOf('model') !== -1; });
        // Fallback posicional oficial (Col 3 = SIAPE ignorado)
        var usePos = (emColCod < 0 && emColNome < 0 && emHdrRaw.length >= 7);
        for (var ei = 1; ei < emRows.length; ei++) {
          var er = emRows[ei] || [];
          if (isTestRowForSheetGas_(emHdrRaw, er)) { emSkipped++; continue; }
          var eSem = normalizeMapaSemestreGas_(usePos ? er[0] : (emColSem >= 0 ? er[emColSem] : state.semestreAtivo));
          var eTurmaRaw = String(usePos ? (er[1] || '') : (emColTurma >= 0 ? (er[emColTurma] || '') : '')).trim();
          var eDoc = canonicalDocNameGas_(stripSiapeGas_(usePos ? er[2] : (emColDoc >= 0 ? er[emColDoc] : '')), aliasMap, docMap);
          var eCodRaw = String(usePos ? (er[4] || '') : (emColCod >= 0 ? (er[emColCod] || '') : '')).trim();
          var eNomeRaw = String(usePos ? (er[5] || '') : (emColNome >= 0 ? (er[emColNome] || '') : '')).trim();
          if (!eCodRaw && !eNomeRaw) continue;
          var eNorm = normalizeEmentaRecordGas_(eCodRaw, eNomeRaw, eTurmaRaw, state.disciplinasCatalogo, state.alocacoesGrade);
          var eCod = eNorm.coddisc;
          var eTurma = eNorm.turma;
          var eNomeRes = eNorm.nomedisc;
          var eKey = eSem + '|' + eTurma.toUpperCase() + '|' + normAlphaGas_(eDoc) + '|' + eCod;
          if (emSeen[eKey]) continue;
          emSeen[eKey] = true;
          var rawEnv = String(usePos ? (er[6] || '') : (emColEnv >= 0 ? (er[emColEnv] || '') : '')).trim();
          var rawMod = String(usePos ? (er[7] || '') : (emColMod >= 0 ? (er[emColMod] || '') : '')).trim();
          var envFinal = (/^sim$/i.test(rawEnv) || deliveredSet[eKey] !== undefined) ? 'Sim' : 'Não';
          var modFinal = envFinal === 'Sim' && (/^sim$/i.test(rawMod) || deliveredSet[eKey] === 'Sim') ? 'Sim' : 'Não';
          emList.push({
            id: 'EM-WS-' + (ei + 1),
            semestre: eSem,
            docente: eDoc,
            turma: eTurma,
            coddisc: eCod,
            nomedisc: eNomeRes,
            enviou: envFinal,
            modelo: modFinal
          });
        }
      }
      skippedTestTotal += emSkipped;
      if (emList.length) { state.ementas = emList; dirtyDbs.DB09 = true; }
      importedSummaries.push('Ementas (' + emList.length + ')');
      report.push({ key: 'ementasId', label: 'Ementas & Planos', ok: true, rowsRead: emList.length, skippedTestRows: emSkipped, source: emSs.getName(), url: emSs.getUrl() });
    } catch (err) {
      report.push({ key: 'ementasId', label: 'Ementas & Planos', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'ementasId', label: 'Ementas & Planos', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  if (ids.funcionalId) {
    try {
      var fnSs = safeOpen(ids.funcionalId);
      var fnSh = findSheetByAliasesGas_(fnSs, ['Funcional', 'Progressao', 'Página1', 'Pagina1']) || fnSs.getSheets()[0];
      var fnRows = fnSh ? fnSh.getDataRange().getDisplayValues() : [];
      var fnHeaderIdx = -1;
      for (var fh = 0; fh < Math.min(6, fnRows.length); fh++) {
        if ((fnRows[fh] || []).some(function (c) { return normAlphaGas_(c) === 'docente'; })) { fnHeaderIdx = fh; break; }
      }
      var fnList = [];
      var fnSkipped = 0;
      if (fnRows.length >= 2) {
        var fStart = fnHeaderIdx >= 0 ? fnHeaderIdx + 1 : 1;
        var fHdrRaw = fnRows[fnHeaderIdx >= 0 ? fnHeaderIdx : 0] || [];
        var fHdr = fHdrRaw.map(normKeyGas_);
        var cFnNome = fHdr.findIndex(function (h) { return h === 'docente' || h === 'nome'; });
        var cFnNiv = fHdr.findIndex(function (h) { return h.indexOf('nivelatual') !== -1 || h === 'nivel' || h.indexOf('atual') !== -1; });
        var cFnProxNiv = fHdr.findIndex(function (h) { return h.indexOf('proximonivel') !== -1 || h.indexOf('proxnivel') !== -1; });
        var cFnUlt = fHdr.findIndex(function (h) { return h.indexOf('ultima') !== -1; });
        var cFnProx = fHdr.findIndex(function (h) { return h.indexOf('proximaprog') !== -1 || h === 'proxima'; });
        var cFnVenc = fHdr.findIndex(function (h) { return h.indexOf('venciment') !== -1 || h.indexOf('situac') !== -1 || h === 'status'; });
        if (cFnNome < 0) cFnNome = 0;
        if (cFnNiv < 0) cFnNiv = 1;
        if (cFnProxNiv < 0) cFnProxNiv = 2;
        if (cFnUlt < 0) cFnUlt = 3;
        if (cFnProx < 0) cFnProx = 4;
        if (cFnVenc < 0) cFnVenc = 5;
        for (var fi = fStart; fi < fnRows.length; fi++) {
          var fr = fnRows[fi] || [];
          if (isTestRowForSheetGas_(fHdrRaw, fr)) { fnSkipped++; continue; }
          var rawNomeFn = stripSiapeGas_(String(fr[cFnNome] || '').trim());
          if (!rawNomeFn) continue;
          var nivAtual = String(fr[cFnNiv] || '').trim();
          fnList.push({
            id: 'FN-WS-' + (fnList.length + 1),
            nome: canonicalDocNameGas_(rawNomeFn, aliasMap, docMap),
            nivelAtual: nivAtual,
            proximoNivel: String(fr[cFnProxNiv] || '').trim(),
            ultimaProgr: normalizarMesAnoGas_(fr[cFnUlt] || ''),
            proximaProgr: normalizarMesAnoGas_(fr[cFnProx] || ''),
            vencimento: normFuncionalVencimentoGas_(fr[cFnVenc] || '', nivAtual)
          });
        }
      }
      skippedTestTotal += fnSkipped;
      if (fnList.length) { state.funcional = fnList; dirtyDbs.DB09 = true; }
      importedSummaries.push('Funcional (' + fnList.length + ')');
      report.push({ key: 'funcionalId', label: 'Funcional & Progressões', ok: true, rowsRead: fnList.length, skippedTestRows: fnSkipped, source: fnSs.getName(), url: fnSs.getUrl() });
    } catch (err) {
      report.push({ key: 'funcionalId', label: 'Funcional & Progressões', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'funcionalId', label: 'Funcional & Progressões', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  if (ids.plenariasId) {
    try {
      var plSs = safeOpen(ids.plenariasId);
      var plSheets = plSs.getSheets();
      var plRawTabs = {};
      for (var psi = 0; psi < plSheets.length; psi++) {
        var plSh = plSheets[psi];
        var plTabName = plSh.getName();
        if (plTabName === 'Plenarias_Mestre_Sync') continue;
        plRawTabs[plTabName] = plSh.getDataRange().getDisplayValues();
      }
      var parsedPlen = parsePlenariasSheetTabsGas_(plRawTabs, aliasMap, docMap);
      var parsedYears = Object.keys(parsedPlen);
      var totalPlenDocRows = 0;
      var totalPlenDates = 0;
      if (parsedYears.length > 0) {
        var mergedPlen = Object.assign({}, state.plenarias || {});
        parsedYears.forEach(function (yrKey) {
          var incomingPlen = parsedPlen[yrKey];
          totalPlenDocRows += incomingPlen.docentes.length;
          totalPlenDates += incomingPlen.datas.length;
          var prevYear = (state.plenarias || {})[yrKey];
          if (!prevYear) {
            mergedPlen[yrKey] = incomingPlen;
          } else {
            var prevByDoc = {};
            (prevYear.docentes || []).forEach(function (pd) {
              var pk = normAlphaGas_(pd.nome);
              if (pk && !prevByDoc[pk]) prevByDoc[pk] = pd;
            });
            var mergedDocs = incomingPlen.docentes.map(function (pd) {
              var pKey = normAlphaGas_(pd.nome);
              var prevDoc = prevByDoc[pKey];
              if (!prevDoc) return pd;
              return {
                nome: pd.nome,
                substituto: pd.substituto,
                inativoEm: pd.inativoEm || prevDoc.inativoEm || '',
                inativoDesdeData: pd.inativoDesdeData || prevDoc.inativoDesdeData || '',
                motivoInativacao: pd.motivoInativacao || prevDoc.motivoInativacao || '',
                presencas: Object.assign({}, prevDoc.presencas || {}, pd.presencas || {})
              };
            });
            var incomingKeys = {};
            incomingPlen.datas.forEach(function (dt) { incomingKeys[dt] = true; });
            (prevYear.datas || []).forEach(function (dt) {
              if (!incomingKeys[dt]) { incomingPlen.datas.push(dt); incomingKeys[dt] = true; }
            });
            mergedPlen[yrKey] = {
              ano: incomingPlen.ano,
              datas: incomingPlen.datas,
              docentes: mergedDocs
            };
          }
        });
        state.plenarias = mergedPlen;
        dirtyDbs.DB09 = true;
        importedSummaries.push('Plenárias (' + parsedYears.length + ' ano(s), ' + totalPlenDocRows + ' reg.)');
        report.push({
          key: 'plenariasId',
          label: 'Plenárias Departamentais',
          ok: true,
          rowsRead: totalPlenDocRows,
          detail: parsedYears.length + ' ano(s) · ' + totalPlenDates + ' reunião(ões)',
          source: plSs.getName(),
          url: plSs.getUrl()
        });
      } else {
        report.push({
          key: 'plenariasId',
          label: 'Plenárias Departamentais',
          ok: true,
          rowsRead: 0,
          detail: 'Conectada (' + plSheets.length + ' abas, sem cabeçalho Docente/datas)',
          source: plSs.getName(),
          url: plSs.getUrl()
        });
      }
    } catch (err) {
      report.push({ key: 'plenariasId', label: 'Plenárias Departamentais', ok: false, detail: String(err) });
    }
  } else {
    report.push({ key: 'plenariasId', label: 'Plenárias Departamentais', ok: false, skipped: true, detail: 'ID não configurado' });
  }

  var nowIso = new Date().toISOString();
  state.atividadesRecentes = [
    {
      id: 'ACT-SYNC-' + Date.now(),
      timestamp: nowIso,
      regra: 'Planilha → Sistema & Planilha Mestre',
      detalhe: (importedSummaries.length ? importedSummaries.join(' · ') : 'Sem novos registros') + (skippedTestTotal ? (' · ' + skippedTestTotal + ' teste(s) filtrado(s)') : ''),
      ator: 'Sistema Integrado SSN',
      modulo: 'workspace'
    }
  ].concat((state.atividadesRecentes || []).slice(0, 29));
  dirtyDbs.DB06 = true;

  // Grava TODOS os domínios atualizados na Planilha Mestre (DB01..DB12)
  var targetDbs = Object.keys(dirtyDbs);
  var syncRes = dbSyncDomains(state, targetDbs);
  var refreshed = dbReadAll12Databases();

  try {
    var propsSync = PropertiesService.getScriptProperties();
    propsSync.setProperty('SSN_LAST_AUTO_SYNC_AT', nowIso);
    propsSync.setProperty(
      'SSN_LAST_AUTO_SYNC_SUMMARY',
      (importedSummaries.length ? importedSummaries.join(' · ') : 'Sem novos registros') +
      (skippedTestTotal ? (' · ' + skippedTestTotal + ' teste(s) ignorado(s)') : '')
    );
  } catch (propErr) { Logger.log('Aviso salvar SSN_LAST_AUTO_SYNC: ' + propErr); }

  return {
    ok: true,
    report: report,
    importedSummaries: importedSummaries,
    skippedTestRows: skippedTestTotal,
    semestreAtivo: state.semestreAtivo,
    syncedDbs: targetDbs,
    counts: refreshed.counts || syncRes.counts,
    syncedAt: nowIso,
    state: refreshed.state
  };
}

function push12DbsToExternalSheets_() {
  var all = dbReadAll12Databases();
  var state = all.state;
  var ids = state.sheetIds || {};
  var results = [];
  var targets = [
    { db: 'DB02', sheetId: ids.cadId, targetTab: 'Cadastros_Mestre_Sync', label: 'Cadastros Mestres' },
    { db: 'DB03', sheetId: ids.baseId, targetTab: 'Grade_Mestre_Sync', label: 'Planejamento Base (Grade)' },
    { db: 'DB04', sheetId: ids.filaId, targetTab: 'Fila_Mestre_Sync', label: 'Fila de Optativas' },
    { db: 'DB04', sheetId: ids.afastId, targetTab: 'Afastamentos_Mestre_Sync', label: 'Afastamentos & Licenças' },
    { db: 'DB05', sheetId: ids.mapaId, targetTab: 'Mapa_Mestre_Sync', label: 'Mapa de Produção' },
    { db: 'DB07', sheetId: ids.seiId, targetTab: 'SEI_Mestre_Sync', label: 'Processos SEI' },
    { db: 'DB07', sheetId: ids.scdpId, targetTab: 'SCDP_Mestre_Sync', label: 'SCDP Diárias & Passagens' },
    { db: 'DB08', sheetId: ids.dtsId, targetTab: 'DTS_Mestre_Sync', label: 'DTS & Comissões' },
    { db: 'DB09', sheetId: ids.plenariasId, targetTab: 'Plenarias_Mestre_Sync', label: 'Plenárias' },
    { db: 'DB09', sheetId: ids.ementasId, targetTab: 'Ementas_Mestre_Sync', label: 'Ementas' },
    { db: 'DB09', sheetId: ids.funcionalId, targetTab: 'Funcional_Mestre_Sync', label: 'Funcional' },
    { db: 'DB11', sheetId: ids.patrimonioId, targetTab: 'Patrimonio_Mestre_Sync', label: 'Patrimônio & Compras' }
  ];

  var ss = getMasterSpreadsheet_();
  targets.forEach(function (t) {
    if (!t.sheetId) {
      results.push({ db: t.db, label: t.label, skipped: true });
      return;
    }
    try {
      var spec = getDbSpecByKeyOrName_(t.db);
      var srcSh = ss.getSheetByName(spec.tabName);
      var matrix = srcSh.getDataRange().getDisplayValues();
      var destSs = SpreadsheetApp.openById(String(t.sheetId).trim());
      var destSh = destSs.getSheetByName(t.targetTab) || destSs.insertSheet(t.targetTab);
      destSh.clearContents();
      if (matrix.length > 0) {
        destSh.getRange(1, 1, matrix.length, matrix[0].length).setValues(matrix);
      }
      // Espelha AlertasConferidos no Mapa para que inconsistências conferidas persistam entre sincronizações
      if (t.db === 'DB05' && ids.mapaId && String(t.sheetId).trim() === String(ids.mapaId).trim()) {
        var alSh = destSs.getSheetByName('AlertasConferidos') || destSs.insertSheet('AlertasConferidos');
        alSh.clearContents();
        var alRows = [['ID', 'Status', 'AtualizadoEm']];
        var stampPush = new Date().toISOString();
        var alSeenPush = {};
        (state.alertasConferidos || []).forEach(function (alId) {
          var cleanId = String(alId || '').trim();
          if (!cleanId || alSeenPush[cleanId]) return;
          alSeenPush[cleanId] = true;
          alRows.push([cleanId, 'CONFERIDO', stampPush]);
        });
        alSh.getRange(1, 1, alRows.length, 3).setValues(alRows);
      }
      results.push({ db: t.db, label: t.label, ok: true, target: destSs.getName(), tab: t.targetTab, rows: Math.max(0, matrix.length - 1) });
    } catch (err) {
      results.push({ db: t.db, label: t.label, ok: false, error: String(err) });
    }
  });

  dbCreate('DB06', {
    tipo_registro: 'ACTIVITY_LOG',
    semestre: state.semestreAtivo,
    ator_ou_docente: 'Sistema Integrado SSN',
    titulo_ou_nucleo: 'Dashboard → Planilhas Vinculadas',
    subtipo_ou_aba: 'workspace',
    turno_ou_operacao: 'PUSH',
    detalhe_ou_obs: JSON.stringify(results)
  });

  return { ok: true, results: results, pushedAt: new Date().toISOString() };
}

function exportGoogleDocInternal_(title, bodyText, especie, meta) {
  var safeTitle = String(title || ('Documento_SSN_' + new Date().toISOString().slice(0, 10))).slice(0, 120);
  var doc = DocumentApp.create(safeTitle);
  var body = doc.getBody();
  body.setMarginTop(56.7);
  body.setMarginBottom(56.7);
  body.setMarginLeft(70.9);
  body.setMarginRight(56.7);

  var h1 = body.appendParagraph('MINISTÉRIO DA EDUCAÇÃO');
  h1.setAlignment(DocumentApp.HorizontalAlignment.CENTER).setBold(true);
  var h2 = body.appendParagraph('UNIVERSIDADE FEDERAL FLUMINENSE');
  h2.setAlignment(DocumentApp.HorizontalAlignment.CENTER).setBold(true);

  if (especie !== 'dts') {
    var h3 = body.appendParagraph('Escola de Serviço Social');
    h3.setAlignment(DocumentApp.HorizontalAlignment.CENTER).setBold(true);
    var h4 = body.appendParagraph('Departamento de Serviço Social de Niterói (SSN)');
    h4.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  }
  body.appendHorizontalRule();

  if (especie === 'dts' && meta && meta.epigrafe) {
    var ep = body.appendParagraph(String(meta.epigrafe));
    ep.setAlignment(DocumentApp.HorizontalAlignment.CENTER).setBold(false);
    if (meta.ementa) {
      var em = body.appendParagraph(String(meta.ementa));
      em.setIndentStart(255).setAlignment(DocumentApp.HorizontalAlignment.JUSTIFY);
    }
  }

  String(bodyText || '').split(/\r?\n/).forEach(function (line) {
    var p = body.appendParagraph(line);
    if (especie === 'dts' && line.trim()) {
      p.setIndentFirstLine(70.87).setAlignment(DocumentApp.HorizontalAlignment.JUSTIFY);
    }
  });

  if (meta && Array.isArray(meta.tableRows) && meta.tableRows.length > 0) {
    var table = body.appendTable(meta.tableRows);
    table.setBorderColor('#CFD8CC');
    if (table.getNumRows() > 0) {
      var hdrRow = table.getRow(0);
      for (var c = 0; c < hdrRow.getNumCells(); c++) {
        hdrRow.getCell(c).setBackgroundColor('#173D2B').getChild(0).asParagraph().editAsText().setForegroundColor('#FFFFFF').setBold(true);
      }
    }
  }
  doc.saveAndClose();

  var folderId = SSN_BOOTSTRAP_CONFIG.LINKED_IDS.gedocFolderId;
  if (folderId) {
    try {
      var file = DriveApp.getFileById(doc.getId());
      DriveApp.getFolderById(folderId).addFile(file);
    } catch (e) { Logger.log('Aviso operação Drive/Props L3481: ' + e); }
  }

  return { ok: true, docId: doc.getId(), docUrl: doc.getUrl(), title: safeTitle };
}

function readGoogleDocInternal_(docId) {
  var cleanId = String(docId || '').trim();
  if (!cleanId) return { ok: false, error: 'ID do Google Doc obrigatório.' };
  var m = cleanId.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (m) cleanId = m[1];
  try {
    var doc = DocumentApp.openById(cleanId);
    var body = doc.getBody();
    var text = body.getText() || '';
    var numChildren = body.getNumChildren();
    var headings = [];
    for (var i = 0; i < numChildren; i++) {
      var ch = body.getChild(i);
      if (ch.getType() === DocumentApp.ElementType.PARAGRAPH) {
        var p = ch.asParagraph();
        var h = p.getHeading();
        if (h !== DocumentApp.ParagraphHeading.NORMAL && p.getText().trim()) {
          headings.push(p.getText().trim());
        }
      }
    }
    var words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return {
      ok: true,
      docId: cleanId,
      title: doc.getName(),
      url: doc.getUrl(),
      text: text,
      wordCount: words,
      headings: headings.slice(0, 20),
      readAt: new Date().toISOString()
    };
  } catch (err) {
    return { ok: false, error: 'Falha ao ler Google Doc: ' + String(err) };
  }
}

function appendGoogleDocInternal_(docId, textToAppend) {
  var cleanId = String(docId || '').trim();
  var content = String(textToAppend || '').trim();
  if (!cleanId || !content) return { ok: false, error: 'Informe docId e texto para anexar.' };
  var m = cleanId.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (m) cleanId = m[1];
  try {
    var doc = DocumentApp.openById(cleanId);
    var body = doc.getBody();
    var stamp = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
    body.appendHorizontalRule();
    var tag = body.appendParagraph('Registro SSN · ' + stamp);
    tag.setBold(true);
    content.split(/\r?\n/).forEach(function (ln) {
      body.appendParagraph(ln);
    });
    doc.saveAndClose();
    dbCreate('DB06', {
      tipo_registro: 'ACTIVITY_LOG',
      semestre: SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO,
      ator_ou_docente: 'Google Workspace',
      titulo_ou_nucleo: 'Anexação em Google Doc',
      subtipo_ou_aba: 'workspace',
      turno_ou_operacao: 'APPEND_DOC',
      detalhe_ou_obs: 'Doc ' + cleanId + ': ' + content.slice(0, 120)
    });
    return { ok: true, docId: cleanId, docUrl: doc.getUrl(), title: doc.getName(), appendedAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false, error: 'Falha ao anexar ao Google Doc: ' + String(err) };
  }
}

function listDriveFilesInternal_(query) {
  var q = "trashed = false and (mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.google-apps.folder')";
  if (query) {
    q += " and name contains '" + String(query).replace(/'/g, "\\'") + "'";
  }
  var iter = DriveApp.searchFiles(q);
  var list = [];
  while (iter.hasNext() && list.length < 30) {
    var f = iter.next();
    list.push({
      id: f.getId(),
      name: f.getName(),
      mimeType: f.getMimeType(),
      modifiedTime: f.getLastUpdated().toISOString(),
      url: f.getUrl()
    });
  }
  return { ok: true, files: list };
}

function createDriveBackupInternal_() {
  var all = dbReadAll12Databases(true, true);
  var stamp = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd_HHmm');
  var fileName = 'SSN_12Bancos_Backup_' + stamp + '.json';
  var file = DriveApp.getRootFolder().createFile(fileName, JSON.stringify(all), MimeType.PLAIN_TEXT);
  return { ok: true, fileId: file.getId(), fileName: file.getName(), url: file.getUrl() };
}

function getSafeDriveFolder_(folderId) {
  if (folderId) {
    try {
      return DriveApp.getFolderById(String(folderId).trim());
    } catch (e) { Logger.log('Aviso operação Drive/Docs L3588: ' + e); }
  }
  return DriveApp.getRootFolder();
}

function createCertameDossierInDrive_(certameInput) {
  var cert = typeof certameInput === 'object' && certameInput ? certameInput : null;
  if (!cert && typeof certameInput === 'string') {
    var all = dbReadAll12Databases(false, false);
    cert = (all.state && all.state.concursosCertames || []).find(function (c) { return c.id === certameInput; }) || null;
  }
  if (!cert) return { ok: false, error: 'Certame não encontrado para geração do dossiê.' };

  var rt = getRuntimeConfig_();
  var parent = getSafeDriveFolder_(rt.sheetIds && rt.sheetIds.gedocFolderId);
  var editalLbl = String(cert.edital || cert.id || 'Certame').replace(/[\\/:*?"<>|]/g, '-');
  var folderName = 'Certame SSN - ' + editalLbl + (cert.processoSei ? (' (' + String(cert.processoSei).replace(/[\\/:*?"<>|]/g, '-') + ')') : '');
  var certFolder = parent.createFolder(folderName);

  var docTitle = 'Dossie Oficial - ' + editalLbl;
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();
  body.setMarginTop(56.7);
  body.setMarginBottom(56.7);
  body.setMarginLeft(65);
  body.setMarginRight(56.7);

  body.appendParagraph('MINISTÉRIO DA EDUCAÇÃO').setAlignment(DocumentApp.HorizontalAlignment.CENTER).setBold(true);
  body.appendParagraph('UNIVERSIDADE FEDERAL FLUMINENSE · ESCOLA DE SERVIÇO SOCIAL').setAlignment(DocumentApp.HorizontalAlignment.CENTER).setBold(true);
  body.appendParagraph('DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN) — DOSSIÊ DE CERTAME').setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  body.appendHorizontalRule();

  body.appendParagraph('1. IDENTIFICAÇÃO DO CERTAME').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('Edital: ' + (cert.edital || '—'));
  body.appendParagraph('Processo SEI: ' + (cert.processoSei || '—') + ' · Modalidade: ' + (cert.modalidade || 'substituto'));
  body.appendParagraph('Área de Conhecimento: ' + (cert.area || 'Serviço Social'));
  body.appendParagraph('Período: ' + (cert.datasPeriodo || cert.dataInicio || 'A definir') + ' · Vagas: ' + (cert.vagas || 1));
  body.appendParagraph('Pesos (PE / DI / TI): ' + (cert.pesoPe || 4) + ' / ' + (cert.pesoDi || 3) + ' / ' + (cert.pesoTi || 3));
  body.appendParagraph('Salas: Escrita (' + (cert.salaEscrita || '—') + ') · Didática (' + (cert.salaDidatica || '—') + ') · Banca (' + (cert.salaBanca || '—') + ')');

  body.appendParagraph('2. BANCA EXAMINADORA').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  var banca = cert.bancaMembros || [];
  if (banca.length) {
    banca.forEach(function (b, idx) {
      body.appendParagraph((idx + 1) + '. ' + (b.nome || '—') + ' — ' + (b.papel || 'Membro') + (b.instituicao ? ' (' + b.instituicao + ')' : ''));
    });
  } else {
    body.appendParagraph('Banca ainda não cadastrada nominalmente.');
  }

  body.appendParagraph('3. CLASSIFICAÇÃO E NOTAS').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  var cands = cert.candidatos || [];
  if (cands.length) {
    var wSum = (Number(cert.pesoPe) || 4) + (Number(cert.pesoDi) || 3) + (Number(cert.pesoTi) || 3);
    var tableRows = [['Inscrição', 'Candidato(a)', 'Situação', 'PE', 'DI', 'TI', 'Média Final']];
    cands.forEach(function (cd) {
      var media = (((Number(cd.nPe) || 0) * (Number(cert.pesoPe) || 4) + (Number(cd.nDi) || 0) * (Number(cert.pesoDi) || 3) + (Number(cd.nTi) || 0) * (Number(cert.pesoTi) || 3)) / Math.max(1, wSum)).toFixed(2);
      tableRows.push([String(cd.inscricao || '—'), String(cd.nome || '—'), String(cd.situacao || 'Presente'), String(cd.nPe !== undefined ? cd.nPe : '—'), String(cd.nDi !== undefined ? cd.nDi : '—'), String(cd.nTi !== undefined ? cd.nTi : '—'), media]);
    });
    var tbl = body.appendTable(tableRows);
    tbl.setBorderColor('#CFD8CC');
    var hdr = tbl.getRow(0);
    for (var hc = 0; hc < hdr.getNumCells(); hc++) {
      hdr.getCell(hc).setBackgroundColor('#173D2B').getChild(0).asParagraph().editAsText().setForegroundColor('#FFFFFF').setBold(true);
    }
  } else {
    body.appendParagraph('Sem candidatos lançados até o momento.');
  }

  body.appendParagraph('4. RESUMO DE EXECUÇÃO (8 FASES & 27 DOCUMENTOS)').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  (cert.fases || []).forEach(function (f) {
    var total = (f.itens || []).length;
    var done = (f.itens || []).filter(function (it) { return it.concluido; }).length;
    body.appendParagraph(f.titulo + ': ' + done + '/' + total + ' tarefas concluídas' + (f.waived ? ' (Dispensada/Já cumprida)' : ''));
  });
  var docChecks = cert.documentosChecklist || {};
  var docKeys = Object.keys(docChecks).filter(function (k) { return docChecks[k]; });
  body.appendParagraph('Matriz Documental (27 itens): ' + docKeys.length + ' documento(s) conferido(s).');

  doc.saveAndClose();
  try {
    certFolder.addFile(DriveApp.getFileById(doc.getId()));
  } catch (mvErr) { Logger.log('Aviso mover arquivo Drive: ' + mvErr); }

  var folderUrl = certFolder.getUrl();
  var docUrl = doc.getUrl();

  try {
    var ss = getMasterSpreadsheet_();
    var sh10 = ss ? ss.getSheetByName('DB10_Concursos_Selecoes') : null;
    if (sh10 && sh10.getLastRow() > 1) {
      var m10 = sh10.getDataRange().getValues();
      for (var r = 1; r < m10.length; r++) {
        if (m10[r][1] === cert.id && m10[r][2] === 'CERTAME') {
          var det = safeJsonParseGas_(m10[r][13], {});
          det.driveFolderUrl = folderUrl;
          det.dossieDocUrl = docUrl;
          m10[r][13] = JSON.stringify(det);
          m10[r][15] = new Date().toISOString();
          sh10.getRange(r + 1, 14, 1, 3).setValues([[m10[r][13], m10[r][14], m10[r][15]]]);
          break;
        }
      }
      SpreadsheetApp.flush();
    }
  } catch (dbErr) { Logger.log('Aviso atualizar DB10 links certame: ' + dbErr); }

  dbCreate('DB06', {
    tipo_registro: 'ACTIVITY_LOG',
    semestre: rt.semestreAtivo || '2026.2',
    ator_ou_docente: 'Concursos SSN',
    titulo_ou_nucleo: 'Pasta + Dossiê Certame Drive',
    subtipo_ou_aba: 'concursos',
    turno_ou_operacao: 'DRIVE_DOSSIER',
    detalhe_ou_obs: editalLbl + ' -> ' + docUrl
  });
  invalidateBootCache_();

  return {
    ok: true,
    certameId: cert.id,
    driveFolderId: certFolder.getId(),
    driveFolderUrl: folderUrl,
    dossieDocId: doc.getId(),
    dossieDocUrl: docUrl
  };
}

function createPlenariaDossierInDrive_(prepInput) {
  var prep = typeof prepInput === 'object' && prepInput ? prepInput : null;
  if (!prep && typeof prepInput === 'string') {
    var all = dbReadAll12Databases(false, false);
    prep = (all.state && all.state.plenariaPreparacoes || []).find(function (p) { return p.id === prepInput; }) || null;
  }
  if (!prep) return { ok: false, error: 'Preparação de plenária não encontrada.' };

  var rt = getRuntimeConfig_();
  var parent = getSafeDriveFolder_(rt.sheetIds && rt.sheetIds.plenariasFolderId);
  var label = (prep.tipo || 'Ordinária') + ' ' + (prep.numero || 'S/N') + (prep.dataIso ? (' (' + prep.dataIso + ')') : '');
  var folderName = 'Plenaria SSN - ' + label.replace(/[\\/:*?"<>|]/g, '-');
  var plenFolder = parent.createFolder(folderName);

  var docTitle = 'Convocacao e Pauta - ' + label;
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();
  body.setMarginTop(56.7);
  body.setMarginBottom(56.7);
  body.setMarginLeft(65);
  body.setMarginRight(56.7);

  body.appendParagraph('MINISTÉRIO DA EDUCAÇÃO').setAlignment(DocumentApp.HorizontalAlignment.CENTER).setBold(true);
  body.appendParagraph('UNIVERSIDADE FEDERAL FLUMINENSE · ESCOLA DE SERVIÇO SOCIAL').setAlignment(DocumentApp.HorizontalAlignment.CENTER).setBold(true);
  body.appendParagraph('DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN)').setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  body.appendHorizontalRule();

  body.appendParagraph('CONVOCAÇÃO E PAUTA DE REUNIÃO PLENÁRIA').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('Reunião: ' + (prep.tipo || 'Ordinária') + ' nº ' + (prep.numero || '—') + ' / ' + (prep.ano || '2026'));
  body.appendParagraph('Data: ' + (prep.dataIso || 'A definir') + ' · Chamada: ' + (prep.chamadaTipo || '1ª Chamada'));
  body.appendHorizontalRule();

  body.appendParagraph('ORDEM DO DIA / PAUTA').setHeading(DocumentApp.ParagraphHeading.HEADING3);
  String(prep.pautaTexto || '1. Informes da Chefia\n2. Deliberações Acadêmicas').split(/\r?\n/).forEach(function (ln) {
    body.appendParagraph(ln);
  });

  if (Array.isArray(prep.documentosAnexos) && prep.documentosAnexos.length) {
    body.appendParagraph('ANEXOS VINCULADOS').setHeading(DocumentApp.ParagraphHeading.HEADING3);
    prep.documentosAnexos.forEach(function (an, idx) {
      body.appendParagraph((idx + 1) + '. ' + (an.nome || 'Documento') + (an.categoria ? ' [' + an.categoria + ']' : ''));
    });
  }

  doc.saveAndClose();
  try {
    plenFolder.addFile(DriveApp.getFileById(doc.getId()));
  } catch (mvErr) { Logger.log('Aviso mover Doc Plenária para pasta: ' + mvErr); }

  var folderUrl = plenFolder.getUrl();
  var docUrl = doc.getUrl();

  if (prep.id) {
    try {
      var ss = getMasterSpreadsheet_();
      var sh09 = ss ? ss.getSheetByName('DB09_Plenarias_Colegiado') : null;
      if (sh09 && sh09.getLastRow() > 1) {
        var m09 = sh09.getDataRange().getValues();
        for (var r = 1; r < m09.length; r++) {
          if (m09[r][0] === prep.id && m09[r][1] === 'PLENARIA_PREP') {
            m09[r][8] = JSON.stringify({ driveFolderUrl: folderUrl, pautaDocUrl: docUrl });
            m09[r][12] = new Date().toISOString();
            sh09.getRange(r + 1, 9, 1, 5).setValues([[m09[r][8], m09[r][9], m09[r][10], m09[r][11], m09[r][12]]]);
            break;
          }
        }
        SpreadsheetApp.flush();
      }
    } catch (dbErr) { Logger.log('Aviso atualizar DB09 links plenária: ' + dbErr); }
  }

  dbCreate('DB06', {
    tipo_registro: 'ACTIVITY_LOG',
    semestre: rt.semestreAtivo || '2026.2',
    ator_ou_docente: 'Plenárias SSN',
    titulo_ou_nucleo: 'Pasta + Pauta Plenária Drive',
    subtipo_ou_aba: 'plenarias',
    turno_ou_operacao: 'DRIVE_PLENARIA',
    detalhe_ou_obs: label + ' -> ' + docUrl
  });
  invalidateBootCache_();

  return {
    ok: true,
    prepId: prep.id || '',
    driveFolderId: plenFolder.getId(),
    driveFolderUrl: folderUrl,
    pautaDocId: doc.getId(),
    pautaDocUrl: docUrl
  };
}

// ---------------------------------------------------------------------------
// CONECTIVIDADE: DIAGNÓSTICO DE PERMISSÕES, CRIAÇÃO DE PLANILHAS & WEBHOOK
// ---------------------------------------------------------------------------

var SSN_LINKED_SHEET_SPECS_ = [
  { key: 'mapaId', label: 'Mapa de Produção Docente', tabs: ['Identificacao', 'Disciplinas', 'Optativas', 'Orientacao', 'Pesquisa', 'Extensao', 'Licencas', 'Sugestoes', 'Validacoes'], headers: ['Timestamp', 'Semestre', 'Docente', 'Cargo', 'LicencaProxSemestre'] },
  { key: 'cadId', label: 'Cadastros Mestres SSN', tabs: ['Docentes'], headers: ['Nome', 'Vinculo', 'Ativo', 'Observacao'] },
  { key: 'gedocDocentesId', label: 'Docentes GEDOC', tabs: ['Docentes'], headers: ['Nome', 'Vinculo', 'Ativo'] },
  { key: 'baseId', label: 'Planejamento Base (Grade)', tabs: ['Aulas', 'Salas', 'Semestres'], headers: ['Semestre', 'Docente', 'Codigo', 'Disciplina', 'Turma', 'Dia', 'Horario', 'Turno', 'Sala', 'Ch', 'Alunos'] },
  { key: 'filaId', label: 'Fila de Optativas', tabs: ['Fila'], headers: ['Ordem', 'Docente', 'Disciplina', 'Turno', 'Semestre', 'Status', 'Historico', 'Observacao'] },
  { key: 'afastId', label: 'Afastamentos Docentes', tabs: ['Afastamentos'], headers: ['Docente', 'Ano', 'Tipo', 'Inicio', 'Termino', 'Instituicao', 'Status', 'Plenaria'] },
  { key: 'seiId', label: 'Processos SEI', tabs: ['Processos'], headers: ['Numero', 'Assunto', 'Interessado', 'DataEntrada', 'Unidade', 'Situacao', 'Pendencia', 'Observacoes', 'Arquivado'] },
  { key: 'scdpId', label: 'SCDP Diárias & Passagens', tabs: ['SCDP'], headers: ['PCDP', 'Docente', 'Tipo', 'Local', 'Instituicao', 'Inicio', 'Termino', 'Pendencia', 'Status'] },
  { key: 'dtsId', label: 'DTS & Comissões', tabs: ['DTS'], headers: ['DTS', 'Numero', 'Assunto', 'Interessado', 'Membros', 'Controle', 'Tipo', 'Data'] },
  { key: 'patrimonioId', label: 'Patrimônio & Compras', tabs: ['Patrimonio'], headers: ['Tipo', 'Descricao', 'Tombamento', 'Local', 'Ano', 'Conservacao', 'Qtd', 'Status', 'Observacao'] },
  { key: 'plenariasId', label: 'Plenárias Departamentais', tabs: ['Plenarias'], headers: ['Ano', 'Data', 'Tipo', 'Docente', 'Presenca', 'Observacao'] },
  { key: 'ementasId', label: 'Ementas & Planos', tabs: ['Ementas'], headers: ['Semestre', 'Docente', 'Turma', 'Codigo', 'Disciplina', 'Enviou', 'Modelo'] },
  { key: 'funcionalId', label: 'Funcional & Progressões', tabs: ['Funcional'], headers: ['Docente', 'NivelAtual', 'ProximoNivel', 'UltimaProgr', 'ProximaProgr', 'Vencimento'] }
];

function checkLinkedSheetsConnectivity_() {
  var rt = getRuntimeConfig_();
  var ids = rt.sheetIds || {};
  var activeEmail = '';
  try { activeEmail = Session.getActiveUser().getEmail() || ''; } catch (e) { Logger.log('Aviso getActiveUser conectividade: ' + e); }
  var items = [];

  SSN_LINKED_SHEET_SPECS_.forEach(function (spec) {
    var rawId = String(ids[spec.key] || '').trim();
    if (!rawId) {
      items.push({
        key: spec.key,
        label: spec.label,
        status: 'missing_id',
        canRead: false,
        canEdit: false,
        expectedTabs: spec.tabs,
        expectedHeaders: spec.headers,
        matchedTabs: [],
        skippedTestRowsPreview: 0,
        detectedSemesters: [],
        recommendation: 'ID vazio — cole o ID/URL ou clique em "Criar Planilhas Ausentes no Drive".'
      });
      return;
    }
    var cleanId = rawId;
    var m = rawId.match(/\/d\/([a-zA-Z0-9_-]{12,})/);
    if (m) cleanId = m[1];
    try {
      var ss = SpreadsheetApp.openById(cleanId);
      var canEdit = false;
      try {
        var f = DriveApp.getFileById(cleanId);
        var perm = activeEmail ? f.getAccess(activeEmail) : f.getSharingPermission();
        canEdit = (perm === DriveApp.Access.EDIT || perm === DriveApp.Access.OWNER || f.getOwner().getEmail() === activeEmail);
      } catch (permErr) {
        canEdit = true; // fallback se não houver permissão de leitura de ACL
      }
      var sheets = ss.getSheets();
      var tabNames = sheets.map(function (sh) { return sh.getName(); });
      var matchedTabs = spec.tabs.filter(function (want) {
        var wt = normAlphaGas_(want);
        return tabNames.some(function (t) { return normAlphaGas_(t).indexOf(wt) !== -1; });
      });
      var skippedPreview = 0;
      var semMap = {};
      var firstSh = sheets[0];
      if (firstSh && firstSh.getLastRow() > 1) {
        var sampleRows = firstSh.getRange(1, 1, Math.min(firstSh.getLastRow(), 250), Math.max(1, firstSh.getLastColumn())).getDisplayValues();
        var hdr = sampleRows[0] || [];
        var semIdx = -1;
        hdr.forEach(function (h, i) { if (normAlphaGas_(h).indexOf('semestr') !== -1 || normAlphaGas_(h) === 'periodo') semIdx = i; });
        for (var r = 1; r < sampleRows.length; r++) {
          if (isTestRowForSheetGas_(hdr, sampleRows[r])) { skippedPreview++; continue; }
          if (semIdx >= 0 && sampleRows[r][semIdx]) {
            var sm = normalizeMapaSemestreGas_(sampleRows[r][semIdx]);
            if (/^\d{4}\.[12]$/.test(sm)) semMap[sm] = true;
          }
        }
      }
      items.push({
        key: spec.key,
        label: spec.label,
        spreadsheetId: cleanId,
        spreadsheetName: ss.getName(),
        url: ss.getUrl(),
        status: canEdit ? 'ok' : 'readonly',
        canRead: true,
        canEdit: canEdit,
        expectedTabs: spec.tabs,
        expectedHeaders: spec.headers,
        matchedTabs: matchedTabs.length ? matchedTabs : tabNames.slice(0, 3),
        skippedTestRowsPreview: skippedPreview,
        detectedSemesters: Object.keys(semMap).sort(),
        recommendation: canEdit
          ? (matchedTabs.length ? 'OK — leitura e escrita liberadas.' : 'Acesso OK — verifique se os nomes das abas seguem o padrão.')
          : 'Somente leitura — compartilhe como Editor com ssn.ess@id.uff.br para ativar abas *_Mestre_Sync.'
      });
    } catch (err) {
      items.push({
        key: spec.key,
        label: spec.label,
        spreadsheetId: cleanId,
        status: 'error',
        canRead: false,
        canEdit: false,
        expectedTabs: spec.tabs,
        expectedHeaders: spec.headers,
        matchedTabs: [],
        skippedTestRowsPreview: 0,
        detectedSemesters: [],
        recommendation: 'Sem acesso ou ID inválido: ' + String(err)
      });
    }
  });

  var summary = {
    total: items.length,
    ok: items.filter(function (i) { return i.status === 'ok'; }).length,
    readonly: items.filter(function (i) { return i.status === 'readonly'; }).length,
    missingId: items.filter(function (i) { return i.status === 'missing_id'; }).length,
    error: items.filter(function (i) { return i.status === 'error'; }).length
  };
  return { ok: true, checkedAt: new Date().toISOString(), activeEmail: activeEmail, summary: summary, items: items };
}

function createMissingLinkedSheets_(keys) {
  var rt = getRuntimeConfig_();
  var currentIds = Object.assign({}, rt.sheetIds || {});
  var targets = Array.isArray(keys) && keys.length
    ? keys
    : ['baseId', 'scdpId', 'plenariasId', 'ementasId', 'funcionalId'];

  var created = [];
  var skipped = [];
  targets.forEach(function (k) {
    if (currentIds[k]) { skipped.push(k); return; }
    var spec = SSN_LINKED_SHEET_SPECS_.find(function (s) { return s.key === k; });
    if (!spec) { skipped.push(k); return; }
    var newSs = SpreadsheetApp.create('SSN UFF — ' + spec.label);
    var firstSh = newSs.getSheets()[0];
    firstSh.setName(spec.tabs[0] || 'Dados');
    if (spec.headers && spec.headers.length) {
      firstSh.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]).setFontWeight('bold').setBackground('#173D2B').setFontColor('#FFFFFF');
    }
    for (var i = 1; i < spec.tabs.length; i++) {
      if (!newSs.getSheetByName(spec.tabs[i])) newSs.insertSheet(spec.tabs[i]);
    }
    currentIds[k] = newSs.getId();
    created.push({ key: k, label: spec.label, id: newSs.getId(), url: newSs.getUrl(), name: newSs.getName() });
  });

  if (created.length > 0) {
    saveRuntimeConfig_({ sheetIds: currentIds });
    dbCreate('DB06', {
      tipo_registro: 'ACTIVITY_LOG',
      semestre: rt.semestreAtivo || '2026.2',
      ator_ou_docente: 'Sistema Integrado SSN',
      titulo_ou_nucleo: 'Criação de Planilhas Ausentes',
      subtipo_ou_aba: 'workspace',
      turno_ou_operacao: 'PROVISION',
      detalhe_ou_obs: JSON.stringify(created.map(function (c) { return c.key + ':' + c.id; }))
    });
    invalidateBootCache_();
  }
  return { ok: true, created: created, skipped: skipped, sheetIds: currentIds };
}

function ingestWebhookRecordZeroPii_(payload) {
  var p = payload || {};
  var source = String(p.source || 'AS-SATELITE').slice(0, 60);
  var dbKey = String(p.dbKey || '').toUpperCase().trim();
  var rawRecord = p.record && typeof p.record === 'object' ? p.record : {};

  // Descarta automaticamente envios de teste vindos de satélites
  var keys = Object.keys(rawRecord);
  var vals = keys.map(function (k) { return rawRecord[k]; });
  if (isTestRowForSheetGas_(keys, vals)) {
    return { ok: true, ignored: true, reason: 'Registro classificado como teste/simulação e descartado automaticamente.' };
  }

  // Strip Zero-PII obrigatório antes de gravar na Planilha Mestre
  var clean = {};
  keys.forEach(function (k) {
    if (SSN_PII_BLOCKED_HEADERS_[normKeyGas_(k)]) return;
    clean[k] = rawRecord[k];
  });

  var allowedDbs = { DB02: true, DB03: true, DB04: true, DB05: true, DB06: true, DB07: true, DB08: true, DB09: true, DB10: true, DB11: true };
  if (!allowedDbs[dbKey]) {
    dbCreate('DB06', {
      tipo_registro: 'ACTIVITY_LOG',
      semestre: String(clean.semestre || getRuntimeConfig_().semestreAtivo || '2026.2'),
      ator_ou_docente: source,
      titulo_ou_nucleo: 'Webhook Recebido (Sem dbKey)',
      subtipo_ou_aba: 'webhook',
      turno_ou_operacao: 'INGEST',
      detalhe_ou_obs: JSON.stringify(clean).slice(0, 2000)
    });
    invalidateBootCache_();
    return { ok: true, storedIn: 'DB06', source: source };
  }

  var rec = dbCreate(dbKey, clean);
  dbCreate('DB06', {
    tipo_registro: 'ACTIVITY_LOG',
    semestre: String(clean.semestre || getRuntimeConfig_().semestreAtivo || '2026.2'),
    ator_ou_docente: source,
    titulo_ou_nucleo: 'Webhook → ' + dbKey,
    subtipo_ou_aba: 'webhook',
    turno_ou_operacao: 'INGEST',
    detalhe_ou_obs: 'Registro ingerido sem PII e sem dados de teste.'
  });
  invalidateBootCache_();
  return { ok: true, storedIn: dbKey, source: source, record: rec };
}

// ============================================================================
// SUGESTÃO 2 — HISTÓRICO DE DESFAZER (CTRL+Z) EM NUVEM & AUDITORIA DE ACESSOS
// ============================================================================

function getOrCreateUndoSheet_() {
  var ss = getOrCreateMasterSpreadsheet_();
  var sh = ss.getSheetByName(SSN_UNDO_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SSN_UNDO_SHEET_NAME);
    sh.getRange(1, 1, 1, 6).setValues([['id', 'timestamp', 'author', 'label', 'dirty_dbs', 'chunks_count']]);
    try { sh.hideSheet(); } catch (e) { Logger.log('Aviso hideSheet: ' + e); }
  }
  return sh;
}

function readUndoIndex_() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(SSN_UNDO_INDEX_PROP_KEY);
    var parsed = safeJsonParseGas_(raw, []);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveCloudUndoSnapshot_(label, author, dirtyDbs, stateObjOrJson) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var stateJson = typeof stateObjOrJson === 'string' ? stateObjOrJson : JSON.stringify(stateObjOrJson || {});
    if (!stateJson || stateJson.length < 4) return { ok: false, error: 'Snapshot vazio.' };
    var id = 'UNDO-' + new Date().getTime() + '-' + Math.floor(100 + Math.random() * 900);
    var now = new Date().toISOString();
    var chunks = [];
    for (var i = 0; i < stateJson.length; i += SSN_UNDO_CHUNK_SIZE) {
      chunks.push(stateJson.slice(i, i + SSN_UNDO_CHUNK_SIZE));
    }
    var sh = getOrCreateUndoSheet_();
    var dbsStr = Array.isArray(dirtyDbs) ? dirtyDbs.join(',') : String(dirtyDbs || '');
    var row = [id, now, String(author || 'sistema').slice(0, 120), String(label || 'Alteração').slice(0, 180), dbsStr, chunks.length].concat(chunks);
    sh.appendRow(row);

    var idx = readUndoIndex_();
    idx.unshift({ id: id, timestamp: now, author: String(author || 'sistema').slice(0, 120), label: String(label || 'Alteração').slice(0, 180), dirtyDbs: dbsStr, sizeChars: stateJson.length });
    if (idx.length > SSN_UNDO_MAX_ENTRIES) {
      var removed = idx.splice(SSN_UNDO_MAX_ENTRIES);
      // Limpa linhas antigas na aba oculta mantendo apenas os IDs ativos
      var keep = {};
      idx.forEach(function (it) { keep[it.id] = true; });
      var lastRow = sh.getLastRow();
      if (lastRow > 1) {
        var idsCol = sh.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
        for (var r = idsCol.length - 1; r >= 0; r--) {
          if (!keep[idsCol[r][0]]) sh.deleteRow(r + 2);
        }
      }
      void removed;
    }
    try {
      PropertiesService.getScriptProperties().setProperty(SSN_UNDO_INDEX_PROP_KEY, JSON.stringify(idx));
    } catch (eProp) { Logger.log('Aviso persistência ScriptProperties: ' + eProp); }
    return { ok: true, id: id, count: idx.length, timestamp: now };
  } finally {
    lock.releaseLock();
  }
}

function listCloudUndoSnapshots_() {
  var idx = readUndoIndex_();
  return { ok: true, items: idx, maxEntries: SSN_UNDO_MAX_ENTRIES };
}

function restoreCloudUndoSnapshot_(undoId, actorEmail) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var targetId = String(undoId || '').trim();
    if (!targetId) return { ok: false, error: 'ID de snapshot não informado.' };
    var sh = getOrCreateUndoSheet_();
    var lastRow = sh.getLastRow();
    if (lastRow <= 1) return { ok: false, error: 'Nenhum histórico em nuvem disponível.' };
    var lastCol = sh.getLastColumn();
    var data = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (var i = 0; i < data.length; i++) {
      if (String(data[i][0]) === targetId) {
        var count = Number(data[i][5]) || 0;
        var label = String(data[i][3] || 'Restauração');
        var joined = '';
        for (var c = 0; c < count; c++) joined += String(data[i][6 + c] || '');
        var parsed = safeJsonParseGas_(joined, null);
        if (!parsed || typeof parsed !== 'object') {
          return { ok: false, error: 'Snapshot corrompido ou incompleto.' };
        }
        logAccessAudit_({
          email: actorEmail || 'sistema',
          role: 'departamento',
          action: 'CLOUD_UNDO_RESTORE',
          target: targetId,
          detail: 'Snapshot restaurado: ' + label
        });
        return { ok: true, id: targetId, label: label, state: parsed, restoredAt: new Date().toISOString() };
      }
    }
    return { ok: false, error: 'Snapshot não encontrado na planilha oculta.' };
  } finally {
    lock.releaseLock();
  }
}

function logAccessAudit_(entry) {
  try {
    var e = entry && typeof entry === 'object' ? entry : {};
    var now = new Date().toISOString();
    var roleKey = String(e.role || 'departamento').trim();
    var email = String(e.email || 'anonimo').toLowerCase().trim().slice(0, 120);
    var rec = {
      id: 'ACC-' + new Date().getTime() + '-' + Math.floor(100 + Math.random() * 900),
      tipo_registro: 'ACCESS_AUDIT',
      semestre: String(getRuntimeConfig_().semestreAtivo || '2027.1'),
      ator_ou_docente: email,
      titulo_ou_nucleo: roleKey,
      subtipo_ou_aba: String(e.target || e.module || 'sistema').slice(0, 80),
      turno_ou_operacao: String(e.action || 'ACCESS').slice(0, 40),
      detalhe_ou_obs: String(e.detail || '').slice(0, 300),
      payload_json: JSON.stringify({
        role: roleKey,
        certameId: String(e.certameId || ''),
        matchedBy: String(e.matchedBy || ''),
        timestamp: now
      })
    };
    dbCreate('DB06', rec);
    return { ok: true, id: rec.id, timestamp: now };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function getAccessAuditSummary_() {
  var counts = { departamento: 0, comissao_planejamento: 0, banca_temporaria: 0, docente_respondente: 0 };
  var items = [];
  try {
    var res = dbRead('DB06', {});
    var rows = (res && Array.isArray(res.records)) ? res.records : [];
    rows.forEach(function (r) {
      if (String(r.tipo_registro || '') !== 'ACCESS_AUDIT') return;
      var rk = String(r.titulo_ou_nucleo || 'departamento');
      if (typeof counts[rk] === 'number') counts[rk]++;
      else counts.departamento++;
      var meta = safeJsonParseGas_(r.payload_json, {});
      items.push({
        id: r.id,
        timestamp: r.updatedAt || r.createdAt || (meta && meta.timestamp) || '',
        email: r.ator_ou_docente || 'anonimo',
        role: rk,
        action: r.turno_ou_operacao || 'ACCESS',
        target: r.subtipo_ou_aba || 'sistema',
        detail: r.detalhe_ou_obs || '',
        certameId: (meta && meta.certameId) || ''
      });
    });
    items.sort(function (a, b) { return String(b.timestamp).localeCompare(String(a.timestamp)); });
  } catch (e) { Logger.log('Aviso auditoria RBAC L4185: ' + e); }
  return { ok: true, counts: counts, total: items.length, items: items.slice(0, 100), checkedAt: new Date().toISOString() };
}


