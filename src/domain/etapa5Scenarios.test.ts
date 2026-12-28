import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  avaliarCapacidadeAlocacao,
  gerarCodigoTurmaOptativa,
  getDisciplinasVisiveisCatalogo,
  normalizeDocenteCodigosTurma,
} from './integration';
import { avaliarCapacidadeEnsalamento2027 } from './ensalamento2027';
import { INITIAL_STATE } from './seedData';
import type { AlocacaoGrade } from './types';

function createGasMockEnv(opts?: {
  activeEmail?: string;
  effectiveEmail?: string;
  webhookToken?: string;
  lockShouldFail?: boolean;
}) {
  const props = new Map<string, string>();
  if (opts?.webhookToken) {
    props.set('SSN_WEBHOOK_TOKEN', opts.webhookToken);
  }
  const cacheMap = new Map<string, string>();
  const sheets = new Map<string, { rows: any[][]; clears: number; writes: number }>();
  let openCalls = 0;

  const makeSheet = (name: string) => {
    const entry = sheets.get(name) || { rows: [], clears: 0, writes: 0 };
    sheets.set(name, entry);
    return {
      getName: () => name,
      getLastRow: () => entry.rows.length,
      getLastColumn: () => (entry.rows[0] ? entry.rows[0].length : 0),
      setFrozenRows: () => {},
      clearContents: () => {
        entry.clears += 1;
        entry.rows = [];
      },
      getDataRange: () => ({
        getValues: () => entry.rows.map((r) => [...r]),
        getDisplayValues: () => entry.rows.map((r) => r.map((v) => String(v ?? ''))),
      }),
      getRange: (row: number, col: number, numRows = 1, numCols = 1) => ({
        getValues: () => {
          const out: any[][] = [];
          for (let r = 0; r < numRows; r++) {
            const src = entry.rows[row - 1 + r] || [];
            const line: any[] = [];
            for (let c = 0; c < numCols; c++) {
              line.push(src[col - 1 + c] ?? '');
            }
            out.push(line);
          }
          return out;
        },
        setValues: (vals: any[][]) => {
          entry.writes += 1;
          for (let r = 0; r < vals.length; r++) {
            const idx = row - 1 + r;
            if (!entry.rows[idx]) entry.rows[idx] = [];
            for (let c = 0; c < vals[r].length; c++) {
              entry.rows[idx][col - 1 + c] = vals[r][c];
            }
          }
        },
        setValue: (val: any) => {
          entry.writes += 1;
          const idx = row - 1;
          if (!entry.rows[idx]) entry.rows[idx] = [];
          entry.rows[idx][col - 1] = val;
        },
      }),
    };
  };

  const masterSs = {
    getId: () => 'MASTER_TEST_ID',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/MASTER_TEST_ID',
    getSpreadsheetLocale: () => 'pt_BR',
    getSheetByName: (name: string) => (sheets.has(name) ? makeSheet(name) : null),
    insertSheet: (name: string) => makeSheet(name),
  };

  const jsonOutput = (payload: string) => ({
    __kind: 'json',
    text: payload,
    setMimeType() {
      return this;
    },
    getContent() {
      return this.text;
    },
  });

  const htmlOutput = (html: string) => ({
    __kind: 'html',
    html,
    setTitle() {
      return this;
    },
    setXFrameOptionsMode() {
      return this;
    },
    addMetaTag() {
      return this;
    },
    getContent() {
      return this.html;
    },
  });

  const sandbox: any = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    isNaN,
    Logger: { log: () => {} },
    Session: {
      getActiveUser: () => ({ getEmail: () => opts?.activeEmail ?? '' }),
      getEffectiveUser: () => ({ getEmail: () => opts?.effectiveEmail ?? 'ssn.ess@id.uff.br' }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props.get(k) ?? null,
        setProperty: (k: string, v: string) => {
          props.set(k, String(v));
        },
        deleteProperty: (k: string) => {
          props.delete(k);
        },
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k: string) => cacheMap.get(k) ?? null,
        getAll: (keys: string[]) => {
          const out: Record<string, string> = {};
          keys.forEach((k) => {
            if (cacheMap.has(k)) out[k] = cacheMap.get(k)!;
          });
          return out;
        },
        put: (k: string, v: string) => {
          cacheMap.set(k, String(v));
        },
        putAll: (obj: Record<string, string>) => {
          Object.entries(obj).forEach(([k, v]) => cacheMap.set(k, String(v)));
        },
        removeAll: (keys: string[]) => {
          keys.forEach((k) => cacheMap.delete(k));
        },
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          if (opts?.lockShouldFail) throw new Error('Lock timeout');
        },
        tryLock: () => !opts?.lockShouldFail,
        releaseLock: () => {},
      }),
    },
    SpreadsheetApp: {
      openById: () => {
        openCalls += 1;
        return masterSs;
      },
      getActiveSpreadsheet: () => {
        openCalls += 1;
        return masterSs;
      },
      flush: () => {},
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt: string) => jsonOutput(txt),
    },
    HtmlService: {
      XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' },
      createHtmlOutput: (html: string) => htmlOutput(html),
      createTemplateFromFile: () => {
        throw new Error('<script>alert("xss")</script>');
      },
    },
  };

  vm.createContext(sandbox);
  for (const fname of ['Setup.gs', 'Database.gs', 'Código.gs']) {
    const code = fs.readFileSync(path.resolve(process.cwd(), 'gas_app', fname), 'utf8');
    vm.runInContext(code, sandbox, { filename: fname });
  }

  return {
    sandbox,
    sheets,
    getOpenCalls: () => openCalls,
  };
}

