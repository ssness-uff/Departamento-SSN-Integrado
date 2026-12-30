import test from 'node:test';
import assert from 'node:assert/strict';
import type { DiaSemana, UnifiedOperationsState } from './types';
import {
  compararNomeDisciplina,
  isDisciplinaOcultaGraduacao,
  isDisciplinaOcultaTcc,
  isSemestreSegundo,
  normalizarCodigoDisciplina,
  normalizarNomeDisciplina,
  sortAfastamentosDesc,
  stripPiiFields,
  toCodCompleto,
} from './normalization';
import {
  advanceSeiWorkflow,
  analisarGradeNormalizacao,
  applyFormularioSubmission,
  automapearEmentasNormalizadas,
  avaliarCapacidadeAlocacao,
  buildLivingManualSections,
  computeChecklistDashboardStats,
  computeMapaMetricas,
  computeProjecaoStatus,
  computeSugestoesAlocacaoGrade,
  filterOptativasInteressados,
  filtrarLicencasPossibilidades,
  gerarCodigoTurmaOptativa,
  getCargaHorariaEsperada,
  getDisciplinasGraduacaoFormulario,
  getDisciplinasVisiveisCatalogo,
  getDocentesElegiveisFormulario,
  isValidCodigoTurma,
  normalizeDocenteCodigosTurma,
  validateDualFormEmails,
} from './integration';
import {
  createAccessKeyRecord,
  evaluateRoleCapabilities,
  verifyAccessKey,
} from './accessControl';
import { buildCommandSearchIndex } from './commandSearch';
import {
  getMapaSheetTabNamesToFetch,
  parseMapaSpreadsheetTabs,
} from './mapaSheetsParser';
import {
  buildGoogleResourceUrl,
  extractGoogleResourceId,
  parseAfastamentosSheetTabs,
  parseDtsSheetTabs,
  parseFilaOptativasMatrix,
  parsePatrimonioSheetRows,
  parsePlanejamentoBaseTabs,
  parsePlenariasSheetTabs,
  parseSeiSheetMatrix,
  serializeAfastamentosToMatrix,
  serializeDtsToMatrix,
  serializeFilaOptativasMatrix,
  serializePatrimonioToMatrix,
  serializePlanejamentoBaseTabs,
  serializeSeiToMatrix,
} from './workspaceSheetsParsers';
import { INITIAL_STATE } from './seedData';
import {
  buildManualGoogleDocText,
  buildPlenariaAtaGoogleDocText,
  distributeMasterToLinkedSheets,
  extractGoogleDocPlainText,
  integrateAllProjectSheetsWithMaster,
  mergeLinkedSpreadsheetsIntoState,
  pullMasterDatabaseFromSheet,
  pushMasterDatabaseToSheet,
} from '../services/googleWorkspaceSync';
import {
  PATRIMONIO_UNIDADES_OFICIAIS,
  createConcursoFasesTemplate,
  desativarDocentePlenaria,
  isDocenteInativoPlenaria,
  parseCandidatosEmLista,
  replicarPlenariaProximoAno,
  sortDtsRegistros,
} from './legacyModules';
import {
  parseCadastroDocentesRows,
} from './workspaceSheetsParsers';
import {
  aplicarUnificacaoNomesDocentes,
  detectarDuplicidadesDocentes,
  ensureUniqueDocentes,
  resolverNomeDocenteCompleto,
} from './unification';
import {
  buildMasterSpreadsheetFormattingRequests,
  localizeFormulaForSpreadsheetLocale,
  MASTER_SCHEMA_DICTIONARY,
  MASTER_SHEET_TABS,
  parseMasterDatabaseTabs,
  sanitizeCellForSheetsUserEntered,
  serializeMasterDatabaseTabs,
  SYSTEM_DECISIONS_CATALOG,
} from './masterSpreadsheet';
import { buildMasterAppsScriptCode } from './appsScriptTemplates';

test('oculta SSN00303, SSN00304 e SSN00305 no catálogo e busca, preservando Sala 303', () => {
  assert.equal(isDisciplinaOcultaTcc('SSN00303'), true);
  assert.equal(isDisciplinaOcultaTcc('SSN00304'), true);
  assert.equal(isDisciplinaOcultaTcc('SSN00305'), true);
  assert.equal(isDisciplinaOcultaTcc('303'), true);

  const visiveis = getDisciplinasVisiveisCatalogo(INITIAL_STATE.disciplinasCatalogo);
  assert.equal(visiveis.some((d) => ['SSN00303', 'SSN00304', 'SSN00305'].includes(d.codigo)), false);

  const sala303 = INITIAL_STATE.salas.find((s) => s.codigo === '303');
  assert.ok(sala303, 'Sala física 303 deve permanecer cadastrada');
  assert.equal(sala303?.capacidade, 55);

  const cmdIndex = buildCommandSearchIndex(INITIAL_STATE);
  assert.equal(cmdIndex.some((c) => c.titulo.includes('SSN00303') || c.titulo.includes('SSN00304') || c.titulo.includes('SSN00305')), false);
});

test('exclui substitutos (ex.: Ethiene) do dropdown fixo de efetivos sem desativá-los', () => {
  const elegiveis = getDocentesElegiveisFormulario(INITIAL_STATE.docentes);
  const ethiene = INITIAL_STATE.docentes.find((d) => d.nome.toLowerCase().includes('ethiene'));
  assert.ok(ethiene && ethiene.ativo === true && ethiene.vinculo === 'substituto');
  assert.equal(elegiveis.some((d) => d.id === ethiene?.id), false);
});

test('semestre .2 oculta programação de licenças no formulário e adapta Manual Vivo', () => {
  assert.equal(isSemestreSegundo('2026.2'), true);
  assert.equal(isSemestreSegundo('2026.1'), false);

  const next = applyFormularioSubmission(INITIAL_STATE, {
    semestre: '2026.2',
    docenteId: 'DOC-001',
    docenteNome: 'Adriana Ramos',
    isSubstituto: false,
    disciplinasSelecionadas: [
      { codigo: 'SSN00303', nome: 'TCC Oculta', turno: 'Tarde', diaPreferido: 'Seg', horarioPreferido: '14:00–18:00' },
      { codigo: 'SSN00291', nome: 'Fundamentos I-A', turno: 'Noite', diaPreferido: 'Qua', horarioPreferido: '18:00–22:00' },
    ],
    interesseOptativa: false,
    programacaoLicenca: 'Julho/2027',
    observacoes: 'Teste automatizado',
    origem: 'formulario-publico',
  });

  const saved = next.respostasFormulario[0];
  assert.equal(saved.programacaoLicenca, undefined);
  assert.equal(saved.disciplinasSelecionadas.length, 1);
  assert.equal(toCodCompleto(saved.disciplinasSelecionadas[0].codigo), 'SSN00291');

  const manuais = buildLivingManualSections('2026.2', INITIAL_STATE);
  assert.ok(manuais[0].regrasSemestre2?.includes('.2'));
});

test('códigos de optativas usam inicial docente, dígitos 0-9, transbordo de letra e substitutos S->X', () => {
  const docEfetivo = { id: 'DOC-01', nome: 'Adriana Ramos', vinculo: 'efetivo' as const, depto: 'SSN', ativo: true };
  // Dígito começa em 0
  assert.equal(gerarCodigoTurmaOptativa(docEfetivo, ['A1', 'A2']), 'A0');
  assert.equal(gerarCodigoTurmaOptativa(docEfetivo, ['A0', 'A1', 'A2']), 'A3');
  assert.notEqual(gerarCodigoTurmaOptativa(docEfetivo, []), 'OP');

  // Ao esgotar A0..A9 (10 códigos), avança para B0
  const allA = Array.from({ length: 10 }, (_, i) => `A${i}`);
  assert.equal(gerarCodigoTurmaOptativa(docEfetivo, allA), 'B0');

  // Substitutos começam em S0..S9 e ao esgotar avançam para X0..X9
  const docSub = { id: 'SUB-05', nome: 'Ethiene Santos', vinculo: 'substituto' as const, depto: 'SSN', ativo: true };
  assert.equal(gerarCodigoTurmaOptativa(docSub, []), 'S0');
  assert.equal(gerarCodigoTurmaOptativa(docSub, ['S0', 'S1']), 'S2');
  const allS = Array.from({ length: 10 }, (_, i) => `S${i}`);
  assert.equal(gerarCodigoTurmaOptativa(docSub, allS), 'X0');

  // Máximo de 2 códigos por docente e dígito estritamente 0-9
  assert.equal(isValidCodigoTurma('A0'), true);
  assert.equal(isValidCodigoTurma('A9'), true);
  assert.equal(isValidCodigoTurma('A10'), false);
  assert.equal(normalizeDocenteCodigosTurma(['a0', 'a9']).error, undefined);
  assert.deepEqual(normalizeDocenteCodigosTurma(['a0', 'a9']).codes, ['A0', 'A9']);
  assert.ok(normalizeDocenteCodigosTurma(['A0', 'A1', 'A2']).error?.includes('máximo 2'));
  assert.ok(normalizeDocenteCodigosTurma(['A10']).error?.includes('0 a 9'));
  assert.equal(
    gerarCodigoTurmaOptativa({ ...docEfetivo, codigosTurma: ['M4', 'M5'] }, ['M4']),
    'M5'
  );
});

test('regras de CH docente, tolerância +8 de sala, modulação Espaço Avançado e projeção 60/65', () => {
  const chefia = INITIAL_STATE.docentes.find((d) => d.cargoGestao === 'chefia')!;
  const coord = INITIAL_STATE.docentes.find((d) => d.cargoGestao === 'coordenacao')!;
  const padrao = INITIAL_STATE.docentes.find((d) => d.cargoGestao === 'nenhum')!;

  assert.equal(getCargaHorariaEsperada(chefia), 4);
  assert.equal(getCargaHorariaEsperada(coord), 8);
  assert.equal(getCargaHorariaEsperada(padrao), 12);

  const aval = avaliarCapacidadeAlocacao(
    { ...INITIAL_STATE.alocacoesGrade[0], salaId: 'SALA-303', alunosPrevistos: 61 },
    INITIAL_STATE.salas
  );
  assert.equal(aval.statusCapacidade, 'tolerancia');
  assert.equal(aval.naoBloqueante, true);

  const espacoAv = INITIAL_STATE.salas.find((s) => s.codigo === 'AV')!;
  assert.equal(espacoAv.modulacaoEspacoAvancado, 60);

  assert.equal(
    computeProjecaoStatus({ id: '1', semestre: '2026.2', disciplinaCodigo: 'SSN00298', disciplinaNome: 'Intro', turno: 'Noite', alunosEstimados: 70, turmasPlanejadas: 1 }).status,
    'segunda-turma'
  );
  assert.equal(
    computeProjecaoStatus({ id: '2', semestre: '2026.2', disciplinaCodigo: 'SSN00306', disciplinaNome: 'Pensamento', turno: 'Tarde', alunosEstimados: 60, turmasPlanejadas: 1 }).status,
    'atencao'
  );
});

test('ordenação decrescente de afastamentos e remoção de PII', () => {
  const sorted = sortAfastamentosDesc(INITIAL_STATE.afastamentos);
  assert.ok(sorted[0].ano >= sorted[sorted.length - 1].ano);

  const clean = stripPiiFields({ nome: 'Maria', cpf: '12345678900', siape: '999999', cargo: 'Docente' });
  assert.equal('cpf' in clean, false);
  assert.equal('siape' in clean, false);
  assert.equal(clean.nome, 'Maria');
});

test('automação de fluxo SEI e consolidação do dashboard de Manual/Checklist', () => {
  const next = advanceSeiWorkflow(INITIAL_STATE, 1, 'cienciaChefia', 'Chefia SSN');
  const proc = next.sei.find((p) => p.id === 1)!;
  assert.equal(proc.cienciaChefia, true);
  assert.equal(proc.situacao, 'Concluir após ciência do Interessado');

  const manuais = buildLivingManualSections('2026.2', INITIAL_STATE);
  const stats = computeChecklistDashboardStats(INITIAL_STATE.checklists, manuais);
  assert.equal(stats.total, INITIAL_STATE.checklists.length);
  assert.ok(stats.percentualGeral >= 0 && stats.percentualGeral <= 100);
  assert.equal(stats.porManual.length, manuais.length);
});

test('extração de texto do Google Docs e formatação de Manual Vivo e Ata de Plenária', () => {
  const parsed = extractGoogleDocPlainText({
    documentId: 'doc-123',
    title: 'Ata SSN',
    body: {
      content: [
        {
          endIndex: 18,
          paragraph: {
            paragraphStyle: { namedStyleType: 'HEADING_1' },
            elements: [{ textRun: { content: 'Pauta Ordinária\n' } }],
          },
        },
        {
          endIndex: 42,
          paragraph: {
            elements: [{ textRun: { content: 'Deliberação aprovada.\n' } }],
          },
        },
        {
          endIndex: 60,
          table: {
            tableRows: [
              {
                tableCells: [
                  { content: [{ paragraph: { elements: [{ textRun: { content: 'Sala 303' } }] } }] },
                  { content: [{ paragraph: { elements: [{ textRun: { content: '55 lugares' } }] } }] },
                ],
              },
            ],
          },
        },
      ],
    },
  });

  assert.equal(parsed.headings[0], 'Pauta Ordinária');
  assert.ok(parsed.contentText.includes('Deliberação aprovada.'));
  assert.ok(parsed.contentText.includes('Sala 303 | 55 lugares'));
  assert.equal(parsed.endIndex, 60);

  const manuais = buildLivingManualSections('2026.2', INITIAL_STATE);
  const manualDoc = buildManualGoogleDocText(
    '2026.2',
    manuais[0],
    INITIAL_STATE.checklists.filter((c) => c.manualId === manuais[0].id)
  );
  assert.ok(manualDoc.includes(manuais[0].codigo));
  assert.ok(manualDoc.includes('PROCEDIMENTOS OPERACIONAIS PADRONIZADOS'));

  const plenaria = INITIAL_STATE.plenarias['2026'];
  const ataDoc = buildPlenariaAtaGoogleDocText('2026.2', plenaria.ano, plenaria.datas, plenaria.docentes);
  assert.ok(ataDoc.includes('MINUTA DE ATA'));
  assert.ok(ataDoc.includes('QUÓRUM E REGISTRO DE PRESENÇA'));
});

import {
  aggregateSemestreLacunas,
  computeGradeConflicts,
  computeMapaRelatorioAlocacao,
  computeMapaRelatorioAta,
  computeMapaRelatorioCobertura,
  computeMapaRelatorioComparacao,
  computeMapaRelatorioDossie,
  computeMapaRelatorioOrientacao,
  detectMapaAlertas,
  moveFilaOptativa,
  replicateSemestreGrade,
} from './integration';
import {
  parseCadastrosPasteText,
  runPrototypeIntegrityChecks,
  unifyCadastrosFromWorkspace,
} from './unification';

