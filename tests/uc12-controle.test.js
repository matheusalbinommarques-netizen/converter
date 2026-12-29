const test = require('node:test');
const assert = require('node:assert/strict');

test('UC-12 · controle de falha do CI em PR temporário', () => {
  assert.fail('UC-12 · falha proposital para validar a detecção pelo GitHub Actions');
});
