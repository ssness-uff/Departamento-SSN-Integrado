import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPrintScale,
  computeOverviewBarSeries,
  DESIGN_VARIANTS,
  normalizeDateToBr,
  normalizeDisciplinaCode,
  normalizePrintSettings,
  normalizeSeiInput,
  resolveDesignVariant,
} from './designAndPrint';
import { INITIAL_STATE } from '../domain/seedData';

test('design variants expose exactly 3 comparable options (A/B/C)', () => {
  assert.equal(DESIGN_VARIANTS.length, 3);
  assert.deepEqual(
    DESIGN_VARIANTS.map((v) => v.id),
    ['botanico', 'papel', 'grade']
  );
  assert.equal(resolveDesignVariant('papel'), 'papel');
  assert.equal(resolveDesignVariant('desconhecido'), 'botanico');
});

test('print settings clamp scale and normalize invalid inputs safely', () => {
  assert.equal(clampPrintScale(40), 70);
  assert.equal(clampPrintScale(180), 115);
  assert.equal(clampPrintScale(95.4), 95);
  const norm = normalizePrintSettings({
    paperSize: 'Letter',
    orientation: 'landscape',
    margin: 'compacta',
    scalePct: 200,
    colorMode: 'grayscale',
    repeatHeaders: false,
  });
  assert.equal(norm.paperSize, 'Letter');
  assert.equal(norm.orientation, 'landscape');
  assert.equal(norm.margin, 'compacta');
  assert.equal(norm.scalePct, 115);
  assert.equal(norm.colorMode, 'grayscale');
  assert.equal(norm.repeatHeaders, false);
});

test('computeOverviewBarSeries derives live values from operational state', () => {
  const baseSeries = computeOverviewBarSeries(INITIAL_STATE, 'semestral');
  assert.equal(baseSeries.length, 6);
  const checklistPoint = baseSeries.find((p) => p.label === 'Checklists');
  assert.ok(checklistPoint);
  assert.equal(checklistPoint.planejado, INITIAL_STATE.checklists.length);

  // Flipping one checklist item must immediately update the derived series
  const toggled = {
    ...INITIAL_STATE,
    checklists: INITIAL_STATE.checklists.map((c, idx) =>
      idx === 0 ? { ...c, concluido: !c.concluido } : c
    ),
  };
  const nextSeries = computeOverviewBarSeries(toggled, 'semestral');
  const nextChecklist = nextSeries.find((p) => p.label === 'Checklists');
  assert.ok(nextChecklist);
  assert.notEqual(nextChecklist.executado, checklistPoint.executado);

  const annualSeries = computeOverviewBarSeries(INITIAL_STATE, 'anual');
  assert.ok(annualSeries.length >= 1);
});

test('Postel normalizers tolerate common administrative formats', () => {
  const sei = normalizeSeiInput('23069170368202583');
  assert.equal(sei.valid, true);
  assert.equal(sei.normalized, true);
  assert.equal(sei.value, '23069.170368/2025-83');

  const badSei = normalizeSeiInput('12345');
  assert.equal(badSei.valid, false);
  assert.ok(badSei.hint);

  const dtIso = normalizeDateToBr('2026-5-7');
  assert.equal(dtIso.valid, true);
  assert.equal(dtIso.value, '07/05/2026');

  const dtBr = normalizeDateToBr('7.5.2026');
  assert.equal(dtBr.valid, true);
  assert.equal(dtBr.value, '07/05/2026');

  assert.equal(normalizeDisciplinaCode(' ssn 00143 '), 'SSN00143');
});
