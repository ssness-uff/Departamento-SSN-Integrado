/**
 * ============================================================================
 * Database.gs — Camada CRUD & Sincronização em Lote nos 12 Bancos (V8)
 * Departamento de Serviço Social de Niterói (SSN / ESS / UFF)
 * ----------------------------------------------------------------------------
 * - Controle de concorrência em todas as escritas via LockService.getScriptLock()
 * - Leitura e escrita em lote com getValues()/setValues()
 * - Geração automática de IDs únicos e timestamps ISO (createdAt / updatedAt)
 * - Proteção Zero-PII (SIAPE/CPF/CRESS/emailPessoal) e Anti-Formula Injection
 * - Conectores externos via SpreadsheetApp.openById(), DocumentApp e DriveApp
 * ============================================================================
 */

function getMasterSpreadsheet_() {
  if (typeof SSN_BOOTSTRAP_CONFIG !== 'undefined' && SSN_BOOTSTRAP_CONFIG.MASTER_SHEET_ID) {
    try {
      return SpreadsheetApp.openById(SSN_BOOTSTRAP_CONFIG.MASTER_SHEET_ID);
    } catch (e) {}
  }
  try {
    var savedId = PropertiesService.getScriptProperties().getProperty('SSN_MASTER_SPREADSHEET_ID');
    if (savedId) {
      return SpreadsheetApp.openById(savedId);
    }
  } catch (e2) {}
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (e3) {}
  return null;
}

