// ============================================================================
// Setup.gs — Provisionamento Automático & Schema dos 12 Bancos de Dados (V8)
// Departamento de Serviço Social de Niterói (SSN / ESS / UFF)
// ----------------------------------------------------------------------------
// Execute `inicializarBancosDeDados()` uma única vez no editor do Apps Script
// ou via menu `🏛️ Departamento SSN (12 Bancos)` para criar, formatar, validar
// e popular de forma idempotente todas as 12 abas estruturadas.
// ============================================================================

var SSN_BOOTSTRAP_CONFIG = {
  MASTER_SHEET_ID: '', // Vazio = usa automaticamente a planilha vinculada (getActiveSpreadsheet)
  SEMESTRE_ATIVO: '2027.1',
  QTD_OPTATIVAS_PLANEJADA: 11,
  COMISSAO_EXTRA_MAX: 7,
  BANCA_ALLOWED_COUNTS: [3, 5],
  ADMIN_EMAILS: [
    'ssn.ess@id.uff.br',
    'fabio.simas@id.uff.br',
    'andrea.vale@id.uff.br',
    'robson.silva@id.uff.br',
    'larissa.pereira@id.uff.br'
  ],
  APPS_SCRIPT_DEFAULTS: {
    'AS-01': 'https://script.google.com/a/macros/id.uff.br/s/AKfycbzWrJpNp0e2QtSLN6UI-Ckg_nTNcmpTrErDLVozKv2gBK662AMRxs7nBGnbfsE2cE1N/exec',
    'AS-02': 'https://script.google.com/macros/s/AKfycbwTTWizk4SbZvzvsW3gsxb_-AkU1GGgmaVIgGrvcJ_peDOf7L0nsEF3mLVQ0UBXzA4/exec',
    'AS-03': 'https://script.google.com/macros/s/AKfycbxhf9zwpyozMSjp7g2S6rK3s1N3rzAhBaZYnPCHVvpBuWANMMcKdn7TlUfpuG8D9to/exec',
    'AS-04': 'https://script.google.com/a/macros/id.uff.br/s/AKfycbyDJFk9hfyC7jpjhzvYgZH53a7DhB46oU7gFu3yo3PyRsvdEeG1yerLJ88U9u0Ey0Tc/exec',
    'AS-05': 'https://script.google.com/macros/s/AKfycbz1D8Mnath8Wm7Vcz__thArFCmn3X3BtuwxmKOo9Rf0hQ42Hb-XuDtGN_mEvZOebk0/exec',
    'AS-06': 'https://script.google.com/a/macros/id.uff.br/s/AKfycby-VIr76aDGJhnvKyGLqvQrTcA-nwLrJHCREwcHybuI-uto2XEI0NOrm7YN14ddgyA/exec',
    'AS-07': 'https://script.google.com/macros/s/AKfycbz480BkE8YNXIRKhUxm0VmKl7Rf5mtpxrZxgKCeR4U8_pNd-DyQRxSSbG9-CesxMHA/exec',
    'AS-08': 'https://script.google.com/macros/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec',
    'AS-09': 'https://script.google.com/a/macros/id.uff.br/s/AKfycbyCOk-xYLGXGnl0q-3amyGBhLhv7gDxKv9hm08sUnLVOTmHeCr8cqqy5tlMJtP9gmk/exec',
    'AS-10': 'https://script.google.com/a/macros/id.uff.br/s/AKfycbyazuoYa6eDacIIAhxhrxvH0c9HbrXyZJJ3btB6oIQqXGE9q42JdOMLj8KSuOZG6G0/exec',
    'AS-11': 'https://script.google.com/a/macros/id.uff.br/s/AKfycbwHdaQ5iXTI6ty717XfILHQAd46l96bqrIR5-v9tu5KxBRko-cU26pp-OhT9h-aOEQ_/exec',
    'AS-12': 'https://script.google.com/a/macros/id.uff.br/s/AKfycbwWWph7k-YFvtm_f2XK7_IOwXm7QsFHsiREQtABOBSprTsUbYe4neLsgekLmlZvSHA/exec',
    'AS-13': 'https://script.google.com/a/macros/id.uff.br/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec?page=dashboard'
  },
  LINKED_IDS: {
    masterId: '',
    mapaId: '1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE',
    filaId: '1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo',
    afastId: '1w8u73hRY5AENtAqACp_PnP95goT8CTQYhBE5EHKQ9aE',
    cadId: '1kCtdWZ0TG22nUibUUbbmuCD9oxcfu_fPf2k841ud2B0',
    baseId: '',
    seiId: '1ZkVB2lGLsLEbOmERer8ip3nD2lKIKAph6663fzHErao',
    scdpId: '',
    plenariasId: '',
    ementasId: '',
    funcionalId: '',
    quadroDocId: '1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY',
    ensalamentoDocId: '1SMjLKIB2fyMA5LedgMjz0h2ArW_gR_ILy5jagmiKaJM',
    dtsId: '1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M',
    patrimonioId: '1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q',
    gedocFolderId: '1HUBL85oFy42xMG6bPIOtekTgBevlgtde',
    gedocDocentesId: '16X6rd6ZfNasrMYj654-me_AuUHR52jKGp1JPZjyAxqo',
    plenariasFolderId: '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB'
  }
};

var SSN_12_DATABASES_SCHEMA = [
  {
    key: 'DB01',
    tabName: 'DB01_Config_Acessos',
    headerColor: '#111D13',
    headerFont: '#FFFFFF',
    purpose: 'Parâmetros globais (semestreAtivo), 18 Workspace IDs, Admins, Endpoints AS-01..AS-13, aliases/exclusões permanentes e chaves RBAC (SHA-256).',
    columns: [
      'id', 'tipo_registro', 'chave', 'valor', 'role_ou_tipo',
      'salt', 'hashHex', 'certameId', 'validFrom', 'validTo',
      'revoked', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['CONFIG', 'SHEET_ID', 'ADMIN_EMAIL', 'APPS_SCRIPT_URL', 'ALIAS_DOCENTE', 'EXCLUSAO_DOCENTE', 'EXCLUSAO_SALA', 'EXCLUSAO_DISC', 'RBAC_KEY', 'SEMESTRE_STATUS', 'DOC_OCULTO_SEM', 'ALERTA_CONFERIDO'] }
    ]
  },
  {
    key: 'DB02',
    tabName: 'DB02_Cadastros_Mestres',
    headerColor: '#0F2E12',
    headerFont: '#FFFFFF',
    purpose: 'Docentes (Zero-PII), Catálogo de Disciplinas (incl. TCC oculto), 18 Salas ESS (incl. 303 e AV 20/60/80), Regras CH e Membros Não Docentes.',
    columns: [
      'id', 'entidade', 'codigo_ou_nome', 'titulo_ou_cargo', 'vinculo_ou_tipo',
      'categoria_ou_gestao', 'valor_ch_cap', 'ativo_ou_infra', 'inativoEm',
      'motivoInativacao', 'extra_json', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['DOCENTE', 'DISCIPLINA', 'SALA', 'REGRA_CH', 'MEMBRO_NAO_DOCENTE'] }
    ]
  },
  {
    key: 'DB03',
    tabName: 'DB03_Planejamento_Grade',
    headerColor: '#0F2E12',
    headerFont: '#FFFFFF',
    purpose: 'Grade Horária (exclusiva Tarde/Noite) e Projeções de Turmas com fórmulas vivas de média e alerta >60/>65.',
    columns: [
      'id', 'tipo_registro', 'semestre', 'docenteId', 'docenteNome',
      'disciplinaCodigo', 'disciplinaNome', 'turma', 'dia', 'horario',
      'turno', 'chSemanal', 'salaId', 'alunos_ou_estimados', 'turmasPlanejadas',
      'media_formula', 'alerta_formula', 'isOptativa', 'periodoCodigo', 'enfase',
      'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['ALOCACAO', 'PROJECAO'] },
      { col: 11, values: ['Tarde', 'Noite'] }
    ]
  },
  {
    key: 'DB04',
    tabName: 'DB04_Optativas_Afastamentos',
    headerColor: '#0F2E12',
    headerFont: '#FFFFFF',
    purpose: 'Fila rotativa de Optativas, Critérios normativos de prioridade e Afastamentos/Licenças docentes.',
    columns: [
      'id', 'tipo_registro', 'ordem_ou_ano', 'docente_ou_codigo', 'disciplina_ou_tipo',
      'turno_ou_inicio', 'semestre_ou_termino', 'turma_ou_instituicao', 'status',
      'historico_ou_plenaria', 'observacao_ou_desc', 'ativo', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['FILA_OPTATIVA', 'CRITERIO_OPTATIVA', 'AFASTAMENTO'] }
    ]
  },
  {
    key: 'DB05',
    tabName: 'DB05_Mapa_Formularios',
    headerColor: '#245A1F',
    headerFont: '#FFFFFF',
    purpose: 'Respostas completas do Formulário Semestral Docente (Zero-PII, regra .2) e log de entregas/validações.',
    columns: [
      'id', 'tipo_registro', 'semestre', 'docenteId', 'docenteNome',
      'emailInstitucional', 'origem', 'isSubstituto', 'substitutoNome', 'cargoTipo',
      'cargoFuncao', 'cargoOutro', 'licencaProxSem', 'dispensaMotivo', 'diasPreferenciais_json',
      'disciplinasSelecionadas_json', 'interesseOptativa', 'optativa_json', 'orientacao_json',
      'licenca_prog_json', 'pesquisa_json', 'extensao_json', 'sugestaoTexto', 'observacoes',
      'enviadoEm', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['RESPOSTA_FORM', 'ENTREGA_VALIDACAO'] }
    ]
  },
  {
    key: 'DB06',
    tabName: 'DB06_Mapa_Producao_Logs',
    headerColor: '#245A1F',
    headerFont: '#FFFFFF',
    purpose: 'Abas consolidadas do Mapa (Optativas, Orientação, Pesquisa, Extensão, Licenças, Sugestões) + Logs de Auditoria e Atividades.',
    columns: [
      'id', 'tipo_registro', 'semestre', 'ator_ou_docente', 'titulo_ou_nucleo',
      'subtipo_ou_aba', 'turno_ou_operacao', 'status_ou_bolsistas', 'dados_json',
      'detalhe_ou_obs', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['MAPA_OPTATIVA', 'MAPA_ORIENTACAO', 'MAPA_PESQUISA', 'MAPA_EXTENSAO', 'MAPA_LICENCA', 'MAPA_SUGESTAO', 'AUDIT_LOG', 'ACTIVITY_LOG'] }
    ]
  },
  {
    key: 'DB07',
    tabName: 'DB07_SEI_SCDP',
    headerColor: '#0F2E12',
    headerFont: '#FFFFFF',
    purpose: 'Processos SEI (máscara 23069, vistos/ciências, arquivamento lógico, histórico) e Solicitações SCDP (PCDPs e prestação de contas).',
    columns: [
      'id', 'tipo_registro', 'numero_ou_pcdp', 'sei_ou_tipo', 'assunto_ou_docente',
      'interessado_ou_local', 'dataEntrada_ou_inicio', 'termino', 'unidade_ou_instituicao',
      'situacao_ou_status', 'pendencia', 'flags_json', 'arquivado_ou_usufruida',
      'observacoes', 'historico_json', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['SEI', 'SCDP'] }
    ]
  },
  {
    key: 'DB08',
    tabName: 'DB08_DTS_Comissoes',
    headerColor: '#0F2E12',
    headerFont: '#FFFFFF',
    purpose: 'Determinações de Serviço (DTS) e Comissões com controle EM CONSTRUÇÃO / ENVIADA / PUBLICADA (Zero-PII).',
    columns: [
      'id', 'dts', 'assunto', 'interessado', 'membros',
      'controle', 'tipo', 'numero', 'data', 'ordemRegistro',
      'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 6, values: ['EM CONSTRUÇÃO', 'ENVIADA', 'PUBLICADA'] }
    ]
  },
  {
    key: 'DB09',
    tabName: 'DB09_Plenarias_Colegiado',
    headerColor: '#0F2E12',
    headerFont: '#FFFFFF',
    purpose: 'Plenárias (presenças anuais e desligamentos), Preparação de Reuniões, Controle de Ementas e Progressões Funcionais.',
    columns: [
      'id', 'tipo_registro', 'ano_ou_semestre', 'docente_ou_titulo', 'substituto_ou_turma',
      'codigo_ou_nivelAtual', 'disciplina_ou_proximoNivel', 'enviou_ou_ultimaProgr',
      'modelo_ou_proximaProgr', 'status_ou_motivo', 'presencas_ou_anexos_json',
      'datas_ou_pauta', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['PLENARIA_ANO', 'PLENARIA_PREP', 'EMENTA', 'FUNCIONAL'] }
    ]
  },
  {
    key: 'DB10',
    tabName: 'DB10_Concursos_Selecoes',
    headerColor: '#0F2E12',
    headerFont: '#FFFFFF',
    purpose: 'Certames docentes, 8 fases / 55 tarefas, Candidatos, Barema (4/3/2/1), Ocorrências e fórmula viva de média ponderada.',
    columns: [
      'id', 'certameId', 'tipo_registro', 'titulo_ou_nome', 'codigo_ou_inscricao',
      'modalidade_ou_fase', 'peso_ou_papel', 'vagas_ou_g1', 'notaPe_ou_g2',
      'notaDi_ou_g3', 'notaTi_ou_g4', 'media_formula', 'concluido_ou_situacao',
      'detalhe_json', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 3, values: ['CERTAME', 'FASE_ITEM', 'CANDIDATO_BAREMA', 'OCORRENCIA'] }
    ]
  },
  {
    key: 'DB11',
    tabName: 'DB11_Gedoc_Patrimonio',
    headerColor: '#0F2E12',
    headerFont: '#FFFFFF',
    purpose: 'Documentos oficiais GEDOC (18 espécies IN 26/2022), Bens Patrimoniais (Sala 516 / Chefia SSN) e Compras Anuais.',
    columns: [
      'id', 'tipo_registro', 'especie_tomb_ano', 'numero_ou_item', 'data_ou_unidade',
      'assunto_desc_local', 'status_ou_conservacao', 'qtdSolicitada', 'qtdRecebida',
      'orientacao', 'payload_json', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['GEDOC_DOC', 'PATRIMONIO_BEM', 'PATRIMONIO_COMPRA'] }
    ]
  },
  {
    key: 'DB12',
    tabName: 'DB12_Gov_Manuais_Links',
    headerColor: '#D4A017',
    headerFont: '#111D13',
    purpose: 'Manuais Vivos (MV-01..MV-10), Checklists Operacionais, Automações, Sistemas UFF (A-Z), 13 Apps Scripts e KPIs com fórmulas vivas.',
    columns: [
      'id', 'tipo_registro', 'codigo_ou_cat', 'titulo_ou_nome', 'moduloDestino',
      'setor_gatilho_freq', 'responsavel_ou_url', 'prazo_ou_sheetKey',
      'prioridade_ou_versao', 'concluido_ativa_status', 'execucoes_ou_formula',
      'payload_json', 'createdAt', 'updatedAt'
    ],
    enums: [
      { col: 2, values: ['MANUAL_VIVO', 'CHECKLIST', 'AUTOMACAO', 'SISTEMA_UFF', 'APPS_SCRIPT', 'KPI_FORMULA'] }
    ]
  }
];

function localizeFormula_(formula, locale) {
  var text = String(formula === null || formula === undefined ? '' : formula);
  if (text.indexOf('=') !== 0) return text;
  var loc = String(locale || 'en_US').trim();
  if (!/^(pt|es|fr|de|it|nl|pl|ru|cs|da|fi|hu|nb|no|sv|tr|uk|el)/i.test(loc)) {
    return text;
  }
  var out = '';
  var inDouble = false;
  var inSingle = false;
  for (var i = 0; i < text.length; i++) {
    var ch = text.charAt(i);
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      out += ch;
    } else if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      out += ch;
    } else if (ch === ',' && !inDouble && !inSingle) {
      out += ';';
    } else {
      out += ch;
    }
  }
  return out;
}

