const test = require('node:test');
const assert = require('node:assert/strict');
const { batchesOf, retryBatch } = require('../ui/batches');

test('dois lotes isolados, 48 de 50 concluídas, diferença de tamanho e repetição das duas falhas', () => {
  const tasks = Array.from({length:50},(_,i)=>({
    batchId:'a', kind:'image', inputPaths:[i+'.png'], resultPaths:[i+'.webp'],
    options:{targetFormat:'webp'}, status:i%25 ? 'completed' : 'failed',
    inputBytes:100,outputBytes:i%25 ? 60 : null,elapsedMs:10,
  }));
  const groups = batchesOf([...tasks,{...tasks[1],batchId:'b',outputBytes:120}]);
  const first = groups.get('a');
  assert.equal(groups.size,2);
  assert.deepEqual([first.completed,first.failed.length,first.elapsed,first.input,first.output],[48,2,500,5000,2880]);
  assert.equal(first.convertedInput-first.output,1920);
  assert.deepEqual(retryBatch(first).inputPaths,['0.png','25.png']);
  assert.equal(retryBatch(groups.get('b')),null);
});