function getOrCreateMasterSpreadsheet_() {
  var existing = getMasterSpreadsheet_();
  if (existing) return existing;
  var created = SpreadsheetApp.create('Departamento SSN Integrado — 12 Bancos de Dados');
  try {
    PropertiesService.getScriptProperties().setProperty('SSN_MASTER_SPREADSHEET_ID', created.getId());
  } catch (e) {}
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

function invalidateBootCache_() {
  try {
    var cache = CacheService.getScriptCache();
    var metaRaw = cache.get(SSN_BOOT_CACHE_PREFIX + 'META');
    var keys = [SSN_BOOT_CACHE_PREFIX + 'META'];
    if (metaRaw) {
      var meta = safeJsonParseGas_(metaRaw, null);
      if (meta && meta.chunks) {
        for (var i = 0; i < meta.chunks; i++) {
          keys.push(SSN_BOOT_CACHE_PREFIX + 'C_' + i);
        }
      }
    }
    cache.removeAll(keys);
  } catch (e) {}
}

function getDefaultRuntimeConfig_() {
  return {
    semestreAtivo: SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO || '2026.2',
    qtdOptativasPlanejada: Number(SSN_BOOTSTRAP_CONFIG.QTD_OPTATIVAS_PLANEJADA) || 7,
    adminEmails: (SSN_BOOTSTRAP_CONFIG.ADMIN_EMAILS || []).map(function (e) { return String(e).toLowerCase().trim(); }),
    sheetIds: Object.assign({}, SSN_BOOTSTRAP_CONFIG.LINKED_IDS || {}),
    appsScriptUrls: Object.assign({}, SSN_BOOTSTRAP_CONFIG.APPS_SCRIPT_DEFAULTS || {})
  };
}

function getRuntimeConfig_() {
  var cfg = getDefaultRuntimeConfig_();
  try {
    var rawProp = PropertiesService.getScriptProperties().getProperty(SSN_RUNTIME_PROP_KEY);
    if (rawProp) {
      var propObj = safeJsonParseGas_(rawProp, null);
      if (propObj && typeof propObj === 'object') {
        if (propObj.semestreAtivo) cfg.semestreAtivo = String(propObj.semestreAtivo).trim();
        if (propObj.qtdOptativasPlanejada) cfg.qtdOptativasPlanejada = Number(propObj.qtdOptativasPlanejada) || cfg.qtdOptativasPlanejada;
        if (Array.isArray(propObj.adminEmails) && propObj.adminEmails.length) {
          cfg.adminEmails = propObj.adminEmails.map(function (x) { return String(x).toLowerCase().trim(); }).filter(Boolean);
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
  } catch (e) {}

  try {
    var ss = getMasterSpreadsheet_();
    var sh01 = ss ? ss.getSheetByName('DB01_Config_Acessos') : null;
    if (sh01 && sh01.getLastRow() > 1) {
      var rows = sh01.getDataRange().getDisplayValues().slice(1);
      var admList = [];
      rows.forEach(function (r) {
        if (r[1] === 'CONFIG') {
          if (r[2] === 'semestreAtivo' && r[3]) cfg.semestreAtivo = r[3];
          if (r[2] === 'qtdOptativasPlanejada' && r[3]) cfg.qtdOptativasPlanejada = Number(r[3]) || cfg.qtdOptativasPlanejada;
        } else if (r[1] === 'SHEET_ID' && r[2]) {
          cfg.sheetIds[r[2]] = r[3] || '';
        } else if (r[1] === 'ADMIN_EMAIL' && r[2] && String(r[10]).toUpperCase() !== 'SIM') {
          admList.push(String(r[2]).toLowerCase().trim());
        } else if (r[1] === 'APPS_SCRIPT_URL' && r[2] && r[3]) {
          cfg.appsScriptUrls[r[2]] = r[3];
        }
      });
      if (admList.length) cfg.adminEmails = admList;
    }
  } catch (e2) {}

  return cfg;
}

function saveRuntimeConfig_(patch) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var current = getRuntimeConfig_();
    var p = patch || {};
    var next = {
      semestreAtivo: p.semestreAtivo ? String(p.semestreAtivo).trim() : current.semestreAtivo,
      qtdOptativasPlanejada: p.qtdOptativasPlanejada !== undefined ? (Number(p.qtdOptativasPlanejada) || 7) : current.qtdOptativasPlanejada,
      adminEmails: Array.isArray(p.adminEmails)
        ? p.adminEmails.map(function (x) { return String(x).toLowerCase().trim(); }).filter(Boolean)
        : current.adminEmails,
      sheetIds: p.sheetIds && typeof p.sheetIds === 'object'
        ? Object.assign({}, current.sheetIds, p.sheetIds)
        : current.sheetIds,
      appsScriptUrls: p.appsScriptUrls && typeof p.appsScriptUrls === 'object'
        ? Object.assign({}, current.appsScriptUrls, p.appsScriptUrls)
        : current.appsScriptUrls
    };
    if (!next.adminEmails.length) next.adminEmails = getDefaultRuntimeConfig_().adminEmails;

    PropertiesService.getScriptProperties().setProperty(SSN_RUNTIME_PROP_KEY, JSON.stringify(next));

    var ss = getMasterSpreadsheet_();
    if (ss) {
      var locale = ss.getSpreadsheetLocale() || 'pt_BR';
      var now = new Date().toISOString();
      var sh01 = ensureSheetForSpec_(ss, getDbSpecByKeyOrName_('DB01'));
      var existing01 = sh01.getDataRange().getDisplayValues();
      var preserved = existing01.slice(1).filter(function (r) {
        var t = r[1];
        var k = r[2];
        if (t === 'CONFIG' && (k === 'semestreAtivo' || k === 'qtdOptativasPlanejada')) return false;
        if (t === 'SHEET_ID' || t === 'ADMIN_EMAIL' || t === 'APPS_SCRIPT_URL') return false;
        return Boolean(r[0] || t);
      });
      var newRows01 = [
        ['CFG-SEMESTRE', 'CONFIG', 'semestreAtivo', next.semestreAtivo, 'string', '', '', '', '', '', 'NAO', now, now],
        ['CFG-QTD-OPT', 'CONFIG', 'qtdOptativasPlanejada', String(next.qtdOptativasPlanejada), 'number', '', '', '', '', '', 'NAO', now, now]
      ];
      Object.keys(next.sheetIds).forEach(function (k) {
        newRows01.push(['SID-' + k, 'SHEET_ID', k, String(next.sheetIds[k] || ''), 'string', '', '', '', '', '', 'NAO', now, now]);
      });
      next.adminEmails.forEach(function (adm, idx) {
        newRows01.push(['ADM-' + (idx + 1), 'ADMIN_EMAIL', adm, 'departamento', 'master', '', '', '', '', '', 'NAO', now, now]);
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

      // Mantém DB12 APPS_SCRIPT alinhado com execUrl configurado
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
  } catch (e) {}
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
          sh.getRange(i + 2, 13, 1, 1).setValue('SIM');
          sh.getRange(i + 2, 17, 1, 1).setValue(new Date().toISOString());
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

function dbReadAll12Databases(forceRefresh, includeRawTabs) {
  if (!forceRefresh && !includeRawTabs) {
    var cached = readBootCache_();
    if (cached && cached.state) {
      return cached;
    }
  }

  var ss = getMasterSpreadsheet_();
  var counts = {};
  var rawTabs = {};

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
    }
  }

  var rtCfg = getRuntimeConfig_();
  var payload = {
    ok: true,
    fromCache: false,
    spreadsheetId: ss ? ss.getId() : '',
    spreadsheetName: ss ? ss.getName() : 'Modo Offline',
    spreadsheetUrl: ss ? ss.getUrl() : '',
    locale: ss ? ss.getSpreadsheetLocale() : 'pt_BR',
    counts: counts,
    runtimeConfig: rtCfg,
    state: hydrateUnifiedStateFrom12Dbs_(rawTabs, rtCfg),
    loadedAt: new Date().toISOString()
  };

  writeBootCache_(payload);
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
      state.alertasConferidos.push(r[2]);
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
        ativo: isTrue(r[7]), inativoEm: r[8] || '', motivoInativacao: r[9] || ''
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
      state.membrosNaoDocentes.push({ id: r[0], nome: r[2], funcaoPadrao: r[3], categoria: r[4], orgao: r[5] });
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

  // DB05
  (tabs.DB05 || []).slice(1).forEach(function (r) {
    if (r[1] === 'RESPOSTA_FORM') {
      var opt = safeJsonParseGas_(r[17], {});
      var ori = safeJsonParseGas_(r[18], {});
      var lic = safeJsonParseGas_(r[19], {});
      var pesRaw = safeJsonParseGas_(r[20], null);
      var extRaw = safeJsonParseGas_(r[21], {});
      var pesPrimary = pesRaw && pesRaw.primary !== undefined ? pesRaw.primary : pesRaw;
      var pesList = pesRaw && Array.isArray(pesRaw.items) ? pesRaw.items : (pesPrimary ? [pesPrimary] : []);
      var extPrimary = extRaw && extRaw.primary ? extRaw.primary : extRaw;
      var extList = extRaw && Array.isArray(extRaw.items) ? extRaw.items : (extPrimary && extPrimary.titulo ? [extPrimary] : []);
      state.respostasFormulario.push({
        id: r[0], semestre: r[2], docenteId: r[3], docenteNome: r[4],
        emailInstitucional: r[5], origem: r[6] || 'formulario-publico',
        isSubstituto: isTrue(r[7]), substitutoNome: r[8],
        cargoTipo: r[9], cargoFuncao: r[10], cargoOutro: r[11],
        licencaProxSem: r[12], dispensaMotivo: r[13],
        diasPreferenciais: safeJsonParseGas_(r[14], []),
        disciplinasSelecionadas: safeJsonParseGas_(r[15], []),
        interesseOptativa: isTrue(r[16]),
        optativaNucleo: opt.nucleo || '', optativaOutro: opt.outro || '', optativaTema: opt.tema || '', optativaTurno: opt.turno || '',
        optDias: opt.optDias || [], optConfirmed: Boolean(opt.optConfirmed),
        nivel: opt.nivel || '', dispensadoChefia: Boolean(opt.dispensadoChefia), dispensadoLicenca: Boolean(opt.dispensadoLicenca),
        submissaoTardia: Boolean(opt.submissaoTardia), irregularidadeEmail: opt.irregularidadeEmail || '',
        orientacaoVagas: ori.vagas || '0', orientacaoJustificativa: ori.justificativa || '', orientacaoAtuaisGrad: ori.grad || 0, orientacaoAtuaisPos: ori.pos || 0, orientacaoTemas: ori.temas || '',
        programacaoLicenca: lic.programacao || '', licencaModalidade: lic.modalidade || '', licencaAno: lic.ano || '', licencaEspecificacao: lic.especificacao || '',
        pesquisa: pesPrimary, pesquisas: pesList,
        extensaoTitulo: extPrimary.titulo || '', extensaoTipo: extPrimary.tipo || '', extensaoCoordenacao: extPrimary.coordenacao || [], extensaoPeriodo: extPrimary.periodo || '', extensaoExternos: extPrimary.externos || [], extensaoBolsistasQtd: extPrimary.bolsistasQtd || '0', extensaoBolsistasNomes: extPrimary.bolsistasNomes || '', extensaoNaoBolsistasQtd: extPrimary.naoBolsistasQtd || '0', extensaoNaoBolsistasNomes: extPrimary.naoBolsistasNomes || '', extensoes: extList,
        sugestaoTexto: r[22], observacoes: r[23], enviadoEm: r[24]
      });
    } else if (r[1] === 'ENTREGA_VALIDACAO') {
      state.mapaEntregas.push({
        id: r[0], semestre: r[2], docenteNome: r[4], origem: r[6] || 'Formulario',
        cargo: r[9] || 'Nenhum', cargoFuncao: r[10] || '', cargoOutro: r[11] || '',
        licencaProxSemestre: r[12] || 'Não', dataRegistro: r[24] || r[25]
      });
    }
  });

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
  (tabs.DB08 || []).slice(1).forEach(function (r) {
    if (!r[0]) return;
    state.dtsPublicacoes.push({
      id: r[0], dts: r[1], assunto: r[2], interessado: r[3], membros: r[4],
      controle: r[5] || 'EM CONSTRUÇÃO', tipo: r[6] || 'comissao', numero: r[7],
      data: r[8], ordemRegistro: Number(r[9]) || 0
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
      state.ementas.push({
        id: r[0], semestre: r[2], docente: r[3], turma: r[4], coddisc: r[5],
        nomedisc: r[6], enviou: r[7] === 'Sim' ? 'Sim' : 'Não', modelo: r[8] === 'Sim' ? 'Sim' : 'Não'
      });
    } else if (t === 'FUNCIONAL') {
      state.funcional.push({
        id: r[0], nome: r[3], nivelAtual: r[5], proximoNivel: r[6],
        ultimaProgr: r[7], proximaProgr: r[8], vencimento: r[9] || 'EM ANDAMENTO'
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

  return state;
}

// ---------------------------------------------------------------------------
// GRAVAÇÃO DELTA & COMPLETA EM LOTE NOS 12 BANCOS (getValues/setValues + LockService)
// ---------------------------------------------------------------------------

function writeSingleDomainTab_(ss, s, dbKey, locale, now) {
  var spec = getDbSpecByKeyOrName_(dbKey);
  if (!spec) return 0;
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
      rows.push([d.id, 'DOCENTE', d.nome, d.cargoDescricao || '', d.vinculo || 'efetivo', d.cargoGestao || 'nenhum', d.chMaximaCustom || '', d.ativo === false ? 'NAO' : 'SIM', d.inativoEm || '', d.motivoInativacao || '', JSON.stringify({ depto: d.depto || 'Serviço Social - SSN' }), now, now]);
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
      rows.push([mb.id, 'MEMBRO_NAO_DOCENTE', mb.nome, mb.funcaoPadrao || '', mb.categoria || 'Servidor', mb.orgao || '', '', 'SIM', '', '', '{}', now, now]);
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
  sh.clearContents();
  sh.getRange(1, 1, matrix.length, spec.columns.length).setValues(matrix);
  return matrix.length - 1;
}

function dbSyncDomains(stateObj, dirtyDbKeys) {
  var lock = LockService.getScriptLock();
  lock.waitLock(28000);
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

    var counts = {};
    targetKeys.forEach(function (dbKey) {
      counts[dbKey] = writeSingleDomainTab_(ss, s, dbKey, locale, now);
    });

    SpreadsheetApp.flush();
    invalidateBootCache_();
    return {
      ok: true,
      mode: targetKeys.length < SSN_12_DATABASES_SCHEMA.length ? 'delta' : 'full',
      syncedDbs: targetKeys,
      counts: counts,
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

function syncExternalSheetsTo12Dbs_() {
  var all = dbReadAll12Databases();
  var state = all.state;
  var ids = state.sheetIds || {};
  var report = [];

  var mappings = [
    { key: 'mapaId', label: 'Mapa de Produção Docente', cand: ['Respostas', 'Mapa'] },
    { key: 'filaId', label: 'Planejamento & Fila de Optativas', cand: ['Fila', 'Grade'] },
    { key: 'afastId', label: 'Afastamentos Docentes', cand: ['Afastamentos'] },
    { key: 'cadId', label: 'Cadastros Mestres SSN', cand: ['Docentes', 'Cadastros'] },
    { key: 'seiId', label: 'Processos SEI Externo', cand: ['Página1', 'Processos'] },
    { key: 'dtsId', label: 'DTSs Externo', cand: ['DTS'] },
    { key: 'patrimonioId', label: 'Patrimônio Externo', cand: ['Patrim', 'Página1'] }
  ];

  mappings.forEach(function (m) {
    var extId = ids[m.key];
    if (!extId) {
      report.push({ key: m.key, label: m.label, ok: false, skipped: true, detail: 'ID não configurado' });
      return;
    }
    try {
      var extSs = SpreadsheetApp.openById(extId);
      var extSh = extSs.getSheets()[0];
      for (var c = 0; c < m.cand.length; c++) {
        var found = extSs.getSheets().find(function (sh) {
          return sh.getName().toLowerCase().indexOf(m.cand[c].toLowerCase()) !== -1;
        });
        if (found) { extSh = found; break; }
      }
      var rows = extSh ? extSh.getDataRange().getDisplayValues() : [];
      var headers = rows.length > 0 ? rows[0].slice(0, 8) : [];
      report.push({
        key: m.key,
        label: m.label,
        ok: true,
        tabUsed: extSh ? extSh.getName() : '',
        headers: headers,
        rowsRead: Math.max(0, rows.length - 1),
        source: extSs.getName(),
        url: extSs.getUrl()
      });
    } catch (err) {
      report.push({ key: m.key, label: m.label, ok: false, detail: String(err) });
    }
  });

  dbCreate('DB06', {
    tipo_registro: 'ACTIVITY_LOG',
    semestre: state.semestreAtivo,
    ator_ou_docente: 'Workspace Sync',
    titulo_ou_nucleo: 'Sincronização Planilhas Vinculadas',
    subtipo_ou_aba: 'workspace',
    turno_ou_operacao: 'SYNC',
    detalhe_ou_obs: JSON.stringify(report)
  });

  return { ok: true, report: report, syncedAt: new Date().toISOString() };
}

function push12DbsToExternalSheets_() {
  var all = dbReadAll12Databases();
  var state = all.state;
  var ids = state.sheetIds || {};
  var results = [];
  var targets = [
    { db: 'DB07', sheetId: ids.seiId, targetTab: 'SEI_Mestre_Sync' },
    { db: 'DB08', sheetId: ids.dtsId, targetTab: 'DTS_Mestre_Sync' },
    { db: 'DB11', sheetId: ids.patrimonioId, targetTab: 'Patrimonio_Mestre_Sync' },
    { db: 'DB04', sheetId: ids.filaId, targetTab: 'Fila_Mestre_Sync' },
    { db: 'DB02', sheetId: ids.cadId, targetTab: 'Cadastros_Mestre_Sync' },
    { db: 'DB05', sheetId: ids.mapaId, targetTab: 'Mapa_Mestre_Sync' }
  ];

  var ss = getMasterSpreadsheet_();
  targets.forEach(function (t) {
    if (!t.sheetId) {
      results.push({ db: t.db, skipped: true });
      return;
    }
    try {
      var spec = getDbSpecByKeyOrName_(t.db);
      var srcSh = ss.getSheetByName(spec.tabName);
      var matrix = srcSh.getDataRange().getDisplayValues();
      var destSs = SpreadsheetApp.openById(t.sheetId);
      var destSh = destSs.getSheetByName(t.targetTab) || destSs.insertSheet(t.targetTab);
      destSh.clearContents();
      if (matrix.length > 0) {
        destSh.getRange(1, 1, matrix.length, matrix[0].length).setValues(matrix);
      }
      results.push({ db: t.db, ok: true, target: destSs.getName(), tab: t.targetTab, rows: Math.max(0, matrix.length - 1) });
    } catch (err) {
      results.push({ db: t.db, ok: false, error: String(err) });
    }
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
    } catch (e) {}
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
    } catch (e) {}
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
  } catch (mvErr) {}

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
          sh10.getRange(r + 1, 14, 1, 1).setValue(JSON.stringify(det));
          sh10.getRange(r + 1, 16, 1, 1).setValue(new Date().toISOString());
          break;
        }
      }
      SpreadsheetApp.flush();
    }
  } catch (dbErr) {}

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
  } catch (mvErr) {}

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
            sh09.getRange(r + 1, 9, 1, 1).setValue(JSON.stringify({ driveFolderUrl: folderUrl, pautaDocUrl: docUrl }));
            sh09.getRange(r + 1, 13, 1, 1).setValue(new Date().toISOString());
            break;
          }
        }
        SpreadsheetApp.flush();
      }
    } catch (dbErr) {}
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