test('detecta choques de sala, docente (incluindo co-docência) e período obrigatório na Grade', () => {
  const baseA = INITIAL_STATE.alocacoesGrade[0];
  const mockAlocs = [
    {
      ...baseA,
      id: 'T1',
      semestre: '2026.2',
      dia: 'Seg' as const,
      horario: '14-18',
      salaId: 'SALA-201',
      docenteNome: 'Tatiana Rangel Reis / Fábio do Nascimento Simas',
      disciplinaCodigo: 'SSN00291',
      periodoCodigo: '3V',
    },
    {
      ...baseA,
      id: 'T2',
      semestre: '2026.2',
      dia: 'Seg' as const,
      horario: '16-18',
      salaId: 'SALA-201',
      docenteNome: 'Fábio Simas',
      disciplinaCodigo: 'SSN00292',
      periodoCodigo: '3V',
    },
  ];
  const res = computeGradeConflicts(mockAlocs);
  assert.equal(res.conflitosSala.length, 1);
  assert.equal(res.conflitosDocente.length, 1);
  assert.equal(res.conflitosPeriodo.length, 1);
  assert.deepEqual(res.conflictingIds.sort(), ['T1', 'T2']);
});

test('unificação Drive/Sheets deduplica cadastros mestres via alias e preserva 100% das alocações', () => {
  const parsedDocs = parseCadastrosPasteText(
    'docentes',
    'ADRIANA RAMOS\tefetivo\tPadrão (12h)\nLENAUA DE VASCONCELOS COSTA LOBATO\tefetivo\tPadrão (12h)\nNovo Docente Integrado\tefetivo\tPadrão (12h)'
  );
  const res = unifyCadastrosFromWorkspace(INITIAL_STATE, parsedDocs);
  assert.equal(res.summary.docentesDeduplicados, 2);
  assert.equal(res.summary.docentesAdicionados, 1);
  assert.equal(res.summary.alocacoesPreservadas, INITIAL_STATE.alocacoesGrade.length);
  assert.deepEqual(res.nextState.alocacoesGrade, INITIAL_STATE.alocacoesGrade);
});

test('replicação de semestre, agregação de lacunas e ordenação da fila de optativas', () => {
  const rep = replicateSemestreGrade(INITIAL_STATE, '2026.2', '2027.1');
  assert.ok(rep.addedCount > 0);
  const lac = aggregateSemestreLacunas(INITIAL_STATE, '2026.2', '2027.1');
  assert.ok(lac.addedCount > 0);

  const firstId = INITIAL_STATE.filaOptativas[0].id;
  const secondId = INITIAL_STATE.filaOptativas[1].id;
  const moved = moveFilaOptativa(INITIAL_STATE.filaOptativas, firstId, 1);
  assert.equal(moved[0].id, secondId);
  assert.equal(moved[1].id, firstId);
  assert.equal(moved[0].ordem, 1);
  assert.equal(moved[1].ordem, 2);
});

test('calcula os 6 relatórios analíticos do Mapa, detecta alertas e aprova auditoria do protótipo', () => {
  const r1 = computeMapaRelatorioAlocacao(INITIAL_STATE, '2026.2');
  const r2 = computeMapaRelatorioCobertura(INITIAL_STATE, '2026.2');
  const r3 = computeMapaRelatorioOrientacao(INITIAL_STATE, '2026.2');
  const r4 = computeMapaRelatorioDossie(INITIAL_STATE, '2026.2');
  const r5 = computeMapaRelatorioComparacao(INITIAL_STATE, '2026.2', '2027.1');
  const r6 = computeMapaRelatorioAta(INITIAL_STATE, '2026.2');

  assert.ok(r1.totalEscolhas > 0);
  assert.ok(r2.totalObr > 0);
  assert.ok(r3.rows.length > 0);
  assert.ok(r4.pesquisas.length > 0 && r4.extensoes.length > 0);
  assert.equal(r5.temComp, true);
  assert.ok(r6.metricas.efetivosAtivos > 0);

  const alertas = detectMapaAlertas(INITIAL_STATE, '2026.2');
  assert.ok(Array.isArray(alertas));

  const checks = runPrototypeIntegrityChecks(INITIAL_STATE);
  assert.equal(checks.length, 6);
  assert.equal(
    checks.every((c) => c.passou),
    true,
    `Falha em check: ${JSON.stringify(checks.filter((c) => !c.passou))}`
  );
});

import {
  APPS_SCRIPT_REGISTRY,
  aplicarChamadaRapidaPlenaria,
  avaliarConformidadeGedoc,
  buildPlenariaDriveFolderPreview,
  calcularDiasRestantesScdp,
  calcularMediaCandidato,
  classificarUrgenciaSei,
  compararCaixaSei,
  computeFuncionalStats,
  createDefaultConcursoCertame,
  detectarAvisosComissao,
  formatDtsEpigrafe,
  formatarMascaraSei,
  gerarRascunhoSemanalSei,
  interpolateCertameText,
  isValidMesAno,
  normalizarMesAno,
  ordenarScdpPorPcdpDesc,
  parseBlocoSeiImport,
  replicarEmentasSemestre,
  sortPresidenteNoTopo,
  stripSiapeFromText,
  sugerirNumeroPlenaria,
  toggleEmentaComRegra,
  validarBaremaCandidato,
} from './legacyModules';

test('SEI legacy: máscara, parser em lote, comparador de caixa, urgência e rascunho semanal', () => {
  assert.equal(formatarMascaraSei('23069162706202612'), '23069.162706/2026-12');

  const lote = parseBlocoSeiImport(
    '23069.999999/2026-01; Progressão Funcional; Maria Docente; PROGEPE\n' +
      `${INITIAL_STATE.sei[0].numero}; Repetido; Fulano; SSN`,
    INITIAL_STATE.sei
  );
  assert.equal(lote.length, 2);
  assert.equal(lote[0].jaExiste, false);
  assert.equal(lote[1].jaExiste, true);

  const caixaDiff = compararCaixaSei(
    `${INITIAL_STATE.sei[0].numero}\n23069.888888/2026-55`,
    INITIAL_STATE.sei
  );
  assert.deepEqual(caixaDiff.apenasNaCaixa, ['23069.888888/2026-55']);
  assert.ok(caixaDiff.emAmbos.some((p) => p.numero === INITIAL_STATE.sei[0].numero));

  const urg = classificarUrgenciaSei(
    {
      ...INITIAL_STATE.sei[0],
      dataEntrada: '2026-01-01',
      situacao: 'Em andamento',
      encaminhado: false,
    },
    new Date('2026-03-01T12:00:00')
  );
  assert.equal(urg, 'critico');

  const rascunho = gerarRascunhoSemanalSei(INITIAL_STATE.sei);
  assert.ok(rascunho.includes('RESUMO SEMANAL DE TRAMITAÇÃO SEI'));
});

test('SCDP legacy: ordenação decrescente por PCDP e countdown de prazos', () => {
  const ordered = ordenarScdpPorPcdpDesc([
    { ...INITIAL_STATE.scdp[0], id: 'A', pcdp: '012/2025' },
    { ...INITIAL_STATE.scdp[0], id: 'B', pcdp: '089/2026' },
    { ...INITIAL_STATE.scdp[0], id: 'C', pcdp: '005/2026' },
  ]);
  assert.deepEqual(ordered.map((x) => x.id), ['B', 'C', 'A']);

  const crit = calcularDiasRestantesScdp('2026-12-05', new Date('2026-12-03T12:00:00'));
  assert.equal(crit.dias, 2);
  assert.equal(crit.nivel, 'critico');

  const venc = calcularDiasRestantesScdp('2026-12-01', new Date('2026-12-03T12:00:00'));
  assert.equal(venc.nivel, 'critico');
  assert.ok(venc.label.includes('Encerrado'));
});

test('DTS & Comissões: epígrafe, limpeza Zero-PII de SIAPE, Presidente no topo e avisos', () => {
  assert.equal(formatDtsEpigrafe('14/2026', '2026-03-09'), 'DTS SSN Nº 14/2026, de 9 de março de 2026');

  const stripped = stripSiapeFromText('Adriana Ramos (SIAPE: 1234567) - CPF 111.222.333-44');
  assert.equal(stripped.includes('1234567'), false);
  assert.equal(stripped.includes('111.222'), false);

  const reordered = sortPresidenteNoTopo('Maria Silva (Titular)\nJoão Costa (Presidente)\nAna Souza (Suplente)');
  assert.ok(reordered.startsWith('João Costa (Presidente)'));

  const warns = detectarAvisosComissao('João Costa (Presidente)\nMaria Silva (Presidente)\nMaria Silva (Titular)');
  assert.equal(warns.length, 2);
});

test('Plenárias & Preparação: chamada rápida, numeração ordinária/extraordinária e pasta Drive', () => {
  const plen2026 = INITIAL_STATE.plenarias['2026'];
  const firstDoc = plen2026.docentes[0].nome;
  const secondDoc = plen2026.docentes[1].nome;
  const res = aplicarChamadaRapidaPlenaria(
    plen2026.docentes,
    '2026-12-10',
    firstDoc,
    `${secondDoc} - atestado médico`,
    true
  );
  assert.equal(res.aplicadosPresentes, 1);
  assert.equal(res.aplicadosJustificados, 1);
  assert.equal(res.updatedDocentes[0].presencas['2026-12-10'], 'PRESENTE');
  assert.equal(res.updatedDocentes[1].presencas['2026-12-10'], 'LICENÇA MÉDICA');

  const prepList = [
    { ano: '2026', tipo: 'Ordinária' as const, numero: '1' },
    { ano: '2026', tipo: 'Ordinária' as const, numero: '2' },
    { ano: '2026', tipo: 'Extraordinária' as const, numero: '2.1' },
  ];
  assert.equal(sugerirNumeroPlenaria(prepList, '2026', 'Ordinária'), '3');
  assert.equal(sugerirNumeroPlenaria(prepList, '2026', 'Extraordinária'), '2.2');
  assert.equal(
    buildPlenariaDriveFolderPreview('2026', '2.2', 'Extraordinária', '2026-04-15'),
    'PLENÁRIAS/PLENÁRIAS 2026/2.2. Abril - Plenária Extraordinária - 15.04.2026'
  );
});

test('Ementas e Carreira Funcional: regra enviou=Não força modelo=Não, replicação, MM/AAAA e stats', () => {
  const ementaSim = {
    id: 'EM-X',
    semestre: '2026.1',
    turma: 'A1',
    docente: 'Adriana Ramos',
    coddisc: 'SSN00291',
    nomedisc: 'Fundamentos I',
    enviou: 'Sim' as const,
    modelo: 'Sim' as const,
  };
  const virouNao = toggleEmentaComRegra(ementaSim, 'enviou');
  assert.equal(virouNao.enviou, 'Não');
  assert.equal(virouNao.modelo, 'Não');

  const tentaModeloSemEnviar = toggleEmentaComRegra(virouNao, 'modelo');
  assert.equal(tentaModeloSemEnviar.modelo, 'Não');

  const rep = replicarEmentasSemestre([ementaSim], '2026.1', '2026.2');
  assert.equal(rep.adicionadas, 1);
  assert.equal(rep.nextEmentas[1].enviou, 'Não');
  assert.equal(rep.nextEmentas[1].modelo, 'Não');

  assert.equal(normalizarMesAno('3/27'), '03/2027');
  assert.equal(isValidMesAno('03/2027'), true);
  assert.equal(isValidMesAno('13/2027'), false);

  const fStats = computeFuncionalStats(INITIAL_STATE.funcional);
  assert.equal(
    fStats.vencidas + fStats.emAndamento + fStats.teto,
    INITIAL_STATE.funcional.length
  );
});

test('GEDOC, Concursos (8 Fases / Barema) e registro dos 13 Apps Scripts', () => {
  const badGedoc = avaliarConformidadeGedoc({
    especie: 'oficio',
    assunto: 'Documento geral',
    vocativo: 'Prezado Chefe',
    corpo: 'Venho por meio deste solicitar providências no aguardo.',
    signatario: '',
  });
  assert.ok(badGedoc.warns.some((w) => w.includes('Prezado')));
  assert.ok(badGedoc.warns.some((w) => w.includes('venho por meio deste')));
  assert.ok(badGedoc.pct < 100);

  const cert = createDefaultConcursoCertame();
  assert.equal(cert.fases.length, 8);
  assert.ok(interpolateCertameText('Edital {edital} - SEI {sei}', cert).includes('86/2026'));

  const med = calcularMediaCandidato(cert.candidatos[0], cert);
  assert.equal(med.habilitado, true);
  assert.ok((med.media ?? 0) >= 7.0);

  const baremaRuim = validarBaremaCandidato({ candidatoId: 'X', g1: 4.5, g2: 3, g3: 2, g4: 1.2 });
  assert.equal(baremaRuim.erros.length, 3);

  assert.equal(APPS_SCRIPT_REGISTRY.length, 13);
  assert.equal(new Set(APPS_SCRIPT_REGISTRY.map((a) => a.execUrl)).size, 13);
});

import {
  appendPautaFromCrossDraft,
  upsertDtsFromCrossDraft,
} from './integration';
import { INITIAL_SISTEMAS_UFF_LINKS } from './sistemasUffData';

test('applyFormularioSubmission completo em .1 sincroniza Orientação, Pesquisa, Extensão, Licença e Sugestão', () => {
  const res = applyFormularioSubmission(INITIAL_STATE, {
    semestre: '2027.1',
    docenteId: 'DOC-001',
    docenteNome: 'Adriana Ramos',
    emailInstitucional: 'adriana.ramos@id.uff.br',
    isSubstituto: false,
    cargoTipo: 'Não exercendo cargo',
    licencaProxSem: 'Não',
    disciplinasSelecionadas: [
      {
        codigo: 'SSN00291',
        nome: 'Fundamentos I',
        turno: 'Noite',
        diaPreferido: 'Seg',
        horarioPreferido: '18:00–22:00',
      },
    ],
    interesseOptativa: true,
    optativaNucleo: 'Fundamentos do Serviço Social.',
    optativaTema: 'Serviço Social Contemporâneo',
    optativaTurno: 'Noturno',
    orientacaoVagas: '2',
    orientacaoAtuaisGrad: 3,
    orientacaoAtuaisPos: 1,
    orientacaoTemas: 'Gênero; Política Social',
    pesquisa: {
      modalidade: 'Grupo / Núcleo',
      titulo: 'Núcleo de Estudos Críticos',
      bolsistasQtd: '2',
      bolsistasNomes: 'Maria; João',
      naoBolsistasQtd: '1',
      pesquisadores: ['Adriana Ramos'],
      docentesExternos: ['Profa. UFRJ'],
      linhasPesquisa: 'Trabalho e Políticas Sociais',
    },
    extensaoTitulo: 'Observatório SSN',
    extensaoTipo: 'Projeto',
    extensaoCoordenacao: ['Adriana Ramos'],
    extensaoPeriodo: '2027.1',
    extensaoBolsistasQtd: '1',
    extensaoBolsistasNomes: 'PROEX',
    licencaModalidade: 'Capacitação',
    licencaAno: '2028',
    sugestaoTexto: 'Manter sala com som na terça à noite.',
    observacoes: 'Teste completo',
    origem: 'formulario-publico',
  });

  assert.equal(res.mapaOrientacoes?.[0]?.docente, 'Adriana Ramos');
  assert.equal(res.mapaOrientacoes?.[0]?.vagasProximoPeriodo, '2');
  assert.equal(res.mapaPesquisas?.[0]?.nucleoGrupo, 'Núcleo de Estudos Críticos');
  assert.equal(res.mapaExtensoes?.[0]?.tituloAcao, 'Observatório SSN');
  assert.equal(res.mapaLicencas?.[0]?.modalidade, 'Capacitação');
  assert.equal(res.mapaSugestoes?.[0]?.sugestao, 'Manter sala com som na terça à noite.');
});