test('Cenários 1–6 e 12: segurança fail-closed em doGet, doPost e RPCs + escape XSS no erro', () => {
  const { sandbox } = createGasMockEnv({
    activeEmail: '',
    effectiveEmail: 'ssn.ess@id.uff.br',
    webhookToken: 'tok-secreto-123',
  });

  // 1. Anônimo tenta doGet?action=snapshot
  const rSnap = JSON.parse(sandbox.doGet({ parameter: { action: 'snapshot' } }).getContent());
  assert.equal(rSnap.ok, false);
  assert.equal(rSnap.forbidden, true);

  // 2. Anônimo tenta doGet?action=db&key=DB07
  const rDb = JSON.parse(sandbox.doGet({ parameter: { action: 'db', key: 'DB07' } }).getContent());
  assert.equal(rDb.ok, false);
  assert.equal(rDb.forbidden, true);

  // 3. doPost sem token tenta syncFullState
  const rPostNoTok = JSON.parse(
    sandbox.doPost({ parameter: {}, postData: { contents: JSON.stringify({ action: 'syncFullState', state: {} }) } }).getContent()
  );
  assert.equal(rPostNoTok.ok, false);
  assert.equal(rPostNoTok.forbidden, true);

  // 4. doPost com token errado tenta delete
  const rPostBadTok = JSON.parse(
    sandbox
      .doPost({
        parameter: {},
        postData: { contents: JSON.stringify({ action: 'delete', token: 'errado', dbKey: 'DB03', id: 'X' }) },
      })
      .getContent()
  );
  assert.equal(rPostBadTok.ok, false);
  assert.equal(rPostBadTok.forbidden, true);

  // 5–6. Docente comum / anônimo tenta salvar config ou admins
  const rCfg = sandbox.saveRuntimeConfigToGas({ semestreAtivo: '2099.1' });
  assert.equal(rCfg.ok, false);
  assert.equal(rCfg.forbidden, true);

  const rAdm = sandbox.configurarAdminsScriptProperties(['invasor@example.com'], []);
  assert.equal(rAdm.ok, false);
  assert.equal(rAdm.forbidden, true);

  // 12. Erro forçado em doGet com <script> é escapado como texto
  const rHtml = sandbox.doGet({ parameter: { mode: 'hub' } }).getContent();
  assert.ok(!rHtml.includes('<script>alert("xss")</script>'));
  assert.ok(rHtml.includes('&lt;script&gt;'));
});

test('Cenários 13, 15 e 20: dbSyncDomains com memoização, no-op skip, conflito otimista e LockService ocupado', () => {
  const { sandbox, sheets, getOpenCalls } = createGasMockEnv({
    activeEmail: 'ssn.ess@id.uff.br',
    effectiveEmail: 'ssn.ess@id.uff.br',
    webhookToken: 'tok-secreto-123',
  });

  const sampleState = {
    semestreAtivo: '2026.2',
    alocacoesGrade: INITIAL_STATE.alocacoesGrade.slice(0, 3),
    projecoes: INITIAL_STATE.projecoes.slice(0, 2),
  };

  // Primeira gravação escreve DB03
  const w1 = sandbox.dbSyncDomains(sampleState, ['DB03']);
  assert.equal(w1.ok, true);
  assert.deepEqual(Array.from(w1.syncedDbs), ['DB03']);
  assert.deepEqual(Array.from(w1.skippedDbs), []);
  const tab = sheets.get('DB03_Planejamento_Grade');
  assert.ok(tab);
  const writesAfterFirst = tab.writes;

  // 20. Segunda gravação idêntica faz no-op skip (0 escritas extras!)
  const w2 = sandbox.dbSyncDomains(sampleState, ['DB03']);
  assert.equal(w2.ok, true);
  assert.deepEqual(Array.from(w2.syncedDbs), []);
  assert.deepEqual(Array.from(w2.skippedDbs), ['DB03']);
  assert.equal(tab.writes, writesAfterFirst);

  // 13. Checagem otimista recusa sobrescrita quando expectedHashes está defasado
  const wConflict = sandbox.dbSyncDomains(
    { ...sampleState, alocacoesGrade: sampleState.alocacoesGrade.slice(0, 1) },
    ['DB03'],
    { expectedHashes: { DB03: 'hash-antigo-defasado' } }
  );
  assert.equal(wConflict.ok, false);
  assert.equal(wConflict.conflict, true);
  assert.deepEqual(Array.from(wConflict.conflictedDbs), ['DB03']);

  // Memoização de getMasterSpreadsheet_ (apenas 1 abertura mesmo após múltiplas operações)
  sandbox.getMasterSpreadsheet_();
  sandbox.getMasterSpreadsheet_();
  assert.equal(getOpenCalls(), 1);

  // 15. LockService ocupado devolve mensagem clara
  const busyEnv = createGasMockEnv({ lockShouldFail: true });
  const rBusy = busyEnv.sandbox.dbSyncDomains(sampleState, ['DB03']);
  assert.equal(rBusy.ok, false);
  assert.equal(rBusy.busy, true);
});

