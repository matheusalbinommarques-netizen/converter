require('./profile');
// samples/test-config.js
const path = require('path');
const {
  CONFIG_FILE,
  loadConfig,
  updateConfig,
  rememberLastPreset,
  getLastPreset,
} = require('../core/configService');

console.log('=== Teste de ConfigService (Fase 3) ===');
console.log('Arquivo de config:', CONFIG_FILE);

// 1) Ler config atual
console.log('\nConfig atual (antes):');
console.log(loadConfig());

// 2) Configurar pasta de saída custom (exemplo)
updateConfig({
  outputDirMode: 'custom',
  customOutputDir: path.join(require('node:os').homedir(), 'saidas-test'),
});

console.log('\nConfig após updateConfig(outputDirMode/custom):');
console.log(loadConfig());

// 3) Gravar um preset fake para "image"
rememberLastPreset('image', {
  targetFormat: 'webp',
  width: 1024,
  quality: 80,
  lixo: undefined, // deve ser ignorado
});

console.log('\nConfig após rememberLastPreset("image"):');
console.log(loadConfig());

// 4) Testar getLastPreset
const presetImage = getLastPreset('image');
const presetVideoGif = getLastPreset('video-gif');

console.log('\ngetLastPreset("image") =>', presetImage);
console.log('getLastPreset("video-gif") =>', presetVideoGif);

console.log('\nOK – verifique se o arquivo foi criado e atualizado em:');
console.log(CONFIG_FILE);