test('Manuais Vivos (13 seções), Sistemas UFF e deduplicação cross-module DTS & Plenária', () => {
  const manuais = buildLivingManualSections('2027.1', INITIAL_STATE);
  assert.equal(manuais.length, 13);
  assert.ok(manuais.some((m) => m.moduloDestino === 'workspace'));
  assert.ok(manuais.some((m) => m.moduloDestino === 'concursos'));

  assert.equal(INITIAL_SISTEMAS_UFF_LINKS.length >= 10, true);
  assert.ok(INITIAL_SISTEMAS_UFF_LINKS.every((l) => l.link.startsWith('https://')));

  const draftDts = {
    id: 'CD-1',
    sourceModule: 'gedoc' as const,
    targetModule: 'dts' as const,
    operation: 'gedoc-to-dts' as const,
    summary: 'DTS Teste',
    createdAt: '2026-12-04',
    payload: {
      dtsEpigrafe: 'DTS SSN Nº 99/2026, de 4 de dezembro de 2026',
      dtsNumero: '99/2026',
      assunto: 'Comissão de Concurso',
      membros: 'Adriana Ramos (Presidente)',
    },
  };
  const firstInsert = upsertDtsFromCrossDraft(INITIAL_STATE.dtsPublicacoes || [], draftDts);
  assert.equal(firstInsert.created, true);
  const dupInsert = upsertDtsFromCrossDraft(firstInsert.nextList, draftDts);
  assert.equal(dupInsert.created, false);
  assert.equal(dupInsert.nextList.length, firstInsert.nextList.length);

  const p1 = appendPautaFromCrossDraft('1. Aprovação de ata', '2. Aquisição de Datashow Bloco E');
  assert.equal(p1.added, true);
  const p2 = appendPautaFromCrossDraft(p1.nextPauta, '2. Aquisição de Datashow Bloco E');
  assert.equal(p2.added, false);
  assert.equal(p2.nextPauta, p1.nextPauta);
});

import {
  renamePlenariaData,
  syncEmentasFromGrade,
  validarEGirarFilaOptativas,
} from './integration';
import { PATRIMONIO_SALAS_OFICIAIS, sanitizePatrimonioBens } from './legacyModules';

test('Fila de Optativas (validação Grade e giro), auto-sync de Ementas, renomear data de Plenária e Patrimônio 2 salas', () => {
  const firstOptDoc = INITIAL_STATE.filaOptativas[0];
  const secondOptDoc = INITIAL_STATE.filaOptativas[1];
  assert.ok(firstOptDoc && secondOptDoc);

  // Sem alocação optativa na grade, ninguém é movido
  const noGrade = validarEGirarFilaOptativas(
    {
      ...INITIAL_STATE,
      alocacoesGrade: [],
    },
    '2027.1',
    firstOptDoc.id
  );
  assert.equal(noGrade.movidos.length, 0);

  // Com alocação optativa na grade para o primeiro docente (incluindo co-docência), move apenas ele para o fim e renumera 1..N
  const withOptGrade = validarEGirarFilaOptativas(
    {
      ...INITIAL_STATE,
      alocacoesGrade: [
        {
          id: 'AL-OPT-TEST',
          semestre: '2027.1',
          salaId: 'SALA-207',
          dia: 'Ter',
          turno: 'Tarde',
          horario: '14-18',
          chSemanal: 4,
          disciplinaCodigo: 'SSN00330',
          disciplinaNome: 'Optativa Teste',
          turma: 'A1',
          periodoCodigo: 'OP',
          docenteId: firstOptDoc.docenteId,
          docenteNome: `${firstOptDoc.docenteNome} / Adriana Ramos`,
          alunosPrevistos: 30,
          isOptativa: true,
          isEvento: false,
        },
      ],
    },
    '2027.1',
    firstOptDoc.id
  );
  assert.equal(withOptGrade.movidos.length, 1);
  assert.equal(
    withOptGrade.nextState.filaOptativas[withOptGrade.nextState.filaOptativas.length - 1].docenteNome,
    firstOptDoc.docenteNome
  );
  assert.equal(withOptGrade.nextState.filaOptativas[0].ordem, 1);

  // syncEmentasFromGrade: preserva status já entregues ('Sim'), divide co-docência '/', ignora EV e Sem docente
  const existingEmenta = {
    id: 'EM-EXIST',
    semestre: '2027.1',
    turma: 'A1',
    docente: 'Adriana Ramos',
    coddisc: 'SSN00291',
    nomedisc: 'Fundamentos I',
    enviou: 'Sim' as const,
    modelo: 'Sim' as const,
  };
  const synced = syncEmentasFromGrade(
    [existingEmenta],
    [
      {
        id: 'G1',
        semestre: '2027.1',
        salaId: 'SALA-201',
        dia: 'Seg',
        turno: 'Noite',
        horario: '18-22',
        chSemanal: 4,
        disciplinaCodigo: 'SSN00291',
        disciplinaNome: 'Fundamentos I',
        turma: 'A1',
        periodoCodigo: '1N',
        docenteId: 'DOC-001',
        docenteNome: 'Adriana Ramos / Tatiana Reis',
        alunosPrevistos: 40,
        isOptativa: false,
        isEvento: false,
      },
      {
        id: 'G2',
        semestre: '2027.1',
        salaId: 'SALA-201',
        dia: 'Qua',
        turno: 'Tarde',
        horario: '14-18',
        chSemanal: 4,
        disciplinaCodigo: 'PLEN/COLEG',
        disciplinaNome: 'Reunião Plenária',
        turma: 'EV',
        periodoCodigo: 'EV',
        docenteId: 'EV',
        docenteNome: 'Sem docente',
        alunosPrevistos: 0,
        isOptativa: false,
        isEvento: true,
      },
    ],
    '2027.1'
  );
  assert.equal(synced.adicionadas, 1); // Tatiana adicionada, Adriana Ramos preservada
  const adrianaRow = synced.nextEmentas.find((e) => e.docente === 'Adriana Ramos');
  assert.equal(adrianaRow?.enviou, 'Sim');
  assert.equal(adrianaRow?.modelo, 'Sim');
  assert.ok(synced.nextEmentas.some((e) => e.docente.includes('Tatiana') && e.docente.includes('Reis')));
  assert.equal(synced.nextEmentas.some((e) => e.coddisc === 'PLEN/COLEG'), false);

  // renamePlenariaData: migra coluna e presenças, impede duplicata
  const plenBase = INITIAL_STATE.plenarias['2026'];
  const oldCol = plenBase.datas[0];
  const renamed = renamePlenariaData(plenBase, oldCol, '05/03/2026 (ORD.)');
  assert.equal(renamed.ok, true);
  assert.equal(renamed.nextPlenaria.datas[0], '05/03/2026 (ORD.)');
  const dupDate = renamePlenariaData(renamed.nextPlenaria, renamed.nextPlenaria.datas[1], '05/03/2026 (ORD.)');
  assert.equal(dupDate.ok, false);

  // sanitizePatrimonioBens: restringe a Sala 516 e Sala da Chefia SSN
  const sanitized = sanitizePatrimonioBens([
    { id: '1', tombamento: '001', descricao: 'PC', local: 'Sala 516', estadoConservacao: 'Normal', observacao: '' },
    { id: '2', tombamento: '002', descricao: 'Mesa', local: 'Sala 201', estadoConservacao: 'Normal', observacao: '' },
    { id: '3', tombamento: '003', descricao: 'Armário', local: 'Sala da Chefia SSN', estadoConservacao: 'Atenção', observacao: '' },
  ]);
  assert.equal(sanitized.length, 2);
  assert.ok(sanitized.every((b) => PATRIMONIO_SALAS_OFICIAIS.includes(b.local as (typeof PATRIMONIO_SALAS_OFICIAIS)[number])));
});

import {
  CONCURSO_DOCS_MATRIX_ROWS,
  buildPatrimonioReplicationBens,
  buildPatrimonioReplicationCompras,
  filterDtsRegistros,
  formatDataOficioPtBr,
  formatDtsArchiveFilename,
  formatDtsEpigrafeFormal,
} from './legacyModules';
import {
  escapeCsvCell,
  escapeHtml,
  safeJsonParse,
  sanitizeHtmlFragment,
  sanitizeHttpUrl,
} from '../utils/security';

test('Fase 3: filtro de graduação no formulário, orientação linha única, dossiê pesquisa e DTS Em Construção', () => {
  assert.equal(isDisciplinaOcultaGraduacao('SSN00280'), true);
  assert.equal(isDisciplinaOcultaGraduacao('SSN00304'), true);
  assert.equal(isDisciplinaOcultaGraduacao('EV'), true);
  assert.equal(isDisciplinaOcultaGraduacao('DISPENSADO'), true);
  assert.equal(isDisciplinaOcultaGraduacao('SSN00291'), false);

  const discForm = getDisciplinasGraduacaoFormulario(INITIAL_STATE.disciplinasCatalogo);
  assert.equal(
    discForm.some((d) => ['SSN00280', 'SSN00281', 'SSN00282', 'SSN00303', 'SSN00304', 'SSN00305'].includes(d.codigo)),
    false
  );

  // Orientação: temas em linha única separados por '; ' e contagem com/sem vagas
  const oriState = {
    ...INITIAL_STATE,
    mapaOrientacoes: [
      {
        id: 'O-1',
        semestre: '2027.1',
        docente: 'Adriana Ramos',
        vagasProximoPeriodo: '2',
        orientandosGraduacao: 2,
        orientandosPos: 1,
        temas: 'Trabalho\nPolítica Social',
        justificativa: '',
      },
      {
        id: 'O-2',
        semestre: '2027.1',
        docente: 'Tatiana Reis',
        vagasProximoPeriodo: '0',
        orientandosGraduacao: 4,
        orientandosPos: 2,
        temas: 'Questão Urbana',
        justificativa: 'Afastamento pós-doutoral',
      },
    ],
  };
  const rOri = computeMapaRelatorioOrientacao(oriState, '2027.1');
  assert.equal(
    rOri.temasPorDocente.find((r) => r.docente === 'Adriana Ramos')?.temasLine,
    'Trabalho; Política Social'
  );
  assert.equal(rOri.comV.length, 1);
  assert.equal(rOri.indisp.length, 1);

  // Pesquisa Dossiê: Grupo / Núcleo sempre acima de Projeto Isolado, em ordem alfabética
  const dossieState = {
    ...INITIAL_STATE,
    mapaPesquisas: [
      {
        id: 'P-ISO',
        semestre: '2027.1',
        modalidade: 'Projeto Isolado' as const,
        nucleoGrupo: 'Projeto Isolado sobre Ética',
        possuiBolsistas: 'Não' as const,
        bolsistasQtd: '0',
        tipoBolsa: '',
        bolsistasNomes: '',
        naoBolsistasQtd: '0',
        pesquisadores: ['Adriana Ramos'],
        docentesExternos: [],
        linhasPesquisa: 'Ética',
      },
      {
        id: 'P-GRP',
        semestre: '2027.1',
        modalidade: 'Grupo / Núcleo' as const,
        nucleoGrupo: 'Núcleo Interdisciplinar',
        possuiBolsistas: 'Sim' as const,
        bolsistasQtd: '1',
        tipoBolsa: 'PIBIC',
        bolsistasNomes: 'Ana Silva',
        naoBolsistasQtd: '0',
        pesquisadores: ['Tatiana Reis'],
        docentesExternos: [],
        linhasPesquisa: 'Cidade',
      },
    ],
  };
  const rDos = computeMapaRelatorioDossie(dossieState, '2027.1');
  assert.equal(rDos.pesquisas[0].modalidade, 'Grupo / Núcleo');
  assert.equal(rDos.pesquisas[1].modalidade, 'Projeto Isolado');

  // DTS filter com EM CONSTRUÇÃO e remoção de SIAPE
  const dtsFiltered = filterDtsRegistros(
    [
      {
        id: 'D1',
        data: '2026-12-04',
        numero: '90/2026',
        dts: 'DTS SSN Nº 90/2026, de 4 de dezembro de 2026',
        assunto: 'Comissão Teste',
        interessado: 'Departamento SSN',
        membros: 'Luiz Antônio Valente Filho - SIAPE 1351156 (Servidor)',
        controle: 'EM CONSTRUÇÃO',
      },
    ],
    '',
    'EM CONSTRUÇÃO'
  );
  assert.equal(dtsFiltered.length, 1);
  assert.equal(stripSiapeFromText(dtsFiltered[0].membros).includes('1351156'), false);
});

test('Manual Atos Oficiais UFF e Concursos completos (55 itens / 8 explainers / 27 docs)', () => {
  assert.equal(
    formatDtsEpigrafeFormal('14/2026', '2026-03-01'),
    'DETERMINAÇÃO DE SERVIÇO SSN/UFF Nº 14, DE 1º DE MARÇO DE 2026'
  );
  assert.equal(formatDataOficioPtBr('2026-05-01'), 'Niterói, 1º de maio de 2026.');

  const gedocCheck = avaliarConformidadeGedoc({
    especie: 'oficio',
    assunto: 'Solicita abertura de processo',
    corpo: 'Ao Departamento de Serviço Social em Niterói.',
    vocativo: 'Senhor Pró-Reitor',
    signatario: 'Prof. Dr. João Costa',
  });
  assert.ok(gedocCheck.warns.some((w) => w.includes('títulos acadêmicos')));
  assert.ok(gedocCheck.warns.some((w) => w.includes('em Niterói')));

  const cert = createDefaultConcursoCertame();
  assert.equal(cert.fases.length, 8);
  assert.equal(cert.fases.every((f) => Boolean(f.explainer?.objetivo)), true);
  const totalTarefas = cert.fases.reduce((acc, f) => acc + f.itens.length, 0);
  assert.equal(totalTarefas, 55);
  assert.equal(CONCURSO_DOCS_MATRIX_ROWS.length, 27);
});