function inicializarBancosDeDados() {
  var lock = LockService.getScriptLock();
  lock.waitLock(28000);
  var step = 'inicio';
  try {
    step = 'obter_planilha_mestre';
    var ss = getOrCreateMasterSpreadsheet_();
    if (!ss) throw new Error('Planilha Google Mestre não encontrada ou inacessível.');
    var locale = ss.getSpreadsheetLocale() || 'pt_BR';
    var created = [];
    var existing = [];

    for (var i = 0; i < SSN_12_DATABASES_SCHEMA.length; i++) {
      var spec = SSN_12_DATABASES_SCHEMA[i];
      step = 'criar_aba_' + spec.tabName;
      var sh = ss.getSheetByName(spec.tabName);
      if (!sh) {
        try {
          sh = ss.insertSheet(spec.tabName, Math.min(i, ss.getSheets().length));
        } catch (insertErr) {
          sh = ss.insertSheet(spec.tabName);
        }
        created.push(spec.tabName);
      } else {
        existing.push(spec.tabName);
      }

      step = 'cabecalho_' + spec.tabName;
      if (sh.getLastRow() <= 1) {
        sh.getRange(1, 1, 1, spec.columns.length).setValues([spec.columns]);
      }

      step = 'formatar_' + spec.tabName;
      try {
        sh.setFrozenRows(1);
        sh.getRange(1, 1, 1, spec.columns.length)
          .setBackground(spec.headerColor)
          .setFontColor(spec.headerFont)
          .setFontWeight('bold')
          .setHorizontalAlignment('left');

        if (typeof sh.setColumnWidths === 'function') {
          sh.setColumnWidths(1, spec.columns.length, 180);
        } else {
          for (var c = 1; c <= spec.columns.length; c++) {
            sh.setColumnWidth(c, 180);
          }
        }
      } catch (fmtErr) {
        Logger.log('Aviso de formatação em ' + spec.tabName + ': ' + fmtErr);
      }

      step = 'validacao_' + spec.tabName;
      try {
        var enums = spec.enums || [];
        var maxRows = Math.min(1000, Math.max(10, sh.getMaxRows() - 1));
        for (var e = 0; e < enums.length; e++) {
          var dv = enums[e];
          var rule = SpreadsheetApp.newDataValidation()
            .requireValueInList(dv.values, true)
            .setAllowInvalid(true)
            .setHelpText('Valores permitidos: ' + dv.values.join(', '))
            .build();
          sh.getRange(2, dv.col, maxRows, 1).setDataValidation(rule);
        }
      } catch (dvErr) {
        Logger.log('Aviso de validação em ' + spec.tabName + ': ' + dvErr);
      }
    }

    step = 'popular_seeds_12_bancos';
    popularSeedsIniciais12Bancos_(ss, locale);

    step = 'limpar_aba_padrao_vazia';
    try {
      if (ss.getSheets().length > SSN_12_DATABASES_SCHEMA.length) {
        ['Página1', 'Sheet1', 'Planilha1'].forEach(function (defName) {
          var defSh = ss.getSheetByName(defName);
          if (defSh && defSh.getLastRow() === 0 && ss.getSheets().length > 1) {
            ss.deleteSheet(defSh);
          }
        });
      }
    } catch (cleanErr) {
      Logger.log('Aviso ao limpar aba padrão vazia: ' + cleanErr);
    }

    step = 'flush_final';
    SpreadsheetApp.flush();
    if (typeof invalidateBootCache_ === 'function') {
      try { invalidateBootCache_(); } catch (cacheErr) { Logger.log('Aviso invalidateBootCache_: ' + cacheErr); }
    }

    var result = {
      ok: true,
      databasesCount: SSN_12_DATABASES_SCHEMA.length,
      created: created,
      existing: existing,
      locale: locale,
      spreadsheetId: ss.getId(),
      spreadsheetUrl: ss.getUrl(),
      initializedAt: new Date().toISOString()
    };
    Logger.log('✅ Inicialização concluída: ' + JSON.stringify(result));
    return result;
  } catch (err) {
    var msg = 'Falha na etapa [' + step + ']: ' + (err && err.message ? err.message : String(err));
    Logger.log('❌ ' + msg);
    throw new Error(msg);
  } finally {
    lock.releaseLock();
  }
}

function getDefaultConcursoFasesCompact_() {
  return [
    ['precertame', 1, '1. Fase Pré-Certame & Instalação da Banca', 'Instrução SEI, Portarias e Preparação', false, { objetivo: 'Garantir legalidade da Banca e abertura do SEI.', responsavel: 'Chefia SSN', cronograma: 'Até 10 dias antes', comoFunciona: 'Emissão da Portaria, Termos de Aceite/Não Impedimento e homologação PASUFF.', documentos: 'Portaria, Termos de Aceite, Edital.', alerta: 'Conferir ausência de parentesco ou orientação recente.' }, [
      ['pc1', 'Elaborar e assinar Portaria de Designação da Banca Examinadora (Titulares e Suplentes)', 'Chefia', true],
      ['pc2', 'Coletar Termos de Aceite e Declarações de Não Impedimento/Suspeição dos examinadores', 'Chefia', true],
      ['pc3', 'Abrir Processo SEI ({sei}) anexando o {edital} e a relação oficial de inscritos', 'Chefia', true],
      ['pc4', 'Conferir pagamentos e isenções no PASUFF e homologar a lista de inscritos', 'Chefia', false],
      ['pc5', 'Definir salas: Prova Escrita ({salaEscrita}), Didática ({salaDidatica}) e Banca ({salaBanca})', 'Chefia', false]
    ]],
    ['dia0', 2, '2. Preparação Logística - Dia 0', 'Infraestrutura, Impressos e Caixas-Arquivo', false, { objetivo: 'Preparar ambiente e material físico de sigilo.', responsavel: 'Secretaria do Certame', cronograma: 'Véspera (Dia 0)', comoFunciona: 'Reserva de salas, montagem de duas Caixas-Arquivo e impressão dos 15 formulários.', documentos: 'Caixas-Arquivo, Listas LA-1, Fichas, Folhas de Prova.', alerta: 'Tiras de sorteio devem ter gramatura e dobras idênticas.' }, [
      ['d01', 'Reservar e sinalizar a {salaEscrita} com cartazes informativos (Prova Escrita)', 'Secretaria', false],
      ['d02', 'Reservar e sinalizar a {salaDidatica} com cartazes informativos (Prova Didática)', 'Secretaria', false],
      ['d03', 'Preparar a {salaBanca} (reservada à Banca) com materiais de apoio e sigilo', 'Secretaria', false],
      ['d04', 'Montar Caixa-Arquivo do Certame etiquetada no padrão SSN', 'Secretaria', false],
      ['d05', 'Montar Caixa-Arquivo exclusiva da Banca (material sigiloso)', 'Secretaria', false],
      ['d06', 'Imprimir Lista de Presença (LA-1)', 'Secretaria', false],
      ['d07', 'Imprimir Lista de Instalação da Banca', 'Secretaria', false],
      ['d08', 'Imprimir Lista de Término de Prova e Códigos de Desidentificação', 'Secretaria', false],
      ['d09', 'Imprimir Lista de Códigos de Desidentificação', 'Secretaria', false],
      ['d10', 'Imprimir Listagem dos Pontos de Prova', 'Secretaria', false],
      ['d11', 'Imprimir Lista de Notas (lançamento provisório)', 'Secretaria', false],
      ['d12', 'Imprimir Identificação de Caixa-Arquivo (etiquetas)', 'Secretaria', false],
      ['d13', 'Imprimir Folhas de Provas e Rascunhos', 'Secretaria', false],
      ['d14', 'Imprimir Fichas de Avaliação da Banca', 'Secretaria', false],
      ['d15', 'Imprimir Listagem de Notas (consolidada)', 'Secretaria', false],
      ['d16', 'Imprimir Folhas de Registro de Notas/Correção de Candidatos', 'Secretaria', false],
      ['d17', 'Imprimir Lista de Notas Desidentificadas', 'Secretaria', false],
      ['d18', 'Imprimir Identificação das Salas', 'Secretaria', false],
      ['d19', 'Imprimir {edital} completo', 'Secretaria', false],
      ['d20', 'Imprimir Cronograma do Certame', 'Secretaria', false],
      ['d21', 'Preparar envelopes pardos e papéis idênticos com pontos para sorteio', 'Secretaria', false]
    ]],
    ['dia1', 3, '3. Prova Escrita, Sorteio de Ponto & Desidentificação', 'Aplicação, Sigilo e Correção Cega', false, { objetivo: 'Garantir lisura e sigilo na correção da Prova Escrita.', responsavel: 'Banca, Fiscal & Secretaria', cronograma: 'Dia 1', comoFunciona: 'Sorteio público, consulta prévia, lacre de envelopes e correção cega.', documentos: 'LA-1, Ata do Sorteio, Provas Desidentificadas, Resultado Assinado.', alerta: 'Nenhuma folha de resposta pode conter assinatura ou marca identificatória.' }, [
      ['d1a', 'Identificar candidatos com documento com foto e colher assinaturas na Lista de Presença', 'Fiscal', false],
      ['d1b', 'Sorteio público do Ponto da Prova Escrita e concessão do tempo regulamentar de consulta', 'Banca', false],
      ['d1c', 'Proceder à desidentificação das provas em envelopes lacrados com códigos aleatórios', 'Fiscal', false],
      ['d1d', 'Correção cega das provas e preenchimento das Fichas de Avaliação por critério', 'Banca', false],
      ['d1e', 'Realizar reidentificação, consolidar mapas e lançar resultado no CPD', 'Secretaria', false],
      ['d1f', 'Produzir lista com o resultado para publicação em mural e e-mail institucional', 'Secretaria', false],
      ['d1g', 'Assinar o Resultado da Prova Escrita (Resultado Assinado)', 'Banca', false]
    ]],
    ['recursos', 4, '4. Vista de Prova, Reconsideração e Recursos', 'Contraditório e Ampla Defesa', false, { objetivo: 'Receber e julgar pedidos de vista e recursos.', responsavel: 'Banca & Secretaria', cronograma: '24h–48h pós-resultado', comoFunciona: 'Atendimento presencial de vista, digitalização no Drive e Parecer Fundamentado.', documentos: 'Lista de Vistas, Parecer Fundamentado, Digitalizações Drive.', alerta: 'Parecer da Banca deve ser individualizado por item recorrido.' }, [
      ['rc1', 'Receber e registrar protocolo de pedido de vista ou recurso no E-mail oficial', 'Secretaria', false],
      ['rc2', 'Receber candidatos para vista no horário pré-determinado', 'Secretaria', false],
      ['rc3', 'Listar e conferir assinatura de candidatos que pediram vista de prova', 'Secretaria', false],
      ['rc4', 'Digitalizar e salvar no Drive a listagem de vistas assinada', 'Secretaria', false],
      ['rc5', 'Análise técnica e emissão de Parecer Fundamentado assinado por toda a banca', 'Banca', false],
      ['rc6', 'Notificar candidatos por e-mail e atualizar notas no CPD se alteradas', 'Secretaria', false]
    ]],
    ['titulos', 5, '5. Avaliação de Títulos e Barema', 'Análise Curricular dos Habilitados (Grupos I–IV)', false, { objetivo: 'Valorar títulos comprovados com pesos 4/3/2/1.', responsavel: 'Banca & Secretaria', cronograma: 'Após Prova Escrita', comoFunciona: 'Apenas aprovados entregam Lattes comprovado; glosas expressas pela Banca.', documentos: 'Baremas, Lattes comprovado, Lista de Entrega de Barema.', alerta: 'Títulos sem comprovação devem ser expressamente glosados.' }, [
      ['pt1', 'Recebimento do Currículo Lattes documentado apenas dos aprovados na escrita', 'Banca', false],
      ['pt2', 'Conferência via Barema e justificativa expressa de glosas (Grupos I–IV: 4/3/2/1)', 'Banca', false],
      ['pt3', 'Registro em Lista de Entrega de Barema e arquivo das entregas', 'Secretaria', false],
      ['pt4', 'Lançamento das notas da Prova de Títulos no CPD e publicação do resultado', 'Secretaria', false]
    ]],
    ['didatica', 6, '6. Prova Didática (Sorteio 24h antes & Arguição)', 'Sessão Pública — {salaDidatica}', false, { objetivo: 'Avaliar capacidade didático-pedagógica e exposição.', responsavel: 'Banca & Secretaria', cronograma: 'Sorteio 24h antes', comoFunciona: 'Sorteio de ponto 24h antes, entrega de 3 vias do Plano de Aula e sessão pública.', documentos: 'Ata de Sorteio 24h, Lista de Apresentação, Planos de Aula, Fichas.', alerta: 'Sessão pública. Média mínima de habilitação = 7,0.' }, [
      ['pd1', 'Realizar sorteio do ponto único da Prova Didática com antecedência mínima de 24h', 'Banca', false],
      ['pd2', 'Sorteio da ordem de apresentação e recolhimento de 3 vias do Plano de Aula', 'Banca', false],
      ['pd3', 'Criação da Lista de Apresentação da Prova Didática', 'Secretaria', false],
      ['pd4', 'Conduzir e cronometrar sessão pública (30–40 min aula + 10 min arguição)', 'Banca', false],
      ['pd5', 'Preenchimento individual das Fichas de Avaliação e lançamento no CPD', 'Banca', false]
    ]],
    ['resultado', 7, '7. Resultado Final & Classificação', 'Consolidação de Médias Ponderadas', false, { objetivo: 'Apurar Média Final Ponderada e critérios de desempate.', responsavel: 'Banca & Secretaria', cronograma: 'Após Prova Didática', comoFunciona: 'Cálculo ponderado, desempate editalício e lavratura da Ata Final.', documentos: 'Ata Final, Mapa de Notas CPD, Resultado Assinado.', alerta: 'Respeitar estritamente a ordem de desempate do Edital.' }, [
      ['rf1', 'Calcular médias finais ponderadas no CPD e gerar Mapa Final do Concurso', 'Secretaria', false],
      ['rf2', 'Aplicar critérios de desempate e lavrar Ata Final do Processo Seletivo', 'Banca', false],
      ['rf3', 'Assinar Ata Final junto com a Banca e publicar resultado nos canais oficiais', 'Secretaria', false]
    ]],
    ['encerramento', 8, '8. Encerramento, SEI & CPD', 'Digitalização SEI e Lacre Físico', false, { objetivo: 'Concluir instrução SEI para DOU e lacrar acervo físico.', responsavel: 'Chefia & Secretaria', cronograma: 'Pós-resultado final', comoFunciona: 'Digitalização integral PDF, árvore cronológica SEI, despacho Chefia e remessa DGLD/CPD.', documentos: 'Despacho SEI, Termo de Encerramento, Caixa-Arquivo Lacrada.', alerta: 'Nenhum documento físico pode ser descartado.' }, [
      ['ec1', 'Digitalizar integralmente folhas de prova, listas e formulários em PDF', 'Secretaria', false],
      ['ec2', 'Organizar árvore do Processo SEI em ordem cronológica e emitir Despacho da Chefia', 'Chefia', false],
      ['ec3', 'Tramitar SEI à DGLD/CPD solicitando publicação da Homologação no DOU', 'Chefia', false],
      ['ec4', 'Acondicionar, lacrar e etiquetar Caixa-Arquivo na custódia física do SSN', 'Secretaria', false]
    ]]
  ];
}

function writeSeedIfEmpty_(ss, dbKey, rows) {
  if (!rows || !rows.length) return 0;
  var spec = getDbSpecByKeyOrName_(dbKey);
  if (!spec) throw new Error('Schema não encontrado para seed: ' + dbKey);
  var sh = ss.getSheetByName(spec.tabName);
  if (!sh || sh.getLastRow() > 1) return 0;
  var expectedCols = spec.columns.length;
  var normalized = [];
  for (var r = 0; r < rows.length; r++) {
    var src = rows[r] || [];
    var row = src.slice(0, expectedCols);
    while (row.length < expectedCols) row.push('');
    for (var c = 0; c < expectedCols; c++) {
      if (row[c] === undefined || row[c] === null) row[c] = '';
    }
    normalized.push(row);
  }
  sh.getRange(2, 1, normalized.length, expectedCols).setValues(normalized);
  return normalized.length;
}

