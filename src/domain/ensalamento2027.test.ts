import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_STATE } from './seedData';
import {
  avaliarCapacidadeEnsalamento2027,
  buildSugestoes20271,
  calcComFolga,
  computeDocenteHistoricoHighlights,
  computeResumoCriticoGrade,
  computeRoomHeatmap,
  DEFAULT_ENSALAMENTO_PARAMS,
  distribuirTurmasAutomaticamente,
  isCodigoExcluidoEnsalamento,
  parseHistoricoTurmasCsv,
  sugerirSalasAlivio,
  validarLoteEnsalamento,
} from './ensalamento2027';
import { applyFormularioSubmission, computeGradeConflicts } from './integration';

test('buildSugestoes20271 gera exatamente 73 sugestões sem conflitos nem códigos excluídos', () => {
  const sugestoes = buildSugestoes20271(INITIAL_STATE);
  assert.equal(sugestoes.length, 73);

  const val = validarLoteEnsalamento(sugestoes, INITIAL_STATE);
  assert.equal(val.roomConflicts.length, 0);
  assert.equal(val.docConflicts.length, 0);
  assert.equal(val.nonTuesday3xx.length, 0);
  assert.equal(val.excludedCodes.length, 0);
  assert.equal(val.bloqueado, 0);
  assert.equal(val.semSala, 0);

  // Exatamente 2 APERTOs (Ter 201 SSN00298 e Qui 201 SSN00321)
  assert.equal(val.aperto, 2);

  // Exatamente 3 sugestões de alívio 1-clique
  const alivios = sugestoes.filter((s) => Boolean(s.alivioSugerido));
  assert.equal(alivios.length, 3);
  assert.equal(alivios.some((a) => a.alivioSugerido?.tipo === 'trocar'), true);

  // Ivan Ducatti permanece sinalizado como inativo (nunca reativado automaticamente)
  const ivanRows = sugestoes.filter((s) => s.docenteNome.toLowerCase().includes('ivan ducatti'));
  assert.equal(ivanRows.length, 2);
  for (const r of ivanRows) {
    assert.equal(
      (r.alertasValidacao || []).some((m) => m.toLowerCase().includes('inativo')),
      true
    );
  }

  // A definir / concurso nunca inventam docenteId
  const placeholders = sugestoes.filter(
    (s) => s.docenteNome === 'A definir' || s.docenteNome.toUpperCase().includes('ORIUNDA DO CONCURSO')
  );
  assert.equal(placeholders.length, 14);
  for (const p of placeholders) {
    assert.equal(p.docenteId, '');
  }
});

test('avaliarCapacidadeEnsalamento2027 respeita +10%, APERTO, BLOQUEAR, AV<=60 e <=15 sem folga', () => {
  const sala312 = INITIAL_STATE.salas.find((s) => s.codigo === '312')!;

  // <=15 sem folga
  assert.equal(calcComFolga(15, 'SSN00317', { folgaPercentual: 15 }).comFolga, 15);
  assert.equal(calcComFolga(12, 'SSN00301', { folgaPercentual: 15 }).comFolga, 12);
  // >15 aplica folga 15%
  assert.equal(calcComFolga(55, 'SSN00298', { folgaPercentual: 15 }).comFolga, 64);

  // Sala 201 (51 lug., max10 = 56): base 55 / comFolga 64 => APERTO
  const avAperto = avaliarCapacidadeEnsalamento2027(
    { salaId: 'SALA-201', disciplinaCodigo: 'SSN00298', dia: 'Ter', alunosPrevistos: 55 },
    INITIAL_STATE.salas,
    { folgaPercentual: 15 }
  );
  assert.equal(avAperto.status, 'aperto');

  // Sala 201: base 57 > max10 (56) => BLOQUEAR
  const avBloq = avaliarCapacidadeEnsalamento2027(
    { salaId: 'SALA-201', disciplinaCodigo: 'SSN00298', dia: 'Ter', alunosPrevistos: 57 },
    INITIAL_STATE.salas,
    { folgaPercentual: 15 }
  );
  assert.equal(avBloq.status, 'bloqueado');

  // AV rígido 60 sem cadeiras extras
  const avHard = avaliarCapacidadeEnsalamento2027(
    { salaId: 'SALA-AV', disciplinaCodigo: 'SSN00291', dia: 'Seg', alunosPrevistos: 61 },
    INITIAL_STATE.salas,
    { folgaPercentual: 15 }
  );
  assert.equal(avHard.status, 'bloqueado');

  // Sala 312 (3xx) só terça e capacidade 20
  const av3xx = avaliarCapacidadeEnsalamento2027(
    { salaId: 'SALA-312', disciplinaCodigo: 'SSN00317', dia: 'Qua', alunosPrevistos: 15 },
    INITIAL_STATE.salas,
    { folgaPercentual: 15 }
  );
  assert.equal(av3xx.status, 'bloqueado');
  assert.equal(sala312.capacidade, 20);
});