test('PoCs de Segurança: sanitização HTML/URL, neutralização de fórmula CSV e parse JSON seguro', () => {
  const dirtyHtml =
    '<p onclick="alert(1)">Ata válida</p><script>alert("xss")</script><img src=x onerror=alert(2)><a href="javascript:alert(3)">link</a>';
  const cleanHtml = sanitizeHtmlFragment(dirtyHtml);
  assert.equal(cleanHtml.includes('<script'), false);
  assert.equal(cleanHtml.includes('onerror='), false);
  assert.equal(cleanHtml.includes('onclick='), false);
  assert.equal(cleanHtml.includes('javascript:'), false);
  assert.ok(cleanHtml.includes('Ata válida'));

  assert.equal(sanitizeHttpUrl('javascript:alert(1)', ''), '');
  assert.equal(sanitizeHttpUrl('data:text/html,<script>1</script>', ''), '');
  assert.equal(sanitizeHttpUrl('https://uff.br/ssn?a=1', ''), 'https://uff.br/ssn?a=1');

  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(escapeCsvCell('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"');
  assert.equal(escapeHtml('<img "x">'), '&lt;img &quot;x&quot;&gt;');

  const fb = { ok: true };
  assert.deepEqual(safeJsonParse('{invalid-json', fb), fb);
  assert.deepEqual(safeJsonParse('{"ok":false}', fb), { ok: false });
});

test('Fase 4: SEI arquivamento, Optativas interessados, Patrimônio replicação, DTS filename, E-mail duplo e Submissão tardia', () => {
  // 1. compararCaixaSei ignora processos arquivados
  const seiBase = INITIAL_STATE.sei[0];
  const seiProcs = [
    {
      ...seiBase,
      id: 9001,
      numero: '23069.111111/2026-11',
      interessado: 'Docente A',
      assunto: 'Afastamento',
      situacao: 'Em andamento' as const,
      dataEntrada: '2026-03-01',
      encaminhado: false,
      arquivado: false,
    },
    {
      ...seiBase,
      id: 9002,
      numero: '23069.222222/2026-22',
      interessado: 'Docente B',
      assunto: 'Processo Arquivado',
      situacao: 'Em andamento' as const,
      dataEntrada: '2026-03-01',
      encaminhado: false,
      arquivado: true,
    },
  ];
  const comp = compararCaixaSei('23069.111111/2026-11', seiProcs);
  assert.equal(comp.emAmbos.length, 1);
  assert.equal(comp.apenasNoSistema.length, 0);

  // 2. filterOptativasInteressados exclui 'Não tenho interesse'
  const optInteressados = filterOptativasInteressados([
    {
      id: 'OP-1',
      semestre: '2027.1',
      docente: 'Adriana Ramos',
      nucleo: 'Não tenho interesse em ofertar optativa',
      disciplinaOptativa: '',
      turno: 'Vespertino',
      confirmado: 'Não',
    },
    {
      id: 'OP-2',
      semestre: '2027.1',
      docente: 'Tatiana Reis',
      nucleo: 'Núcleo II · Questão Urbana',
      disciplinaOptativa: 'SSN00281',
      turno: 'Noturno',
      confirmado: 'Sim',
    },
  ]);
  assert.equal(optInteressados.length, 1);
  assert.equal(optInteressados[0].docente, 'Tatiana Reis');

  // 3. Patrimônio replicação para o próximo ano sem duplicar itens já existentes
  const repBens = buildPatrimonioReplicationBens(
    [
      {
        id: 'B1',
        tombamento: '101',
        descricao: 'Projetor',
        local: 'Sala 516',
        estadoConservacao: 'Normal',
        observacao: '[Inventário 2026] Conferido',
      },
      {
        id: 'B2',
        tombamento: '102',
        descricao: 'Armário externo',
        local: 'Sala 201',
        estadoConservacao: 'Normal',
        observacao: '',
      },
    ],
    '2027'
  );
  assert.equal(repBens.atualizados, 1);
  assert.ok(repBens.nextBens[0].observacao.startsWith('[Inventário 2027]'));

  const repCompras = buildPatrimonioReplicationCompras(
    [
      {
        id: 'C1',
        ano: '2026',
        item: 'Resma Papel A4',
        unidade: 'Caixa',
        qtdSolicitada: 5,
        qtdRecebida: 5,
        statusEntrega: 'Completo',
        observacao: '',
      },
      {
        id: 'C2',
        ano: '2027',
        item: 'Resma Papel A4',
        unidade: 'Caixa',
        qtdSolicitada: 2,
        qtdRecebida: 0,
        statusEntrega: 'Pendente',
        observacao: '',
      },
    ],
    '2026',
    '2027'
  );
  assert.equal(repCompras.adicionadas, 0);

  const repComprasNovos = buildPatrimonioReplicationCompras(
    [
      {
        id: 'C3',
        ano: '2026',
        item: 'Toner Impressora',
        unidade: 'Unidade',
        qtdSolicitada: 3,
        qtdRecebida: 3,
        statusEntrega: 'Completo',
        observacao: '',
      },
    ],
    '2026',
    '2027'
  );
  assert.equal(repComprasNovos.adicionadas, 1);
  assert.equal(repComprasNovos.nextCompras[0].ano, '2027');
  assert.equal(repComprasNovos.nextCompras[0].qtdRecebida, 0);

  // 4. Nome padronizado para arquivo HTML da DTS
  assert.equal(
    formatDtsArchiveFilename('11/2026', '2026-04-10', 'Recompor Comissão de Estágio Probatório'),
    'DTS_11_2026_Recompor_Comissao_de_Estagio_Probatorio.html'
  );

  // 5. Validação dupla de e-mail e submissão tardia não destrutiva na Grade
  const emailBad = validateDualFormEmails('docente@gmail.com', 'docente@gmail.com');
  assert.equal(emailBad.valid, false);
  const emailOk = validateDualFormEmails('docente@id.uff.br', 'docente@gmail.com');
  assert.equal(emailOk.valid, true);

  const baseConfirmed = {
    ...INITIAL_STATE,
    semestreStatus: { ...(INITIAL_STATE.semestreStatus || {}), '2026.2': 'confirmado' as const },
  };
  const gradeCountBefore = baseConfirmed.alocacoesGrade.length;
  const afterLateSubmit = applyFormularioSubmission(baseConfirmed, {
    semestre: '2026.2',
    docenteId: 'DOC-TEST',
    docenteNome: 'Tatiana Reis',
    emailInstitucional: 'tatiana@id.uff.br',
    emailPessoal: 'tatiana@gmail.com',
    isSubstituto: false,
    disciplinasSelecionadas: [
      {
        codigo: 'SSN00291',
        nome: 'Fundamentos I-A',
        turno: 'Noite',
        diaPreferido: 'Qui',
        horarioPreferido: '18:00–22:00',
      },
    ],
    interesseOptativa: false,
    observacoes: 'Envio fora do prazo',
    origem: 'formulario-publico',
  });
  assert.equal(afterLateSubmit.respostasFormulario[0].submissaoTardia, true);
  assert.equal(afterLateSubmit.alocacoesGrade.length, gradeCountBefore);
  assert.equal(afterLateSubmit.alertasConferidos.length, baseConfirmed.alertasConferidos.length);
  assert.ok(afterLateSubmit.atividadesRecentes[0].regra.includes('formulário-tardio'));
  assert.equal(afterLateSubmit.atividadesRecentes[0].modulo, 'planejamento');

  // 6. Sugestões preditivas não destrutivas da Grade
  const sugestoes = computeSugestoesAlocacaoGrade(afterLateSubmit, '2026.2');
  assert.ok(
    sugestoes.some(
      (s) => s.disciplinaCodigo === 'SSN00291' && s.docenteNome.includes('Tatiana')
    )
  );
});

test('Controle de acesso SHA-256, capacidades por perfil e janela temporal da Banca Temporária', async () => {
  const certameBase = (INITIAL_STATE.concursosCertames || [])[0];
  const certameJanela = {
    ...certameBase,
    id: 'CERT-JAN',
    dataInicio: '2026-05-06',
    dataFim: '2026-05-08',
  };

  const keyComissao = await createAccessKeyRecord({
    label: 'Chave Comissão Teste',
    role: 'comissao_planejamento',
    secret: 'ssn-plan-2026',
  });
  assert.equal(keyComissao.hashHex.length, 64);
  assert.notEqual(keyComissao.hashHex, 'ssn-plan-2026');

  const verifyComissao = await verifyAccessKey('ssn-plan-2026', [keyComissao], [certameJanela], '2026-05-07');
  assert.equal(verifyComissao.ok, true);

  const capComissao = evaluateRoleCapabilities('comissao_planejamento', [certameJanela], keyComissao);
  assert.deepEqual(capComissao.allowedModules, ['planejamento', 'mapa-form']);
  assert.equal(capComissao.canEditAfastamentos, false);
  assert.equal(capComissao.canViewSiapeInDts, false);
  assert.equal(capComissao.canRotateOptativas, false);
  assert.equal(capComissao.canManageAccessKeys, false);
  assert.equal(capComissao.canEditCadastrosMestres, false);
  assert.equal(capComissao.canEditBaseDocentes, false);
  assert.equal(capComissao.canAccessHubFromForm, true);
  assert.equal(capComissao.canAccessCentralHub, true);

  const capRespondente = evaluateRoleCapabilities('docente_respondente', [certameJanela]);
  assert.deepEqual(capRespondente.allowedModules, []);
  assert.equal(capRespondente.canAccessCentralHub, false);
  assert.equal(capRespondente.canAccessHubFromForm, false);
  assert.equal(capRespondente.canEditCadastrosMestres, false);
  assert.equal(capRespondente.canEditBaseDocentes, false);

  const keyBanca = await createAccessKeyRecord({
    label: 'Banca Edital 86',
    role: 'banca_temporaria',
    secret: 'banca-2026-tmp',
    certameId: 'CERT-JAN',
  });

  const insideWindow = await verifyAccessKey('banca-2026-tmp', [keyBanca], [certameJanela], '2026-05-07');
  assert.equal(insideWindow.ok, true);

  const outsideWindow = await verifyAccessKey('banca-2026-tmp', [keyBanca], [certameJanela], '2026-05-15');
  assert.equal(outsideWindow.ok, false);

  const capBancaExpired = evaluateRoleCapabilities('banca_temporaria', [certameJanela], keyBanca, '2026-05-15');
  assert.equal(capBancaExpired.windowExpired, true);
  assert.deepEqual(capBancaExpired.allowedModules, []);

  const capBancaActive = evaluateRoleCapabilities('banca_temporaria', [certameJanela], keyBanca, '2026-05-07');
  assert.equal(capBancaActive.windowExpired, false);
  assert.deepEqual(capBancaActive.allowedModules, ['concursos', 'gedoc']);
});

test('parseMapaSpreadsheetTabs lê aliases legados de abas/colunas, normaliza 2026/2 e bloqueia PII', () => {
  const selecionadas = getMapaSheetTabNamesToFetch([
    '03_IDENTIFICACAO',
    '04_DISCIPLINAS',
    '05_OPTATIVAS',
    '06_ORIENTACAO',
    '08 - PESQUISA',
    '09 - EXTENSAO',
    '11_LICENCAS',
    '10_SUGESTOES',
    'Validações',
    'Docentes',
  ]);
  assert.equal(selecionadas.includes('03_IDENTIFICACAO'), true);
  assert.equal(selecionadas.includes('Validações'), true);
  assert.equal(selecionadas.includes('Docentes'), true);

  const parsed = parseMapaSpreadsheetTabs(
    {
      '03_IDENTIFICACAO': [
        ['Timestamp', 'Período', 'Email', 'Docente', 'SIAPE', 'Cargo', 'CRESS-RJ', 'Licença Próx. Semestre'],
        ['2026-12-01', '2026/2', 'docente@id.uff.br', 'Adriana Ramos', '3487549', 'Não exercendo cargo', '12345', 'Não'],
      ],
      '04_DISCIPLINAS': [
        ['Semestre', 'Docente', 'Código', 'Disciplina', 'Turno'],
        ['2026/2', 'Adriana Ramos', 'SSN00291', 'FHTM I-A', 'Vespertino'],
      ],
      '05_OPTATIVAS': [
        ['Semestre', 'Docente', 'Núcleo de Fundamentação', 'Disciplina Proposta', 'Turno', 'Confirmado'],
        ['2026.2', 'Adriana Ramos', 'Fundamentos', 'Estado e Questão Social', 'Noturno', 'Sim'],
      ],
      '06_ORIENTACAO': [
        ['Semestre', 'Docente', 'Possibilidades de Orientação', 'Orientandos Graduação (Período Corrente)', 'Orientandos Pós-Graduação (Período Corrente)', 'Temas de Interesse', 'Justificativa'],
        ['2026.2', 'Adriana Ramos', '2', '3', '1', 'Trabalho e Proteção Social', ''],
      ],
      Validações: [
        ['Semestre', 'SIAPE', 'Docente', 'Cargo'],
        ['2026.2', '1234567', 'Robson Roberto da Silva', 'Vice-coord. Curso'],
      ],
    },
    INITIAL_STATE
  );

  assert.equal(parsed.counts.respostas, 1);
  assert.equal(parsed.counts.disciplinas, 1);
  assert.equal(parsed.counts.optativas, 1);
  assert.equal(parsed.counts.orientacoes, 1);
  assert.equal(parsed.counts.validacoes, 1);
  assert.deepEqual(parsed.semestresDetectados, ['2026.2']);

  const serialized = JSON.stringify(parsed.patch);
  assert.equal(serialized.includes('3487549'), false);
  assert.equal(serialized.includes('1234567'), false);
  assert.equal(serialized.includes('docente@id.uff.br'), false);
  assert.equal(serialized.includes('12345'), false);
  assert.equal(parsed.patch.respostasFormulario?.[0].disciplinasSelecionadas[0].codigo, 'SSN00291');
  assert.equal(parsed.patch.mapaEntregas?.length, 2);
});

test('Extração de IDs do Google Workspace (Sheets/Docs/Folders) e URLs corretas por tipo', () => {
  assert.equal(
    extractGoogleResourceId('https://docs.google.com/spreadsheets/d/1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE/edit#gid=0'),
    '1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE'
  );
  assert.equal(
    extractGoogleResourceId('https://docs.google.com/document/d/1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY/edit'),
    '1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY'
  );
  assert.equal(
    extractGoogleResourceId('https://drive.google.com/drive/folders/1HUBL85oFy42xMG6bPIOtekTgBevlgtde?usp=sharing'),
    '1HUBL85oFy42xMG6bPIOtekTgBevlgtde'
  );
  assert.equal(
    extractGoogleResourceId('https://drive.google.com/open?id=1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB'),
    '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB'
  );

  assert.equal(
    buildGoogleResourceUrl('gedocFolderId', '1HUBL85oFy42xMG6bPIOtekTgBevlgtde'),
    'https://drive.google.com/drive/folders/1HUBL85oFy42xMG6bPIOtekTgBevlgtde'
  );
  assert.equal(
    buildGoogleResourceUrl('quadroDocId', '1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY'),
    'https://docs.google.com/document/d/1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY/edit'
  );
  assert.equal(
    buildGoogleResourceUrl('patrimonioId', '1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q'),
    'https://docs.google.com/spreadsheets/d/1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q/edit'
  );
});

test('Mapa 2027.1 real: hidrata 46 formulários entregues e aponta exatamente 6 pendentes entre 52 efetivos', () => {
  const docentes52 = Array.from({ length: 52 }, (_, idx) => ({
    id: `DOC-52-${idx + 1}`,
    nome: `Docente Efetivo ${String(idx + 1).padStart(2, '0')}`,
    vinculo: 'efetivo' as const,
    depto: 'Serviço Social - SSN',
    cargoGestao: 'nenhum' as const,
    ativo: true,
  }));

  const state52 = {
    ...INITIAL_STATE,
    semestreAtivo: '2026.2',
    docentes: docentes52,
    respostasFormulario: [],
    mapaEntregas: [],
  };

  const identRows: string[][] = [
    ['Timestamp', 'Semestre', 'Email', 'Docente', 'SIAPE', 'Cargo'],
    ...docentes52.slice(0, 46).map((d, idx) => [
      '2026-12-02T14:00:00Z',
      '2027.1',
      `doc${idx + 1}@id.uff.br`,
      d.nome,
      `9900${idx}`,
      'Não exercendo cargo',
    ]),
  ];

  const parsed = parseMapaSpreadsheetTabs(
    {
      Identificacao: identRows,
      Docentes: [
        ['Nome', 'SIAPE', 'Tipo', 'Ativo'],
        ...docentes52.map((d, idx) => [d.nome, `9900${idx}`, 'Efetivo', 'Sim']),
      ],
    },
    state52
  );

  assert.equal(parsed.semestreRecomendado, '2027.1');
  assert.equal(parsed.patch.semestreAtivo, '2027.1');
  assert.equal(parsed.counts.respostas, 46);

  const hydrated = { ...state52, ...parsed.patch };
  const metricas = computeMapaMetricas(hydrated, hydrated.semestreAtivo);
  assert.equal(metricas.efetivosAtivos, 52);
  assert.equal(metricas.entregasTotais, 46);
  assert.equal(metricas.pendentesLista.length, 6);
  assert.equal(JSON.stringify(hydrated.respostasFormulario).includes('99000'), false);
});

test('Parsers e serializers bidirecionais (Patrimônio, Fila, Afastamentos, Base, SEI, DTS)', () => {
  // 1. Patrimônio & Compras: aceita apenas Sala 516 e Sala da Chefia SSN
  const patParsed = parsePatrimonioSheetRows([
    ['Tipo', 'Tombamento', 'Descrição', 'Local', 'Estado de Conservação', 'Ano', 'Quantidade', 'Quantidade Recebida', 'Status Entrega', 'Observação'],
    ['Patrimônio', '12345', 'Armário de Aço', 'Sala 516', 'Normal', '', '1', '', '', 'Conferido'],
    ['Patrimônio', '12346', 'Mesa Chefia', 'Sala da Chefia SSN', 'Atenção', '', '1', '', '', ''],
    ['Patrimônio', '99999', 'Cadeira Bloco E', 'Sala 201', 'Normal', '', '1', '', '', 'Fora escopo'],
    ['Compras', '', 'Resma Papel A4', 'Sala 516', '', '2026', '10', '4', 'Parcial', 'Solicitado'],
  ]);
  assert.equal(patParsed.bens.length, 2);
  assert.equal(patParsed.ignoredOtherRooms, 1);
  assert.equal(patParsed.compras.length, 1);
  assert.equal(patParsed.compras[0].statusEntrega, 'Parcial');
  const patMatrix = serializePatrimonioToMatrix(patParsed.bens, patParsed.compras);
  assert.equal(patMatrix.length, 4);

  // 2. Fila de Optativas round-trip
  const filaParsed = parseFilaOptativasMatrix(
    [
      ['Docente', 'Histórico / Prioridade', 'Observação'],
      ['Adriana Ramos', 'Ofertada 2026.1', 'SSN00281 - Oficina Temática'],
      ['Tatiana Rangel Reis', 'Na fila', 'Sem oferta recente'],
    ],
    INITIAL_STATE
  );
  assert.equal(filaParsed.length, 2);
  assert.equal(filaParsed[0].disciplinaCodigo, 'SSN00281');
  const filaMatrix = serializeFilaOptativasMatrix(filaParsed);
  assert.equal(filaMatrix.length, 3);

  // 3. Afastamentos
  const afastParsed = parseAfastamentosSheetTabs({
    Afastamentos: [
      ['Docente', 'Tipo', 'Início', 'Término', 'Instituição', 'Status'],
      ['Camila Carduz Rocha', 'Pós-Doutorado', '01/03/2027', '28/02/2028', 'UFRJ', 'Ativo'],
    ],
  });
  assert.equal(afastParsed.length, 1);
  assert.equal(afastParsed[0].inicio, '2027-03-01');
  assert.equal(afastParsed[0].tipo, 'Pós-Doutorado');

  // 4. Planejamento Base round-trip
  const baseMatrix = serializePlanejamentoBaseTabs(INITIAL_STATE);
  const baseParsed = parsePlanejamentoBaseTabs(baseMatrix, INITIAL_STATE);
  assert.equal(baseParsed.hasAulasTab, true);
  assert.equal(baseParsed.alocacoesGrade.length, INITIAL_STATE.alocacoesGrade.length);

  // 5. SEI round-trip
  const seiMatrix = serializeSeiToMatrix(INITIAL_STATE.sei.slice(0, 2));
  const seiParsed = parseSeiSheetMatrix(seiMatrix);
  assert.equal(seiParsed.length, 2);
  assert.equal(seiParsed[0].numero, INITIAL_STATE.sei[0].numero);

  // 6. DTS round-trip
  const dtsSample = (INITIAL_STATE.dtsPublicacoes || []).slice(0, 2);
  const dtsMatrix = serializeDtsToMatrix(dtsSample);
  const dtsParsed = parseDtsSheetTabs({ DTS: dtsMatrix });
  assert.equal(dtsParsed.length, dtsSample.length);
  assert.equal(dtsParsed[0].dts, dtsSample[0].dts);
});

test('Concursos (8 fases/55 etapas e MV-06), ordenação DTS desc/asc, unificação de nomes e compras', () => {
  // 1. Concursos: 8 fases cronológicas com 55 tarefas + Manual Vivo MV-06
  const fases = createConcursoFasesTemplate();
  assert.equal(fases.length, 8);
  const totalTarefas = fases.reduce((acc, f) => acc + f.itens.length, 0);
  assert.equal(totalTarefas, 55);
  const defaultCertame = createDefaultConcursoCertame();
  assert.equal(defaultCertame.fases.length, 8);

  const manuais = buildLivingManualSections('2027.1', INITIAL_STATE);
  const mv08 = manuais.find((m) => m.codigo === 'MV-08');
  assert.ok(mv08);
  const mv08Text = mv08!.passos.join('\n');
  for (let i = 1; i <= 8; i++) {
    assert.ok(mv08Text.includes(`Fase ${i}`), `MV-08 deve documentar a Fase ${i}`);
  }

  // 2. Ordenação DTS decrescente (padrão) e crescente
  const dtsUnsorted = [
    { id: 'D1', numero: '03/2026', dts: 'DTS 03/2026', data: '2026-02-01', assunto: 'Antiga', interessado: 'SSN', membros: '', controle: 'PUBLICADA' as const },
    { id: 'D2', numero: '15/2026', dts: 'DTS 15/2026', data: '2026-06-10', assunto: 'Recente', interessado: 'SSN', membros: '', controle: 'EM CONSTRUÇÃO' as const },
    { id: 'D3', numero: '10/2026', dts: 'DTS 10/2026', data: '2026-04-05', assunto: 'Meio', interessado: 'SSN', membros: '', controle: 'ENVIADA' as const },
  ];
  const dtsDesc = sortDtsRegistros(dtsUnsorted, 'data_numero', 'desc');
  assert.deepEqual(
    dtsDesc.map((d) => d.numero),
    ['15/2026', '10/2026', '03/2026']
  );
  const dtsAsc = sortDtsRegistros(dtsUnsorted, 'data_numero', 'asc');
  assert.deepEqual(
    dtsAsc.map((d) => d.numero),
    ['03/2026', '10/2026', '15/2026']
  );

  // 3. Detecção e aplicação de unificação de nomes de docentes com alvo editável
  const stateDuplicado = {
    ...INITIAL_STATE,
    docentes: [
      {
        id: 'DOC-CANON',
        nome: 'Adriana da Silva Ramos',
        vinculo: 'efetivo' as const,
        depto: 'SSN',
        ativo: true,
      },
    ],
    alocacoesGrade: [
      ...INITIAL_STATE.alocacoesGrade.slice(0, 1),
      {
        ...INITIAL_STATE.alocacoesGrade[0],
        id: 'AL-DUP-TEST',
        docenteId: 'DOC-VAR-1',
        docenteNome: 'Adriana Ramos',
      },
    ],
    filaOptativas: [
      {
        id: 'FILA-DUP-TEST',
        ordem: 1,
        docenteId: 'DOC-VAR-2',
        docenteNome: 'adriana ramos',
        disciplinaCodigo: 'SSN00281',
        disciplinaNome: 'Optativa Teste',
        turnoPreferencial: 'Noite' as const,
        semestreAlvo: '2026.2',
        historicoPrioridade: '2025.2',
        status: 'na_fila' as const,
        observacao: '',
      },
    ],
  };

  const grupos = detectarDuplicidadesDocentes(stateDuplicado);
  const grupoAdriana = grupos.find((g) => g.variantes.some((v) => v.nomeOriginal === 'Adriana Ramos'));
  assert.ok(grupoAdriana, 'Deve detectar variação Adriana Ramos junto com Adriana da Silva Ramos');

  const { nextState: merged, registrosAlterados } = aplicarUnificacaoNomesDocentes(stateDuplicado, [
    {
      aliases: ['Adriana Ramos', 'adriana ramos', 'Adriana da Silva Ramos'],
      targetCanonical: 'Adriana S. Ramos (Unificada)',
    },
  ]);
  assert.ok(registrosAlterados >= 2);
  const alocAtualizada = merged.alocacoesGrade.find((a) => a.id === 'AL-DUP-TEST');
  const filaAtualizada = merged.filaOptativas.find((f) => f.id === 'FILA-DUP-TEST');
  assert.equal(alocAtualizada?.docenteNome, 'Adriana S. Ramos (Unificada)');
  assert.equal(filaAtualizada?.docenteNome, 'Adriana S. Ramos (Unificada)');

  // 4. Unidades oficiais de Patrimônio & Compras
  assert.deepEqual([...PATRIMONIO_UNIDADES_OFICIAIS], ['Unidade', 'Caixa/Pacote']);
});

test('DTS ordem da Dashboard Apps Script (últimas linhas da planilha no topo) e Concursos candidatos em lista', () => {
  // 1. Replica exatamente a sequência do print da Dashboard original (DTS 25, 26, 27, 29, 28 na planilha -> 28, 29, 27, 26, 25 na UI)
  const dtsSheetMock = parseDtsSheetTabs({
    DTS: [
      ['DTS-SSN', 'ASSUNTO', 'INTERESSADO / MOTIVO', 'MEMBROS DA COMISSÃO', 'CONTROLE INTERNO'],
      ['DTS SSN Nº 25, de 12 de novembro de 2026', 'Formar Comissão...', 'AUREA CRISTINA', 'Paula dos Santos Kropf (Presidente)', 'Publicada'],
      ['DTS SSN Nº 26, de 12 de novembro de 2026', 'Formar comissão...', 'PAULA DOS SANTOS', 'Andrea Araujo do Vale (Presidente)', 'Publicada'],
      ['DTS SSN Nº 27, de 12 de novembro de 2026', 'Recomposição Afastamentos', 'Recompor Comissão', 'Francine Helfreich (Presidente)', 'Publicada'],
      ['DTS SSN Nº 29, de 12 de novembro de 2026', 'Indicação ABEPSS', 'Indicar delegadas', 'Monica Senna (Membro)', 'Enviada'],
      ['DTS SSN Nº 28, de 09 de julho de 2026', 'Recomposição Residência HUAP', 'Recompor HUAP', 'Valeria Rosa Bicudo (Presidente)', 'Publicada'],
    ],
  });
  assert.equal(dtsSheetMock.length, 5);
  assert.equal(dtsSheetMock[4].numero, '28');
  assert.equal(dtsSheetMock[4].data, '2026-07-09');

  const ordenadasDashboard = sortDtsRegistros(dtsSheetMock, 'planilha', 'desc');
  assert.deepEqual(
    ordenadasDashboard.map((d) => d.numero),
    ['28', '29', '27', '26', '25']
  );

  // 2. Importação de candidatos em lote com múltiplos formatos e numeração automática
  const parsedLista = parseCandidatosEmLista(
    [
      'Inscrição\tCandidato',
      '86-004 ; Ana Paula Souza',
      'Carlos Henrique Lima\t86-005',
      '86-006 - Beatriz Oliveira Santos',
      '1. Mariana Costa Ferreira',
      'João Pedro Almeida',
    ].join('\n'),
    3
  );
  assert.equal(parsedLista.length, 5);
  assert.deepEqual(parsedLista[0], { nome: 'Ana Paula Souza', inscricao: '86-004' });
  assert.deepEqual(parsedLista[1], { nome: 'Carlos Henrique Lima', inscricao: '86-005' });
  assert.deepEqual(parsedLista[2], { nome: 'Beatriz Oliveira Santos', inscricao: '86-006' });
  assert.deepEqual(parsedLista[3], { nome: 'Mariana Costa Ferreira', inscricao: 'INSC-4' });
  assert.deepEqual(parsedLista[4], { nome: 'João Pedro Almeida', inscricao: 'INSC-5' });
});

test('Persistência de aliases (Carol Vazquez), inativos (Ivan Ducatti), exclusões em Cadastros Mestres e Plenárias SSN', () => {
  // 1. Unificação grava alias no dicionário permanente e sobrevive a nova sincronização de Planilhas
  const stateComCarol = {
    ...INITIAL_STATE,
    docentes: [
      {
        id: 'DOC-CAROL-1',
        nome: 'Ana Carolina Brandao Vazquez',
        vinculo: 'efetivo' as const,
        depto: 'SSN',
        ativo: true,
      },
      {
        id: 'DOC-IVAN',
        nome: 'Ivan Ducatti',
        vinculo: 'efetivo' as const,
        depto: 'SSN',
        ativo: false,
        inativoEm: '2026-06-01',
        motivoInativacao: 'Remoção',
      },
    ],
    salas: [
      {
        id: 'SALA-201',
        codigo: '201',
        nome: 'Sala 201',
        bloco: 'Bloco E',
        capacidade: 45,
        arCondicionado: true,
        ventilador: false,
        datashowSom: true,
        datashowSemHdmi: false,
        caixaSom: false,
      },
    ],
    docentesExcluidos: ['Docente Excluido Teste'],
    salasExcluidas: ['999'],
    disciplinasExcluidas: ['SSN00999'],
  };

  const { nextState: unifiedCarol } = aplicarUnificacaoNomesDocentes(stateComCarol, [
    {
      aliases: ['Carol Vazquez', 'Carol Brandao Vazquez', 'Ana Carolina Brandao Vazquez'],
      targetCanonical: 'Ana Carolina Brandão Vazquez',
    },
  ]);

  assert.equal(
    unifiedCarol.docenteAliasMap?.['carol vazquez'],
    'Ana Carolina Brandão Vazquez'
  );

  const cadSheetRows = parseCadastroDocentesRows(
    [
      ['Nome', 'Vínculo', 'Ativo'],
      ['Carol Vazquez', 'Efetivo', 'Sim'],
      ['Ivan Ducatti', 'Efetivo', 'Sim'],
      ['Docente Excluido Teste', 'Efetivo', 'Sim'],
    ],
    unifiedCarol.docenteAliasMap
  );
  assert.equal(cadSheetRows[0].nome, 'Ana Carolina Brandão Vazquez');

  // Re-unificação externa não duplica Carol, não reativa Ivan Ducatti e não recria excluído
  const { nextState: afterWorkspace } = unifyCadastrosFromWorkspace(unifiedCarol, {
    origem: 'Google Sheets',
    docentes: cadSheetRows,
    salas: [
      { codigo: '201', capacidade: 45 },
      { codigo: '999', capacidade: 30 },
    ],
    disciplinas: [
      { codigo: 'SSN00999', nome: 'Disciplina Removida', chSemanal: 4 },
    ],
  });

  const carols = afterWorkspace.docentes.filter((d) =>
    d.nome.toLowerCase().includes('vazquez')
  );
  assert.equal(carols.length, 1);
  assert.equal(carols[0].nome, 'Ana Carolina Brandão Vazquez');

  const ivan = afterWorkspace.docentes.find((d) => d.nome === 'Ivan Ducatti');
  assert.equal(ivan?.ativo, false);

  assert.equal(
    afterWorkspace.docentes.some((d) => d.nome === 'Docente Excluido Teste'),
    false
  );
  assert.equal(afterWorkspace.salas.some((s) => s.codigo === '999'), false);
  assert.equal(
    afterWorkspace.disciplinasCatalogo.some((d) => d.codigo === 'SSN00999'),
    false
  );

  // parseMapaSpreadsheetTabs também respeita aliases, inativos e exclusões
  const parsedMapa = parseMapaSpreadsheetTabs(
    {
      '03_IDENTIFICACAO': [
        ['Timestamp', 'Semestre', 'Email', 'Docente'],
        ['2026-12-03', '2027.1', 'carol@id.uff.br', 'Carol Vazquez'],
      ],
      Docentes: [
        ['Nome', 'Tipo', 'Ativo'],
        ['Ivan Ducatti', 'Efetivo', 'Sim'],
        ['Docente Excluido Teste', 'Efetivo', 'Sim'],
      ],
    },
    afterWorkspace
  );
  assert.equal(
    parsedMapa.patch.respostasFormulario?.[0]?.docenteNome,
    'Ana Carolina Brandão Vazquez'
  );
  const ivanAfterMapa = parsedMapa.patch.docentes?.find((d) => d.nome === 'Ivan Ducatti');
  assert.equal(ivanAfterMapa?.ativo, false);
  assert.equal(
    parsedMapa.patch.docentes?.some((d) => d.nome === 'Docente Excluido Teste'),
    false
  );

  // parsePlanejamentoBaseTabs preserva salas excluídas e edições locais
  const parsedBase = parsePlanejamentoBaseTabs(
    {
      Salas: [
        ['Codigo', 'Nome', 'Bloco', 'Capacidade'],
        ['999', 'Sala Excluída', 'Bloco E', '30'],
        ['201', 'Sala 201', 'Bloco E', '50'],
      ],
    },
    afterWorkspace
  );
  assert.equal(parsedBase.salas.some((s) => s.codigo === '999'), false);

  // 2. Plenárias SSN: desativação a partir de plenária, chamada rápida sem marcar ausente e replicação sem inativos
  const plenDatas = ['MARÇO - 10.03.2026', 'ABRIL - 14.04.2026', 'MAIO - 12.05.2026'];
  const statePlenBase = {
    ...afterWorkspace,
    plenarias: {
      '2026': {
        ano: '2026',
        datas: plenDatas,
        docentes: [
          {
            nome: 'Ana Carolina Brandão Vazquez',
            substituto: false,
            presencas: { 'MARÇO - 10.03.2026': 'PRESENTE' },
          },
          {
            nome: 'Docente Aposentada Teste',
            substituto: false,
            presencas: { 'MARÇO - 10.03.2026': 'PRESENTE' },
          },
          {
            nome: 'Docente Contrato Fim Teste',
            substituto: true,
            presencas: { 'MARÇO - 10.03.2026': 'PRESENTE' },
          },
        ],
      },
    },
  };

  const afterAposent = desativarDocentePlenaria(
    statePlenBase,
    '2026',
    'Docente Aposentada Teste',
    'Aposentadoria',
    'ABRIL - 14.04.2026'
  );
  const afterFimContrato = desativarDocentePlenaria(
    afterAposent,
    '2026',
    'Docente Contrato Fim Teste',
    'Fim de Contrato',
    'MAIO - 12.05.2026'
  );

  const plen2026 = afterFimContrato.plenarias['2026'];
  const aposRow = plen2026.docentes.find((d) => d.nome === 'Docente Aposentada Teste')!;
  assert.equal(aposRow.presencas['MARÇO - 10.03.2026'], 'PRESENTE');
  assert.equal(aposRow.presencas['ABRIL - 14.04.2026'], 'APOSENTADORIA');
  assert.equal(aposRow.presencas['MAIO - 12.05.2026'], 'APOSENTADORIA');
  assert.equal(isDocenteInativoPlenaria(aposRow, afterFimContrato.docentes), true);

  // Chamada rápida em Maio não pode sobrescrever aposentado/removido com AUSENTE
  const chamadaMaio = aplicarChamadaRapidaPlenaria(
    plen2026.docentes,
    'MAIO - 12.05.2026',
    'Ana Carolina Brandão Vazquez',
    '',
    true,
    plenDatas
  );
  const aposMaio = chamadaMaio.updatedDocentes.find((d) => d.nome === 'Docente Aposentada Teste')!;
  const fimMaio = chamadaMaio.updatedDocentes.find((d) => d.nome === 'Docente Contrato Fim Teste')!;
  assert.equal(aposMaio.presencas['MAIO - 12.05.2026'], 'APOSENTADORIA');
  assert.equal(fimMaio.presencas['MAIO - 12.05.2026'], 'FIM DE CONTRATO');

  // Replicação para 2027 exclui todos os inativos (Aposentadoria + Fim de Contrato)
  const repl = replicarPlenariaProximoAno(
    afterFimContrato.plenarias,
    '2026',
    '2027',
    afterFimContrato.docentes,
    afterFimContrato.docenteAliasMap
  );
  assert.equal(repl.incluidos, 1);
  assert.equal(repl.nextPlenarias['2027'].docentes.length, 1);
  assert.equal(repl.nextPlenarias['2027'].docentes[0].nome, 'Ana Carolina Brandão Vazquez');
  assert.equal(repl.excluidosInativos.length, 2);
});

test('Planilha Google Mestre Única: 38 abas relacionais, Zero-PII, fórmulas EN-US, round-trip lossless e MasterCode.gs', async () => {
  // 1. Coerência estrutural do dicionário (38 abas sem caracteres inválidos)
  assert.equal(MASTER_SHEET_TABS.length, 38);
  assert.equal(MASTER_SCHEMA_DICTIONARY.length, 38);
  assert.ok(SYSTEM_DECISIONS_CATALOG.length >= 20);
  for (let i = 0; i < MASTER_SHEET_TABS.length; i++) {
    const tab = MASTER_SHEET_TABS[i];
    assert.equal(MASTER_SCHEMA_DICTIONARY[i].tabName, tab);
    assert.ok(tab.length <= 30, `Nome de aba excede 30 chars: ${tab}`);
    assert.equal(/[\[\]*?/\\:]/.test(tab), false);
  }

  // 2. Estado enriquecido cobrindo todos os domínios do sistema (incluindo PII sensível para validar remoção)
  const keyRec = await createAccessKeyRecord({
    label: 'Banca Teste Master',
    role: 'banca_temporaria',
    secret: 'segredo-mestre-2027',
    certameId: INITIAL_STATE.concursosCertames?.[0]?.id || 'CERT-01',
    validFrom: '2026-12-01',
    validTo: '2026-12-20',
  });

  const enriched: UnifiedOperationsState = {
    ...INITIAL_STATE,
    semestreAtivo: '2027.1',
    qtdOptativasPlanejada: 8,
    sheetIds: { ...INITIAL_STATE.sheetIds, masterId: '1MASTER_TEST_SHEET_ID_XYZ' },
    docenteAliasMap: { 'Carol Vazquez': 'Ana Carolina Brandao Vazquez' },
    docentesExcluidos: ['Docente Removido Teste'],
    salasExcluidas: ['SALA-999'],
    disciplinasExcluidas: ['SSN99999'],
    manuaisVivos: buildLivingManualSections('2027.1', INITIAL_STATE),
    accessControl: {
      activeRole: 'departamento' as const,
      activeLabel: 'Chefia SSN',
      keys: [keyRec],
    },
    respostasFormulario: [
      {
        id: 'RESP-MESTRE-1',
        semestre: '2027.1',
        docenteId: 'DOC-001',
        docenteNome: 'Adriana Ramos',
        emailInstitucional: 'adriana@id.uff.br',
        emailPessoal: 'pessoal.secreto@gmail.com',
        isSubstituto: false,
        diasPreferenciais: ['Seg', 'Qua'] as DiaSemana[],
        disciplinasSelecionadas: [
          { codigo: 'SSN00291', nome: 'Fundamentos I-A', turno: 'Noite' as const, diaPreferido: 'Qui' as const, horarioPreferido: '18-22' },
        ],
        interesseOptativa: true,
        optativaNucleo: 'Fundamentos',
        optativaTurno: 'Noturno' as const,
        pesquisa: {
          modalidade: 'Grupo / Núcleo' as const,
          titulo: 'Núcleo Teste',
          bolsistasQtd: '1' as const,
          bolsistasNomes: 'Bolsista A',
          naoBolsistasQtd: '0' as const,
          pesquisadores: ['Adriana Ramos'],
          docentesExternos: [],
          linhasPesquisa: 'Trabalho e Formação',
        },
        observacoes: 'Observação teste mestre',
        enviadoEm: '2026-12-05T10:00:00Z',
        origem: 'formulario-publico' as const,
      },
      ...INITIAL_STATE.respostasFormulario,
    ],
    sei: [
      {
        ...INITIAL_STATE.sei[0],
        arquivado: true,
        dataArquivamento: '2026-12-04',
        historico: [{ data: '2026-12-04', desc: 'Arquivamento de teste', autor: 'Secretaria SSN' }],
      },
      ...INITIAL_STATE.sei.slice(1),
    ],
    dtsPublicacoes: [
      {
        id: 'DTS-MESTRE-1',
        dts: 'DTS 99/2026',
        assunto: 'Comissão Teste Planilha Mestre',
        interessado: 'SSN',
        membros: 'Adriana Ramos; Fabio do Nascimento Simas',
        controle: 'EM CONSTRUÇÃO' as const,
        tipo: 'comissao' as const,
        numero: '99',
        data: '2026-12-05',
        ordemRegistro: 99,
      },
      ...(INITIAL_STATE.dtsPublicacoes || []),
    ],
    gedocDocumentos: [
      {
        id: 'GED-MESTRE-1',
        especie: 'oficio' as const,
        numero: 'OFÍCIO Nº 42/2026/SSN',
        data: '2026-12-05',
        assunto: 'Encaminhamento Teste',
        finalidade: 'PROGRAD',
        orientacao: 'portrait' as const,
        campos: { destinatario: 'Direção ESS', corpo: 'Texto oficial teste' },
        itensLista: [{ nome: 'Adriana Ramos', cargo: 'Titular' }],
        atualizadoEm: '2026-12-05T12:00:00Z',
      },
    ],
    patrimonioBens: [
      ...(INITIAL_STATE.patrimonioBens || []),
      {
        id: 'PAT-INVALIDO',
        tombamento: 'UFF-000',
        descricao: 'Sala fora da regra',
        local: 'Sala 999 Externa',
        estadoConservacao: 'Normal' as const,
        observacao: 'Deve ser filtrado',
      },
    ],
  };

  // 3. Serialização e checagens de governança/fórmulas/Zero-PII
  const matrices = serializeMasterDatabaseTabs(enriched);
  assert.equal(Object.keys(matrices).length, 38);

  // Linha 2 de 01_SYS_Config_Global tem de ser semestreAtivo (âncora para fórmulas do Dashboard)
  assert.equal(matrices['01_SYS_Config_Global'][1][0], 'semestreAtivo');
  assert.equal(matrices['01_SYS_Config_Global'][1][1], '2027.1');

  // Zero-PII: nenhum SIAPE em 10_CAD_Docentes nem emailPessoal em 20_MAPA_Respostas_Form
  for (const row of matrices['10_CAD_Docentes'].slice(1)) {
    assert.equal(row[10], '', 'SIAPE deve permanecer vazio na Planilha Mestre');
  }
  const formHeaders = matrices['20_MAPA_Respostas_Form'][0];
  assert.equal(formHeaders.includes('emailPessoal'), false);
  const serializedFormBlob = JSON.stringify(matrices['20_MAPA_Respostas_Form']);
  assert.equal(serializedFormBlob.includes('pessoal.secreto@gmail.com'), false);
  assert.equal(serializedFormBlob.includes('adriana@id.uff.br'), true);

  // Fórmulas EN-US no Dashboard, Projeções e Concursos
  const kpiFormulas = matrices['00_DASHBOARD_MESTRE'].slice(1, 20).map((r) => r[3]);
  assert.ok(kpiFormulas.every((f) => f.startsWith('=')));
  assert.ok(matrices['15_PLAN_Projecoes'][1][7].startsWith('=IFERROR('));
  assert.ok(matrices['34_CONC_Candidatos_Barema'][1][13].startsWith('=IF('));
  assert.equal(matrices['34_CONC_Candidatos_Barema'][1][13].includes(';'), false);

  // Sanitização anti-formula-injection em células comuns
  assert.equal(sanitizeCellForSheetsUserEntered('=IMPORTXML("http://evil")', false), '\'=IMPORTXML("http://evil")');
  assert.equal(sanitizeCellForSheetsUserEntered('=COUNTA(A2:A)', true), '=COUNTA(A2:A)');

  // 4. Round-trip lossless via parseMasterDatabaseTabs
  const restored = parseMasterDatabaseTabs(matrices, INITIAL_STATE);
  assert.equal(restored.semestreAtivo, '2027.1');
  assert.equal(restored.qtdOptativasPlanejada, 8);
  assert.equal(restored.sheetIds.masterId, '1MASTER_TEST_SHEET_ID_XYZ');
  assert.equal(restored.docenteAliasMap?.['Carol Vazquez'], 'Ana Carolina Brandao Vazquez');
  assert.deepEqual(restored.docentesExcluidos, ['Docente Removido Teste']);
  assert.deepEqual(restored.salasExcluidas, ['SALA-999']);
  assert.deepEqual(restored.disciplinasExcluidas, ['SSN99999']);
  assert.equal(restored.docentes.length, enriched.docentes.length);
  assert.equal(restored.disciplinasCatalogo.length, enriched.disciplinasCatalogo.length);
  assert.equal(restored.salas.length, enriched.salas.length);
  assert.equal(restored.alocacoesGrade.length, enriched.alocacoesGrade.length);
  assert.equal(restored.projecoes.length, enriched.projecoes.length);
  assert.equal(restored.filaOptativas.length, enriched.filaOptativas.length);
  assert.equal(restored.sei.length, enriched.sei.length);
  assert.equal(restored.sei[0].arquivado, true);
  assert.equal(restored.sei[0].dataArquivamento, '2026-12-04');
  assert.equal(restored.sei[0].historico.length, 1);
  assert.equal(restored.dtsPublicacoes?.[0].controle, 'EM CONSTRUÇÃO');
  assert.equal(restored.gedocDocumentos?.length, 1);
  assert.equal(restored.gedocDocumentos?.[0].campos.destinatario, 'Direção ESS');
  assert.equal(restored.concursosCertames?.length, enriched.concursosCertames?.length);
  assert.equal(restored.concursosCertames?.[0].fases.length, 8);
  assert.equal(restored.concursosCertames?.[0].candidatos.length, enriched.concursosCertames?.[0].candidatos.length);
  assert.equal(restored.patrimonioBens?.some((b) => b.id === 'PAT-INVALIDO'), false);
  assert.equal(restored.patrimonioCompras?.length, enriched.patrimonioCompras?.length);
  assert.equal(restored.manuaisVivos.length, enriched.manuaisVivos.length);
  assert.equal(restored.checklists.length, enriched.checklists.length);
  assert.equal(restored.accessControl?.keys.length, 1);
  assert.equal(restored.accessControl?.keys[0].hashHex, keyRec.hashHex);
  assert.equal(restored.respostasFormulario[0].pesquisa?.titulo, 'Núcleo Teste');
  assert.equal(restored.respostasFormulario[0].emailPessoal, undefined);

  // 5. Gerador MasterCode.gs Apps Script
  const gs = buildMasterAppsScriptCode(enriched);
  assert.ok(gs.includes('1MASTER_TEST_SHEET_ID_XYZ'));
  assert.ok(gs.includes('inicializarPlanilhaMestreSSN'));
  assert.ok(gs.includes('auditarIntegridadeBancoMestre'));
  assert.ok(gs.includes('criarBackupIntegralDrive'));
  assert.ok(gs.includes('function doGet(e)'));
  assert.ok(gs.includes('function doPost(e)'));
  assert.ok(gs.includes('37_PAT_Lista_Compras'));
});

test('unifyCadastrosFromWorkspace e ensureUniqueDocentes evitam e reparam colisões de IDs DOC-WS-62..72', () => {
  // Simula cenário em que existiam registros com sufixos altos (62, 63, 65, 66, 67, 68, 72)
  // enquanto a lista total tinha menos itens (< 62), o que antes fazia docMap.size + 1 colidir.
  const sparseExisting = INITIAL_STATE.docentes.slice(0, 45).map((d, idx) => {
    const highNums = [62, 63, 65, 66, 67, 68, 72];
    if (idx < highNums.length) {
      return { ...d, id: `DOC-WS-${highNums[idx]}` };
    }
    return d;
  });

  const baseState: UnifiedOperationsState = {
    ...INITIAL_STATE,
    docentes: sparseExisting,
  };

  const incoming = Array.from({ length: 25 }, (_, i) => ({
    nome: `Docente Novo Teste ${i + 1}`,
    vinculo: 'efetivo' as const,
  }));

  const { nextState } = unifyCadastrosFromWorkspace(baseState, {
    origem: 'Google Sheets',
    docentes: incoming,
  });

  const ids = nextState.docentes.map((d) => d.id);
  const uniqueIds = new Set(ids);
  assert.equal(uniqueIds.size, ids.length, 'Todos os docentes devem possuir IDs estritamente únicos');

  // Testa autorreparo de estado legado corrompido que já contenha chaves duplicadas DOC-WS-62..72
  const corrupted = [
    ...INITIAL_STATE.docentes.slice(0, 7).map((d, i) => ({
      ...d,
      id: `DOC-WS-${[62, 63, 65, 66, 67, 68, 72][i]}`,
    })),
    {
      id: 'DOC-WS-62',
      nome: 'Docente Colidido Sessenta e Dois',
      vinculo: 'efetivo' as const,
      depto: 'Serviço Social - SSN',
      cargoGestao: 'nenhum' as const,
      ativo: true,
    },
    {
      id: 'DOC-WS-72',
      nome: 'Docente Colidido Setenta e Dois',
      vinculo: 'efetivo' as const,
      depto: 'Serviço Social - SSN',
      cargoGestao: 'nenhum' as const,
      ativo: true,
    },
  ];

  const repaired = ensureUniqueDocentes(corrupted);
  const repairedIds = repaired.map((d) => d.id);
  assert.equal(repaired.length, 9);
  assert.equal(new Set(repairedIds).size, 9, 'Autorreparo deve eliminar IDs duplicados DOC-WS-*');
});

test('Sincronização Planilha Mestre sem !A:AZ, fórmulas pt_BR, resize de 42 colunas e integração com planilhas vinculadas', async () => {
  // 1. Localização de fórmulas para pt_BR vs en_US e proteção >50k chars
  const f = `=IF(H2>65,"CRITICO, >65",IFERROR(F2/MAX(G2,1),0))`;
  assert.equal(
    localizeFormulaForSpreadsheetLocale(f, 'pt_BR'),
    `=IF(H2>65;"CRITICO, >65";IFERROR(F2/MAX(G2;1);0))`
  );
  assert.equal(localizeFormulaForSpreadsheetLocale(f, 'en_US'), f);
  const huge = 'X'.repeat(50500);
  const clamped = String(sanitizeCellForSheetsUserEntered(huge, false, 'pt_BR'));
  assert.ok(clamped.length < 50000);

  // 2. Formatação evita proteções duplicadas e respeita limites da grade
  const matrices = serializeMasterDatabaseTabs(INITIAL_STATE);
  const sheetIdsMap: Record<string, number> = {};
  const gridByTitle: Record<string, { rowCount: number; columnCount: number }> = {};
  MASTER_SHEET_TABS.forEach((tab, idx) => {
    sheetIdsMap[tab] = idx + 1;
    gridByTitle[tab] = { rowCount: 1000, columnCount: tab === '20_MAPA_Respostas_Form' ? 42 : 26 };
  });
  const existingProtected = new Set<number>([1, 2, 3]);
  const fmtReqs = buildMasterSpreadsheetFormattingRequests(sheetIdsMap, matrices, {
    existingProtectedSheetIds: existingProtected,
    sheetGridByTitle: gridByTitle,
  });
  const addedProtectedIds = fmtReqs
    .map((r) => (r as { addProtectedRange?: { protectedRange?: { range?: { sheetId?: number } } } }).addProtectedRange?.protectedRange?.range?.sheetId)
    .filter((id): id is number => id !== undefined);
  assert.equal(addedProtectedIds.includes(1), false, 'Não deve duplicar proteção na aba 1');
  assert.equal(addedProtectedIds.includes(2), false, 'Não deve duplicar proteção na aba 2');

  // 3. Mock Google Sheets API v4 para testar pushMasterDatabaseToSheet e pullMasterDatabaseFromSheet
  const recordedCalls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init?.method || 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    recordedCalls.push({ url, method, body });

    if (url.includes('fields=properties(title,locale)')) {
      return new Response(
        JSON.stringify({
          properties: { title: 'Planilha Mestre Teste', locale: 'pt_BR' },
          sheets: MASTER_SHEET_TABS.map((title, idx) => ({
            properties: {
              sheetId: idx + 1,
              title,
              gridProperties: { rowCount: 1000, columnCount: 26 },
            },
            protectedRanges: title === '00_DASHBOARD_MESTRE' ? [{ range: { sheetId: idx + 1 } }] : [],
          })),
        }),
        { status: 200 }
      );
    }
    if (url.includes('fields=properties.title,sheets.properties.title')) {
      return new Response(
        JSON.stringify({
          properties: { title: 'Planilha Mestre Teste' },
          sheets: MASTER_SHEET_TABS.map((title) => ({ properties: { title } })),
        }),
        { status: 200 }
      );
    }
    if (url.includes('/values:batchGet')) {
      const qs = new URL(url).searchParams;
      const requestedRanges = qs.getAll('ranges');
      const valueRanges = requestedRanges.map((r) => {
        const cleanTab = r.replace(/^'|'$/g, '').replace(/''/g, "'") as keyof typeof matrices;
        return { range: r, values: matrices[cleanTab] || [] };
      });
      return new Response(JSON.stringify({ valueRanges }), { status: 200 });
    }
    return new Response(JSON.stringify({ ok: true, replies: [] }), { status: 200 });
  }) as typeof fetch;

  try {
    const pushRes = await pushMasterDatabaseToSheet('fake-token', '1MASTER_MOCK_ID_1234', INITIAL_STATE);
    assert.equal(pushRes.tabsWritten, 38);

    // Garante que nenhuma requisição usou !A:AZ
    assert.equal(
      recordedCalls.some((c) => c.url.includes('A:AZ') || JSON.stringify(c.body || {}).includes('A:AZ')),
      false,
      'Nenhuma chamada deve enviar !A:AZ'
    );

    // Garante resize da aba 20_MAPA_Respostas_Form (42 colunas) ANTES do batchClear
    const structCallIdx = recordedCalls.findIndex(
      (c) => c.url.includes(':batchUpdate') && JSON.stringify(c.body || {}).includes('updateSheetProperties')
    );
    const clearCallIdx = recordedCalls.findIndex((c) => c.url.includes('/values:batchClear'));
    assert.ok(structCallIdx >= 0 && clearCallIdx > structCallIdx, 'Deve expandir colunas para 42 antes do batchClear');
    assert.ok(
      JSON.stringify(recordedCalls[structCallIdx].body).includes('"columnCount":42'),
      'Aba 20_MAPA_Respostas_Form deve ser redimensionada para 42 colunas'
    );

    // Garante fórmulas adaptadas para pt_BR (;) nos lotes values:batchUpdate
    const writeCalls = recordedCalls.filter((c) => c.url.includes('/values:batchUpdate'));
    assert.equal(writeCalls.length, 4, '38 abas devem ser gravadas em 4 lotes seguros');
    assert.ok(
      JSON.stringify(writeCalls[0].body).includes(`=COUNTIF('10_CAD_Docentes'!G2:G;\\"SIM\\")`),
      'Fórmulas do Dashboard devem usar ; quando locale for pt_BR'
    );

    // Testa pullMasterDatabaseFromSheet sem !A:AZ
    recordedCalls.length = 0;
    const pullRes = await pullMasterDatabaseFromSheet('fake-token', '1MASTER_MOCK_ID_1234', INITIAL_STATE);
    assert.equal(pullRes.tabsReadCount, 38);
    assert.equal(
      recordedCalls.some((c) => decodeURIComponent(c.url).includes('A:AZ')),
      false,
      'Leitura da Planilha Mestre não deve usar !A:AZ'
    );
    assert.equal(pullRes.nextState.alocacoesGrade.length, INITIAL_STATE.alocacoesGrade.length);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 4. Consolidação unificada (mergeLinkedSpreadsheetsIntoState) e fluxo completo integrate/distribute
  const mergedFromLinked = mergeLinkedSpreadsheetsIntoState(
    INITIAL_STATE,
    {
      seiId: {
        Página1: [
          ['Número', 'Interessado', 'Tipo', 'Assunto', 'Situação'],
          ['23069.999999/2026-01', 'Departamento SSN', 'Memorando', 'Integração Teste', 'Em análise'],
        ],
      },
    },
    'chefia@id.uff.br'
  );
  assert.equal(mergedFromLinked.nextState.sei[0].numero, '23069.999999/2026-01');
  assert.ok(mergedFromLinked.importedSummaries.some((s) => s.includes('SEI')));

  // Verifica que integrateAllProjectSheetsWithMaster e distributeMasterToLinkedSheets estão exportados e utilizáveis,
  // e que MasterCode.gs inclui as rotinas bidirecionais
  assert.equal(typeof integrateAllProjectSheetsWithMaster, 'function');
  assert.equal(typeof distributeMasterToLinkedSheets, 'function');
  const masterScript = buildMasterAppsScriptCode(INITIAL_STATE);
  assert.ok(masterScript.includes('sincronizarTodasPlanilhasParaMestre'));
  assert.ok(masterScript.includes('propagarMestreParaPlanilhasVinculadas'));
  assert.ok(masterScript.includes("action === 'syncFromLinkedSheets'"));
  assert.ok(masterScript.includes("action === 'pushToLinkedSheets'"));
});

