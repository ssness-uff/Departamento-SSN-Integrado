export const UNIFIED_APPS_SCRIPT_CODE = `/**
 * @OnlyCurrentDoc
 * Roteador Unificado · Departamento SSN Integrado / ESS (UFF)
 * Conecta Google Drive, Google Sheets (Mapa, Planejamento, SEI, SCDP, Plenárias, Ementas, Funcional)
 * e Web Apps integrados no Google Workspace.
 */

var SSN_CONFIG = {
  MAPA_SHEET_ID: '1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE',       // Projeto 1: Mapa de Produção Docente
  PLANEJAMENTO_ID: '',                                                   // Projeto 2: Base Integrada do Planejamento
  FILA_SHEET_ID: '1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo',       // Fila de Interesse em Optativas
  AFAST_SHEET_ID: '1w8u73hRY5AENtAqACp_PnP95goT8CTQYhBE5EHKQ9aE',      // Afastamentos Docentes
  CAD_SHEET_ID: '1kCtdWZ0TG22nUibUUbbmuCD9oxcfu_fPf2k841ud2B0',        // Cadastro Docentes Planejamento
  QUADRO_DOC_ID: '1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY',       // Google Doc Quadro de Horários
  ENSALAMENTO_DOC_ID: '1SMjLKIB2fyMA5LedgMjz0h2ArW_gR_ILy5jagmiKaJM',  // Google Doc Ensalamento
  SEI_SHEET_ID: '1ZkVB2lGLsLEbOmERer8ip3nD2lKIKAph6663fzHErao',        // Acompanhamento SEI
  DTS_SHEET_ID: '1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M',        // DTSs & Comissões
  PATRIMONIO_SHEET_ID: '1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q', // Patrimônio & Compras
  GEDOC_FOLDER_ID: '1HUBL85oFy42xMG6bPIOtekTgBevlgtde',                  // Pasta Drive GEDOC
  GEDOC_DOCENTES_ID: '16X6rd6ZfNasrMYj654-me_AuUHR52jKGp1JPZjyAxqo',    // Docentes GEDOC
  PLENARIAS_FOLDER_ID: '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',              // Pasta Drive Plenárias
  SCDP_SHEET_ID: '',
  PLENARIAS_SHEET_ID: '',
  EMENTAS_SHEET_ID: '',
  FUNCIONAL_SHEET_ID: ''
};

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'status';
  var payload = { ok: true, action: action, timestamp: new Date().toISOString() };
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = body.action || 'ping';

    if (action === 'submitFormularioDocente') {
      return jsonOut(registrarRespostaFormulario_(body.data));
    }
    if (action === 'syncChecklist') {
      return jsonOut(registrarChecklistOperacional_(body.data));
    }
    return jsonOut({ ok: true, message: 'Ação processada: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function registrarRespostaFormulario_(data) {
  if (!SSN_CONFIG.MAPA_SHEET_ID) return { ok: false, reason: 'MAPA_SHEET_ID não configurado' };
  var ss = SpreadsheetApp.openById(SSN_CONFIG.MAPA_SHEET_ID);
  var aba = ss.getSheetByName('Identificação') || ss.getSheets()[0];
  aba.appendRow([
    new Date(),
    data.semestre || '',
    data.docenteNome || '',
    data.isSubstituto ? 'Substituto' : 'Efetivo',
    JSON.stringify(data.disciplinasSelecionadas || []),
    data.observacoes || ''
  ]);
  return { ok: true, savedAt: new Date().toISOString() };
}

function registrarChecklistOperacional_(items) {
  if (!SSN_CONFIG.PLANEJAMENTO_ID) return { ok: false, reason: 'PLANEJAMENTO_ID não configurado' };
  var ss = SpreadsheetApp.openById(SSN_CONFIG.PLANEJAMENTO_ID);
  var aba = ss.getSheetByName('ChecklistOperacional') || ss.insertSheet('ChecklistOperacional');
  aba.clearContents();
  aba.appendRow(['ID', 'Manual', 'Título', 'Setor', 'Responsável', 'Prazo', 'Prioridade', 'Concluído']);
  (items || []).forEach(function(item) {
    aba.appendRow([
      item.id,
      item.manualId,
      item.titulo,
      item.setor,
      item.responsavel,
      item.prazo,
      item.prioridade,
      item.concluido ? 'Sim' : 'Não'
    ]);
  });
  return { ok: true, count: (items || []).length };
}

function criarBackupDiarioWorkspace() {
  if (!SSN_CONFIG.SEI_SHEET_ID) return;
  var ss = SpreadsheetApp.openById(SSN_CONFIG.SEI_SHEET_ID);
  var stamp = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
  var folder = DriveApp.getRootFolder();
  folder.createFile('SSN_Backup_' + stamp + '.json', JSON.stringify({
    spreadsheet: ss.getName(),
    generatedAt: new Date().toISOString()
  }), MimeType.PLAIN_TEXT);
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