test('isCodigoExcluidoEnsalamento exclui TCC, Estágio, Bloco O e GSI00253', () => {
  for (const cod of ['SSN00303', 'SSN00304', 'SSN00305', 'SSN00286', 'SSN00287', 'SSN00288', 'GHT00365', 'GSO00247', 'GSI00253']) {
    assert.equal(isCodigoExcluidoEnsalamento(cod), true, `${cod} deve ser excluído`);
  }
  assert.equal(isCodigoExcluidoEnsalamento('SSN00298'), false);
});

test('validarLoteEnsalamento detecta colisão de docente por alias (Gleyce Lima = Gleyce Figueiredo)', () => {
  const lote = [
    {
      id: 'T1',
      semestre: '2027.1',
      docenteId: '',
      docenteNome: 'Gleyce Lima',
      disciplinaCodigo: 'SSN00298',
      disciplinaNome: 'Política Social',
      turma: 'G1',
      dia: 'Seg' as const,
      horario: '18-22',
      turno: 'Noite' as const,
      chSemanal: 4 as const,
      salaId: 'SALA-201',
      alunosPrevistos: 40,
      isOptativa: false,
    },
    {
      id: 'T2',
      semestre: '2027.1',
      docenteId: '',
      docenteNome: 'Gleyce Figueiredo',
      disciplinaCodigo: 'SSN00306',
      disciplinaNome: 'Pensamento Social',
      turma: 'G2',
      dia: 'Seg' as const,
      horario: '18-22',
      turno: 'Noite' as const,
      chSemanal: 4 as const,
      salaId: 'SALA-203',
      alunosPrevistos: 40,
      isOptativa: false,
    },
  ];
  const val = validarLoteEnsalamento(lote, INITIAL_STATE);
  assert.equal(val.docConflicts.length > 0, true);
});

test('parseHistoricoTurmasCsv deduplica linhas e soma VRU + VVU', () => {
  const csv = [
    'SEMESTRE;CODIGO;DISCIPLINA;TURMA;INSCRITOS',
    '2026.1;SSN00298;Política Social;VRU;30',
    '2026.1;SSN00298;Política Social;VVU;25',
    '2026.1;SSN00298;Política Social;VVU;25',
  ].join('\n');
  const parsed = parseHistoricoTurmasCsv(csv);
  assert.equal(parsed.duplicadasRemovidas, 1);
  assert.equal(parsed.resumoPorDisciplina.length, 1);
  assert.equal(parsed.resumoPorDisciplina[0].totalInscritos, 55);
});

test('computeRoomHeatmap aponta Terça noite cheia e Sala 207 livre em 7 turnos', () => {
  const sugestoes = buildSugestoes20271(INITIAL_STATE);
  const heatmap = computeRoomHeatmap(sugestoes, INITIAL_STATE.salas);
  const terNoiteOcupadas = heatmap.filter((r) => (r.cells['Ter_N'] || 0) > 0 && r.codigo !== 'AV').length;
  assert.equal(terNoiteOcupadas, 17);

  const row207 = heatmap.find((r) => r.codigo === '207');
  assert.ok(row207);
  assert.equal(10 - row207!.total, 7);
});

