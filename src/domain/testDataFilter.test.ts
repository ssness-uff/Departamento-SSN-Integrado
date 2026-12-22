import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTestFreeText,
  isTestIdentityOrEmail,
  isTestRowForSheet,
} from './normalization';
import { parseMapaSpreadsheetTabs } from './mapaSheetsParser';
import {
  parseCadastroDocentesRows,
  parseSeiSheetMatrix,
} from './workspaceSheetsParsers';
import { INITIAL_STATE } from './seedData';

test('isTestRowForSheet filtra testes claros sem bloquear palavras reais em português', () => {
  const headers = ['Timestamp', 'Email', 'Semestre', 'Docente', 'Sugestão'];

  // Testes reais devem ser ignorados
  assert.equal(
    isTestRowForSheet(headers, ['2026-12-01', 'teste@id.uff.br', '2027.1', 'Ana Maria', '']),
    true
  );
  assert.equal(
    isTestRowForSheet(headers, ['2026-12-01', 'docente@id.uff.br', '2027.1', 'Docente Teste', '']),
    true
  );
  assert.equal(
    isTestRowForSheet(headers, ['2026-12-01', 'a@id.uff.br', '2028.1', 'Fulano de Tal', '']),
    true
  );
  assert.equal(
    isTestRowForSheet(headers, ['2026-12-01', 'a@id.uff.br', '2027.1', 'Maria Silva', 'Envio simulado pelo Laboratório de Testes']),
    true
  );
  assert.equal(isTestIdentityOrEmail('Simulação Protótipo · Estado e Direitos Sociais'), true);
  assert.equal(isTestFreeText('[TESTE] ignorar esta linha'), true);

  // Registros reais não podem ser descartados por falso positivo
  assert.equal(
    isTestRowForSheet(headers, ['2026-12-10', 'vazquez@id.uff.br', '2027.1', 'Ana Carolina Brandão Vazquez', 'Por exemplo, fazer um teste com aulas híbridas.']),
    false
  );
  assert.equal(
    isTestRowForSheet(headers, ['2026-12-10', 'joao@id.uff.br', '2027.1', 'João Mendes', 'Atestado médico e contestação de horário']),
    false
  );
  assert.equal(isTestIdentityOrEmail('Testemunha em comissão de sindicância'), false);
  assert.equal(isTestIdentityOrEmail('Protesto administrativo'), false);
});

test('parseMapaSpreadsheetTabs importa dados reais de 2027.1, exclui linhas de teste e mantém Zero-PII', () => {
  const rawTabs = {
    Identificacao: [
      ['Timestamp', 'E-mail', 'SIAPE', 'Semestre', 'Docente', 'Cargo', 'Licença prox. semestre'],
      ['2026-12-10T10:00:00Z', 'carol@id.uff.br', '1234567', '2027-01-01', 'Carol Vazquez', 'Coordenação', 'Capacitação'],
      ['2026-12-11T10:00:00Z', 'teste@id.uff.br', '9999999', '2028.1', 'Docente Real Engano', 'Nenhum', ''],
      ['2026-12-12T10:00:00Z', 'real@id.uff.br', '7654321', '2027.1', 'Fulano Teste', 'Nenhum', ''],
    ],
    Disciplinas: [
      ['Semestre', 'Docente', 'Codigo', 'Disciplina', 'Turno'],
      ['2027.1', 'Carol Vazquez', 'SSN00291', 'Fundamentos I-A', 'Noturno'],
      ['2027.1', 'Docente Teste', 'SSN00292', 'Disciplina Fake', 'Tarde'],
    ],
    Sugestoes: [
      ['Semestre', 'Docente', 'Sugestao'],
      ['2027.1', 'Carol Vazquez', 'Por exemplo, manter horário noturno nas quintas.'],
      ['2027.1', 'Carol Vazquez', 'Simulação Protótipo · ignorar'],
    ],
  };

  const baseState = {
    ...INITIAL_STATE,
    docentes: INITIAL_STATE.docentes.map((d) =>
      /ivan ducatti/i.test(d.nome) ? { ...d, ativo: false } : d
    ),
  };

  const summary = parseMapaSpreadsheetTabs(rawTabs, baseState);

  assert.equal(summary.skippedTestRows, 4);
  assert.equal(summary.semestreRecomendado, '2027.1');
  assert.equal(summary.counts.respostas, 1);
  assert.equal(summary.patch.respostasFormulario?.length, 1);
  assert.equal(summary.patch.respostasFormulario?.[0].semestre, '2027.1');
  assert.match(summary.patch.respostasFormulario?.[0].docenteNome || '', /Ana Carolina Brand[aã]o Vazquez/i);
  assert.equal(summary.counts.sugestoes, 1);

  // Zero-PII: nenhum e-mail/SIAPE pode vazar
  const serialized = JSON.stringify(summary.patch);
  assert.equal(serialized.includes('1234567'), false);
  assert.equal(serialized.includes('carol@id.uff.br'), false);
});

test('workspaceSheetsParsers ignora linhas de teste em Cadastros e SEI', () => {
  const docs = parseCadastroDocentesRows([
    ['Nome', 'Email', 'Vinculo', 'Ativo'],
    ['Docente Real UFF', 'real@id.uff.br', 'Efetivo', 'Sim'],
    ['Docente Teste', 'teste@id.uff.br', 'Efetivo', 'Sim'],
  ]);
  assert.equal(docs.length, 1);
  assert.equal(docs[0].nome, 'Docente Real UFF');

  const sei = parseSeiSheetMatrix([
    ['Numero', 'Tipo', 'Interessado', 'Situacao'],
    ['23069.123456/2026-01', 'Afastamento', 'Maria Real', 'Em andamento'],
    ['23069.000000/2026-99', 'Processo Teste', 'Fulano', 'Em andamento'],
  ]);
  assert.equal(sei.length, 1);
  assert.equal(sei[0].numero, '23069.123456/2026-01');
});