test('Plenárias 2026 parser (resumos, colunas vazias, Zero-PII SIAPE e SUBSTITUTO) e chave RBAC vinculada a e-mail', async () => {
  const parsed = parsePlenariasSheetTabs({
    'Lista 2026': [
      ['PRESENÇAS', '32', '28', '', '25'],
      ['FALTAS', '4', '5', '', '2'],
      ['AUSÊNCIA JUSTIFICADA', '3', '4', '', '1'],
      ['FALTAS TOTAIS', '7', '9', '', '3'],
      ['DOCENTE', 'MARÇO - 11.03.2026', 'ABRIL - 08.04.2026', '', 'AGOSTO - 12.06.2026'],
      ['Adriana Ramos (SIAPE 1234567)', 'PRESENTE', 'AUSENTE', '', 'JUSTIFICADA'],
      ['Ana Paula Ornellas Mauriel', 'PRESENTE', 'PRESENTE', '', 'PRESENTE'],
      ['SUBSTITUTO', '', '', '', ''],
      ['Carol Vazquez (SIAPE 9876543)', 'PRESENTE', 'PRESENTE', '', 'AUSENTE'],
      ['', '', '', '', ''],
    ],
  });

  assert.ok(parsed['2026'], 'Ano 2026 deve ser detectado mesmo em aba com nome "Lista 2026"');
  assert.equal(parsed['2026'].datas.length, 3, 'Coluna em branco não deve interromper varredura de reuniões');
  assert.equal(parsed['2026'].docentes.length, 3, 'Deve conter 2 efetivos + 1 substituto sem linhas de resumo ou vazias');
  assert.ok(
    parsed['2026'].docentes.every((m) => !/siape/i.test(m.nome)),
    'Zero-PII: nenhum nome pode manter sufixo SIAPE'
  );
  const sub = parsed['2026'].docentes.find(
    (m) => m.nome.includes('Ana Carolina') || m.nome.includes('Carol Vazquez')
  );
  assert.ok(sub?.substituto, 'Docente abaixo de SUBSTITUTO deve ser marcado como substituto');
  assert.equal(sub?.nome, 'Ana Carolina Brandao Vazquez', 'Alias Carol Vazquez deve ser canonicalizado');

  // RBAC com nome + e-mail @id.uff.br
  const keyEmail = await createAccessKeyRecord({
    label: 'Comissão Planejamento Teste',
    role: 'comissao_planejamento',
    secret: 'com-2027-ok',
    docenteNome: 'Adriana Ramos',
    email: 'adriana.ramos@id.uff.br',
  });
  const wrongEmail = await verifyAccessKey('com-2027-ok', [keyEmail], [], '2026-12-23', 'outro@id.uff.br');
  assert.equal(wrongEmail.ok, false, 'E-mail divergente deve ser bloqueado');
  const rightEmail = await verifyAccessKey('com-2027-ok', [keyEmail], [], '2026-12-23', 'Adriana.Ramos@id.uff.br');
  assert.equal(rightEmail.ok, true, 'E-mail correspondente (case-insensitive) deve liberar o perfil');
});

