import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_STATE } from './seedData';
import {
  avaliarCapacidadeEnsalamento2027,
  buildSugestoes20271,
  calcComFolga,
  computeRoomHeatmap,
  distribuirTurmasAutomaticamente,
  isCodigoExcluidoEnsalamento,
  parseHistoricoTurmasCsv,
  validarLoteEnsalamento,
} from './ensalamento2027';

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
