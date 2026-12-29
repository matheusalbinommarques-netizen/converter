'use strict';
(function(root) {
  function batchesOf(tasks) {
    const groups = new Map();
    for (const task of tasks) {
      if (!groups.has(task.batchId)) groups.set(task.batchId, {
        id:task.batchId, number:groups.size+1, tasks:[], completed:0, failed:[], cancelled:0,
        elapsed:0, input:0, output:0, convertedInput:0, file:null,
      });
      const batch = groups.get(task.batchId);
      batch.tasks.push(task);
      batch.elapsed += task.elapsedMs || 0;
      if (task.inputBytes == null) batch.input = null;
      else if (batch.input != null) batch.input += task.inputBytes;
      if (task.status === 'failed') batch.failed.push(task);
      if (task.status === 'cancelled') batch.cancelled++;
      if (task.status === 'completed') {
        batch.completed++;
        batch.file ||= task.resultPaths[0];
        if (task.outputBytes == null) batch.output = null;
        else if (batch.output != null) batch.output += task.outputBytes;
        if (task.inputBytes == null) batch.convertedInput = null;
        else if (batch.convertedInput != null) batch.convertedInput += task.inputBytes;
      }
    }
    return groups;
  }
  function retryBatch(batch) {
    if (!batch.failed.length) return null;
    return {...batch.failed[0], retryIds:batch.failed.map(t=>t.id), inputPaths:batch.failed.flatMap(t => t.inputPaths)};
  }
  if (typeof module !== 'undefined') module.exports = { batchesOf, retryBatch };
  else root.ConverterBatches = { batchesOf, retryBatch };
})(globalThis);
