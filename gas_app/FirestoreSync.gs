// ============================================================================
// FirestoreSync.gs — Ponte REST v1 Bidirecional/Tridirecional com Cloud Firestore
// Departamento de Serviço Social de Niterói (SSN / ESS / UFF)
// ----------------------------------------------------------------------------
// Integra nativamente os 12 Bancos GAS (SpreadsheetApp) + Planilhas Vinculadas
// com os 10 domínios particionados do Cloud Firestore usados pelo App AI Studio:
//   Projeto:  gen-lang-client-0680924997
//   Database: ai-studio-departamentossni-d25a6bb1-eb9a-435e-b66e-be6c2dd8d4f3
// Zero segredos hardcoded: usa ScriptApp.getOAuthToken() (escopo datastore) ou
// token opcional SSN_FIREBASE_ID_TOKEN salvo em PropertiesService.
// ============================================================================

var SSN_FIRESTORE_CONFIG_ = {
  PROJECT_ID: 'gen-lang-client-0680924997',
  DATABASE_ID: 'ai-studio-departamentossni-d25a6bb1-eb9a-435e-b66e-be6c2dd8d4f3',
  MAX_BYTES: 750000,
  DOMAIN_IDS: [
    'config_cadastros',
    'planejamento_grade',
    'mapa_producao',
    'sei_scdp',
    'dts_comissoes',
    'plenarias_ssn',
    'concursos_selecoes',
    'gedoc_patrimonio',
    'colegiado_links',
    'atividades_acesso'
  ]
};

function getFirestoreBaseUrl_() {
  return (
    'https://firestore.googleapis.com/v1/projects/' +
    encodeURIComponent(SSN_FIRESTORE_CONFIG_.PROJECT_ID) +
    '/databases/' +
    encodeURIComponent(SSN_FIRESTORE_CONFIG_.DATABASE_ID) +
    '/documents'
  );
}

function getFirestoreAuthHeader_() {
  var props = PropertiesService.getScriptProperties();
  var customIdToken = String(props.getProperty('SSN_FIREBASE_ID_TOKEN') || '').trim();
  if (customIdToken) {
    return { Authorization: 'Bearer ' + customIdToken };
  }
  return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
}

/**
 * Conversão recursiva JS -> Firestore REST Value.
 */
function jsToFirestoreValue_(val) {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  var t = typeof val;
  if (t === 'boolean') return { booleanValue: val };
  if (t === 'number') {
    if (!isFinite(val)) return { nullValue: null };
    if (Math.floor(val) === val && Math.abs(val) <= 9007199254740991) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (t === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter(function (item) { return item !== undefined; }).map(jsToFirestoreValue_)
      }
    };
  }
  if (t === 'object') {
    var fields = {};
    Object.keys(val).forEach(function (k) {
      if (val[k] !== undefined) {
        fields[k] = jsToFirestoreValue_(val[k]);
      }
    });
    return { mapValue: { fields: fields } };
  }
  return { stringValue: String(val) };
}

/**
 * Conversão recursiva Firestore REST Value -> JS.
 */
function firestoreValueToJs_(fv) {
  if (!fv || typeof fv !== 'object') return null;
  if ('nullValue' in fv) return null;
  if ('booleanValue' in fv) return Boolean(fv.booleanValue);
  if ('integerValue' in fv) return Number(fv.integerValue);
  if ('doubleValue' in fv) return Number(fv.doubleValue);
  if ('stringValue' in fv) return String(fv.stringValue);
  if ('timestampValue' in fv) return String(fv.timestampValue);
  if ('arrayValue' in fv) {
    var arr = (fv.arrayValue && fv.arrayValue.values) || [];
    return arr.map(firestoreValueToJs_);
  }
  if ('mapValue' in fv) {
    var out = {};
    var flds = (fv.mapValue && fv.mapValue.fields) || {};
    Object.keys(flds).forEach(function (k) {
      out[k] = firestoreValueToJs_(flds[k]);
    });
    return out;
  }
  return null;
}