test('DTS preserva SIAPE ao ordenar Presidente no topo e ao filtrar por SIAPE', () => {
  const membros = [
    'Adriana Ramos - SIAPE 1112223 (Membro)',
    'Monica de Castro Maia Senna - SIAPE 4445556 (Presidente)',
  ].join('\n');
  const ordenado = sortPresidenteNoTopo(membros);
  const linhas = ordenado.split('\n');
  assert.ok(linhas[0].includes('Monica') && linhas[0].includes('SIAPE 4445556'));
  assert.ok(linhas[1].includes('Adriana') && linhas[1].includes('SIAPE 1112223'));

  const found = filterDtsRegistros(
    [
      {
        id: 'DTS-SIAPE-1',
        dts: 'DTS SSN Nº 10/2026',
        assunto: 'Comissão Teste',
        interessado: 'SSN',
        membros: ordenado,
        controle: 'EM CONSTRUÇÃO',
      },
    ],
    '4445556',
    'TODOS'
  );
  assert.equal(found.length, 1);
});

test('Plenárias desativação por data com Fim de Contrato / Aposentadoria / Remoção exclui do próximo ano', () => {
  const st = desativarDocentePlenaria(
    {
      ...INITIAL_STATE,
      plenarias: {
        '2026': {
          ano: '2026',
          datas: ['MARÇO - 10.03.2026', 'ABRIL - 08.04.2026', 'MAIO - 13.05.2026'],
          docentes: [
            { nome: 'Adriana Ramos', substituto: false, presencas: { 'MARÇO - 10.03.2026': 'PRESENTE' } },
            { nome: 'Ethiene da Purificacao dos Anjos Santos', substituto: true, presencas: { 'MARÇO - 10.03.2026': 'PRESENTE' } },
          ],
        },
      },
    },
    '2026',
    'Ethiene da Purificacao dos Anjos Santos',
    'Fim de Contrato',
    'ABRIL - 08.04.2026'
  );
  const eth = st.plenarias['2026'].docentes[1];
  assert.equal(eth.presencas['MARÇO - 10.03.2026'], 'PRESENTE');
  assert.equal(eth.presencas['ABRIL - 08.04.2026'], 'FIM DE CONTRATO');
  assert.equal(eth.presencas['MAIO - 13.05.2026'], 'FIM DE CONTRATO');

  const rep = replicarPlenariaProximoAno(st.plenarias, '2026', '2027', st.docentes, st.docenteAliasMap);
  assert.equal(rep.incluidos, 1);
  assert.equal(rep.nextPlenarias['2027'].docentes.length, 1);
  assert.equal(rep.nextPlenarias['2027'].docentes[0].nome, 'Adriana Ramos');
});

