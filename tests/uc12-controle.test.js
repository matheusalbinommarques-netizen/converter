const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('UC-12 · o texto da licença corresponde ao manifesto', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'LICENSE'), 'utf8');
  assert.equal(text.split(/\r?\n/)[0], require('../package.json').license + ' License');
});