function splitStateTo10DomainsGas_(state) {
  var st = state || {};
  return {
    config_cadastros: {
      semestreAtivo: st.semestreAtivo || '2027.1',
      semestreStatus: st.semestreStatus || {},
      sheetIds: st.sheetIds || {},
      docentes: st.docentes || [],
      salas: st.salas || [],
      disciplinasCatalogo: st.disciplinasCatalogo || [],
      regrasCH: st.regrasCH || {},
      criteriosOptativas: st.criteriosOptativas || [],
      docentesOcultosSemestre: st.docentesOcultosSemestre || {},
      docenteAliasMap: st.docenteAliasMap || {},
      docentesExcluidos: st.docentesExcluidos || [],
      salasExcluidas: st.salasExcluidas || [],
      disciplinasExcluidas: st.disciplinasExcluidas || []
    },
    planejamento_grade: {
      alocacoesGrade: st.alocacoesGrade || [],
      projecoes: st.projecoes || [],
      filaOptativas: st.filaOptativas || [],
      qtdOptativasPlanejada: Number(st.qtdOptativasPlanejada || 7),
      afastamentos: st.afastamentos || []
    },
    mapa_producao: {
      respostasFormulario: st.respostasFormulario || [],
      mapaOptativas: st.mapaOptativas || [],
      mapaOrientacoes: st.mapaOrientacoes || [],
      mapaPesquisas: st.mapaPesquisas || [],
      mapaExtensoes: st.mapaExtensoes || [],
      mapaLicencas: st.mapaLicencas || [],
      mapaSugestoes: st.mapaSugestoes || [],
      mapaEntregas: st.mapaEntregas || [],
      alertasConferidos: st.alertasConferidos || [],
      auditoriaMapa: (st.auditoriaMapa || []).slice(0, 60)
    },
    sei_scdp: {
      sei: st.sei || [],
      scdp: st.scdp || [],
      automacoes: st.automacoes || [],
      checklists: st.checklists || []
    },
    dts_comissoes: {
      dtsPublicacoes: st.dtsPublicacoes || [],
      membrosNaoDocentes: st.membrosNaoDocentes || []
    },
    plenarias_ssn: {
      plenarias: st.plenarias || {},
      plenariaPreparacoes: st.plenariaPreparacoes || []
    },
    concursos_selecoes: {
      concursosCertames: st.concursosCertames || []
    },
    gedoc_patrimonio: {
      gedocDocumentos: st.gedocDocumentos || [],
      patrimonioBens: st.patrimonioBens || [],
      patrimonioCompras: st.patrimonioCompras || []
    },
    colegiado_links: {
      ementas: st.ementas || [],
      funcional: st.funcional || [],
      sistemasUffLinks: st.sistemasUffLinks || []
    },
    atividades_acesso: {
      atividadesRecentes: (st.atividadesRecentes || []).slice(0, 30),
      accessControl: st.accessControl || null
    }
  };
}

function estimateUtf8BytesGas_(obj) {
  var str = JSON.stringify(obj) || '{}';
  try {
    return Utilities.newBlob(str, 'application/json').getBytes().length;
  } catch (e) {
    Logger.log('Aviso estimateUtf8BytesGas_: ' + e);
    return str.length;
  }
}

function testFirestoreConnectivityGas() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  try {
    var url = getFirestoreBaseUrl_() + '/test/connection';
    var resp = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: getFirestoreAuthHeader_(),
      muteHttpExceptions: true
    });
    var code = resp.getResponseCode();
    var ok = code === 200 || code === 404;
    var msg =
      code === 200
        ? 'Conectividade Firestore validada (200 OK).'
        : code === 404
        ? 'Firestore acessível (404 no doc probe test/connection é esperado).'
        : code === 403 || code === 401
        ? 'Sem permissão IAM/Token para acessar o Firestore diretamente do Apps Script (' + code + '). Use o botão "Sincronizar via Webhook / Snapshot AI Studio" ou configure SSN_FIREBASE_ID_TOKEN.'
        : 'Resposta inesperada do Firestore REST (' + code + ').';
    return {
      ok: ok,
      reachable: ok,
      statusCode: code,
      projectId: SSN_FIRESTORE_CONFIG_.PROJECT_ID,
      databaseId: SSN_FIRESTORE_CONFIG_.DATABASE_ID,
      message: msg
    };
  } catch (err) {
    return {
      ok: false,
      reachable: false,
      projectId: SSN_FIRESTORE_CONFIG_.PROJECT_ID,
      databaseId: SSN_FIRESTORE_CONFIG_.DATABASE_ID,
      error: String(err)
    };
  }
}