test('Afastamentos & Licenças equaliza nomes curtos para nomes completos e ignora Afastamentos_Mestre_Sync', () => {
  const docentes = [
    { nome: 'Emilie Faedo della Giustina' },
    { nome: 'Ebe Campinha dos Santos' },
    { nome: 'Luci Faria Pinheiro' },
    { nome: 'Lenaura de Vasconcelos Costa Lobato' },
    { nome: 'Tathiana Meyre da Silva Gomes' },
    { nome: 'Joao Bosco Hora Gois' },
    { nome: 'Maria Cristina Paulo Rodrigues' },
  ];

  assert.equal(resolverNomeDocenteCompleto('Emilie Giustina', docentes), 'Emilie Faedo della Giustina');
  assert.equal(resolverNomeDocenteCompleto('Ebe Santos', docentes), 'Ebe Campinha dos Santos');
  assert.equal(resolverNomeDocenteCompleto('Luci Pinheiro', docentes), 'Luci Faria Pinheiro');
  assert.equal(resolverNomeDocenteCompleto('Lenaura Lobato', docentes), 'Lenaura de Vasconcelos Costa Lobato');
  assert.equal(resolverNomeDocenteCompleto('Tathiana Gomes', docentes), 'Tathiana Meyre da Silva Gomes');
  assert.equal(resolverNomeDocenteCompleto('Joao Gois', docentes), 'Joao Bosco Hora Gois');
  assert.equal(resolverNomeDocenteCompleto('Maria Cristina Paulo', docentes), 'Maria Cristina Paulo Rodrigues');
  assert.equal(resolverNomeDocenteCompleto('Emilie Della', docentes), 'Emilie Faedo della Giustina');

  const parsed = parseAfastamentosSheetTabs(
    {
      Afastamentos_Mestre_Sync: [
        ['Docente', 'Tipo', 'Início', 'Término', 'Status'],
        ['Registro Fantasma', 'Doutorado', '01/01/2026', '31/12/2026', 'Ativo'],
      ],
      '2026': [
        ['Docente', 'Tipo', 'Início', 'Término', 'Instituição', 'Status'],
        ['Emilie Giustina', 'Pós-Doutorado', '01/03/2026', '30/11/2026', 'UERJ', 'Ativo'],
        ['Emilie Faedo della Giustina', 'Pós-Doutorado', '01/03/2026', '30/11/2026', 'UERJ', 'Ativo'],
        ['Luci Pinheiro', 'Licença Capacitação', '01/09/2026', '30/11/2026', 'UFF', 'Programado'],
      ],
    },
    undefined,
    docentes
  );
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].docenteNome, 'Emilie Faedo della Giustina');
  assert.equal(parsed[1].docenteNome, 'Luci Faria Pinheiro');

  const matrix = serializeAfastamentosToMatrix(
    [{ ...parsed[0], docenteNome: 'Emilie Giustina' }],
    undefined,
    docentes
  );
  assert.equal(matrix[1][1], 'Emilie Faedo della Giustina');
});

