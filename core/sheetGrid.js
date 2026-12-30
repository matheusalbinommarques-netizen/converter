// A prévia e a conversão usam a mesma geometria. Nunca descartar bordas em silêncio.
(function (root) {
  'use strict';
  function resolveGrid({ width, height, metadata }, values = {}) {
    const grid = values.columns != null || values.rows != null;
    const pixels = values.frameWidth != null || values.frameHeight != null;
    if (grid && pixels) throw new Error('Escolha a grade ou o tamanho do quadro.');
    if (!grid && !pixels && !metadata)
      throw new Error('Sem JSON válido. Informe a grade ou o tamanho de cada quadro.');
    const source = grid || pixels ? values : metadata;
    const x = grid ? source.columns : source.frameWidth;
    const y = grid ? source.rows : source.frameHeight;
    if (![x,y].every(v => Number.isSafeInteger(v) && v > 0))
      throw new Error(grid ? 'Informe colunas e linhas.' : 'Informe a largura e a altura do quadro.');
    if (width % x || height % y)
      throw new Error('A grade precisa dividir exatamente a imagem de ' + width + ' × ' + height + ' px.');
    const columns = grid ? x : width / x;
    const rows = grid ? y : height / y;
    const frameWidth = width / columns;
    const frameHeight = height / rows;
    const same = metadata?.frameWidth === frameWidth && metadata?.frameHeight === frameHeight;
    const capacity = columns * rows;
    const frameCount = values.frameCount ?? (same && metadata.frameCount != null ? metadata.frameCount : capacity);
    if (!Number.isSafeInteger(frameCount) || frameCount < 1 || frameCount > capacity)
      throw new Error('A grade comporta de 1 a ' + capacity + ' quadros.');
    const fps = values.fps ?? metadata?.videoFps ?? 12;
    if (!Number.isFinite(fps) || fps <= 0) throw new Error('Informe uma taxa de quadros positiva.');
    return { columns, rows, frameWidth, frameHeight, frameCount, fps };
  }
  if (typeof module !== 'undefined') module.exports = { resolveGrid };
  else root.resolveGrid = resolveGrid;
})(globalThis);