function pullFromFirestoreGas() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  try {
    var headers = getFirestoreAuthHeader_();
    var base = getFirestoreBaseUrl_();
    var mergedPatch = {};
    var domainsRead = [];
    var errors = [];

    for (var i = 0; i < SSN_FIRESTORE_CONFIG_.DOMAIN_IDS.length; i++) {
      var domainId = SSN_FIRESTORE_CONFIG_.DOMAIN_IDS[i];
      var resp = UrlFetchApp.fetch(base + '/ssn_domains/' + encodeURIComponent(domainId), {
        method: 'get',
        headers: headers,
        muteHttpExceptions: true
      });
      var code = resp.getResponseCode();
      if (code === 404) continue;
      if (code === 401 || code === 403) {
        return {
          ok: false,
          statusCode: code,
          error: 'Permissão negada no Firestore (' + code + '). Configure o escopo datastore/IAM para o usuário Apps Script ou importe via Snapshot JSON do AI Studio.'
        };
      }
      if (code !== 200) {
        errors.push(domainId + ': HTTP ' + code);
        continue;
      }
      var docJson = JSON.parse(resp.getContentText() || '{}');
      var payloadField = docJson && docJson.fields && docJson.fields.payload;
      var payloadObj = firestoreValueToJs_(payloadField);
      if (payloadObj && typeof payloadObj === 'object') {
        Object.keys(payloadObj).forEach(function (k) {
          mergedPatch[k] = payloadObj[k];
        });
        domainsRead.push(domainId);
      }
    }

    if (domainsRead.length === 0) {
      return {
        ok: errors.length === 0,
        count: 0,
        domains: [],
        message: errors.length
          ? 'Falha ao ler domínios: ' + errors.join('; ')
          : 'Nenhum domínio encontrado ainda no Firestore.'
      };
    }

    // Persiste imediatamente os domínios recebidos na Planilha Mestre (12 Bancos)
    var current = dbReadAll12Databases(true, false).state || {};
    var combined = Object.assign({}, current, mergedPatch);
    dbSyncFullState(combined);
    if (typeof invalidateBootCache_ === 'function') invalidateBootCache_();

    return {
      ok: true,
      count: domainsRead.length,
      domains: domainsRead,
      statePatch: mergedPatch,
      message: 'Sincronização Firestore → Apps Script & 12 Bancos concluída (' + domainsRead.length + ' domínios).'
    };
  } catch (err) {
    Logger.log('Erro pullFromFirestoreGas: ' + err);
    return { ok: false, error: String(err) };
  }
}