test('distribuirTurmasAutomaticamente preserva alocações manuais fixas e evita AV quando há sala regular', () => {
  const sugestoes = distribuirTurmasAutomaticamente(
    [
      {
        disciplinaCodigo: 'SSN00298',
        disciplinaNome: 'Política Social',
        docenteNome: 'A definir',
        dia: 'Qua',
        horario: '14-18',
        alunosPrevistos: 40,
      },
    ],
    [
      {
        id: 'FIXA-1',
        semestre: '2027.1',
        docenteId: '',
        docenteNome: 'A definir',
        disciplinaCodigo: 'SSN00291',
        disciplinaNome: 'Fundamentos I',
        turma: 'A1',
        dia: 'Qua',
        horario: '14-18',
        turno: 'Tarde',
        chSemanal: 4,
        salaId: 'SALA-201',
        alunosPrevistos: 45,
        isOptativa: false,
      },
    ],
    INITIAL_STATE,
    '2027.1'
  );
  assert.equal(sugestoes.length, 1);
  assert.notEqual(sugestoes[0].salaId, 'SALA-201');
  assert.notEqual(sugestoes[0].salaId, 'SALA-AV');
  assert.equal(sugestoes[0].isSugestao, true);
});

test('calcComFolga suporta seletor folga (15%) vs comparecimento (85% + 10% extras) e <=15 sem margem', () => {
  const folga = calcComFolga(40, 'SSN00298', {
    ...DEFAULT_ENSALAMENTO_PARAMS,
    sizingMode: 'folga',
    folgaPercentual: 15,
  });
  assert.equal(folga.comFolga, 46);
  assert.equal(folga.semFolga, false);
  assert.equal(folga.formulaLabel, 'folga +15%');

  const comp = calcComFolga(40, 'SSN00298', {
    ...DEFAULT_ENSALAMENTO_PARAMS,
    sizingMode: 'comparecimento',
    comparecimentoPercentual: 85,
    extrasPosComparecimentoPercentual: 10,
  });
  assert.equal(comp.comFolga, 38); // Math.ceil(40 * 0.85 * 1.10) = Math.ceil(37.4)
  assert.equal(comp.semFolga, false);
  assert.equal(comp.formulaLabel, '85% comp. + 10% extras');

  const pequena = calcComFolga(12, 'SSN00317', {
    ...DEFAULT_ENSALAMENTO_PARAMS,
    sizingMode: 'comparecimento',
    comparecimentoPercentual: 85,
    extrasPosComparecimentoPercentual: 10,
  });
  assert.equal(pequena.comFolga, 12);
  assert.equal(pequena.semFolga, true);
});

