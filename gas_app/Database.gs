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
    if (!skipLock) SpreadsheetApp.flush();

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
          return { ok: true, mode: 'logical_archive', id: pk };
        }
        sh.deleteRow(i + 2);
        SpreadsheetApp.flush();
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

function dbReadAll12Databases() {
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

  return {
    ok: true,
    spreadsheetId: ss ? ss.getId() : '',
    spreadsheetName: ss ? ss.getName() : 'Modo Offline',
    spreadsheetUrl: ss ? ss.getUrl() : '',
    locale: ss ? ss.getSpreadsheetLocale() : 'pt_BR',
    counts: counts,
    tabs: rawTabs,
    state: hydrateUnifiedStateFrom12Dbs_(rawTabs),
    loadedAt: new Date().toISOString()
  };
}

function hydrateUnifiedStateFrom12Dbs_(tabs) {
  var isTrue = function (v) { return /^(sim|true|1|yes|s)$/i.test(String(v || '').trim()); };

  var state = {
    semestreAtivo: SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO,
    qtdOptativasPlanejada: SSN_BOOTSTRAP_CONFIG.QTD_OPTATIVAS_PLANEJADA,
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
    sheetIds: Object.assign({}, SSN_BOOTSTRAP_CONFIG.LINKED_IDS),
    alertasConferidos: [],
    accessControl: { activeRole: 'departamento', keys: [] }
  };

  // DB01
  (tabs.DB01 || []).slice(1).forEach(function (r) {
    var tipo = r[1];
    if (tipo === 'CONFIG') {
      if (r[2] === 'semestreAtivo' && r[3]) state.semestreAtivo = r[3];
      if (r[2] === 'qtdOptativasPlanejada' && r[3]) state.qtdOptativasPlanejada = Number(r[3]) || 7;
      if (r[2] === 'accessControl_activeRole' && r[3]) state.accessControl.activeRole = r[3];
    } else if (tipo === 'SHEET_ID') {
      state.sheetIds[r[2]] = r[3] || '';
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
      state.alocacoesGrade.push({
        id: r[0], semestre: r[2], docenteId: r[3], docenteNome: r[4],
        disciplinaCodigo: r[5], disciplinaNome: r[6], turma: r[7], dia: r[8],
        horario: r[9], turno: r[10] === 'Noite' ? 'Noite' : 'Tarde',
        chSemanal: Number(r[11]) === 2 ? 2 : 4, salaId: r[12],
        alunosPrevistos: Number(r[13]) || 0, isOptativa: isTrue(r[17]),
        periodoCodigo: r[18] || '', enfase: r[19] || ''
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
      var ext = safeJsonParseGas_(r[21], {});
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
        orientacaoVagas: ori.vagas || '0', orientacaoJustificativa: ori.justificativa || '', orientacaoAtuaisGrad: ori.grad || 0, orientacaoAtuaisPos: ori.pos || 0, orientacaoTemas: ori.temas || '',
        programacaoLicenca: lic.programacao || '', licencaModalidade: lic.modalidade || '', licencaAno: lic.ano || '', licencaEspecificacao: lic.especificacao || '',
        pesquisa: safeJsonParseGas_(r[20], null),
        extensaoTitulo: ext.titulo || '', extensaoTipo: ext.tipo || '', extensaoCoordenacao: ext.coordenacao || [], extensaoPeriodo: ext.periodo || '', extensaoExternos: ext.externos || [], extensaoBolsistasQtd: ext.bolsistasQtd || '0', extensaoBolsistasNomes: ext.bolsistasNomes || '',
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
        dataEntrada: r[6], unidade: r[8], situacao: r[9] || 'Em andamento', pendencia: r[10],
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
      state.plenariaPreparacoes.push({
        id: r[0], ano: r[2], tipo: r[4] || 'Ordinária', numero: r[5], dataIso: r[6],
        chamadaTipo: r[7] || '1a_chamada', pautaTexto: r[11],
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
        parametersConfirmed: isTrue(r[12]), fases: [], candidatos: [], barema: [], ocorrencias: [], atualizadoEm: r[15]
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
      state.appsScriptsRegistry.push({ id: r[0], nome: r[3], modulo: r[4], freq: r[5], execUrl: r[6], sheetIdKey: r[7], versao: r[8] });
    } else if (t === 'SISTEMA_UFF') {
      state.sistemasUffLinks.push({ id: r[0], cat: r[2], titulo: r[3], freq: r[5], link: r[6], status: r[9] || 'on', desc: p.desc || '' });
    } else if (t === 'MANUAL_VIVO') {
      state.manuaisVivos.push(Object.assign({ id: r[0], codigo: r[2], titulo: r[3], moduloDestino: r[4], resumo: p.resumo || '', passos: p.passos || [] }, p));
    }
  });

  return state;
}

// ---------------------------------------------------------------------------
// GRAVAÇÃO COMPLETA EM LOTE NOS 12 BANCOS (getValues/setValues + LockService)
// ---------------------------------------------------------------------------

function dbSyncFullState(stateObj) {
  var lock = LockService.getScriptLock();
  lock.waitLock(28000);
  try {
    var ss = getMasterSpreadsheet_();
    if (!ss) throw new Error('Planilha Mestre indisponível.');
    var locale = ss.getSpreadsheetLocale() || 'pt_BR';
    var now = new Date().toISOString();
    var s = stateObj || {};
    var writeTab = function (dbKey, rows) {
      var spec = getDbSpecByKeyOrName_(dbKey);
      var sh = ensureSheetForSpec_(ss, spec);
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
    };

    var counts = {};

    // DB01
    var r01 = [
      ['CFG-SEMESTRE', 'CONFIG', 'semestreAtivo', s.semestreAtivo || '2026.2', 'string', '', '', '', '', '', 'NAO', now, now],
      ['CFG-QTD-OPT', 'CONFIG', 'qtdOptativasPlanejada', String(s.qtdOptativasPlanejada || 7), 'number', '', '', '', '', '', 'NAO', now, now],
      ['CFG-ROLE', 'CONFIG', 'accessControl_activeRole', (s.accessControl && s.accessControl.activeRole) || 'departamento', 'string', '', '', '', '', '', 'NAO', now, now]
    ];
    Object.keys(s.sheetIds || {}).forEach(function (k) {
      r01.push(['SID-' + k, 'SHEET_ID', k, String(s.sheetIds[k] || ''), 'string', '', '', '', '', '', 'NAO', now, now]);
    });
    Object.keys(s.docenteAliasMap || {}).forEach(function (k, idx) {
      r01.push(['AL-' + (idx + 1), 'ALIAS_DOCENTE', k, s.docenteAliasMap[k], 'canonical', '', '', '', '', '', 'NAO', now, now]);
    });
    (s.docentesExcluidos || []).forEach(function (n, idx) {
      r01.push(['EXD-' + (idx + 1), 'EXCLUSAO_DOCENTE', n, 'EXCLUIDO', '', '', '', '', '', '', 'NAO', now, now]);
    });
    (s.salasExcluidas || []).forEach(function (n, idx) {
      r01.push(['EXS-' + (idx + 1), 'EXCLUSAO_SALA', n, 'EXCLUIDO', '', '', '', '', '', '', 'NAO', now, now]);
    });
    (s.disciplinasExcluidas || []).forEach(function (n, idx) {
      r01.push(['EXDC-' + (idx + 1), 'EXCLUSAO_DISC', n, 'EXCLUIDO', '', '', '', '', '', '', 'NAO', now, now]);
    });
    Object.keys(s.semestreStatus || {}).forEach(function (sem, idx) {
      r01.push(['SS-' + (idx + 1), 'SEMESTRE_STATUS', sem, s.semestreStatus[sem] || 'rascunho', 'status', '', '', '', '', '', 'NAO', now, now]);
    });
    Object.keys(s.docentesOcultosSemestre || {}).forEach(function (sem, idx) {
      r01.push(['DO-' + (idx + 1), 'DOC_OCULTO_SEM', sem, JSON.stringify(s.docentesOcultosSemestre[sem] || []), 'json', '', '', '', '', '', 'NAO', now, now]);
    });
    (s.alertasConferidos || []).forEach(function (alId, idx) {
      r01.push(['ALC-' + (idx + 1), 'ALERTA_CONFERIDO', alId, 'CONFERIDO', '', '', '', '', '', '', 'NAO', now, now]);
    });
    ((s.accessControl && s.accessControl.keys) || []).forEach(function (k) {
      r01.push([k.id, 'RBAC_KEY', k.label, k.role, k.role, k.salt, k.hashHex, k.certameId || '', k.validFrom || '', k.validTo || '', k.revoked ? 'SIM' : 'NAO', k.createdAt || now, now]);
    });
    counts.DB01 = writeTab('DB01', r01);

    // DB02
    var r02 = [];
    (s.docentes || []).forEach(function (d) {
      r02.push([d.id, 'DOCENTE', d.nome, d.cargoDescricao || '', d.vinculo || 'efetivo', d.cargoGestao || 'nenhum', d.chMaximaCustom || '', d.ativo === false ? 'NAO' : 'SIM', d.inativoEm || '', d.motivoInativacao || '', JSON.stringify({ depto: d.depto || 'Serviço Social - SSN' }), now, now]);
    });
    (s.disciplinasCatalogo || []).forEach(function (dc) {
      r02.push([dc.codigo, 'DISCIPLINA', dc.codigo, dc.nome, dc.tipo || 'obrigatoria', dc.periodoSugerido || '', dc.chSemanal || 4, 'SIM', '', '', '{}', now, now]);
    });
    (s.salas || []).forEach(function (sl) {
      r02.push([sl.id, 'SALA', sl.codigo, sl.nome, 'fisica', sl.bloco || '', sl.capacidade || 45, sl.infraResumo || '', '', '', JSON.stringify({ arCondicionado: sl.arCondicionado !== false, datashowSemHdmi: Boolean(sl.datashowSemHdmi), datashowSom: sl.datashowSom !== false, caixaSom: sl.caixaSom !== false, modulacaoEspacoAvancado: sl.modulacaoEspacoAvancado }), now, now]);
    });
    (s.regrasCH || []).forEach(function (rg) {
      r02.push([rg.id, 'REGRA_CH', rg.cargo, rg.cargo, 'regra', rg.cargo, rg.chMaxima, rg.descricao, '', '', '{}', now, now]);
    });
    (s.membrosNaoDocentes || []).forEach(function (mb) {
      r02.push([mb.id, 'MEMBRO_NAO_DOCENTE', mb.nome, mb.funcaoPadrao || '', mb.categoria || 'Servidor', mb.orgao || '', '', 'SIM', '', '', '{}', now, now]);
    });
    counts.DB02 = writeTab('DB02', r02);

    // DB03
    var r03 = [];
    (s.alocacoesGrade || []).forEach(function (a) {
      r03.push([a.id, 'ALOCACAO', a.semestre, a.docenteId, a.docenteNome, a.disciplinaCodigo, a.disciplinaNome, a.turma, a.dia, a.horario, a.turno === 'Noite' ? 'Noite' : 'Tarde', a.chSemanal || 4, a.salaId, a.alunosPrevistos || 0, 1, '', '', a.isOptativa ? 'SIM' : 'NAO', a.periodoCodigo || '', a.enfase || '', now, now]);
    });
    (s.projecoes || []).forEach(function (p) {
      var rowNum = r03.length + 2;
      r03.push([p.id, 'PROJECAO', p.semestre, '', '', p.disciplinaCodigo, p.disciplinaNome, '', '', '', p.turno === 'Noite' ? 'Noite' : 'Tarde', 4, '', p.alunosEstimados || 0, p.turmasPlanejadas || 1, '=ROUND(N' + rowNum + '/MAX(1,O' + rowNum + '),0)', '=IF(P' + rowNum + '>65,"CRITICO >65/TURMA",IF(P' + rowNum + '>=60,"ATENCAO >=60","OK"))', 'NAO', '', '', now, now]);
    });
    counts.DB03 = writeTab('DB03', r03);

    // DB04
    var r04 = [];
    (s.filaOptativas || []).forEach(function (f) {
      r04.push([f.id, 'FILA_OPTATIVA', f.ordem, f.docenteNome, f.disciplinaNome, f.turnoPreferencial || 'Tarde', f.semestreAlvo, f.turmaCodigo || '', f.status || 'na_fila', f.historicoPrioridade || '', f.observacao || '', 'SIM', now, now]);
    });
    (s.criteriosOptativas || []).forEach(function (c) {
      r04.push([c.id, 'CRITERIO_OPTATIVA', 1, c.codigo, c.titulo, c.categoria, '', '', 'Ativo', '', c.descricao, c.ativo ? 'SIM' : 'NAO', now, now]);
    });
    (s.afastamentos || []).forEach(function (af) {
      r04.push([af.id, 'AFASTAMENTO', af.ano, af.docenteNome, af.tipo, af.inicio, af.termino, af.instituicao, af.status, af.plenaria || '', '', 'SIM', now, now]);
    });
    counts.DB04 = writeTab('DB04', r04);

    // DB05
    var r05 = [];
    var isSecond = /\.2$/.test(String(s.semestreAtivo || ''));
    (s.respostasFormulario || []).forEach(function (rp) {
      r05.push([
        rp.id, 'RESPOSTA_FORM', rp.semestre, rp.docenteId || '', rp.docenteNome,
        rp.emailInstitucional || '', rp.origem || 'formulario-publico', rp.isSubstituto ? 'SIM' : 'NAO',
        rp.substitutoNome || '', rp.cargoTipo || '', rp.cargoFuncao || '', rp.cargoOutro || '',
        rp.licencaProxSem || '', rp.dispensaMotivo || '', JSON.stringify(rp.diasPreferenciais || []),
        JSON.stringify(rp.disciplinasSelecionadas || []), rp.interesseOptativa ? 'SIM' : 'NAO',
        JSON.stringify({ nucleo: rp.optativaNucleo, outro: rp.optativaOutro, tema: rp.optativaTema, turno: rp.optativaTurno }),
        JSON.stringify({ vagas: rp.orientacaoVagas, justificativa: rp.orientacaoJustificativa, grad: rp.orientacaoAtuaisGrad, pos: rp.orientacaoAtuaisPos, temas: rp.orientacaoTemas }),
        isSecond ? '{}' : JSON.stringify({ programacao: rp.programacaoLicenca, modalidade: rp.licencaModalidade, ano: rp.licencaAno, especificacao: rp.licencaEspecificacao }),
        JSON.stringify(rp.pesquisa || null),
        JSON.stringify({ titulo: rp.extensaoTitulo, tipo: rp.extensaoTipo, coordenacao: rp.extensaoCoordenacao, periodo: rp.extensaoPeriodo, externos: rp.extensaoExternos, bolsistasQtd: rp.extensaoBolsistasQtd, bolsistasNomes: rp.extensaoBolsistasNomes }),
        rp.sugestaoTexto || '', rp.observacoes || '', rp.enviadoEm || now, now, now
      ]);
    });
    (s.mapaEntregas || []).forEach(function (me) {
      r05.push([me.id, 'ENTREGA_VALIDACAO', me.semestre, '', me.docenteNome, '', me.origem, 'NAO', '', me.cargo, me.cargoFuncao || '', me.cargoOutro || '', me.licencaProxSemestre || 'Não', '', '[]', '[]', 'NAO', '{}', '{}', '{}', '{}', '{}', '', '', me.dataRegistro || now, now, now]);
    });
    counts.DB05 = writeTab('DB05', r05);

    // DB06
    var r06 = [];
    (s.mapaOptativas || []).forEach(function (x) { r06.push([x.id, 'MAPA_OPTATIVA', x.semestre, x.docente, x.disciplinaOptativa, x.nucleo, x.turno, x.confirmado, JSON.stringify(x), '', now, now]); });
    (s.mapaOrientacoes || []).forEach(function (x) { r06.push([x.id, 'MAPA_ORIENTACAO', x.semestre, x.docente, x.temas, 'Orientação', '', x.vagasProximoPeriodo, JSON.stringify(x), x.justificativa || '', now, now]); });
    (s.mapaPesquisas || []).forEach(function (x) { r06.push([x.id, 'MAPA_PESQUISA', x.semestre, (x.pesquisadores || []).join('; '), x.nucleoGrupo, x.modalidade || 'Grupo / Núcleo', '', x.possuiBolsistas, JSON.stringify(x), x.linhasPesquisa || '', now, now]); });
    (s.mapaExtensoes || []).forEach(function (x) { r06.push([x.id, 'MAPA_EXTENSAO', x.semestre, (x.coordenacao || []).join('; '), x.tituloAcao, x.tipo, '', x.possuiBolsistas, JSON.stringify(x), x.periodoAcao || '', now, now]); });
    (s.mapaLicencas || []).forEach(function (x) { r06.push([x.id, 'MAPA_LICENCA', x.semestre, x.docente, x.especificacao, x.modalidade, x.ano, '', JSON.stringify(x), x.especificacao, now, now]); });
    (s.mapaSugestoes || []).forEach(function (x) { r06.push([x.id, 'MAPA_SUGESTAO', x.semestre, x.docente, 'Sugestão', '', '', '', '{}', x.sugestao, now, now]); });
    (s.auditoriaMapa || []).slice(-120).forEach(function (x) { r06.push([x.id, 'AUDIT_LOG', s.semestreAtivo || '', x.usuario, x.campo || '', x.aba, x.operacao, '', JSON.stringify(x), x.valorNovo || '', x.timestamp || now, now]); });
    (s.atividadesRecentes || []).slice(-120).forEach(function (x) { r06.push([x.id, 'ACTIVITY_LOG', s.semestreAtivo || '', x.ator, x.regra, x.modulo, 'LOG', '', '{}', x.detalhe, x.timestamp || now, now]); });
    counts.DB06 = writeTab('DB06', r06);

    // DB07
    var r07 = [];
    (s.sei || []).forEach(function (p) {
      r07.push([String(p.id), 'SEI', p.numero, p.numero, p.assunto, p.interessado, p.dataEntrada, '', p.unidade || 'SSN', p.situacao || 'Em andamento', p.pendencia || '', JSON.stringify({ vistoSSN: p.vistoSSN, cienciaChefia: p.cienciaChefia, cienciaInteressado: p.cienciaInteressado, encaminhado: p.encaminhado, unidadeEncaminhar: p.unidadeEncaminhar, unidadeOrigem: p.unidadeOrigem }), p.arquivado ? 'SIM' : 'NAO', p.observacoes || '', JSON.stringify(p.historico || []), now, now]);
    });
    (s.scdp || []).forEach(function (sc) {
      r07.push([sc.id, 'SCDP', sc.pcdp, sc.tipo, sc.docenteNome, sc.local, sc.inicio, sc.termino, sc.instituicao, sc.status, sc.pendencia || '', JSON.stringify({ enviarDoc: sc.enviarDoc, docForaPadrao: sc.docForaPadrao, prazo: sc.prazo, prazoProrrogacao: sc.prazoProrrogacao }), sc.usufruida ? 'SIM' : 'NAO', sc.observacoes || '', '[]', now, now]);
    });
    counts.DB07 = writeTab('DB07', r07);

    // DB08
    var r08 = (s.dtsPublicacoes || []).map(function (d) {
      return [d.id, d.dts, d.assunto, d.interessado || 'SSN', d.membros || '', d.controle || 'EM CONSTRUÇÃO', d.tipo || 'comissao', d.numero || '', d.data || '', d.ordemRegistro || 0, now, now];
    });
    counts.DB08 = writeTab('DB08', r08);

    // DB09
    var r09 = [];
    Object.keys(s.plenarias || {}).forEach(function (ano) {
      var pl = s.plenarias[ano];
      r09.push(['PL-' + ano, 'PLENARIA_ANO', ano, 'Plenárias SSN ' + ano, '', '', '', '', '', 'Ativo', JSON.stringify(pl.docentes || []), JSON.stringify(pl.datas || []), now, now]);
    });
    (s.plenariaPreparacoes || []).forEach(function (pr) {
      r09.push([pr.id, 'PLENARIA_PREP', pr.ano, pr.tipo + ' ' + pr.numero, pr.tipo, pr.numero, pr.dataIso, pr.chamadaTipo, '', 'Preparada', JSON.stringify(pr.documentosAnexos || []), pr.pautaTexto || '', now, now]);
    });
    (s.ementas || []).forEach(function (em) {
      r09.push([em.id, 'EMENTA', em.semestre, em.docente, em.turma, em.coddisc, em.nomedisc, em.enviou, em.modelo, em.enviou === 'Sim' && em.modelo === 'Sim' ? 'Conforme' : 'Pendente', '{}', '', now, now]);
    });
    (s.funcional || []).forEach(function (fn) {
      r09.push([fn.id, 'FUNCIONAL', s.semestreAtivo || '2026', fn.nome, '', fn.nivelAtual, fn.proximoNivel, fn.ultimaProgr, fn.proximaProgr, fn.vencimento, '{}', '', now, now]);
    });
    counts.DB09 = writeTab('DB09', r09);

    // DB10
    var r10 = [];
    (s.concursosCertames || []).forEach(function (c) {
      r10.push([c.id, c.id, 'CERTAME', c.edital, c.processoSei, c.modalidade, (c.pesoPe || 4) + '/' + (c.pesoDi || 3) + '/' + (c.pesoTi || 3), c.vagas || 1, c.pesoPe || 4, c.pesoDi || 3, c.pesoTi || 3, '', c.parametersConfirmed ? 'SIM' : 'NAO', JSON.stringify({ area: c.area, unidade: c.unidade, datasPeriodo: c.datasPeriodo, salaEscrita: c.salaEscrita, salaDidatica: c.salaDidatica, salaBanca: c.salaBanca, pesoTiG1: c.pesoTiG1 || 4, pesoTiG2: c.pesoTiG2 || 3, pesoTiG3: c.pesoTiG3 || 2, pesoTiG4: c.pesoTiG4 || 1 }), now, now]);
      (c.fases || []).forEach(function (f) {
        (f.itens || []).forEach(function (it) {
          r10.push([c.id + '::' + f.id + '::' + it.id, c.id, 'FASE_ITEM', it.titulo, it.id, f.id, it.papel, f.ordem, '', '', '', '', it.concluido ? 'SIM' : 'NAO', JSON.stringify({ faseTitulo: f.titulo, faseSubtitulo: f.subtitulo, waived: Boolean(f.waived), explainer: f.explainer || {}, detalhe: it.detalhe, prazo: it.prazo, obs: it.obs }), now, now]);
        });
      });
      (c.candidatos || []).forEach(function (cd) {
        var bm = (c.barema || []).find(function (b) { return b.candidatoId === cd.id; }) || { g1: 0, g2: 0, g3: 0, g4: 0 };
        var rowIdx = r10.length + 2;
        var wSum = (Number(c.pesoPe) || 4) + (Number(c.pesoDi) || 3) + (Number(c.pesoTi) || 3);
        r10.push([cd.id, c.id, 'CANDIDATO_BAREMA', cd.nome, cd.inscricao, cd.situacao || 'Presente', '', bm.g1 || 0, bm.g2 || 0, bm.g3 || 0, bm.g4 || 0, '=ROUND((' + (cd.nPe || 0) + '*' + (c.pesoPe || 4) + '+' + (cd.nDi || 0) + '*' + (c.pesoDi || 3) + '+' + (cd.nTi || 0) + '*' + (c.pesoTi || 3) + ')/' + Math.max(1, wSum) + ',2)', cd.situacao || 'Presente', JSON.stringify({ nPe: cd.nPe, nDi: cd.nDi, nTi: cd.nTi, g1: bm.g1, g2: bm.g2, g3: bm.g3, g4: bm.g4, recursoPe: cd.recursoPe, obs: cd.obs }), now, now]);
      });
      (c.ocorrencias || []).forEach(function (oc) {
        r10.push([oc.id, c.id, 'OCORRENCIA', oc.descricao, oc.dataHora, oc.fase, oc.responsavel, '', '', '', '', '', 'REGISTRADA', '{}', now, now]);
      });
    });
    counts.DB10 = writeTab('DB10', r10);

    // DB11
    var r11 = [];
    (s.patrimonioBens || []).forEach(function (b) {
      var loc = /chefia/i.test(String(b.local || '')) ? 'Sala da Chefia SSN' : 'Sala 516';
      r11.push([b.id, 'PATRIMONIO_BEM', b.tombamento, b.descricao, '', loc, b.estadoConservacao || 'Normal', 1, 1, '', JSON.stringify({ observacao: b.observacao || '' }), now, now]);
    });
    (s.patrimonioCompras || []).forEach(function (cp) {
      r11.push([cp.id, 'PATRIMONIO_COMPRA', cp.ano, cp.item, cp.unidade, 'Sala 516', cp.statusEntrega || 'Pendente', cp.qtdSolicitada || 0, cp.qtdRecebida || 0, '', JSON.stringify({ observacao: cp.observacao || '' }), now, now]);
    });
    (s.gedocDocumentos || []).forEach(function (gd) {
      r11.push([gd.id, 'GEDOC_DOC', gd.especie, gd.numero, gd.data, gd.assunto, 'Salvo', 0, 0, gd.orientacao || 'portrait', JSON.stringify(gd), now, now]);
    });
    counts.DB11 = writeTab('DB11', r11);

    // DB12
    var r12 = [
      ['KPI-DOC', 'KPI_FORMULA', 'KPI', 'Docentes Ativos', 'planejamento', 'DB02', 'Automático', '', 'info', 'ATIVO', '=COUNTIFS(DB02_Cadastros_Mestres!B2:B,"DOCENTE",DB02_Cadastros_Mestres!H2:H,"SIM")', '{}', now, now],
      ['KPI-GRADE', 'KPI_FORMULA', 'KPI', 'Alocações na Grade', 'planejamento', 'DB03', 'Automático', '', 'info', 'ATIVO', '=COUNTIF(DB03_Planejamento_Grade!B2:B,"ALOCACAO")', '{}', now, now],
      ['KPI-SEI', 'KPI_FORMULA', 'KPI', 'Processos SEI Abertos', 'sei-scdp', 'DB07', 'Automático', '', 'alta', 'ATIVO', '=COUNTIFS(DB07_SEI_SCDP!B2:B,"SEI",DB07_SEI_SCDP!M2:M,"NAO")', '{}', now, now]
    ];
    (s.checklists || []).forEach(function (c) {
      r12.push([c.id, 'CHECKLIST', c.manualId, c.titulo, c.moduloDestino, c.setor, c.responsavel, c.prazo, c.prioridade, c.concluido ? 'SIM' : 'NAO', c.concluido ? '1' : '0', JSON.stringify({ descricao: c.descricao || '' }), now, now]);
    });
    (s.automacoes || []).forEach(function (au) {
      r12.push([au.id, 'AUTOMACAO', 'AUTO', au.nome, au.moduloDestino, au.gatilho, 'Sistema SSN', au.moduloOrigem, 'alta', au.ativa ? 'SIM' : 'NAO', au.execucoes || 0, JSON.stringify({ acaoAutomatica: au.acaoAutomatica }), now, now]);
    });
    (s.appsScriptsRegistry || []).forEach(function (as) {
      r12.push([as.id, 'APPS_SCRIPT', as.id, as.nome, as.modulo, as.freq || 'Contínuo', as.execUrl, as.sheetIdKey || '', as.versao || 'v2', 'on', '0', '{}', now, now]);
    });
    (s.sistemasUffLinks || []).forEach(function (uf) {
      r12.push([uf.id, 'SISTEMA_UFF', uf.cat, uf.titulo, 'sistemas-uff', uf.freq, uf.link, '', uf.status, uf.status, '0', JSON.stringify({ desc: uf.desc }), now, now]);
    });
    (s.manuaisVivos || []).forEach(function (mv) {
      r12.push([mv.id, 'MANUAL_VIVO', mv.codigo, mv.titulo, mv.moduloDestino, 'Gestão & Docentes', 'SSN/ESS', '', mv.versao || s.semestreAtivo || '2026.2', 'ATIVO', '0', JSON.stringify(mv), now, now]);
    });
    counts.DB12 = writeTab('DB12', r12);

    SpreadsheetApp.flush();
    return { ok: true, counts: counts, savedAt: now };
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// CONECTORES COM PLANILHAS EXTERNAS, GOOGLE DOCS & BACKUP DRIVE
// ---------------------------------------------------------------------------

function syncExternalSheetsTo12Dbs_() {
  var ss = getMasterSpreadsheet_();
  var all = dbReadAll12Databases();
  var state = all.state;
  var ids = state.sheetIds || {};
  var report = [];

  var mappings = [
    { key: 'seiId', label: 'Processos SEI Externo', cand: ['Página1', 'Processos'] },
    { key: 'dtsId', label: 'DTSs Externo', cand: ['DTS'] },
    { key: 'patrimonioId', label: 'Patrimônio Externo', cand: ['Patrim', 'Página1'] },
    { key: 'filaId', label: 'Fila de Optativas Externa', cand: ['Fila'] },
    { key: 'afastId', label: 'Afastamentos Externo', cand: ['Afastamentos'] }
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
      report.push({ key: m.key, label: m.label, ok: true, rowsRead: Math.max(0, rows.length - 1), source: extSs.getName() });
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
    { db: 'DB04', sheetId: ids.filaId, targetTab: 'Fila_Mestre_Sync' }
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
      results.push({ db: t.db, ok: true, target: destSs.getName(), rows: Math.max(0, matrix.length - 1) });
    } catch (err) {
      results.push({ db: t.db, ok: false, error: String(err) });
    }
  });
  return { ok: true, results: results, pushedAt: new Date().toISOString() };
}

function exportGoogleDocInternal_(title, bodyText, especie) {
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
    var h3 = body.appendParagraph('Escola de Serviço Social · Departamento de Serviço Social de Niterói (SSN)');
    h3.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  }
  body.appendHorizontalRule();

  String(bodyText || '').split(/\r?\n/).forEach(function (line) {
    body.appendParagraph(line);
  });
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

function listDriveFilesInternal_(query) {
  var q = "trashed = false and (mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.google-apps.folder')";
  if (query) {
    q += " and name contains '" + String(query).replace(/'/g, "\\'") + "'";
  }
  var iter = DriveApp.searchFiles(q);
  var list = [];
  while (iter.hasNext() && list.length < 25) {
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
  var all = dbReadAll12Databases();
  var stamp = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd_HHmm');
  var fileName = 'SSN_12Bancos_Backup_' + stamp + '.json';
  var file = DriveApp.getRootFolder().createFile(fileName, JSON.stringify(all), MimeType.PLAIN_TEXT);
  return { ok: true, fileId: file.getId(), fileName: file.getName(), url: file.getUrl() };
}