function pushToFirestoreGas(stateJsonOrObj, domainIdsJsonOrArr) {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  try {
    var st =
      typeof stateJsonOrObj === 'string' && stateJsonOrObj.trim()
        ? JSON.parse(stateJsonOrObj)
        : stateJsonOrObj || dbReadAll12Databases(true, false).state || {};
    var targetDomains = SSN_FIRESTORE_CONFIG_.DOMAIN_IDS.slice();
    if (domainIdsJsonOrArr) {
      var parsedIds =
        typeof domainIdsJsonOrArr === 'string' && domainIdsJsonOrArr.trim()
          ? JSON.parse(domainIdsJsonOrArr)
          : domainIdsJsonOrArr;
      if (Array.isArray(parsedIds) && parsedIds.length > 0) {
        targetDomains = parsedIds.filter(function (id) {
          return SSN_FIRESTORE_CONFIG_.DOMAIN_IDS.indexOf(id) !== -1;
        });
      }
    }

    var payloads = splitStateTo10DomainsGas_(st);
    var headers = Object.assign({ 'Content-Type': 'application/json' }, getFirestoreAuthHeader_());
    var base = getFirestoreBaseUrl_();
    var sess = getSessionContext();
    var uid = String((sess.email || 'gas_master').replace(/[^a-zA-Z0-9_-]+/g, '_')).slice(0, 64) || 'gas_master';
    var label = String(sess.email || 'Apps Script Mestre').slice(0, 160);
    var nowIso = new Date().toISOString();
    var written = 0;
    var errors = [];

    for (var i = 0; i < targetDomains.length; i++) {
      var domainId = targetDomains[i];
      var payloadObj = payloads[domainId] || {};
      var sizeBytes = estimateUtf8BytesGas_(payloadObj);
      if (sizeBytes > SSN_FIRESTORE_CONFIG_.MAX_BYTES) {
        errors.push(domainId + ': excedeu limite (' + sizeBytes + ' bytes)');
        continue;
      }

      var docUrl = base + '/ssn_domains/' + encodeURIComponent(domainId);
      var getResp = UrlFetchApp.fetch(docUrl, { method: 'get', headers: getFirestoreAuthHeader_(), muteHttpExceptions: true });
      var code = getResp.getResponseCode();
      if (code === 401 || code === 403) {
        return {
          ok: false,
          statusCode: code,
          error: 'Permissão negada no Firestore (' + code + '). Configure o escopo datastore/IAM para o usuário Apps Script ou sincronize via Snapshot JSON do AI Studio.'
        };
      }
      var nextVer = 1;
      var createdAtVal = { timestampValue: nowIso };
      if (code === 200) {
        var existingDoc = JSON.parse(getResp.getContentText() || '{}');
        var prevVer = existingDoc && existingDoc.fields && existingDoc.fields.version
          ? Number(firestoreValueToJs_(existingDoc.fields.version) || 0)
          : 0;
        nextVer = prevVer >= 1 ? prevVer + 1 : 1;
        if (existingDoc && existingDoc.fields && existingDoc.fields.createdAt && existingDoc.fields.createdAt.timestampValue) {
          createdAtVal = existingDoc.fields.createdAt;
        }
      }

      var body = {
        fields: {
          domainId: { stringValue: domainId },
          version: { integerValue: String(nextVer) },
          payload: jsToFirestoreValue_(payloadObj),
          payloadSizeBytes: { integerValue: String(sizeBytes) },
          updatedByUid: { stringValue: uid },
          updatedByLabel: { stringValue: label },
          createdAt: createdAtVal,
          updatedAt: { timestampValue: nowIso }
        }
      };

      var patchResp = UrlFetchApp.fetch(docUrl, {
        method: 'patch',
        headers: headers,
        payload: JSON.stringify(body),
        muteHttpExceptions: true
      });
      var patchCode = patchResp.getResponseCode();
      if (patchCode >= 200 && patchCode < 300) {
        written += 1;
      } else {
        errors.push(domainId + ': HTTP ' + patchCode);
      }
    }

    return {
      ok: written > 0 && errors.length === 0,
      written: written,
      domains: targetDomains,
      message:
        'Publicação Apps Script → Firestore: ' +
        written +
        '/' +
        targetDomains.length +
        ' domínios enviados' +
        (errors.length ? ' · Avisos: ' + errors.join('; ') : '.')
    };
  } catch (err) {
    Logger.log('Erro pushToFirestoreGas: ' + err);
    return { ok: false, error: String(err) };
  }
}

/**
 * Sincronização Tridirecional Completa:
 *   1. Planilhas Vinculadas (13/13) -> Planilha Mestre (12 Bancos)
 *   2. Planilha Mestre (12 Bancos) -> Firestore (10 Domínios) [se autorizado]
 *   3. Retorna diagnóstico consolidado para a interface.
 */
function syncTridirectionalGas() {
  var auth = requireRoleGas_(['departamento']);
  if (!auth.ok) return auth;
  var sheetRes = syncExternalSheetsTo12Dbs_();
  var dbState = dbReadAll12Databases(true, false).state || {};
  var fsRes = pushToFirestoreGas(dbState);
  return {
    ok: true,
    sheetsSync: sheetRes,
    firestoreSync: fsRes,
    syncedAt: new Date().toISOString()
  };
}