function popularSeedsIniciais12Bancos_(ss, locale) {
  var now = new Date().toISOString();

  // DB01_Config_Acessos
  var sh01 = ss.getSheetByName('DB01_Config_Acessos');
  if (sh01 && sh01.getLastRow() <= 1) {
    var rows01 = [
      ['CFG-SEMESTRE', 'CONFIG', 'semestreAtivo', SSN_BOOTSTRAP_CONFIG.SEMESTRE_ATIVO, 'string', '', '', '', '', '', 'NAO', now, now],
      ['CFG-QTD-OPT', 'CONFIG', 'qtdOptativasPlanejada', String(SSN_BOOTSTRAP_CONFIG.QTD_OPTATIVAS_PLANEJADA), 'number', '', '', '', '', '', 'NAO', now, now],
      ['CFG-ROLE', 'CONFIG', 'accessControl_activeRole', 'departamento', 'string', '', '', '', '', '', 'NAO', now, now],
      ['CFG-ROLE-LBL', 'CONFIG', 'accessControl_activeLabel', 'Departamento SSN (Acesso Pleno)', 'string', '', '', '', '', '', 'NAO', now, now],
      ['CFG-COM-MAX', 'CONFIG', 'comissaoExtraMax', String(SSN_BOOTSTRAP_CONFIG.COMISSAO_EXTRA_MAX || 7), 'number', '', '', '', '', '', 'NAO', now, now],
      ['CFG-GEDOC-PARAMS', 'CONFIG', 'gedocParams', JSON.stringify({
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
      }), 'json', '', '', '', '', '', 'NAO', now, now],
      ['SS-262', 'SEMESTRE_STATUS', '2026.2', 'confirmado', 'status', '', '', '', '', '', 'NAO', now, now],
      ['SS-271', 'SEMESTRE_STATUS', '2027.1', 'confirmado', 'status', '', '', '', '', '', 'NAO', now, now]
    ];
    var links = SSN_BOOTSTRAP_CONFIG.LINKED_IDS;
    Object.keys(links).forEach(function (k) {
      rows01.push(['SID-' + k, 'SHEET_ID', k, String(links[k] || ''), 'string', '', '', '', '', '', 'NAO', now, now]);
    });
    var aliases = [
      ['AL-01', 'carol vazquez', 'Ana Carolina Brandão Vazquez'],
      ['AL-02', 'ana carolina vazquez', 'Ana Carolina Brandão Vazquez'],
      ['AL-03', 'carol brandao vazquez', 'Ana Carolina Brandão Vazquez'],
      ['AL-04', 'lenaua de vasconcelos costa lobato', 'Lenaura de Vasconcelos Costa Lobato'],
      ['AL-05', 'jaqueline botelho', 'Jacqueline Aline Botelho Lima'],
      ['AL-06', 'jacqueline botelho', 'Jacqueline Aline Botelho Lima'],
      ['AL-07', 'jacqueline aline botelho lima barboza', 'Jacqueline Aline Botelho Lima'],
      ['AL-08', 'luzia galaxe', 'Luzia Helena Galaxe de Lima'],
      ['AL-09', 'luzia helena galaxe de lima tavares', 'Luzia Helena Galaxe de Lima'],
      ['AL-10', 'katia lima', 'Katia Regina de Souza Lima'],
      ['AL-11', 'fabio simas', 'Fabio do Nascimento Simas'],
      ['AL-12', 'monica senna', 'Monica de Castro Maia Senna'],
      ['AL-13', 'henrique rozendo', 'Francisco Henrique da Costa Rozendo'],
      ['AL-14', 'cesar caldeira', 'Antonio Cesar Pimentel Caldeira'],
      ['AL-15', 'ethiene santos', 'Ethiene da Purificação dos Anjos Santos'],
      ['AL-16', 'ana cristina', 'Ana Cristina Oliveira de Oliveira'],
      ['AL-17', 'tatiana reis', 'Tatiana Rangel Reis'],
      ['AL-18', 'gleyce lima', 'Gleyce Figueiredo de Lima'],
      ['AL-19', 'gleyce figueiredo', 'Gleyce Figueiredo de Lima'],
      ['AL-20', 'aurea dias', 'Áurea Cristina Santos Dias'],
      ['AL-21', 'julia de paula', 'Júlia Aparecida Soares de Paula'],
      ['AL-22', 'luiz marcos', 'Luiz Marcos de Lima Jorge'],
      ['AL-23', 'carolina gilaberte', 'Carolina Gilaberte Barbosa de Oliveira'],
      ['AL-24', 'robson roberto', 'Robson Roberto Da Silva']
    ];
    aliases.forEach(function (a) {
      rows01.push([a[0], 'ALIAS_DOCENTE', a[1], a[2], 'canonical', '', '', '', '', '', 'NAO', now, now]);
    });
    (SSN_BOOTSTRAP_CONFIG.ADMIN_EMAILS || []).forEach(function (adm, idx) {
      rows01.push(['ADM-' + (idx + 1), 'ADMIN_EMAIL', String(adm).toLowerCase(), 'departamento', 'master', '', '', '', '', '', 'NAO', now, now]);
    });
    writeSeedIfEmpty_(ss, 'DB01', rows01);
  }

  // DB02_Cadastros_Mestres (56 Docentes da Lista Canônica Oficial; SIAPE restrito a extra_json)
  var sh02 = ss.getSheetByName('DB02_Cadastros_Mestres');
  if (sh02 && sh02.getLastRow() <= 1) {
    var docsSeed = [
      ['DOC-001', 'Adriana Ramos', 'efetivo', 'nenhum', '', 'SIM', '', '', '3487549'],
      ['DOC-002', 'Adriana Soares Dutra', 'efetivo', 'coordenacao', 'Coord. Pós-graduação', 'SIM', '', '', '1020989'],
      ['DOC-003', 'Adrianyce Angélica Silva de Sousa', 'efetivo', 'nenhum', '', 'SIM', '', '', '1728302'],
      ['DOC-004', 'Ana Cristina Oliveira de Oliveira', 'efetivo', 'nenhum', '', 'SIM', '', '', '1222365'],
      ['DOC-005', 'Ana Lívia Adriano', 'efetivo', 'coordenacao', 'Coord. Graduação', 'SIM', '', '', '2052388'],
      ['DOC-006', 'Ana Paula Ornellas Mauriel', 'efetivo', 'coordenacao', 'Coord. Pós-graduação', 'SIM', '', '', '2336133'],
      ['DOC-007', 'André Augusto Pereira Brandão', 'efetivo', 'coordenacao', 'Cargo na PROEX', 'SIM', '', '', '310616'],
      ['DOC-008', 'Andréa Araújo do Vale', 'efetivo', 'coordenacao', 'Coord. Curso', 'SIM', '', '', '2916133'],
      ['DOC-009', 'Ângela Magalhães Vasconcelos', 'efetivo', 'coordenacao', 'Vice-coord. Prog. GCUB Palestina', 'SIM', '', '', '311521'],
      ['DOC-010', 'Antonio Cesar Pimentel Caldeira', 'efetivo', 'nenhum', '', 'SIM', '', '', '6310531'],
      ['DOC-011', 'Ariana Kelly dos Santos', 'efetivo', 'nenhum', '', 'SIM', '', '', '1213036'],
      ['DOC-012', 'Áurea Cristina Santos Dias', 'efetivo', 'nenhum', '', 'SIM', '', '', '2730561'],
      ['DOC-013', 'Camila Carduz Rocha', 'efetivo', 'nenhum', '', 'SIM', '', '', '2908691'],
      ['DOC-014', 'Douglas Ribeiro Barboza', 'efetivo', 'nenhum', '', 'SIM', '', '', '1804117'],
      ['DOC-015', 'Ebe Campinha dos Santos', 'efetivo', 'nenhum', '', 'SIM', '', '', '3058443'],
      ['DOC-016', 'Eblin Joseph Farage', 'efetivo', 'direcao', 'Direção da ESS', 'SIM', '', '', '1566746'],
      ['DOC-017', 'Eliane Martins de Souza Guimarães', 'efetivo', 'nenhum', '', 'SIM', '', '', '1060987'],
      ['DOC-018', 'Emilie Faedo Della Giustina', 'efetivo', 'direcao', 'Vice-direção da ESS', 'SIM', '', '', '3061562'],
      ['DOC-019', 'Fabio do Nascimento Simas', 'efetivo', 'nenhum', '', 'SIM', '', '', '2227715'],
      ['DOC-020', 'Francine Helfreich Coutinho dos Santos', 'efetivo', 'nenhum', '', 'SIM', '', '', '2546766'],
      ['DOC-021', 'Francisco Henrique da Costa Rozendo', 'efetivo', 'nenhum', '', 'SIM', '', '', '1694859'],
      ['DOC-022', 'Gleyce Figueiredo de Lima', 'efetivo', 'nenhum', '', 'SIM', '', '', '2581053'],
      ['DOC-023', 'Gustavo França Gomes', 'efetivo', 'nenhum', '', 'SIM', '', '', '2058575'],
      ['DOC-024', 'Jacqueline Aline Botelho Lima', 'efetivo', 'nenhum', '', 'SIM', '', '', '1898061'],
      ['DOC-025', 'Janaína Albuquerque de Camargo', 'efetivo', 'nenhum', '', 'SIM', '', '', '1866419'],
      ['DOC-026', 'Javier Blank', 'efetivo', 'nenhum', '', 'SIM', '', '', '2884477'],
      ['DOC-027', 'João Bosco Hora Gois', 'efetivo', 'coordenacao', 'Coord. Pós-graduação', 'SIM', '', '', '311151'],
      ['DOC-028', 'Júlia Aparecida Soares de Paula', 'efetivo', 'nenhum', '', 'SIM', '', '', '2240338'],
      ['DOC-029', 'Juliano Zancanelo Rezende', 'efetivo', 'nenhum', '', 'SIM', '', '', '1170813'],
      ['DOC-030', 'Jussara Francisca de Assis dos Santos', 'efetivo', 'coordenacao', 'Coord. Estágio', 'SIM', '', '', '3149300'],
      ['DOC-031', 'Katia Regina de Souza Lima', 'efetivo', 'nenhum', '', 'SIM', '', '', '311332'],
      ['DOC-032', 'Larissa Dahmer Pereira', 'efetivo', 'direcao', 'Direção da ESS', 'SIM', '', '', '2358597'],
      ['DOC-033', 'Lenaura de Vasconcelos Costa Lobato', 'efetivo', 'nenhum', '', 'SIM', '', '', '1109970'],
      ['DOC-034', 'Letícia Batista da Silva', 'efetivo', 'nenhum', '', 'SIM', '', '', '1533951'],
      ['DOC-035', 'Luci Faria Pinheiro', 'efetivo', 'nenhum', '', 'SIM', '', '', '2420144'],
      ['DOC-036', 'Lúcia Maria da Silva Soares', 'efetivo', 'nenhum', '', 'SIM', '', '', '1329962'],
      ['DOC-037', 'Lucília Carvalho da Silva', 'efetivo', 'nenhum', '', 'SIM', '', '', '2570491'],
      ['DOC-038', 'Luiz Marcos de Lima Jorge', 'efetivo', 'nenhum', '', 'SIM', '', '', '1213723'],
      ['DOC-039', 'Luzia Helena Galaxe de Lima', 'efetivo', 'nenhum', '', 'SIM', '', '', '302920'],
      ['DOC-040', 'Marco Marques Pestana de Aguiar Guedes', 'efetivo', 'chefia', 'Chefe de Departamento', 'SIM', '', '', '1747952'],
      ['DOC-041', 'Maria Cristina Paulo Rodrigues', 'efetivo', 'nenhum', '', 'SIM', '', '', '2215485'],
      ['DOC-042', 'Monica de Castro Maia Senna', 'efetivo', 'coordenacao', 'Vice-coord. Pós-graduação', 'SIM', '', '', '988956'],
      ['DOC-043', 'Paula dos Santos Kropf', 'efetivo', 'coordenacao', 'Coord. Extensão', 'SIM', '', '', '1394700'],
      ['DOC-044', 'Priscila Keiko Cossual Sakurada', 'efetivo', 'nenhum', '', 'SIM', '', '', '1135161'],
      ['DOC-045', 'Robson Roberto Da Silva', 'efetivo', 'coordenacao', 'Vice-coord. Curso', 'SIM', '', '', '1212729'],
      ['DOC-046', 'Rodrigo Silva Lima', 'efetivo', 'nenhum', '', 'SIM', '', '', '3534321'],
      ['DOC-047', 'Sandra Regina Vaz da Silva', 'efetivo', 'chefia', 'Subchefe de Departamento', 'SIM', '', '', '2251217'],
      ['DOC-048', 'Sulamita Bezerra de Lima', 'efetivo', 'nenhum', '', 'SIM', '', '', '311423'],
      ['DOC-049', 'Tathiana Meyre da Silva Gomes', 'efetivo', 'coordenacao', 'Vice-coord. Pós-graduação', 'SIM', '', '', '2447440'],
      ['DOC-050', 'Tatiana Dahmer Pereira', 'efetivo', 'nenhum', '', 'SIM', '', '', '1168050'],
      ['DOC-051', 'Tatiana Rangel Reis', 'efetivo', 'nenhum', '', 'SIM', '', '', '2052575'],
      ['DOC-052', 'Valéria Rosa Bicudo', 'efetivo', 'nenhum', '', 'SIM', '', '', '1341878'],
      ['DOC-053', 'Ivan Ducatti', 'efetivo', 'nenhum', '', 'NAO', '01.11.2026', 'Aposentadoria / Desligamento', ''],
      ['SUB-001', 'Ana Carolina Brandão Vazquez', 'substituto', 'nenhum', '', 'SIM', '', '', '1209675'],
      ['SUB-002', 'Ethiene da Purificação dos Anjos Santos', 'substituto', 'nenhum', '', 'SIM', '', '', '3549339'],
      ['SUB-003', 'Carolina Gilaberte Barbosa de Oliveira', 'substituto', 'nenhum', '', 'SIM', '', '', '']
    ];
    var rows02 = [];
    docsSeed.forEach(function (d) {
      rows02.push([d[0], 'DOCENTE', d[1], d[4], d[2], d[3], '', d[5], d[6], d[7], JSON.stringify({ depto: 'Serviço Social - SSN', siape: d[8] || '', siapePrivado: true }), now, now]);
    });
    var discsSeed = [
      ['SSN00284', 'Acumulação Capitalista e Questão Social-A', '4', 'obrigatoria', '3'],
      ['SSN00285', 'Direitos Humanos e Legislação Social', '4', 'obrigatoria', '6'],
      ['SSN00289', 'Famílias, Políticas Sociais e Serviço Social no Brasil', '4', 'obrigatoria', '6'],
      ['SSN00290', 'Formação Social Brasileira', '4', 'obrigatoria', '3'],
      ['SSN00291', 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A', '4', 'obrigatoria', '2'],
      ['SSN00292', 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social II-A', '4', 'obrigatoria', '3'],
      ['SSN00293', 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social III-A', '4', 'obrigatoria', '4'],
      ['SSN00294', 'Fundamentos Históricos Teóricos e Metodológicos do Serviço Social - IV', '4', 'obrigatoria', '5'],
      ['SSN00295', 'Fundamentos Ontológicos da Ética e Ética Profissional', '4', 'obrigatoria', '5'],
      ['SSN00296', 'Introdução à Crítica da Economia Política', '4', 'obrigatoria', '2'],
      ['SSN00298', 'Introdução ao Serviço Social-A', '4', 'obrigatoria', '1'],
      ['SSN00299', 'Introdução aos Estudos Filosóficos - A', '4', 'obrigatoria', '1'],
      ['SSN00300', 'Movimentos Sociais e Serviço Social', '4', 'obrigatoria', '7'],
      ['SSN00301', 'Oficina Teórico-Prática do Serviço Social I-A', '4', 'obrigatoria', '6'],
      ['SSN00302', 'Oficina Teórico-Prática do Serviço Social II-A', '4', 'obrigatoria', '7'],
      ['SSN00303', 'Orientação de Trabalho de Conclusão de Curso (Oculta)', '2', 'tcc', ''],
      ['SSN00304', 'Orientação de Trabalho de Conclusão de Curso I - A', '2', 'tcc', ''],
      ['SSN00305', 'Orientação de Trabalho de Conclusão de Curso II-A', '2', 'tcc', ''],
      ['SSN00306', 'Pensamento Social I-A', '4', 'obrigatoria', '3'],
      ['SSN00307', 'Pesquisa Social e Serviço Social', '4', 'obrigatoria', '5'],
      ['SSN00308', 'Planejamento Social e Serviço Social', '4', 'obrigatoria', '5'],
      ['SSN00309', 'Política Social I - A', '4', 'obrigatoria', '3'],
      ['SSN00310', 'Política Social II - A', '4', 'obrigatoria', '4'],
      ['SSN00311', 'Pensamento Social II - A', '4', 'obrigatoria', '4'],
      ['SSN00313', 'Questão Étnico-Racial no Brasil e Serviço Social', '4', 'obrigatoria', '4'],
      ['SSN00314', 'Questão Urbana, Agrária e Ambiental', '4', 'obrigatoria', '7'],
      ['SSN00315', 'Relações Sociais de Gênero, Questão Social e Serviço Social', '4', 'obrigatoria', '4'],
      ['SSN00316', 'Serviço Social e os Espaços Sócio-Ocupacionais', '4', 'obrigatoria', '5'],
      ['SSN00317', 'Supervisão Acadêmica de Estágio I-A', '4', 'estagio', '6'],
      ['SSN00318', 'Supervisão Acadêmica de Estágio II - A', '4', 'estagio', '7'],
      ['SSN00319', 'Supervisão Acadêmica de Estágio III - A', '4', 'estagio', '8'],
      ['SSN00320', 'Teoria Política', '4', 'obrigatoria', '2'],
      ['SSN00321', 'Universidade e Produção do Conhecimento', '4', 'obrigatoria', '1'],
      ['SSN00322', 'Oficina de Supervisão de Estágio em Serviço Social', '2', 'estagio', '9'],
      ['SSN00323', 'Oficina de Supervisão de Estágio II', '2', 'estagio', '10'],
      ['SSN00143', 'Cidadania, Direitos Sociais e Espaços Sócio-Políticos', '4', 'externa', ''],
      ['SSN00280', 'Tópicos Variáveis da Vida Social e da Formação Social Brasileira', '4', 'optativa', ''],
      ['SSN00281', 'Tópicos Variáveis em Fundamentos do Serviço Social', '4', 'optativa', ''],
      ['SSN00282', 'Tópicos Variáveis em Políticas Sociais e Serviço Social', '4', 'optativa', ''],
      ['EV', 'Evento / Uso não-curricular', '4', 'evento', ''],
      ['DISPENSADO', 'Dispensado por cargo de chefia / direção / licença', '4', 'evento', '']
    ];
    discsSeed.forEach(function (ds) {
      rows02.push([ds[0], 'DISCIPLINA', ds[0], ds[1], ds[3], ds[4], ds[2], 'SIM', '', '', '{}', now, now]);
    });
    var salasSeed = [
      ['SALA-201', '201', 'Sala 201', 'Bloco E — ESS', '51', 'Ventilador + Ar · Datashow s/ HDMI · Sem Som', true, true, false],
      ['SALA-203', '203', 'Sala 203', 'Bloco E — ESS', '49', 'Ventilador + Ar · Datashow s/ HDMI · Caixa de Som', true, true, true],
      ['SALA-205', '205', 'Sala 205', 'Bloco E — ESS', '49', 'Ventilador + Ar · Datashow s/ HDMI · Caixa de Som', true, true, true],
      ['SALA-207', '207', 'Sala 207', 'Bloco E — ESS', '62', 'Ventilador + Ar · Datashow HDMI · Caixa de Som', true, false, true],
      ['SALA-214', '214', 'Sala 214', 'Bloco E — ESS', '45', 'Ventilador + Ar · Datashow s/ HDMI · Sem Som', true, true, false],
      ['SALA-216', '216', 'Sala 216', 'Bloco E — ESS', '45', 'Ventilador + Ar · Datashow s/ HDMI · Caixa de Som', true, true, true],
      ['SALA-218', '218', 'Sala 218', 'Bloco E — ESS', '51', 'Ventilador + Ar · Datashow HDMI · Caixa de Som', true, false, true],
      ['SALA-303', '303', 'Sala 303', 'Bloco E — ESS', '55', 'Ventilador + Ar · Datashow · Caixa de Som (Preservada 55 lug.)', true, false, true],
      ['SALA-312', '312', 'Sala 312', 'Bloco E — ESS (Pós)', '25', 'Ar-condicionado · Pós Contingencial', true, false, true],
      ['SALA-313', '313', 'Sala 313', 'Bloco E — ESS', '16', 'Ventilador (Sem AC) · Sem Datashow', false, false, false],
      ['SALA-314', '314', 'Sala 314', 'Bloco E — ESS', '22', 'Ar-condicionado · Sala pequena / grupos', true, false, true],
      ['SALA-315', '315', 'Sala 315', 'Bloco E — ESS', '18', 'Ar-condicionado · 18 lug. SAE', true, false, true],
      ['SALA-317', '317', 'Sala 317', 'Bloco E — ESS', '15', 'Ar-condicionado · Sem Datashow', true, false, false],
      ['SALA-319', '319', 'Sala 319', 'Bloco E — ESS', '33', 'Ventilador + Ar · Datashow · Caixa de Som', true, false, true],
      ['SALA-401', '401', 'Sala 401', 'Bloco E — ESS', '52', 'Ventilador + Ar · Datashow · Caixa de Som', true, false, true],
      ['SALA-410', '410', 'Sala 410', 'Bloco E — ESS', '33', 'Ventilador (Sem AC) · Sem Datashow', false, false, false],
      ['SALA-414', '414', 'Sala 414', 'Bloco E — ESS', '55', 'Ventilador + Ar · Datashow · Caixa de Som', true, false, true],
      ['SALA-AV', 'AV', 'Espaço Avançado', 'ESS · Anexo', '80', 'Modulável 20/60/80 · Ar · Datashow · Som', true, false, true]
    ];
    salasSeed.forEach(function (sl) {
      rows02.push([sl[0], 'SALA', sl[1], sl[2], 'fisica', sl[3], sl[4], sl[5], '', '', JSON.stringify({ arCondicionado: sl[6], datashowSemHdmi: sl[7], datashowSom: sl[8], modulacaoEspacoAvancado: sl[1] === 'AV' ? 60 : undefined }), now, now]);
    });
    rows02.push(['REG-PADRAO', 'REGRA_CH', '*', 'Padrão Efetivo', 'regra', 'efetivo', '12', 'Padrão departamental (sem cargo administrativo)', '', '', '{}', now, now]);
    rows02.push(['REG-CHEFIA', 'REGRA_CH', 'Chefe de Departamento', 'Chefe de Departamento', 'regra', 'chefia', '4', 'Chefia / Subchefia departamental (4h semanais)', '', '', '{}', now, now]);
    rows02.push(['REG-DIR', 'REGRA_CH', 'Direção da ESS', 'Direção da ESS', 'regra', 'direcao', '4', 'Direção / Vice-direção da ESS', '', '', '{}', now, now]);
    rows02.push(['REG-COORD', 'REGRA_CH', 'Coord. Graduação', 'Coord. Graduação', 'regra', 'coordenacao', '8', 'Coordenação / Vice-coordenação de Curso ou Pós', '', '', '{}', now, now]);
    rows02.push(['REG-PROEX', 'REGRA_CH', 'Cargo na PROEX', 'Cargo na PROEX', 'regra', 'coordenacao', '8', 'Cargo em Pró-Reitoria / Coordenação institucional', '', '', '{}', now, now]);
    rows02.push(['MND-01', 'MEMBRO_NAO_DOCENTE', 'Mariana Souza Almeida', 'Representante Discente', 'Aluno', 'ESS/UFF · Diretório Acadêmico', '', 'SIM', '', '', '{}', now, now]);
    rows02.push(['MND-02', 'MEMBRO_NAO_DOCENTE', 'Carlos Eduardo Mendonça', 'Secretário de Comissão', 'Servidor', 'Secretaria Administrativa SSN/ESS', '', 'SIM', '', '', '{}', now, now]);
    rows02.push(['MND-03', 'MEMBRO_NAO_DOCENTE', 'Heloísa Martins', 'Membro Externo Titular', 'Externo', 'FSS/UERJ', '', 'SIM', '', '', '{}', now, now]);
    rows02.push(['MND-04', 'MEMBRO_NAO_DOCENTE', 'Luiz Antônio Valente Filho', 'Membro Titular (Servidor)', 'Servidor', 'ESS/UFF · Administração', '', 'SIM', '', '', '{}', now, now]);
    writeSeedIfEmpty_(ss, 'DB02', rows02);
  }

  // DB03_Planejamento_Grade (Planejamento 2027.1 Final completo + Projeções com fórmulas vivas)
  var sh03 = ss.getSheetByName('DB03_Planejamento_Grade');
  if (sh03 && sh03.getLastRow() <= 1) {
    var rows03 = [
      // 1P Noite
      ['AL-271-01', 'ALOCACAO', '2027.1', 'DOC-031', 'Katia Regina de Souza Lima', 'SSN00321', 'Universidade e Produção do Conhecimento', 'K1', 'Qui', '18-22', 'Noite', '4', '', 55, 1, '', '', 'NAO', '1N', '', now, now],
      ['AL-271-02', 'ALOCACAO', '2027.1', 'DOC-003', 'Adrianyce Angélica Silva de Sousa', 'SSN00298', 'Introdução ao Serviço Social-A', 'A2', 'Ter', '18-22', 'Noite', '4', '', 55, 1, '', '', 'NAO', '1N', '', now, now],
      ['AL-271-03', 'ALOCACAO', '2027.1', 'DOC-038', 'Luiz Marcos de Lima Jorge', 'SSN00299', 'Introdução aos Estudos Filosóficos - A', 'L0', 'Sex', '18-22', 'Noite', '4', '', 55, 1, '', '', 'NAO', '1N', '', now, now],
      ['AL-271-04', 'ALOCACAO', '2027.1', '', 'Externo (Bloco O)', 'GHT00365', 'História (Externa)', 'EXT', 'Seg', '18-22', 'Noite', '4', '', 55, 1, '', '', 'NAO', '1N', 'Bloco O', now, now],
      ['AL-271-05', 'ALOCACAO', '2027.1', '', 'Externo (Bloco O)', 'GSO00247', 'Sociologia (Externa)', 'EXT', 'Qua', '18-22', 'Noite', '4', '', 55, 1, '', '', 'NAO', '1N', 'Bloco O', now, now],
      // 2P Tarde
      ['AL-271-06', 'ALOCACAO', '2027.1', 'DOC-039', 'Luzia Helena Galaxe de Lima', 'SSN00291', 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A', 'L8', 'Qui', '14-18', 'Tarde', '4', '', 50, 1, '', '', 'NAO', '2V', '', now, now],
      ['AL-271-07', 'ALOCACAO', '2027.1', 'DOC-020', 'Francine Helfreich Coutinho dos Santos', 'SSN00296', 'Introdução à Crítica da Economia Política', 'F2', 'Seg', '14-18', 'Tarde', '4', '', 50, 1, '', '', 'NAO', '2V', '', now, now],
      ['AL-271-08', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00320', 'Teoria Política', 'VAG', 'Qua', '14-18', 'Tarde', '4', '', 50, 1, '', '', 'NAO', '2V', '', now, now],
      ['AL-271-09', 'ALOCACAO', '2027.1', '', 'Externo (Bloco N)', 'GSI00253', 'Disciplina Externa (Bloco N)', 'EXT', 'Ter', '14-18', 'Tarde', '4', '', 50, 1, '', '', 'NAO', '2V', 'Bloco N', now, now],
      // 2P Noite
      ['AL-271-10', 'ALOCACAO', '2027.1', 'DOC-044', 'Priscila Keiko Cossual Sakurada', 'SSN00291', 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A', 'P2', 'Qui', '18-22', 'Noite', '4', '', 55, 1, '', '', 'NAO', '2N', '', now, now],
      ['AL-271-11', 'ALOCACAO', '2027.1', 'DOC-008', 'Andréa Araújo do Vale', 'SSN00320', 'Teoria Política', 'A7', 'Sex', '18-22', 'Noite', '4', '', 55, 1, '', '', 'NAO', '2N', '', now, now],
      ['AL-271-12', 'ALOCACAO', '2027.1', '', 'Profa. Oriunda do Concurso', 'SSN00296', 'Introdução à Crítica da Economia Política', 'CON', 'Seg', '18-22', 'Noite', '4', '', 55, 1, '', '', 'NAO', '2N', '', now, now],
      ['AL-271-13', 'ALOCACAO', '2027.1', '', 'Externo (Bloco N)', 'GSI00253', 'Disciplina Externa (Bloco N)', 'EXT', 'Qua', '18-22', 'Noite', '4', '', 55, 1, '', '', 'NAO', '2N', 'Bloco N', now, now],
      // 3P Tarde
      ['AL-271-14', 'ALOCACAO', '2027.1', 'DOC-034', 'Letícia Batista da Silva', 'SSN00290', 'Formação Social Brasileira', 'L3', 'Sex', '14-18', 'Tarde', '4', '', 48, 1, '', '', 'NAO', '3V', '', now, now],
      // 3P Noite
      ['AL-271-15', 'ALOCACAO', '2027.1', 'DOC-026', 'Javier Blank', 'SSN00284', 'Acumulação Capitalista e Questão Social-A', 'J1', 'Ter', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '3N', '', now, now],
      ['AL-271-16', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00292', 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social II-A', 'VAG', 'Sex', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '3N', '', now, now],
      ['AL-271-17', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00306', 'Pensamento Social I-A', 'VAG', 'Qui', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '3N', '', now, now],
      ['AL-271-18', 'ALOCACAO', '2027.1', 'DOC-021', 'Francisco Henrique da Costa Rozendo', 'SSN00309', 'Política Social I - A', 'H1', 'Qua', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '3N', '', now, now],
      ['AL-271-19', 'ALOCACAO', '2027.1', '', 'Ivan Ducatti [Revisar: histórico/aposentado]', 'SSN00290', 'Formação Social Brasileira', 'I1', 'Seg', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '3N', '', now, now],
      // 4P Tarde
      ['AL-271-20', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00310', 'Política Social II - A', 'VAG', 'Sex', '14-18', 'Tarde', '4', '', 48, 1, '', '', 'NAO', '4V', '', now, now],
      ['AL-271-21', 'ALOCACAO', '2027.1', 'DOC-026', 'Javier Blank', 'SSN00311', 'Pensamento Social II - A', 'J1', 'Ter', '14-18', 'Tarde', '4', '', 48, 1, '', '', 'NAO', '4V', '', now, now],
      ['AL-271-22', 'ALOCACAO', '2027.1', 'DOC-001', 'Adriana Ramos', 'SSN00293', 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social III-A', 'A1', 'Qui', '14-18', 'Tarde', '4', '', 48, 1, '', '', 'NAO', '4V', '', now, now],
      ['AL-271-23', 'ALOCACAO', '2027.1', 'DOC-004', 'Ana Cristina Oliveira de Oliveira', 'SSN00315', 'Relações Sociais de Gênero, Questão Social e Serviço Social', 'A3', 'Seg', '14-18', 'Tarde', '4', '', 48, 1, '', '', 'NAO', '4V', '', now, now],
      ['AL-271-24', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00313', 'Questão Étnico-Racial no Brasil e Serviço Social', 'VAG', 'Qua', '14-18', 'Tarde', '4', '', 48, 1, '', '', 'NAO', '4V', '', now, now],
      // 4P Noite
      ['AL-271-25', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00310', 'Política Social II - A', 'VAG', 'Sex', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '4N', '', now, now],
      ['AL-271-26', 'ALOCACAO', '2027.1', 'DOC-008', 'Andréa Araújo do Vale', 'SSN00311', 'Pensamento Social II - A', 'A7', 'Qui', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '4N', '', now, now],
      ['AL-271-27', 'ALOCACAO', '2027.1', 'SUB-001', 'Ana Carolina Brandão Vazquez', 'SSN00293', 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social III-A', 'S1', 'Ter', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '4N', '', now, now],
      ['AL-271-28', 'ALOCACAO', '2027.1', 'DOC-013', 'Camila Carduz Rocha', 'SSN00315', 'Relações Sociais de Gênero, Questão Social e Serviço Social', 'C1', 'Qua', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '4N', '', now, now],
      ['AL-271-29', 'ALOCACAO', '2027.1', 'DOC-024', 'Jacqueline Aline Botelho Lima', 'SSN00313', 'Questão Étnico-Racial no Brasil e Serviço Social', 'J3', 'Seg', '18-22', 'Noite', '4', '', 52, 1, '', '', 'NAO', '4N', '', now, now],
      // 5P Noite
      ['AL-271-30', 'ALOCACAO', '2027.1', 'SUB-002', 'Ethiene da Purificação dos Anjos Santos', 'SSN00308', 'Planejamento Social e Serviço Social', 'E2', 'Ter', '18-22', 'Noite', '4', '', 50, 1, '', '', 'NAO', '5N', '', now, now],
      ['AL-271-31', 'ALOCACAO', '2027.1', 'DOC-034', 'Letícia Batista da Silva', 'SSN00316', 'Serviço Social e os Espaços Sócio-Ocupacionais', 'L3', 'Sex', '18-22', 'Noite', '4', '', 50, 1, '', '', 'NAO', '5N', '', now, now],
      ['AL-271-32', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00294', 'Fundamentos Históricos Teóricos e Metodológicos do Serviço Social - IV', 'VAG', 'Qui', '18-22', 'Noite', '4', '', 50, 1, '', '', 'NAO', '5N', '', now, now],
      ['AL-271-33', 'ALOCACAO', '2027.1', 'DOC-003', 'Adrianyce Angélica Silva de Sousa', 'SSN00295', 'Fundamentos Ontológicos da Ética e Ética Profissional', 'A2', 'Qua', '18-22', 'Noite', '4', '', 50, 1, '', '', 'NAO', '5N', '', now, now],
      ['AL-271-34', 'ALOCACAO', '2027.1', 'SUB-002', 'Ethiene da Purificação dos Anjos Santos', 'SSN00307', 'Pesquisa Social e Serviço Social', 'E2', 'Seg', '18-22', 'Noite', '4', '', 50, 1, '', '', 'NAO', '5N', '', now, now],
      // 6P Tarde
      ['AL-271-35', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00285', 'Direitos Humanos e Legislação Social', 'VAG', 'Sex', '14-18', 'Tarde', '4', '', 45, 1, '', '', 'NAO', '6V', '', now, now],
      ['AL-271-36', 'ALOCACAO', '2027.1', 'DOC-032', 'Larissa Dahmer Pereira', 'SSN00317', 'Supervisão Acadêmica de Estágio I-A', 'L1', 'Ter', '14-18', 'Tarde', '4', '', 15, 1, '', '', 'NAO', '6V', 'm15', now, now],
      ['AL-271-37', 'ALOCACAO', '2027.1', 'DOC-051', 'Tatiana Rangel Reis', 'SSN00301', 'Oficina Teórico-Prática do Serviço Social I-A', 'T2', 'Seg', '14-18', 'Tarde', '4', '', 30, 1, '', '', 'NAO', '6V', 'm30', now, now],
      ['AL-271-38', 'ALOCACAO', '2027.1', 'DOC-022', 'Gleyce Figueiredo de Lima', 'SSN00289', 'Famílias, Políticas Sociais e Serviço Social no Brasil', 'G1', 'Qui', '14-18', 'Tarde', '4', '', 45, 1, '', '', 'NAO', '6V', '', now, now],
      // 6P Noite
      ['AL-271-39', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00285', 'Direitos Humanos e Legislação Social', 'VAG', 'Seg', '18-22', 'Noite', '4', '', 50, 1, '', '', 'NAO', '6N', '', now, now],
      ['AL-271-40', 'ALOCACAO', '2027.1', 'DOC-001', 'Adriana Ramos', 'SSN00317', 'Supervisão Acadêmica de Estágio I-A', 'A1', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '6N', 'm15', now, now],
      ['AL-271-41', 'ALOCACAO', '2027.1', 'DOC-015', 'Ebe Campinha dos Santos', 'SSN00317', 'Supervisão Acadêmica de Estágio I-A', 'E1', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '6N', 'm15', now, now],
      ['AL-271-42', 'ALOCACAO', '2027.1', 'DOC-017', 'Eliane Martins de Souza Guimarães', 'SSN00317', 'Supervisão Acadêmica de Estágio I-A', 'E3', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '6N', 'm15', now, now],
      ['AL-271-43', 'ALOCACAO', '2027.1', 'DOC-012', 'Áurea Cristina Santos Dias', 'SSN00301', 'Oficina Teórico-Prática do Serviço Social I-A', 'A9', 'Sex', '18-22', 'Noite', '4', '', 30, 1, '', '', 'NAO', '6N', 'm30', now, now],
      ['AL-271-44', 'ALOCACAO', '2027.1', 'SUB-001', 'Ana Carolina Brandão Vazquez', 'SSN00301', 'Oficina Teórico-Prática do Serviço Social I-A', 'S1', 'Qui', '18-22', 'Noite', '4', '', 30, 1, '', '', 'NAO', '6N', 'm30', now, now],
      ['AL-271-45', 'ALOCACAO', '2027.1', 'SUB-002', 'Ethiene da Purificação dos Anjos Santos', 'SSN00289', 'Famílias, Políticas Sociais e Serviço Social no Brasil', 'E2', 'Qua', '18-22', 'Noite', '4', '', 50, 1, '', '', 'NAO', '6N', '', now, now],
      // 7P Tarde
      ['AL-271-46', 'ALOCACAO', '2027.1', 'DOC-029', 'Juliano Zancanelo Rezende', 'SSN00300', 'Movimentos Sociais e Serviço Social', 'J4', 'Seg', '14-18', 'Tarde', '4', '', 45, 1, '', '', 'NAO', '7V', '', now, now],
      ['AL-271-47', 'ALOCACAO', '2027.1', 'DOC-019', 'Fabio do Nascimento Simas', 'SSN00318', 'Supervisão Acadêmica de Estágio II - A', 'F1', 'Ter', '14-18', 'Tarde', '4', '', 15, 1, '', '', 'NAO', '7V', 'm15', now, now],
      ['AL-271-48', 'ALOCACAO', '2027.1', 'DOC-017', 'Eliane Martins de Souza Guimarães', 'SSN00302', 'Oficina Teórico-Prática do Serviço Social II-A', 'E3', 'Qua', '14-18', 'Tarde', '4', '', 30, 1, '', '', 'NAO', '7V', 'm30', now, now],
      ['AL-271-49', 'ALOCACAO', '2027.1', '', 'Ivan Ducatti [Revisar: histórico/aposentado]', 'SSN00314', 'Questão Urbana, Agrária e Ambiental', 'I1', 'Qui', '14-18', 'Tarde', '4', '', 45, 1, '', '', 'NAO', '7V', '', now, now],
      // 7P Noite
      ['AL-271-50', 'ALOCACAO', '2027.1', 'DOC-032', 'Larissa Dahmer Pereira', 'SSN00318', 'Supervisão Acadêmica de Estágio II - A', 'L1', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '7N', 'm15', now, now],
      ['AL-271-51', 'ALOCACAO', '2027.1', 'DOC-028', 'Júlia Aparecida Soares de Paula', 'SSN00318', 'Supervisão Acadêmica de Estágio II - A', 'J2', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '7N', 'm15', now, now],
      ['AL-271-52', 'ALOCACAO', '2027.1', 'DOC-029', 'Juliano Zancanelo Rezende', 'SSN00318', 'Supervisão Acadêmica de Estágio II - A', 'J4', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '7N', 'm15', now, now],
      ['AL-271-53', 'ALOCACAO', '2027.1', 'DOC-037', 'Lucília Carvalho da Silva', 'SSN00302', 'Oficina Teórico-Prática do Serviço Social II-A', 'L5', 'Seg', '18-22', 'Noite', '4', '', 30, 1, '', '', 'NAO', '7N', 'm30', now, now],
      ['AL-271-54', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00302', 'Oficina Teórico-Prática do Serviço Social II-A', 'VAG', 'Qui', '18-22', 'Noite', '4', '', 30, 1, '', '', 'NAO', '7N', 'm30', now, now],
      ['AL-271-55', 'ALOCACAO', '2027.1', '', '(a definir)', 'SSN00300', 'Movimentos Sociais e Serviço Social', 'VAG', 'Qua', '18-22', 'Noite', '4', '', 45, 1, '', '', 'NAO', '7N', '', now, now],
      ['AL-271-56', 'ALOCACAO', '2027.1', 'SUB-001', 'Ana Carolina Brandão Vazquez', 'SSN00314', 'Questão Urbana, Agrária e Ambiental', 'S1', 'Sex', '18-22', 'Noite', '4', '', 45, 1, '', '', 'NAO', '7N', '', now, now],
      // 8P Tarde & Noite
      ['AL-271-57', 'ALOCACAO', '2027.1', 'DOC-052', 'Valéria Rosa Bicudo', 'SSN00319', 'Supervisão Acadêmica de Estágio III - A', 'V1', 'Ter', '14-18', 'Tarde', '4', '', 15, 1, '', '', 'NAO', '8V', 'm15', now, now],
      ['AL-271-58', 'ALOCACAO', '2027.1', '', '(a definir — currículo antigo)', 'SSN00307', 'Pesquisa Social e Serviço Social', 'VAG', 'Seg', '18-22', 'Noite', '4', '', 40, 1, '', '', 'NAO', '8N', 'Currículo antigo', now, now],
      ['AL-271-59', 'ALOCACAO', '2027.1', 'DOC-050', 'Tatiana Dahmer Pereira', 'SSN00319', 'Supervisão Acadêmica de Estágio III - A', 'T1', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '8N', 'm15', now, now],
      ['AL-271-60', 'ALOCACAO', '2027.1', 'DOC-009', 'Ângela Magalhães Vasconcelos', 'SSN00319', 'Supervisão Acadêmica de Estágio III - A', 'A8', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '8N', 'm15', now, now],
      ['AL-271-61', 'ALOCACAO', '2027.1', '', 'Profa. Oriunda do Concurso', 'SSN00319', 'Supervisão Acadêmica de Estágio III - A', 'CON', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '8N', 'm15', now, now],
      ['AL-271-62', 'ALOCACAO', '2027.1', 'DOC-012', 'Áurea Cristina Santos Dias', 'SSN00319', 'Supervisão Acadêmica de Estágio III - A', 'A9', 'Ter', '18-22', 'Noite', '4', '', 15, 1, '', '', 'NAO', '8N', 'm15', now, now],
      // 9P & 10P (Oficinas — TCC 303/304/305 marcados e ocultos no formulário regular)
      ['AL-271-63', 'ALOCACAO', '2027.1', 'DOC-043', 'Paula dos Santos Kropf', 'SSN00322', 'Oficina de Supervisão de Estágio em Serviço Social', 'P1', 'Ter', '18-22', 'Noite', '2', '', 15, 1, '', '', 'NAO', '9N', 'm15', now, now],
      ['AL-271-64', 'ALOCACAO', '2027.1', 'DOC-048', 'Sulamita Bezerra de Lima', 'SSN00323', 'Oficina de Supervisão de Estágio II', 'S2', 'Ter', '18-22', 'Noite', '2', '', 15, 1, '', '', 'NAO', '10N', 'm15', now, now],
      // Créditos Externos (Eng./Química)
      ['AL-271-65', 'ALOCACAO', '2027.1', 'DOC-028', 'Júlia Aparecida Soares de Paula', 'SSN00143', 'Cidadania, Direitos Sociais e Espaços Sócio-Políticos', 'J2A', 'Sex', '14-16', 'Tarde', '2', '', 40, 1, '', '', 'NAO', 'EXT', '30h Eng./Química', now, now],
      ['AL-271-66', 'ALOCACAO', '2027.1', 'DOC-028', 'Júlia Aparecida Soares de Paula', 'SSN00143', 'Cidadania, Direitos Sociais e Espaços Sócio-Políticos', 'J2B', 'Sex', '16-18', 'Tarde', '2', '', 40, 1, '', '', 'NAO', 'EXT', '30h Eng./Química', now, now],
      // 11 Optativas 2027.1
      ['AL-271-OP01', 'ALOCACAO', '2027.1', 'DOC-037', 'Lucília Carvalho da Silva', 'SSN00281', 'Laicidade e liberdade religiosa em questão no cotidiano profissional de assistentes sociais', 'L5', 'Seg', '14-18', 'Tarde', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Fundamentos', now, now],
      ['AL-271-OP02', 'ALOCACAO', '2027.1', 'DOC-051', 'Tatiana Rangel Reis', 'SSN00282', 'O uso e abuso de álcool e outras drogas no âmbito da Política de Saúde Mental no Brasil', 'T2', 'Qui', '14-18', 'Tarde', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Políticas Sociais', now, now],
      ['AL-271-OP03', 'ALOCACAO', '2027.1', 'DOC-038', 'Luiz Marcos de Lima Jorge', 'SSN00280', 'Serviço Social, Capitalismo e Religião', 'L0', 'Ter', '14-18', 'Tarde', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Vida Social', now, now],
      ['AL-271-OP04', 'ALOCACAO', '2027.1', 'DOC-052', 'Valéria Rosa Bicudo', 'SSN00280', 'Transformações no mundo do trabalho, saúde do trabalhador e da trabalhadora e Serviço Social', 'V1', 'Sex', '14-18', 'Tarde', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Vida Social', now, now],
      ['AL-271-OP05', 'ALOCACAO', '2027.1', 'DOC-013', 'Camila Carduz Rocha', 'SSN00282', 'Fome capitalista, reprodução social e lutas na Nossa América', 'C1', 'Qui', '14-18', 'Tarde', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Políticas Sociais', now, now],
      ['AL-271-OP06', 'ALOCACAO', '2027.1', 'DOC-031', 'Katia Regina de Souza Lima', 'SSN00282', 'Diálogos com Florestan Fernandes', 'K1', 'Seg', '18-22', 'Noite', '4', '', 25, 1, '', '', 'SIM', 'OP', 'Políticas Sociais · m25', now, now],
      ['AL-271-OP07', 'ALOCACAO', '2027.1', 'DOC-019', 'Fabio do Nascimento Simas', 'SSN00280', 'Violência', 'F1', 'Seg', '18-22', 'Noite', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Vida Social', now, now],
      ['AL-271-OP08', 'ALOCACAO', '2027.1', 'DOC-044', 'Priscila Keiko Cossual Sakurada', 'SSN00281', 'Serviço social e razão miserável', 'P2', 'Ter', '18-22', 'Noite', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Fundamentos', now, now],
      ['AL-271-OP09', 'ALOCACAO', '2027.1', 'DOC-024', 'Jacqueline Aline Botelho Lima', 'SSN00280', 'A questão indígena no Brasil', 'J3', 'Qua', '18-22', 'Noite', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Vida Social', now, now],
      ['AL-271-OP10', 'ALOCACAO', '2027.1', 'DOC-022', 'Gleyce Figueiredo de Lima', 'SSN00282', 'Serviço Social e educação', 'G1', 'Qui', '18-22', 'Noite', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Políticas Sociais', now, now],
      ['AL-271-OP11', 'ALOCACAO', '2027.1', 'DOC-039', 'Luzia Helena Galaxe de Lima', 'SSN00282', 'Previdência social', 'L8', 'Sex', '18-22', 'Noite', '4', '', 40, 1, '', '', 'SIM', 'OP', 'Políticas Sociais', now, now],
      // Projeções vivas
      ['PRJ-01', 'PROJECAO', '2027.1', '', '', 'SSN00298', 'Introdução ao Serviço Social-A', '', '', '', 'Noite', '4', '', 72, 1, localizeFormula_('=ROUND(N79/MAX(1,O79),0)', locale), localizeFormula_('=IF(P79>65,"CRITICO >65/TURMA",IF(P79>=60,"ATENCAO >=60","OK"))', locale), 'NAO', '1N', '', now, now],
      ['PRJ-02', 'PROJECAO', '2027.1', '', '', 'SSN00321', 'Universidade e Produção do Conhecimento', '', '', '', 'Tarde', '4', '', 61, 1, localizeFormula_('=ROUND(N80/MAX(1,O80),0)', locale), localizeFormula_('=IF(P80>65,"CRITICO >65/TURMA",IF(P80>=60,"ATENCAO >=60","OK"))', locale), 'NAO', '1V', '', now, now]
    ];
    writeSeedIfEmpty_(ss, 'DB03', rows03);
  }

  // DB04_Optativas_Afastamentos
  var sh04 = ss.getSheetByName('DB04_Optativas_Afastamentos');
  if (sh04 && sh04.getLastRow() <= 1) {
    var rows04 = [
      ['FIL-01', 'FILA_OPTATIVA', '1', 'Camila Carduz Rocha', 'SSN00281 · Tópicos Variáveis em Fundamentos', 'Tarde', '2027.1', 'C1', 'na_fila', 'Prioridade regular', 'Serviço Social e Trabalho Profissional', 'SIM', now, now],
      ['FIL-02', 'FILA_OPTATIVA', '2', 'Jacqueline Aline Botelho Lima', 'SSN00280 · Tópicos Variáveis da Vida Social', 'Noite', '2027.1', 'J1', 'na_fila', 'Prioridade regular', '', 'SIM', now, now],
      ['FIL-03', 'FILA_OPTATIVA', '3', 'Valeria Rosa Bicudo', 'SSN00282 · Tópicos Variáveis em Políticas Sociais', 'Tarde', '2027.1', 'V1', 'na_fila', 'Retorno de licença', 'Saúde Pública e Serviço Social', 'SIM', now, now],
      ['CR-01', 'CRITERIO_OPTATIVA', '1', 'OPT-01', 'Maior interstício sem ofertar disciplina optativa', 'Vigente', '', '', 'Ativo', 'Plenária SSN', 'Docentes há mais semestres sem oferta sobem ao topo da fila.', 'SIM', now, now],
      ['CR-02', 'CRITERIO_OPTATIVA', '2', 'OPT-02', 'Equilíbrio entre os turnos Vespertino e Noturno', 'Vigente', '', '', 'Ativo', 'Coordenação', 'Assegurar oferta proporcional nos dois turnos.', 'SIM', now, now],
      ['CR-03', 'CRITERIO_OPTATIVA', '3', 'OPT-03', 'Rotação automática após validação na Grade', 'Vigente', '', '', 'Ativo', 'Comissão', 'Ofertantes validados giram automaticamente ao fim da fila.', 'SIM', now, now],
      ['AF-01', 'AFASTAMENTO', '2026', 'Larissa Dahmer Pereira', 'Licença Capacitação', '2026-09-01', '2026-11-30', 'UFF', 'Ativo', 'Plenária 05/2026', '', 'SIM', now, now],
      ['AF-02', 'AFASTAMENTO', '2026', 'Valeria Rosa Bicudo', 'Licença Capacitação', '2026-08-01', '2026-11-30', 'FIOCRUZ', 'Ativo', 'Plenária 04/2026', '', 'SIM', now, now],
      ['AF-03', 'AFASTAMENTO', '2026', 'Maria Cristina Paulo Rodrigues', 'Pós-Doutorado', '2026-03-01', '2027-02-28', 'UFRJ', 'Ativo', 'Plenária 11/2025', '', 'SIM', now, now]
    ];
    writeSeedIfEmpty_(ss, 'DB04', rows04);
  }

  // DB05_Mapa_Formularios
  var sh05 = ss.getSheetByName('DB05_Mapa_Formularios');
  if (sh05 && sh05.getLastRow() <= 1) {
    var rows05 = [
      ['RESP-01', 'RESPOSTA_FORM', '2026.2', 'DOC-042', 'Monica de Castro Maia Senna', 'monicasenna@id.uff.br', 'formulario-publico', 'NAO', '', 'Vice-coord. Pós-graduação', 'Vice-coordenação Pós', '', 'Não', '', JSON.stringify(['Qua']), JSON.stringify([{ codigo: 'SSN00308', nome: 'Planejamento Social e Serviço Social', turno: 'Noite', diaPreferido: 'Qua', horarioPreferido: '18:00–22:00' }]), 'NAO', '{}', JSON.stringify({ vagas: '2', grad: 2, pos: 5, temas: 'Proteção Social; Assistência Social; Território' }), '{}', JSON.stringify({ modalidade: 'Grupo / Núcleo', titulo: 'Políticas de Proteção Social e Território', bolsistasQtd: '3+', bolsistasNomes: 'Beatriz Lima, João Mendes, Carla Dias', naoBolsistasQtd: '2' }), JSON.stringify({ titulo: 'Fórum Metropolitano de Assistência Social', tipo: 'Projeto', coordenacao: ['Monica de Castro Maia Senna', 'Paula dos Santos Kropf'], periodo: '2026', bolsistasQtd: '1' }), '', 'Vice-coordenação de Pós-graduação (limite 8h).', '2026-11-24T10:15:00Z', now, now],
      ['RESP-02', 'RESPOSTA_FORM', '2026.2', 'DOC-004', 'Ana Cristina Oliveira de Oliveira', 'anacristina@id.uff.br', 'formulario-publico', 'NAO', '', 'Nenhum', '', '', 'Não', '', JSON.stringify(['Seg', 'Sex']), JSON.stringify([{ codigo: 'SSN00306', nome: 'Pensamento Social I-A', turno: 'Noite', diaPreferido: 'Sex', horarioPreferido: '18:00–22:00' }, { codigo: 'SSN00315', nome: 'Relações Sociais de Gênero, Questão Social e Serviço Social', turno: 'Noite', diaPreferido: 'Seg', horarioPreferido: '18:00–22:00' }]), 'NAO', '{}', JSON.stringify({ vagas: '2', grad: 2, pos: 3, temas: 'Gênero; Movimentos Sociais; Políticas Públicas' }), '{}', JSON.stringify({ modalidade: 'Grupo / Núcleo', titulo: 'Núcleo de Estudos sobre Questão Social e Gênero', bolsistasQtd: '2', bolsistasNomes: 'Mariana Souza, Lucas Ferreira', naoBolsistasQtd: '1' }), JSON.stringify({ titulo: 'Observatório Social e Cidadania de Niterói', tipo: 'Programa', coordenacao: ['Ana Cristina Oliveira de Oliveira', 'Robson Roberto Da Silva'], periodo: '2025–2027', bolsistasQtd: '2' }), 'Priorizar salas noturnas com datashow HDMI.', 'Preferência por salas com datashow fixo.', '2026-11-20T14:22:00Z', now, now],
      ['MEN-01', 'ENTREGA_VALIDACAO', '2026.2', 'DOC-042', 'Monica de Castro Maia Senna', '', 'Formulario', 'NAO', '', 'Vice-coord. Pós-graduação', 'Vice-coordenação Pós', '', 'Não', '', '[]', '[]', 'NAO', '{}', '{}', '{}', '{}', '{}', '', '', '2026-11-24', now, now],
      ['MEN-02', 'ENTREGA_VALIDACAO', '2026.2', 'DOC-004', 'Ana Cristina Oliveira de Oliveira', '', 'Formulario', 'NAO', '', 'Não exercendo cargo', '', '', 'Não', '', '[]', '[]', 'NAO', '{}', '{}', '{}', '{}', '{}', '', '', '2026-11-20', now, now],
      ['MEN-03', 'ENTREGA_VALIDACAO', '2026.2', 'DOC-040', 'Marco Marques Pestana de Aguiar Guedes', '', 'Formulario', 'NAO', '', 'Chefe de Departamento', 'Chefia SSN', '', 'Não', '', '[]', '[]', 'NAO', '{}', '{}', '{}', '{}', '{}', '', '', '2026-11-25', now, now]
    ];
    writeSeedIfEmpty_(ss, 'DB05', rows05);
  }

  // DB06_Mapa_Producao_Logs
  var sh06 = ss.getSheetByName('DB06_Mapa_Producao_Logs');
  if (sh06 && sh06.getLastRow() <= 1) {
    var rows06 = [
      ['MOP-01', 'MAPA_OPTATIVA', '2026.2', 'Andrea Araujo do Vale', 'Tecnologia, sociedade e educação', 'Fundamentos', 'Vespertino', 'Sim', JSON.stringify({ nucleo: 'Fundamentos' }), '', now, now],
      ['MOP-02', 'MAPA_OPTATIVA', '2026.2', 'Aurea Cristina Santos Dias', 'Direitos Humanos, Sistema Prisional e Serviço Social', 'Sócio-jurídico', 'Vespertino', 'Sim', JSON.stringify({ nucleo: 'Sócio-jurídico' }), '', now, now],
      ['MOP-03', 'MAPA_OPTATIVA', '2026.2', 'Gustavo Franca Gomes', 'Ecossocialismo e direitos socioambientais', 'Formação Social Brasileira', 'Vespertino', 'Sim', JSON.stringify({ nucleo: 'Formação Social Brasileira' }), '', now, now],
      ['MOR-01', 'MAPA_ORIENTACAO', '2026.2', 'Adriana Ramos', 'Questão Social; Trabalho Profissional; Fundamentos', 'Orientação', '', '2', JSON.stringify({ orientandosGraduacao: 3, orientandosPos: 2 }), '', now, now],
      ['MOR-02', 'MAPA_ORIENTACAO', '2026.2', 'Monica de Castro Maia Senna', 'Proteção Social; Assistência Social; Território', 'Orientação', '', '2', JSON.stringify({ orientandosGraduacao: 2, orientandosPos: 5 }), '', now, now],
      ['MOR-03', 'MAPA_ORIENTACAO', '2026.2', 'Marco Marques Pestana de Aguiar Guedes', '', 'Orientação', '', 'Nenhum', JSON.stringify({ orientandosGraduacao: 3, orientandosPos: 2 }), 'Exercício de chefia departamental e carga plena.', now, now],
      ['MPQ-01', 'MAPA_PESQUISA', '2026.2', 'Ana Cristina Oliveira de Oliveira; Camila Carduz Rocha', 'Núcleo de Estudos sobre Questão Social e Gênero (NEQSG)', 'Grupo / Núcleo', '', 'Sim', JSON.stringify({ pesquisadores: ['Ana Cristina Oliveira de Oliveira', 'Camila Carduz Rocha'], docentesExternos: ['Prof. Heloísa Martins (UERJ)'], tipoBolsa: 'PIBIC/CNPq (2)' }), 'Gênero, Classe, Raça e Políticas de Cuidado', now, now],
      ['MPQ-02', 'MAPA_PESQUISA', '2026.2', 'Monica de Castro Maia Senna; Lenaura de Vasconcelos Costa Lobato', 'Grupo de Pesquisa Políticas de Proteção Social e Território', 'Grupo / Núcleo', '', 'Sim', JSON.stringify({ pesquisadores: ['Monica de Castro Maia Senna', 'Lenaura de Vasconcelos Costa Lobato'], docentesExternos: [], tipoBolsa: 'CNPq / FAPERJ (3+)' }), 'Avaliação de Políticas Sociais, SUAS e Seguridade Social', now, now],
      ['MEX-01', 'MAPA_EXTENSAO', '2026.2', 'Ana Cristina Oliveira de Oliveira; Robson Roberto Da Silva', 'Observatório Social e Cidadania de Niterói', 'Programa', '', 'Sim', JSON.stringify({ coordenacao: ['Ana Cristina Oliveira de Oliveira', 'Robson Roberto Da Silva'], tipoBolsa: 'PROEX (2)' }), 'Contínuo (2025–2027)', now, now],
      ['MEX-02', 'MAPA_EXTENSAO', '2026.2', 'Monica de Castro Maia Senna; Paula dos Santos Kropf', 'Fórum Metropolitano de Assistência Social', 'Projeto', '', 'Sim', JSON.stringify({ coordenacao: ['Monica de Castro Maia Senna', 'Paula dos Santos Kropf'], tipoBolsa: 'PROEX (1)' }), 'Mar/2026 – Dez/2026', now, now],
      ['MLI-01', 'MAPA_LICENCA', '2026.2', 'Larissa Dahmer Pereira', '90 dias (Set–Nov/2026)', 'Licença Capacitação', '2026', '', '{}', '90 dias (Set–Nov/2026)', now, now],
      ['MSU-01', 'MAPA_SUGESTAO', '2026.2', 'Ana Cristina Oliveira de Oliveira', 'Sugestão', '', '', '', '{}', 'Priorizar alocação das turmas noturnas em salas com datashow HDMI.', now, now],
      ['AUD-01', 'AUDIT_LOG', '2026.2', 'ssn.ess@id.uff.br', 'Monica de Castro Maia Senna', 'Disciplinas', 'INSERT', '', JSON.stringify({ campo: 'Código / Turma', valorAntigo: '—' }), 'SSN00308 · M2', now, now],
      ['ACT-01', 'ACTIVITY_LOG', '2026.2', 'ssn.ess@id.uff.br', 'Sincronização 12 Bancos', 'workspace', 'SETUP', '', '{}', 'Estrutura relacional de 12 bancos inicializada na Planilha Mestre.', now, now]
    ];
    writeSeedIfEmpty_(ss, 'DB06', rows06);
  }

  // DB07_SEI_SCDP
  var sh07 = ss.getSheetByName('DB07_SEI_SCDP');
  if (sh07 && sh07.getLastRow() <= 1) {
    var rows07 = [
      ['1', 'SEI', '23069.162706/2026-12', '23069.162706/2026-12', 'Concurso Público Edital 86/2026', 'Marco Marques Pestana de Aguiar Guedes', '2026-10-10', '', 'SSN', 'Em andamento', 'Aguardando parecer de comissão', JSON.stringify({ vistoSSN: true, cienciaChefia: true, cienciaInteressado: false, encaminhado: false, unidadeEncaminhar: 'CPD', unidadeOrigem: 'ESS' }), 'NAO', '', JSON.stringify([{ data: '2026-10-10', desc: 'Autuação e visto SSN', autor: 'Secretaria SSN' }]), now, now],
      ['2', 'SEI', '23069.165378/2024-44', '23069.165378/2024-44', 'Afastamento / Capacitação Docente', 'Valeria Rosa Bicudo', '2026-08-05', '', 'SSN', 'Em andamento', 'Coletar ciência da chefia e plano atualizado', JSON.stringify({ vistoSSN: true, cienciaChefia: false, cienciaInteressado: true, encaminhado: false, unidadeEncaminhar: 'PROGEPE', unidadeOrigem: 'SSN' }), 'NAO', '', JSON.stringify([{ data: '2026-08-05', desc: 'Autuação SSN', autor: 'Secretaria SSN' }]), now, now],
      ['SC-01', 'SCDP', '000263/26', 'afastamento', 'Lenaura de Vasconcelos Costa Lobato', 'Brasília/DF', '2026-11-10', '2026-11-14', 'CNPq', 'Pendente', 'Comprovante de embarque e relatório técnico', JSON.stringify({ enviarDoc: true, docForaPadrao: false, prazo: '2026-12-20' }), 'NAO', '', '[]', now, now],
      ['SC-02', 'SCDP', '000825/25', 'afastamento', 'Andre Augusto Pereira Brandao', 'Lisboa/Portugal', '2025-11-02', '2025-11-09', 'ISCTE', 'Pendente', 'Validar prestação de contas internacional', JSON.stringify({ enviarDoc: true, docForaPadrao: true, prazo: '2026-12-07' }), 'NAO', '', '[]', now, now]
    ];
    writeSeedIfEmpty_(ss, 'DB07', rows07);
  }

  // DB08_DTS_Comissoes
  var sh08 = ss.getSheetByName('DB08_DTS_Comissoes');
  if (sh08 && sh08.getLastRow() <= 1) {
    var rows08 = [
      ['DTS-01', 'DTS SSN Nº 14/2026', 'Designa Comissão de Revisão de Ementas e Adequação Curricular 2026.2', 'Coordenação de Graduação em Serviço Social', 'Andrea Araujo do Vale (Presidente)\nAdriana Ramos (Titular)\nFabio do Nascimento Simas (Suplente)', 'PUBLICADA', 'comissao', '14/2026', '2026-11-18', 3, now, now],
      ['DTS-02', 'DTS SSN Nº 15/2026', 'Designa Banca Examinadora — Edital nº 86/2026', 'Departamento de Serviço Social de Niterói (SSN)', 'Monica de Castro Maia Senna (Presidente)\nAna Cristina Oliveira de Oliveira (Titular)\nRobson Roberto Da Silva (Titular)', 'ENVIADA', 'comissao', '15/2026', '2026-11-26', 2, now, now],
      ['DTS-03', 'DTS SSN Nº 16/2026', 'Designa Comissão de Progressão Funcional — Associado IV', 'Adrianyce Angelica Silva de Sousa', 'Andre Augusto Pereira Brandao (Presidente)\nJoao Bosco Hora Gois (Titular)\nLarissa Dahmer Pereira (Titular)', 'EM CONSTRUÇÃO', 'docente', '16/2026', '2026-12-01', 1, now, now]
    ];
    writeSeedIfEmpty_(ss, 'DB08', rows08);
  }

  // DB09_Plenarias_Colegiado (1:1 com seedData.ts — 2026: 10 datas/11 docentes e 2025: 4 datas/5 docentes)
  var sh09 = ss.getSheetByName('DB09_Plenarias_Colegiado');
  if (sh09 && sh09.getLastRow() <= 1) {
    var datas2026 = ['MARÇO - 11.03.2026', 'ABRIL - 08.04.2026', 'MAIO - 13.05.2026', 'JUNHO - 10.06.2026', 'JULHO - 08.07.2026', 'JULHO - 21.07.2026 (EXTRA)', 'AGOSTO - 12.08.2026', 'SETEMBRO - 09.09.2026', 'OUTUBRO - 07.10.2026', 'NOVEMBRO - 11.11.2026'];
    var datas2025 = ['MARÇO - 12.03.2025', 'MAIO - 14.05.2025', 'AGOSTO - 13.08.2025', 'OUTUBRO - 15.10.2025'];
    var rows09 = [
      ['PL-2026', 'PLENARIA_ANO', '2026', 'Plenárias SSN 2026', '', '', '', '', '', 'Ativo', JSON.stringify([
        { nome: 'Adriana Ramos', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'AFASTAMENTO PÓS-DOUTORADO', 'ABRIL - 08.04.2026': 'FALTA JUSTIFICADA POR EMAIL', 'MAIO - 13.05.2026': 'AFASTAMENTO PÓS-DOUTORADO', 'JUNHO - 10.06.2026': 'FALTA JUSTIFICADA POR EMAIL', 'JULHO - 08.07.2026': 'PRESENTE', 'JULHO - 21.07.2026 (EXTRA)': 'FALTA JUSTIFICADA POR EMAIL', 'AGOSTO - 12.08.2026': 'PRESENTE', 'SETEMBRO - 09.09.2026': 'PRESENTE', 'OUTUBRO - 07.10.2026': 'FALTA JUSTIFICADA POR EMAIL', 'NOVEMBRO - 11.11.2026': 'PRESENTE' } },
        { nome: 'Adriana Soares Dutra', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'PRESENTE', 'ABRIL - 08.04.2026': 'PRESENTE', 'MAIO - 13.05.2026': 'PRESENTE', 'JUNHO - 10.06.2026': 'FALTA JUSTIFICADA POR EMAIL', 'JULHO - 08.07.2026': 'PRESENTE', 'JULHO - 21.07.2026 (EXTRA)': 'FALTA JUSTIFICADA POR EMAIL', 'AGOSTO - 12.08.2026': 'FALTA JUSTIFICADA POR EMAIL', 'SETEMBRO - 09.09.2026': 'PRESENTE', 'OUTUBRO - 07.10.2026': 'PRESENTE', 'NOVEMBRO - 11.11.2026': 'FALTA JUSTIFICADA POR EMAIL' } },
        { nome: 'Andréa Araújo do Vale', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'PRESENTE', 'ABRIL - 08.04.2026': 'PRESENTE', 'MAIO - 13.05.2026': 'FALTA JUSTIFICADA POR EMAIL', 'JUNHO - 10.06.2026': 'PRESENTE', 'JULHO - 08.07.2026': 'PRESENTE', 'JULHO - 21.07.2026 (EXTRA)': 'FALTA JUSTIFICADA POR EMAIL', 'AGOSTO - 12.08.2026': 'FALTA JUSTIFICADA POR EMAIL', 'SETEMBRO - 09.09.2026': 'PRESENTE', 'OUTUBRO - 07.10.2026': 'PRESENTE', 'NOVEMBRO - 11.11.2026': 'PRESENTE' } },
        { nome: 'Eblin Joseph Farage', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'PRESENTE', 'ABRIL - 08.04.2026': 'PRESENTE', 'MAIO - 13.05.2026': 'PRESENTE', 'JUNHO - 10.06.2026': 'PRESENTE', 'JULHO - 08.07.2026': 'PRESENTE', 'JULHO - 21.07.2026 (EXTRA)': 'PRESENTE', 'AGOSTO - 12.08.2026': 'PRESENTE', 'SETEMBRO - 09.09.2026': 'AUSENTE', 'OUTUBRO - 07.10.2026': 'PRESENTE', 'NOVEMBRO - 11.11.2026': 'PRESENTE' } },
        { nome: 'Fabio do Nascimento Simas', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'AFASTAMENTO PÓS-DOUTORADO', 'ABRIL - 08.04.2026': 'AFASTAMENTO PÓS-DOUTORADO', 'MAIO - 13.05.2026': 'AFASTAMENTO PÓS-DOUTORADO', 'JUNHO - 10.06.2026': 'AFASTAMENTO PÓS-DOUTORADO', 'JULHO - 08.07.2026': 'AFASTAMENTO PÓS-DOUTORADO', 'JULHO - 21.07.2026 (EXTRA)': 'AFASTAMENTO PÓS-DOUTORADO', 'AGOSTO - 12.08.2026': 'AFASTAMENTO PÓS-DOUTORADO', 'SETEMBRO - 09.09.2026': 'FALTA JUSTIFICADA POR EMAIL', 'OUTUBRO - 07.10.2026': 'FALTA JUSTIFICADA POR EMAIL', 'NOVEMBRO - 11.11.2026': 'FALTA JUSTIFICADA POR EMAIL' } },
        { nome: 'Francisco Henrique da Costa Rozendo', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'PRESENTE', 'ABRIL - 08.04.2026': 'AUSENTE', 'MAIO - 13.05.2026': 'PRESENTE', 'JUNHO - 10.06.2026': 'PRESENTE', 'JULHO - 08.07.2026': 'PRESENTE', 'JULHO - 21.07.2026 (EXTRA)': 'AUSENTE', 'AGOSTO - 12.08.2026': 'PRESENTE', 'SETEMBRO - 09.09.2026': 'PRESENTE', 'OUTUBRO - 07.10.2026': 'PRESENTE', 'NOVEMBRO - 11.11.2026': 'PRESENTE' } },
        { nome: 'Marco Marques Pestana de Aguiar Guedes', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'PRESENTE', 'ABRIL - 08.04.2026': 'PRESENTE', 'MAIO - 13.05.2026': 'PRESENTE', 'JUNHO - 10.06.2026': 'PRESENTE', 'JULHO - 08.07.2026': 'PRESENTE', 'JULHO - 21.07.2026 (EXTRA)': 'PRESENTE', 'AGOSTO - 12.08.2026': 'PRESENTE', 'SETEMBRO - 09.09.2026': 'PRESENTE', 'OUTUBRO - 07.10.2026': 'PRESENTE', 'NOVEMBRO - 11.11.2026': 'PRESENTE' } },
        { nome: 'Robson Roberto Da Silva', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'PRESENTE', 'ABRIL - 08.04.2026': 'PRESENTE', 'MAIO - 13.05.2026': 'PRESENTE', 'JUNHO - 10.06.2026': 'PRESENTE', 'JULHO - 08.07.2026': 'PRESENTE', 'JULHO - 21.07.2026 (EXTRA)': 'PRESENTE', 'AGOSTO - 12.08.2026': 'PRESENTE', 'SETEMBRO - 09.09.2026': 'PRESENTE', 'OUTUBRO - 07.10.2026': 'PRESENTE', 'NOVEMBRO - 11.11.2026': 'PRESENTE' } },
        { nome: 'Sandra Regina Vaz da Silva', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'PRESENTE', 'ABRIL - 08.04.2026': 'PRESENTE', 'MAIO - 13.05.2026': 'PRESENTE', 'JUNHO - 10.06.2026': 'PRESENTE', 'JULHO - 08.07.2026': 'PRESENTE', 'JULHO - 21.07.2026 (EXTRA)': 'PRESENTE', 'AGOSTO - 12.08.2026': 'AUSENTE', 'SETEMBRO - 09.09.2026': 'PRESENTE', 'OUTUBRO - 07.10.2026': 'PRESENTE', 'NOVEMBRO - 11.11.2026': 'PRESENTE' } },
        { nome: 'Valéria Rosa Bicudo', substituto: false, presencas: { 'MARÇO - 11.03.2026': 'AUSENTE', 'ABRIL - 08.04.2026': 'FALTA JUSTIFICADA POR EMAIL', 'MAIO - 13.05.2026': 'PRESENTE', 'JUNHO - 10.06.2026': 'FALTA JUSTIFICADA POR EMAIL', 'JULHO - 08.07.2026': 'PRESENTE', 'JULHO - 21.07.2026 (EXTRA)': 'PRESENTE', 'AGOSTO - 12.08.2026': 'LICENÇA CAPACITAÇÃO', 'SETEMBRO - 09.09.2026': 'LICENÇA CAPACITAÇÃO', 'OUTUBRO - 07.10.2026': 'LICENÇA CAPACITAÇÃO', 'NOVEMBRO - 11.11.2026': 'FALTA JUSTIFICADA POR EMAIL' } },
        { nome: 'Ethiene da Purificação dos Anjos Santos', substituto: true, presencas: { 'AGOSTO - 12.08.2026': 'AUSENTE', 'SETEMBRO - 09.09.2026': 'AUSENTE', 'OUTUBRO - 07.10.2026': 'AUSENTE', 'NOVEMBRO - 11.11.2026': 'AUSENTE' } }
      ]), JSON.stringify(datas2026), now, now],
      ['PL-2025', 'PLENARIA_ANO', '2025', 'Plenárias SSN 2025', '', '', '', '', '', 'Ativo', JSON.stringify([
        { nome: 'Adriana Ramos', substituto: false, presencas: { 'MARÇO - 12.03.2025': 'AUSENTE', 'MAIO - 14.05.2025': 'PRESENTE', 'AGOSTO - 13.08.2025': 'PRESENTE', 'OUTUBRO - 15.10.2025': 'PRESENTE' } },
        { nome: 'Adriana Soares Dutra', substituto: false, presencas: { 'MARÇO - 12.03.2025': 'PRESENTE', 'MAIO - 14.05.2025': 'PRESENTE', 'AGOSTO - 13.08.2025': 'PRESENTE', 'OUTUBRO - 15.10.2025': 'PRESENTE' } },
        { nome: 'Andréa Araújo do Vale', substituto: false, presencas: { 'MARÇO - 12.03.2025': 'PRESENTE', 'MAIO - 14.05.2025': 'PRESENTE', 'AGOSTO - 13.08.2025': 'PRESENTE', 'OUTUBRO - 15.10.2025': 'PRESENTE' } },
        { nome: 'Eblin Joseph Farage', substituto: false, presencas: { 'MARÇO - 12.03.2025': 'PRESENTE', 'MAIO - 14.05.2025': 'PRESENTE', 'AGOSTO - 13.08.2025': 'PRESENTE', 'OUTUBRO - 15.10.2025': 'PRESENTE' } },
        { nome: 'Robson Roberto Da Silva', substituto: false, presencas: { 'MARÇO - 12.03.2025': 'PRESENTE', 'MAIO - 14.05.2025': 'PRESENTE', 'AGOSTO - 13.08.2025': 'PRESENTE', 'OUTUBRO - 15.10.2025': 'PRESENTE' } }
      ]), JSON.stringify(datas2025), now, now],
      ['PREP-2026-11', 'PLENARIA_PREP', '2026', '11ª Plenária Ordinária SSN/2026', 'Ordinária', '11', '2026-11-11', 'pauta_final', '', 'Preparada', JSON.stringify([{ nome: 'Mapa_Planejamento_2027_1_Consolidado.pdf', categoria: 'Documento', enviadoEm: '2026-11-08' }]), '1. Informes da Chefia\n2. Aprovação do Planejamento 2027.1 e Sala 303\n3. Homologação Banca Edital 86/2026', now, now],
      ['EM-01', 'EMENTA', '2027.1', 'Katia Regina de Souza Lima', 'K1', 'SSN00321', 'Universidade e Produção do Conhecimento', 'Sim', 'Sim', 'Conforme', '{}', '', now, now],
      ['EM-02', 'EMENTA', '2027.1', 'Luzia Helena Galaxe de Lima', 'L8', 'SSN00291', 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A', 'Não', 'Não', 'Pendente', '{}', '', now, now],
      ['EM-03', 'EMENTA', '2027.1', 'Monica de Castro Maia Senna', 'M2', 'SSN00308', 'Planejamento Social e Serviço Social', 'Sim', 'Sim', 'Conforme', '{}', '', now, now],
      ['FUN-01', 'FUNCIONAL', '2026', 'Adriana Ramos', '', 'Associado III', 'Associado IV', '04/2024', '04/2026', 'VENCIDA', '{}', '', now, now],
      ['FUN-02', 'FUNCIONAL', '2026', 'Adrianyce Angélica Silva de Sousa', '', 'Associado III', 'Associado IV', '06/2024', '06/2026', 'VENCIDA', '{}', '', now, now],
      ['FUN-03', 'FUNCIONAL', '2026', 'Katia Regina de Souza Lima', '', 'Titular', 'Titular (Teto)', '11/2022', '—', 'TETO', '{}', '', now, now]
    ];
    writeSeedIfEmpty_(ss, 'DB09', rows09);
  }

  // DB10_Concursos_Selecoes (Certame + Todas as 8 Fases / 55 Tarefas + Candidatos + Barema com fórmulas)
  var sh10 = ss.getSheetByName('DB10_Concursos_Selecoes');
  if (sh10 && sh10.getLastRow() <= 1) {
    var certId = 'CERT-86-2026';
    var rows10 = [
      [certId, certId, 'CERTAME', 'Edital nº 86/2026', '23069.162706/2026-12', 'substituto', '4/3/3', 1, 4, 3, 3, '', 'SIM', JSON.stringify({ area: 'Serviço Social, Fundamentos e Política Social', unidade: 'SSN/ESS', datasPeriodo: '02 a 06/12/2026', localGeral: 'Bloco E — ESS', salaEscrita: 'Sala 207, Bloco E', salaDidatica: 'Sala 303, Bloco E', salaBanca: 'Sala 516 / Chefia SSN', emailSsn: 'ssn.ess@id.uff.br', emailCpd: 'professorsubstituto.dgld.cpd@id.uff.br', pesoTiG1: 4, pesoTiG2: 3, pesoTiG3: 2, pesoTiG4: 1 }), now, now]
    ];
    getDefaultConcursoFasesCompact_().forEach(function (f) {
      var fid = f[0], ordem = f[1], ftit = f[2], fsub = f[3], waived = f[4], exp = f[5], items = f[6];
      items.forEach(function (it) {
        rows10.push([certId + '::' + fid + '::' + it[0], certId, 'FASE_ITEM', it[1], it[0], fid, it[2], ordem, '', '', '', '', it[3] ? 'SIM' : 'NAO', JSON.stringify({ faseTitulo: ftit, faseSubtitulo: fsub, waived: waived, explainer: exp }), now, now]);
      });
    });
    var candSeeds = [
      ['CAND-1', 'Candidato(a) Classificado(a) A', '86-001', 'Presente', 8.4, 8.8, 7.8, 3.5, 2.2, 1.4, 0.7],
      ['CAND-2', 'Candidato(a) Classificado(a) B', '86-002', 'Presente', 7.5, 7.9, 7.1, 3.0, 2.0, 1.4, 0.7],
      ['CAND-3', 'Candidato(a) Não Habilitado(a) C', '86-003', 'Presente', 6.2, 6.5, 6.0, 2.5, 1.6, 1.2, 0.7]
    ];
    candSeeds.forEach(function (cd) {
      var media = Math.round(((cd[4] * 4 + cd[5] * 3 + cd[6] * 3) / 10) * 100) / 100;
      rows10.push([cd[0], certId, 'CANDIDATO_BAREMA', cd[1], cd[2], cd[3], String(media), cd[7], cd[8], cd[9], cd[10], localizeFormula_('=ROUND((' + cd[4] + '*4+' + cd[5] + '*3+' + cd[6] + '*3)/10,2)', locale), cd[3], JSON.stringify({ nPe: cd[4], nDi: cd[5], nTi: cd[6], g1: cd[7], g2: cd[8], g3: cd[9], g4: cd[10] }), now, now]);
    });
    writeSeedIfEmpty_(ss, 'DB10', rows10);
  }

  // DB11_Gedoc_Patrimonio
  var sh11 = ss.getSheetByName('DB11_Gedoc_Patrimonio');
  if (sh11 && sh11.getLastRow() <= 1) {
    var rows11 = [
      ['PAT-01', 'PATRIMONIO_BEM', 'UFF-198402', 'Mesa de Reuniões Departamental (16 lugares)', '', 'Sala 516', 'Em Uso', 1, 1, '', JSON.stringify({ observacao: 'Uso exclusivo em reuniões de comissão' }), now, now],
      ['PAT-02', 'PATRIMONIO_BEM', 'UFF-201944', 'Estação de Trabalho Secretaria SSN (Desktop + Monitor 24")', '', 'Sala 516', 'Em Uso', 1, 1, '', JSON.stringify({ observacao: 'Terminal principal de secretaria' }), now, now],
      ['PAT-03', 'PATRIMONIO_BEM', 'UFF-202115', 'Projetor Multimídia Portátil Epson + Tela Retrátil', '', 'Sala 516', 'Em Uso', 1, 1, '', JSON.stringify({ observacao: 'Kit de empréstimo controlado' }), now, now],
      ['PAT-04', 'PATRIMONIO_BEM', 'UFF-201877', 'Estação Chefia SSN + Impressora Multifuncional', '', 'Sala da Chefia SSN', 'Em Uso', 1, 1, '', JSON.stringify({ observacao: 'Uso Chefia e Subchefia' }), now, now],
      ['PAT-05', 'PATRIMONIO_BEM', 'UFF-199310', 'Armário Arquivo em Aço (4 gavetas com chave)', '', 'Sala da Chefia SSN', 'Em Uso', 1, 1, '', JSON.stringify({ observacao: 'Guarda sigilosa de concursos' }), now, now],
      ['CMP-01', 'PATRIMONIO_COMPRA', '2026', 'Cabo HDMI 10m blindado + Adaptador USB-C', 'Unidade', 'Sala 516', 'Parcial', 8, 5, '', JSON.stringify({ observacao: 'Aguardando 3 unidades restantes' }), now, now],
      ['CMP-02', 'PATRIMONIO_COMPRA', '2026', 'Resma Papel A4 75g (caixa c/ 10 resmas)', 'Caixa', 'Sala 516', 'Completo', 6, 6, '', JSON.stringify({ observacao: 'Entregue na Sala 516' }), now, now],
      ['CMP-03', 'PATRIMONIO_COMPRA', '2026', 'Microfone sem fio duplo para Plenárias e Concursos', 'Kit', 'Sala 516', 'Pendente', 2, 0, '', JSON.stringify({ observacao: 'Em cotação na PROAD' }), now, now],
      ['GDOC-01', 'GEDOC_DOC', 'oficio', '042/2026/SSN/ESS', '2026-12-01', 'Encaminha solicitação de manutenção da Sala 303 e Espaço Avançado', 'Salvo', 0, 0, 'portrait', JSON.stringify({ campos: { destinatario: 'Direção da ESS/UFF', vocativo: 'Senhor(a) Diretor(a),', corpo: '1. Encaminhamos o levantamento atualizado de ocupação das 18 salas do Bloco E para 2026.2.\n\n2. Solicitamos confirmação da modulação do Espaço Avançado para 60 lugares.', fecho: 'Atenciosamente,', signatario: 'Marco Marques Pestana de Aguiar Guedes', cargoSignatario: 'Chefe do Departamento SSN/ESS/UFF', seiReferencia: '23069.170368/2025-83' } }), now, now]
    ];
    writeSeedIfEmpty_(ss, 'DB11', rows11);
  }

  // DB12_Gov_Manuais_Links (KPIs, 11 Checklists, 4 Automações, 13 Apps Scripts, 10 Sistemas UFF, 10 Manuais Vivos)
  var sh12 = ss.getSheetByName('DB12_Gov_Manuais_Links');
  if (sh12 && sh12.getLastRow() <= 1) {
    var rows12 = [
      ['KPI-DOC', 'KPI_FORMULA', 'KPI', 'Docentes Ativos', 'planejamento', 'DB02', 'Automático', '', 'info', 'ATIVO', localizeFormula_('=COUNTIFS(DB02_Cadastros_Mestres!B2:B,"DOCENTE",DB02_Cadastros_Mestres!H2:H,"SIM")', locale), '{}', now, now],
      ['KPI-GRADE', 'KPI_FORMULA', 'KPI', 'Alocações na Grade', 'planejamento', 'DB03', 'Automático', '', 'info', 'ATIVO', localizeFormula_('=COUNTIF(DB03_Planejamento_Grade!B2:B,"ALOCACAO")', locale), '{}', now, now],
      ['KPI-SEI', 'KPI_FORMULA', 'KPI', 'Processos SEI Abertos', 'sei-scdp', 'DB07', 'Automático', '', 'alta', 'ATIVO', localizeFormula_('=COUNTIFS(DB07_SEI_SCDP!B2:B,"SEI",DB07_SEI_SCDP!M2:M,"NAO")', locale), '{}', now, now]
    ];
    var chkSeeds = [
      ['CHK-01', 'man-form-docente', 'Publicar link separado do Formulário Docente 2026.2', 'mapa-form', 'Secretaria SSN', 'Secretaria SSN', '2026-12-05', 'critica', 'SIM', 'Garantir ocultação de TCC SSN00303/304/305 e ocultar licenças em .2.'],
      ['CHK-02', 'man-form-docente', 'Validar respostas de Pesquisa & Extensão (bolsistas e núcleos)', 'mapa-form', 'Coordenação de Curso', 'Andrea Araujo do Vale', '2026-12-10', 'alta', 'NAO', 'Conferir distinção Grupo/Núcleo vs Projeto Isolado.'],
      ['CHK-03', 'man-ensalamento', 'Conferir ensalamento da Sala 303 e modulação do Espaço Avançado', 'planejamento', 'Secretaria SSN', 'Secretaria SSN', '2026-12-08', 'critica', 'SIM', 'Confirmar Sala 303 (55 lug.) e Espaço Avançado 20/60/80.'],
      ['CHK-04', 'man-ensalamento', 'Avaliar abertura de 2ª turma para SSN00298 (>65 alunos)', 'planejamento', 'Coordenação de Curso', 'Robson Roberto Da Silva', '2026-12-09', 'critica', 'NAO', 'Projeção acima de 65 alunos/turma exige deliberação.'],
      ['CHK-05', 'man-ensalamento', 'Alocar códigos de turma da Fila de Optativas (inicial docente)', 'planejamento', 'Coordenação de Curso', 'Andrea Araujo do Vale', '2026-12-12', 'media', 'NAO', 'Confirmar códigos nominais sem uso genérico de OP.'],
      ['CHK-06', 'man-sei-scdp', 'Regularizar PCDP 000263/26 e SEI 23069.165378/2024-44', 'sei-scdp', 'Chefia Departamental', 'Fabio do Nascimento Simas', '2026-12-04', 'critica', 'NAO', 'Solicitar assinatura eletrônica e plano atualizado.'],
      ['CHK-07', 'man-sei-scdp', 'Coletar Ciência da Chefia nos processos SEI pendentes', 'sei-scdp', 'Chefia Departamental', 'Fabio do Nascimento Simas', '2026-12-06', 'critica', 'NAO', 'Processos pendentes de ciência departamental.'],
      ['CHK-08', 'man-sei-scdp', 'Conferir prestação de contas SCDP 000825/25 (ISCTE Lisboa)', 'sei-scdp', 'Secretaria SSN', 'Secretaria SSN', '2026-12-07', 'alta', 'NAO', 'Validar relatório técnico assinado e cartões de embarque.'],
      ['CHK-09', 'man-colegiado', 'Consolidar lista de presença da Plenária de Novembro/2026', 'plenarias', 'Colegiado & Plenárias', 'Secretaria SSN', '2026-12-05', 'media', 'SIM', 'Registrar justificativas e atualizar quórum anual.'],
      ['CHK-10', 'man-ementas-funcional', 'Cobrar ementas pendentes ou fora do modelo em 2026.2', 'colegiado', 'Comissão de Ementas & Estágio', 'Comissão de Ementas', '2026-12-11', 'alta', 'NAO', 'Notificar docentes com Envio=Não ou Modelo=Não.'],
      ['CHK-11', 'man-ementas-funcional', 'Emitir alerta de progressão funcional vencida (efetivos)', 'colegiado', 'Chefia Departamental', 'Fabio do Nascimento Simas', '2026-12-14', 'alta', 'NAO', 'Acompanhar docentes com interstício vencido.']
    ];
    chkSeeds.forEach(function (c) {
      rows12.push([c[0], 'CHECKLIST', c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[8] === 'SIM' ? '1' : '0', JSON.stringify({ descricao: c[9] }), now, now]);
    });
    var autoSeeds = [
      ['AUTO-FORM-GRADE', 'Formulário Docente → Grade Horária', 'Planejamento & Grade', 'Novo envio no Formulário Docente', 'Formulário Externo', 'SIM', '14', 'Filtra TCC oculto, aplica regra .2 e cria pré-alocação na Grade + log'],
      ['AUTO-SEI-CHECKLIST', 'Tramitação SEI → Checklist & SCDP', 'Manual/Checklist Gestor', 'Registro de Visto SSN / Ciência / Encaminhamento', 'Processos SEI', 'SIM', '22', 'Atualiza situação do SEI, cruza pendência SCDP e registra histórico'],
      ['AUTO-PROJECAO-ALERTA', 'Projeção (>65 alunos) → Alerta 2ª Turma', 'Ensalamento & Painel Gestor', 'Alteração de estimativa de vagas', 'Projeção Coordenação', 'SIM', '6', 'Calcula razão aluno/turma e gera alerta não-bloqueante'],
      ['AUTO-WORKSPACE-SHEETS', 'Sincronização Google Sheets & 12 Bancos', 'Google Workspace', 'Sincronização confirmada no Workspace', 'Departamento SSN Integrado', 'SIM', '9', 'Unifica cadastros sem sobrescrever edições manuais de grade']
    ];
    autoSeeds.forEach(function (au) {
      rows12.push([au[0], 'AUTOMACAO', 'AUTO', au[1], au[2], au[3], 'Sistema SSN', au[4], 'alta', au[5], au[6], JSON.stringify({ acaoAutomatica: au[7] }), now, now]);
    });
    var asSeeds = [
      ['AS-01', 'Planejamento Acadêmico, Grade & Salas ESS (v2.9)', 'planejamento', 'Sob demanda', 'https://script.google.com/a/macros/id.uff.br/s/AKfycbzWrJpNp0e2QtSLN6UI-Ckg_nTNcmpTrErDLVozKv2gBK662AMRxs7nBGnbfsE2cE1N/exec', 'filaId', 'v2.9'],
      ['AS-02', 'Acompanhamento de Processos SEI (Domínio UFF)', 'sei-scdp', 'Contínuo', 'https://script.google.com/macros/s/AKfycbwTTWizk4SbZvzvsW3gsxb_-AkU1GGgmaVIgGrvcJ_peDOf7L0nsEF3mLVQ0UBXzA4/exec', 'seiId', 'v2'],
      ['AS-03', 'SCDP & Afastamentos Docentes (Domínio UFF)', 'sei-scdp', 'Sob demanda', 'https://script.google.com/macros/s/AKfycbxhf9zwpyozMSjp7g2S6rK3s1N3rzAhBaZYnPCHVvpBuWANMMcKdn7TlUfpuG8D9to/exec', 'scdpId', 'v2'],
      ['AS-04', 'DTSs, Portarias & Comissões Departamentais', 'dts', 'Contínuo', 'https://script.google.com/a/macros/id.uff.br/s/AKfycbyDJFk9hfyC7jpjhzvYgZH53a7DhB46oU7gFu3yo3PyRsvdEeG1yerLJ88U9u0Ey0Tc/exec', 'dtsId', 'v2'],
      ['AS-05', 'Controle de Ementas & Modelo Padrão', 'colegiado', 'Semestral', 'https://script.google.com/macros/s/AKfycbz1D8Mnath8Wm7Vcz__thArFCmn3X3BtuwxmKOo9Rf0hQ42Hb-XuDtGN_mEvZOebk0/exec', 'ementasId', 'v2'],
      ['AS-06', 'Presença em Plenárias & Chamada Rápida', 'plenarias', 'Mensal', 'https://script.google.com/a/macros/id.uff.br/s/AKfycby-VIr76aDGJhnvKyGLqvQrTcA-nwLrJHCREwcHybuI-uto2XEI0NOrm7YN14ddgyA/exec', 'plenariasId', 'v2'],
      ['AS-07', 'Acompanhamento Funcional & Progressões (Domínio UFF)', 'colegiado', 'Contínuo', 'https://script.google.com/macros/s/AKfycbz480BkE8YNXIRKhUxm0VmKl7Rf5mtpxrZxgKCeR4U8_pNd-DyQRxSSbG9-CesxMHA/exec', 'funcionalId', 'v2'],
      ['AS-08', 'Mapa de Produção Docente · Formulário Público', 'mapa-form', 'Semestral', 'https://script.google.com/macros/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec', 'mapaId', 'v2'],
      ['AS-09', 'Gerador de Documentos Oficiais SSN/ESS', 'gedoc', 'Contínuo', 'https://script.google.com/a/macros/id.uff.br/s/AKfycbyCOk-xYLGXGnl0q-3amyGBhLhv7gDxKv9hm08sUnLVOTmHeCr8cqqy5tlMJtP9gmk/exec', 'gedocFolderId', 'v2'],
      ['AS-10', 'Concursos & Seleções Docentes (8 Fases · v3.2)', 'concursos', 'Por certame', 'https://script.google.com/a/macros/id.uff.br/s/AKfycbyazuoYa6eDacIIAhxhrxvH0c9HbrXyZJJ3btB6oIQqXGE9q42JdOMLj8KSuOZG6G0/exec', '', 'v3.2'],
      ['AS-11', 'Patrimônio & Compras SSN/ESS (Domínio UFF)', 'patrimonio', 'Contínuo', 'https://script.google.com/a/macros/id.uff.br/s/AKfycbwHdaQ5iXTI6ty717XfILHQAd46l96bqrIR5-v9tu5KxBRko-cU26pp-OhT9h-aOEQ_/exec', 'patrimonioId', 'v2'],
      ['AS-12', 'Preparação para Reuniões Plenárias (Drive & Pauta)', 'plenarias', 'Mensal', 'https://script.google.com/a/macros/id.uff.br/s/AKfycbwWWph7k-YFvtm_f2XK7_IOwXm7QsFHsiREQtABOBSprTsUbYe4neLsgekLmlZvSHA/exec', 'plenariasFolderId', 'v2'],
      ['AS-13', 'Painel de Gestão & Relatórios do Mapa (?page=dashboard)', 'mapa-form', 'Contínuo', 'https://script.google.com/a/macros/id.uff.br/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec?page=dashboard', 'mapaId', 'v2']
    ];
    asSeeds.forEach(function (a) {
      rows12.push([a[0], 'APPS_SCRIPT', a[0], a[1], a[2], a[3], a[4], a[5], a[6], 'on', '0', '{}', now, now]);
    });
    var uffSeeds = [
      ['uff-01', 'Sistemas UFF', 'Área de Trabalho Interno SSN', 'Contínuo', 'https://drive.google.com/drive/home', 'Pastas e documentos produzidos pelo Departamento no Google Drive.'],
      ['uff-02', 'Sistemas UFF', 'Caixa de Mensagens do Departamento', 'Contínuo', 'https://mail.google.com/a/id.uff.br/', 'E-mail institucional do Departamento (ssn.ess@id.uff.br).'],
      ['uff-03', 'Sistemas UFF', 'Boletim de Serviços UFF', 'Contínuo', 'https://boletimdeservico.uff.br/', 'Publicação oficial de atos, DTSs e serviços da UFF.'],
      ['uff-04', 'Sistemas UFF', 'CITSmart', 'Contínuo', 'https://citsmart.uff.br/citsmart/webmvc/login', 'Chamados de suporte de TI e infraestrutura UFF.'],
      ['uff-05', 'Sistemas UFF', 'STI-Id.UFF', 'Contínuo', 'https://app.uff.br/iduff', 'Portal de identidade institucional da UFF.'],
      ['uff-06', 'Processos & Viagens', 'SEI-UFF (Sistema Eletrônico de Informações)', 'Contínuo', 'https://sei.uff.br/', 'Tramitação oficial de processos administrativos e memorandos.'],
      ['uff-07', 'Processos & Viagens', 'SCDP (Diárias e Passagens)', 'Sob demanda', 'https://www2.scdp.gov.br/', 'Solicitação e prestação de contas de viagens acadêmicas.'],
      ['uff-08', 'Acadêmico & Ensino', 'Portal Acadêmico UFF / Quadro de Horários', 'Semestral', 'https://app.uff.br/graduacao', 'Publicação e consulta de turmas e horários de graduação.'],
      ['uff-09', 'Acadêmico & Ensino', 'Escola de Serviço Social (ESS/UFF)', 'Contínuo', 'https://ess.uff.br/', 'Portal institucional da Escola de Serviço Social — Niterói.'],
      ['uff-10', 'Gestão de Pessoas', 'Portal do Servidor / PROGEPE UFF', 'Contínuo', 'https://www.uff.br/progepe', 'Normativas de carreira docente, licenças, progressões e certames.']
    ];
    uffSeeds.forEach(function (u) {
      rows12.push([u[0], 'SISTEMA_UFF', u[1], u[2], 'sistemas-uff', u[3], u[4], '', 'on', 'on', '0', JSON.stringify({ desc: u[5] }), now, now]);
    });
    var manuaisSeed = [
      ['man-form-docente', 'MV-01', 'Mapa de Produção & Formulário Docente', 'mapa-form', 'Coleta semestral Zero-PII, regra .2, relatórios analíticos e auditoria.'],
      ['man-ensalamento', 'MV-02', 'Planejamento, Grade Unificada & Ensalamento', 'planejamento', 'Grade Tarde/Noite em 18 salas ESS (incl. 303), fila de optativas e projeções.'],
      ['man-sei-scdp', 'MV-03', 'Processos SEI & SCDP (Afastamentos)', 'sei-scdp', 'Tramitação SEI, vistas/ciências, comparador de caixa e controle PCDP.'],
      ['man-dts', 'MV-04', 'DTSs & Comissões Departamentais', 'dts', 'Controle EM CONSTRUÇÃO / ENVIADA / PUBLICADA e rascunho GEDOC.'],
      ['man-colegiado', 'MV-05', 'Plenárias SSN & Preparação de Pauta', 'plenarias', 'Matriz anual de presença, quórum, desligamentos e convocação.'],
      ['man-concursos', 'MV-06', 'Concursos & Seleções Docentes (8 Fases · 55 itens)', 'concursos', 'Fluxo completo cronológico, Barema 4/3/2/1, calculadora e Matriz 27 docs.'],
      ['man-gedoc', 'MV-07', 'Gerador de Documentos · 18 Espécies IN 26/2022', 'gedoc', 'Emissão padronizada UFF com auditoria em tempo real e exportação Google Docs.'],
      ['man-patrimonio', 'MV-08', 'Patrimônio & Compras (Salas 516 e Chefia SSN)', 'patrimonio', 'Tombamentos restritos às salas 516/Chefia SSN e remessa à Plenária.'],
      ['man-ementas-funcional', 'MV-09', 'Controle de Ementas & Carreira Funcional', 'colegiado', 'Sincronização grade -> ementas e interstícios MM/AAAA de progressões.'],
      ['man-sistemas-workspace', 'MV-10', 'Sistemas UFF, Google Workspace & 12 Bancos', 'workspace', 'Portais A-Z, sincronização planilhas vinculadas, backup Drive e auditoria.']
    ];
    manuaisSeed.forEach(function (mv) {
      rows12.push([mv[0], 'MANUAL_VIVO', mv[1], mv[2], mv[3], 'Gestão & Docentes', 'SSN/ESS', '', '2026.2', 'ATIVO', '0', JSON.stringify({ resumo: mv[4], passos: [mv[4]] }), now, now]);
    });
    writeSeedIfEmpty_(ss, 'DB12', rows12);
  }
}

function auditar12BancosDeDados() {
  var ss = getMasterSpreadsheet_();
  if (!ss) return { ok: false, error: 'Planilha Mestre indisponível.' };
  var missing = [];
  var duplicates = [];
  var piiAlerts = [];
  var counts = {};

  for (var i = 0; i < SSN_12_DATABASES_SCHEMA.length; i++) {
    var spec = SSN_12_DATABASES_SCHEMA[i];
    var sh = ss.getSheetByName(spec.tabName);
    if (!sh) {
      missing.push(spec.tabName);
      continue;
    }
    var lastRow = sh.getLastRow();
    counts[spec.tabName] = Math.max(0, lastRow - 1);
    if (lastRow <= 1) continue;

    var values = sh.getDataRange().getDisplayValues();
    var seen = {};
    for (var r = 1; r < values.length; r++) {
      var pk = String(values[r][0] || '').trim();
      if (pk) {
        if (seen[pk]) duplicates.push(spec.tabName + '::' + pk);
        seen[pk] = true;
      }
      var joined = values[r].join(' ').toLowerCase();
      if (/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/.test(joined)) {
        piiAlerts.push(spec.tabName + ' linha ' + (r + 1) + ' contém possível CPF');
      }
    }
  }

  var sala303Ok = false;
  var patrimonioViolations = [];
  var sh02 = ss.getSheetByName('DB02_Cadastros_Mestres');
  if (sh02 && sh02.getLastRow() > 1) {
    sh02.getDataRange().getDisplayValues().slice(1).forEach(function (row) {
      if (row[1] === 'SALA' && (row[0] === 'SALA-303' || String(row[2]) === '303')) {
        sala303Ok = true;
      }
    });
  }
  var sh11 = ss.getSheetByName('DB11_Gedoc_Patrimonio');
  if (sh11 && sh11.getLastRow() > 1) {
    sh11.getDataRange().getDisplayValues().slice(1).forEach(function (row) {
      if (row[1] === 'PATRIMONIO_BEM') {
        var loc = String(row[5] || '').trim();
        if (loc !== 'Sala 516' && loc !== 'Sala da Chefia SSN') {
          patrimonioViolations.push(row[0] + ' (' + loc + ')');
        }
      }
    });
  }

  return {
    ok: missing.length === 0 && duplicates.length === 0 && piiAlerts.length === 0 && patrimonioViolations.length === 0,
    databasesChecked: SSN_12_DATABASES_SCHEMA.length,
    missing: missing,
    duplicates: duplicates,
    piiAlerts: piiAlerts,
    patrimonioViolations: patrimonioViolations,
    sala303Ok: sala303Ok,
    counts: counts,
    auditedAt: new Date().toISOString()
  };
}