test('Evoluções 1–17: normalização de disciplinas, ementas deduplicadas, licenças, >4 turmas, Sistemas UFF, 2 setores e manual 7 seções', () => {
  // Normalização de nome/código e comparação insensível a acento/caixa/espaço
  assert.equal(normalizarNomeDisciplina('  calculo   ii '), 'Calculo II');
  assert.equal(
    normalizarNomeDisciplina('FUNDAMENTOS DE SERVIÇO SOCIAL EM DEBATE'),
    'Fundamentos de Serviço Social em Debate'
  );
  assert.equal(normalizarNomeDisciplina('estagio supervisionado i-b'), 'Estagio Supervisionado I-B');
  assert.equal(normalizarCodigoDisciplina('ssn291'), 'SSN00291');
  assert.equal(
    compararNomeDisciplina('Cálculo  II', 'calculo ii'),
    true
  );

  // Automapeamento normalizado de Ementas (sem duplicatas, preservando "Sim")
  const gradeSample = [
    {
      id: 'G1',
      semestre: '2027.1',
      docenteId: 'DOC-1',
      docenteNome: 'Adriana Ramos',
      disciplinaCodigo: 'ssn291',
      disciplinaNome: 'POLITICA SOCIAL i',
      turma: 'a1',
      dia: 'SEG' as DiaSemana,
      horario: '14:00-16:00',
      turno: 'Tarde' as const,
      chSemanal: 4 as const,
      salaId: 'SALA-516',
      alunosPrevistos: 35,
      isOptativa: false,
    },
    {
      id: 'G2',
      semestre: '2027.1',
      docenteId: 'DOC-1',
      docenteNome: 'Adriana Ramos',
      disciplinaCodigo: 'SSN00291',
      disciplinaNome: 'politica social  I',
      turma: 'A1',
      dia: 'TER' as DiaSemana,
      horario: '14:00-16:00',
      turno: 'Tarde' as const,
      chSemanal: 4 as const,
      salaId: 'SALA-516',
      alunosPrevistos: 35,
      isOptativa: false,
    },
    {
      id: 'G3',
      semestre: '2027.1',
      docenteId: 'DOC-1',
      docenteNome: 'Adriana Ramos',
      disciplinaCodigo: 'SSN00292',
      disciplinaNome: 'SERVIÇO SOCIAL EM DEBATE',
      turma: 'B1',
      dia: 'QUA' as DiaSemana,
      horario: '14:00-16:00',
      turno: 'Tarde' as const,
      chSemanal: 4 as const,
      salaId: 'SALA-516',
      alunosPrevistos: 35,
      isOptativa: false,
    },
  ];
  const ementasExistentes = [
    {
      id: 'E1',
      semestre: '2027.1',
      coddisc: 'ssn291',
      nomedisc: 'politica social i',
      turma: 'a1',
      docente: 'Adriana Ramos',
      enviou: 'Sim' as const,
      modelo: 'Sim' as const,
    },
    {
      id: 'E2',
      semestre: '2027.1',
      coddisc: 'SSN00291',
      nomedisc: 'POLITICA SOCIAL I',
      turma: 'A1',
      docente: 'Adriana Ramos',
      enviou: 'Não' as const,
      modelo: 'Não' as const,
    },
  ];
  const autoMap = automapearEmentasNormalizadas(ementasExistentes, gradeSample, '2027.1');
  assert.equal(autoMap.totalGradeUnico, 2);
  assert.equal(autoMap.duplicatasRemovidas, 1);
  assert.equal(autoMap.adicionadas, 1);
  const em291 = autoMap.nextEmentas.find((e) => e.coddisc === 'SSN00291');
  assert.ok(em291);
  assert.equal(em291!.enviou, 'Sim');
  assert.equal(em291!.nomedisc, 'Politica Social I');

  // Filtro de licenças na aba de possibilidades (apenas capacitação / pós-doc / especialização / doutorado)
  const filteredLic = filtrarLicencasPossibilidades([
    { id: 'L1', semestre: '2027.1', docente: 'A', modalidade: 'Licença Capacitação', ano: '2027', especificacao: '' },
    { id: 'L2', semestre: '2027.1', docente: 'B', modalidade: 'Pós-Doutorado', ano: '2027', especificacao: '' },
    { id: 'L3', semestre: '2027.1', docente: 'C', modalidade: 'Não se aplica', ano: '', especificacao: '' },
    { id: 'L4', semestre: '2027.1', docente: 'D', modalidade: 'Outra licença', ano: '2027', especificacao: 'Saúde' },
  ]);
  assert.deepEqual(
    filteredLic.map((l) => l.id),
    ['L1', 'L2']
  );

  // Detecção de nomes divergentes e docentes acima de 4 turmas
  const gradeAcimaLimite = [
    ...gradeSample,
    { ...gradeSample[2], id: 'G4', disciplinaCodigo: 'SSN00293', turma: 'A1' },
    { ...gradeSample[2], id: 'G5', disciplinaCodigo: 'SSN00294', turma: 'A1' },
    { ...gradeSample[2], id: 'G6', disciplinaCodigo: 'SSN00295', turma: 'A1' },
  ];
  const analise = analisarGradeNormalizacao(gradeAcimaLimite, '2027.1');
  assert.equal(analise.duplicatasNomes.length, 1);
  assert.equal(analise.docentesAcimaLimite.length, 1);
  assert.equal(analise.docentesAcimaLimite[0].totalTurmas, 6);

  // Sistemas UFF uff-01..12 todos em 'Sistemas UFF' e ativos; uff-13..16 preservados
  const uff12 = INITIAL_SISTEMAS_UFF_LINKS.slice(0, 12);
  assert.equal(uff12.length, 12);
  assert.ok(uff12.every((l) => l.cat === 'Sistemas UFF' && l.status === 'on'));
  assert.ok(INITIAL_SISTEMAS_UFF_LINKS.some((l) => l.id === 'uff-15' && l.cat === 'Acadêmico & Ensino'));
  assert.ok(INITIAL_SISTEMAS_UFF_LINKS.some((l) => l.id === 'uff-16' && l.cat === 'Gestão de Pessoas'));

  // Apenas 2 setores no Painel de Gestores
  const setores = new Set(INITIAL_STATE.checklists.map((c) => c.setor));
  assert.deepEqual(Array.from(setores).sort(), ['Chefia Departamental', 'Secretaria SSN']);

  // Manual vivo do Painel de Gestores com todas as 7 seções
  const manuais = buildLivingManualSections('2027.1', INITIAL_STATE);
  const manualGestores = manuais.find((m) => m.id === 'man-painel-gestores');
  assert.ok(manualGestores);
  assert.equal(manualGestores!.passos.length, 7);
});