test('Cenários 21–25, 29, 31 e 47: motor APERTO, AV, sala 3xx, TCC oculto, nomes longos e códigos de turma', () => {
  const sala201 = INITIAL_STATE.salas.find((s) => s.codigo === '201')!;
  const sala312 = INITIAL_STATE.salas.find((s) => s.codigo === '312')!;
  const salaAV = INITIAL_STATE.salas.find((s) => s.codigo === 'AV')!;

  const mkAlloc = (overrides: Partial<AlocacaoGrade>): AlocacaoGrade => ({
    id: 'A-TEST',
    semestre: '2027.1',
    docenteId: 'DOC-1',
    docenteNome: 'Docente Teste',
    disciplinaCodigo: 'SSN00295',
    disciplinaNome: 'Disciplina Teste',
    turma: 'A0',
    dia: 'Ter',
    horario: '14-18',
    turno: 'Tarde',
    chSemanal: 4,
    salaId: sala201.id,
    alunosPrevistos: 40,
    isOptativa: false,
    ...overrides,
  });

  // 21. Previsão acima da capacidade +10% -> bloqueado
  const cBloq = avaliarCapacidadeEnsalamento2027(mkAlloc({ alunosPrevistos: 70 }), INITIAL_STATE.salas);
  assert.equal(cBloq.status, 'bloqueado');

  // 22. Entre previsão base e com folga -> aperto / extras (sem bloqueio)
  const cAperto = avaliarCapacidadeEnsalamento2027(mkAlloc({ alunosPrevistos: 48 }), INITIAL_STATE.salas);
  assert.equal(cAperto.status, 'extras');
  assert.equal(cAperto.bloqueado, false);

  // 24. Espaço Avançado acima de 60 -> bloqueado
  const cAv = avaliarCapacidadeEnsalamento2027(mkAlloc({ salaId: salaAV.id, alunosPrevistos: 61 }), INITIAL_STATE.salas);
  assert.equal(cAv.bloqueado, true);

  // 25. Sala 3xx fora de terça-feira -> bloqueado
  const c3xx = avaliarCapacidadeEnsalamento2027(mkAlloc({ salaId: sala312.id, dia: 'Seg', alunosPrevistos: 15 }), INITIAL_STATE.salas);
  assert.equal(c3xx.bloqueado, true);

  // 28. Sala Virtual (SEM-SALA) -> sem_sala
  const cVirt = avaliarCapacidadeEnsalamento2027(mkAlloc({ salaId: 'SEM-SALA' }), INITIAL_STATE.salas);
  assert.equal(cVirt.status, 'sem_sala');

  // 29. TCC (SSN00303) permanece oculto na oferta regular
  const visiveis = getDisciplinasVisiveisCatalogo(INITIAL_STATE.disciplinasCatalogo);
  assert.ok(!visiveis.some((d) => d.codigo === 'SSN00303'));

  // 31. Nome muito longo (90+ caracteres) não quebra avaliação de capacidade
  const longName = 'Professora Dra. ' + 'Maria da Conceição Aparecida dos Santos Oliveira Ferreira '.repeat(2);
  const avLong = avaliarCapacidadeAlocacao(mkAlloc({ docenteNome: longName }), INITIAL_STATE.salas);
  assert.equal(avLong.statusCapacidade, 'ok');

  // 47. Códigos de turma: máx 2 por docente, 0..9, substitutos iniciam em S e avançam para X
  const normErr = normalizeDocenteCodigosTurma(['A0', 'A1', 'A2']);
  assert.ok(normErr.error);
  const usedS = Array.from({ length: 10 }, (_, i) => `S${i}`);
  const nextSub = gerarCodigoTurmaOptativa(
    {
      id: 'SUB-1',
      nome: 'Substituto Teste',
      depto: 'Serviço Social - SSN',
      vinculo: 'substituto',
      cargoGestao: 'nenhum',
      ativo: true,
    },
    usedS
  );
  assert.equal(nextSub, 'X0');
});