test('computeGradeConflicts ignora placeholders/eventos/SEM-SALA, canonicaliza aliases e reduz INITIAL_STATE 2027.1 para 2 pares reais', () => {
  const sintetico = [
    {
      id: 'P1',
      semestre: '2027.1',
      docenteId: '',
      docenteNome: 'A definir',
      disciplinaCodigo: 'SSN00291',
      disciplinaNome: 'Fund I',
      turma: '',
      dia: 'Seg' as const,
      horario: '18-22',
      turno: 'Noite' as const,
      chSemanal: 4 as const,
      salaId: 'SEM-SALA',
      alunosPrevistos: 40,
      isOptativa: false,
    },
    {
      id: 'P2',
      semestre: '2027.1',
      docenteId: '',
      docenteNome: 'Profa. oriunda do concurso',
      disciplinaCodigo: 'SSN00292',
      disciplinaNome: 'Fund II',
      turma: '',
      dia: 'Seg' as const,
      horario: '18-22',
      turno: 'Noite' as const,
      chSemanal: 4 as const,
      salaId: 'SEM-SALA',
      alunosPrevistos: 40,
      isOptativa: false,
    },
    {
      id: 'P3',
      semestre: '2027.1',
      docenteId: '',
      docenteNome: 'Todos os docentes',
      disciplinaCodigo: 'EVENTO',
      disciplinaNome: 'Plenária',
      turma: '',
      dia: 'Seg' as const,
      horario: '18-22',
      turno: 'Noite' as const,
      chSemanal: 4 as const,
      salaId: 'SEM-SALA',
      alunosPrevistos: 50,
      isOptativa: false,
      isEvento: true,
    },
    {
      id: 'A1',
      semestre: '2027.1',
      docenteId: '',
      docenteNome: 'Carol Vazquez',
      disciplinaCodigo: 'SSN00298',
      disciplinaNome: 'Política Social',
      turma: '',
      dia: 'Qua' as const,
      horario: '14-18',
      turno: 'Tarde' as const,
      chSemanal: 4 as const,
      salaId: 'SALA-201',
      alunosPrevistos: 40,
      isOptativa: false,
    },
    {
      id: 'A2',
      semestre: '2027.1',
      docenteId: '',
      docenteNome: 'Ana Carolina Brandão Vazquez',
      disciplinaCodigo: 'SSN00306',
      disciplinaNome: 'Pensamento Social',
      turma: '',
      dia: 'Qua' as const,
      horario: '14-18',
      turno: 'Tarde' as const,
      chSemanal: 4 as const,
      salaId: 'SALA-203',
      alunosPrevistos: 40,
      isOptativa: false,
    },
  ];
  const resSint = computeGradeConflicts(sintetico, INITIAL_STATE.docenteAliasMap);
  assert.equal(resSint.uniquePairsCount, 1);
  assert.deepEqual(resSint.byTipoCounts, { sala: 0, docente: 1, periodo: 0 });

  const grade271 = INITIAL_STATE.alocacoesGrade.filter((a) => a.semestre === '2027.1');
  const resInitial = computeGradeConflicts(grade271, INITIAL_STATE.docenteAliasMap);
  assert.equal(resInitial.uniquePairsCount, 2);
  assert.deepEqual(resInitial.byTipoCounts, { sala: 1, docente: 1, periodo: 0 });

  const sugestoes = buildSugestoes20271(INITIAL_STATE);
  const resSug = computeGradeConflicts(sugestoes, INITIAL_STATE.docenteAliasMap);
  assert.equal(resSug.uniquePairsCount, 0);
  assert.deepEqual(resSug.byTipoCounts, { sala: 0, docente: 0, periodo: 0 });
});

test('applyFormularioSubmission cria demanda com SEM-SALA, sem código de turma fictício e nota de volume .2 vs .1', () => {
  const next1 = applyFormularioSubmission(INITIAL_STATE, {
    semestre: '2027.1',
    docenteId: 'DOC-001',
    docenteNome: 'Adriana Ramos',
    isSubstituto: false,
    disciplinasSelecionadas: [
      { codigo: 'SSN00291', nome: 'Fundamentos I', turno: 'Tarde', diaPreferido: 'Seg', horarioPreferido: '14:00–18:00' },
    ],
    interesseOptativa: false,
    observacoes: 'Teste 2027.1',
    origem: 'formulario-publico',
  });
  const added1 = next1.alocacoesGrade.find((a) => !INITIAL_STATE.alocacoesGrade.some((o) => o.id === a.id));
  assert.ok(added1);
  assert.equal(added1!.salaId, 'SEM-SALA');
  assert.equal(added1!.turma, '');
  assert.equal(added1!.alunosPrevistos, 48);

  const next2 = applyFormularioSubmission(INITIAL_STATE, {
    semestre: '2027.2',
    docenteId: 'DOC-001',
    docenteNome: 'Adriana Ramos',
    isSubstituto: false,
    disciplinasSelecionadas: [
      { codigo: 'SSN00291', nome: 'Fundamentos I', turno: 'Noite', diaPreferido: 'Ter', horarioPreferido: '18:00–22:00' },
    ],
    interesseOptativa: false,
    observacoes: 'Teste 2027.2',
    origem: 'formulario-publico',
  });
  const added2 = next2.alocacoesGrade.find((a) => !INITIAL_STATE.alocacoesGrade.some((o) => o.id === a.id));
  assert.ok(added2);
  assert.equal(added2!.salaId, 'SEM-SALA');
  assert.equal(added2!.turma, '');
  assert.equal(added2!.alunosPrevistos, 58);
});

