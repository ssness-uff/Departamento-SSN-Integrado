import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSatelliteWebhookClientSnippet,
  evaluateSheetConnectivityChecklist,
  RECOMMENDED_PENDING_SHEET_KEYS,
  STANDARD_SHEET_SPECS,
} from './connectivityGuide';

test('STANDARD_SHEET_SPECS covers all 13 linked spreadsheets with tabs and headers', () => {
  assert.equal(STANDARD_SHEET_SPECS.length, 13);
  const keys = new Set(STANDARD_SHEET_SPECS.map((s) => s.key));
  assert.equal(keys.size, 13);
  for (const spec of STANDARD_SHEET_SPECS) {
    assert.ok(spec.tabs.length >= 1, `${spec.key} must have at least one tab`);
    assert.ok(spec.headers.length >= 3, `${spec.key} must have at least three headers`);
  }
  for (const recKey of RECOMMENDED_PENDING_SHEET_KEYS) {
    assert.ok(keys.has(recKey), `recommended key ${recKey} must exist in specs`);
  }
});

test('evaluateSheetConnectivityChecklist reports connected vs pending IDs accurately', () => {
  const emptySummary = evaluateSheetConnectivityChecklist({});
  assert.equal(emptySummary.total, 13);
  assert.equal(emptySummary.connectedCount, 0);
  assert.equal(emptySummary.pendingCount, 13);
  assert.equal(emptySummary.recommendedTotal, 5);
  assert.equal(emptySummary.recommendedConnectedCount, 0);
  assert.deepEqual(emptySummary.recommendedPendingKeys, [
    'baseId',
    'scdpId',
    'plenariasId',
    'ementasId',
    'funcionalId',
  ]);

  const partial = evaluateSheetConnectivityChecklist({
    mapaId: '1AbCdEfGhIjKlMnOpQrSt',
    baseId: '  1XyZ1234567890abcdef  ',
    scdpId: 'https://docs.google.com/spreadsheets/d/1QwErTyUiOpAsDfGhJkL/edit',
    seiId: '1SeiSheetId123456789',
  });
  assert.equal(partial.connectedCount, 4);
  assert.equal(partial.pendingCount, 9);
  assert.equal(partial.recommendedConnectedCount, 2);
  assert.deepEqual(partial.recommendedPendingKeys, ['plenariasId', 'ementasId', 'funcionalId']);
});

test('buildSatelliteWebhookClientSnippet contains no hardcoded tokens and uses ScriptProperties', () => {
  const snippet = buildSatelliteWebhookClientSnippet(
    'https://script.google.com/a/macros/id.uff.br/s/ABC123/exec'
  );
  assert.ok(snippet.includes("getProperty('SSN_MASTER_WEBAPP_URL')"));
  assert.ok(snippet.includes("getProperty('SSN_WEBHOOK_TOKEN')"));
  assert.ok(snippet.includes("action: 'webhook_ingest'"));
  assert.ok(snippet.includes("action: 'webhook_sync'"));
  assert.ok(!/token\s*[:=]\s*['"][a-f0-9]{16,}['"]/i.test(snippet));

  const fallbackSnippet = buildSatelliteWebhookClientSnippet('');
  assert.ok(fallbackSnippet.includes('COLE_A_URL_EXEC_DA_WEB_APP_MESTRE'));
});