test('computeDocenteHistoricoHighlights retorna apenas avisos informativos sem mutar o estado', () => {
  const beforeLen = INITIAL_STATE.alocacoesGrade.length;
  const beforeSnapshot = JSON.stringify(INITIAL_STATE.alocacoesGrade.slice(0, 5));
  const highlights = computeDocenteHistoricoHighlights(INITIAL_STATE, '2027.1');
  assert.ok(highlights.length > 0);
  assert.ok(highlights.every((h) => h.tipo === 'repeticao' || h.tipo === 'novo_pedido'));
  assert.equal(INITIAL_STATE.alocacoesGrade.length, beforeLen);
  assert.equal(JSON.stringify(INITIAL_STATE.alocacoesGrade.slice(0, 5)), beforeSnapshot);
});

test('deficitFolga, sugerirSalasAlivio e computeResumoCriticoGrade destacam APERTO e evitam choques', () => {
  // Sala 201 (51 lug., max10 = 56): base 55 / folga 64 => APERTO com déficit de 8
  const avAperto = avaliarCapacidadeEnsalamento2027(
    { salaId: 'SALA-201', disciplinaCodigo: 'SSN00298', dia: 'Qui', alunosPrevistos: 55 },
    INITIAL_STATE.salas,
    { folgaPercentual: 15 }
  );
  assert.equal(avAperto.status, 'aperto');
  assert.equal(avAperto.deficitFolga, 8);
  assert.equal(avAperto.folgaRestante, -8);
  assert.equal(avAperto.severidadeRank, 2);

  // Turma confirmada em APERTO na Quinta 18-22 na 201; 207 ocupada no mesmo horário não pode ser sugerida
  const turmaAperto = {
    id: 'AL-APERTO-1',
    semestre: '2027.1',
    docenteId: 'DOC-001',
    docenteNome: 'Docente Teste',
    disciplinaCodigo: 'SSN00321',
    disciplinaNome: 'Universidade e produção do conhecimento',
    turma: 'A1',
    dia: 'Qui' as const,
    horario: '18-22',
    turno: 'Noite' as const,
    chSemanal: 4 as const,
    salaId: 'SALA-201',
    alunosPrevistos: 55,
    isOptativa: false,
  };
  const ocupando207 = {
    ...turmaAperto,
    id: 'AL-OCUPA-207',
    docenteId: 'DOC-002',
    docenteNome: 'Outro Docente',
    disciplinaCodigo: 'SSN00298',
    salaId: 'SALA-207',
    alunosPrevistos: 50,
  };

  const alivios = sugerirSalasAlivio(
    turmaAperto,
    [turmaAperto, ocupando207],
    INITIAL_STATE.salas,
    { folgaPercentual: 15 },
    5
  );
  assert.ok(alivios.length > 0);
  // Não pode sugerir sala ocupada (207) nem sala 3xx fora de terça-feira
  assert.equal(alivios.some((s) => s.salaId === 'SALA-207'), false);
  assert.equal(alivios.some((s) => /^3\d{2}$/.test(s.salaCodigo)), false);
  // Deve ordenar por melhor score (sem bloqueio)
  for (let i = 1; i < alivios.length; i++) {
    assert.ok(alivios[i - 1].score >= alivios[i].score);
  }

  // Resumo crítico agrega déficit máximo e turmas em choque
  const val = validarLoteEnsalamento([turmaAperto, ocupando207], INITIAL_STATE, { folgaPercentual: 15 });
  const resumo = computeResumoCriticoGrade(val, new Set(['AL-APERTO-1']));
  assert.equal(resumo.aperto, 1);
  assert.equal(resumo.maiorDeficitFolga, 8);
  assert.equal(resumo.choquesTurmas, 1);
  assert.ok(resumo.turmasComAlerta >= 1);
});
