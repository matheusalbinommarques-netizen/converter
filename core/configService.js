// core/configService.js
const fs = require('fs');
const path = require('path');
const os = require('os');

const CONFIG_DIR = path.join(os.homedir(), '.converter');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

const { randomUUID } = require('node:crypto');
const { optionsFor } = require('../ui/catalog');

function profile(value) {
  if (typeof value?.name !== 'string' || !value.name.trim() || value.name.trim().length > 64)
    throw new Error('Informe um nome de até 64 caracteres.');
  const options = optionsFor(value.kind, value.options);
  if (options.bitrate) options.bitrate = parseInt(options.bitrate,10);
  return { id:value.id || randomUUID(), kind:value.kind, name:value.name.trim(), options, pinned:value.pinned === true };
}

function changeProfile({action, value}) {
  const config = loadConfig();
  const list = config.profiles;
  const index = list.findIndex(p => p.id === value?.id);
  if ((action === 'delete' || value?.id) && index === -1) throw new Error('Perfil não encontrado.');
  if (action === 'delete') list.splice(index,1);
  else if (action === 'save') {
    const next = profile(value);
    if (list.some(p => p.id !== next.id && p.name.toLowerCase() === next.name.toLowerCase()))
      throw new Error('Já existe um perfil com este nome.');
    if (index < 0) list.push(next);
    else list[index] = next;
  } else throw new Error('Operação inválida.');
  return saveConfig(config).profiles;
}

const defaultConfig = {
  version: 1,
  // estratégia de saída padrão:
  //  - "same-as-input" => na mesma pasta do arquivo original
  //  - "custom"        => usar customOutputDir
  outputDirMode: 'same-as-input',
  customOutputDir: '',
  defaultOutputDir: null,

  // Mantém o último preset no formato antigo para leitores da versão 1.
  lastPreset: null,
  lastPresetUpdatedAt: null,

  // último formato simples usado (ex: 'webp', 'png', etc.), caso queira
  lastFormat: null,
};

function presetOptions(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return {};
  return Object.fromEntries(
    Object.entries(options).filter(([key, value]) => key !== 'outputDir' && value !== undefined)
  );
}

// Migra o preset único sem perder outros campos do arquivo de configuração.
// A migração só é gravada na próxima alteração feita pelo usuário.
function normalizeConfig(raw = {}) {
  const config = { ...defaultConfig, ...raw };
  const presets = Object.create(null);
  if (config.lastPresets && typeof config.lastPresets === 'object') {
    for (const [kind, options] of Object.entries(config.lastPresets)) {
      presets[kind] = presetOptions(options);
    }
  }
  config.profiles = [];
  for (const entry of Array.isArray(raw?.profiles) ? raw.profiles : []) {
    if (typeof entry?.id !== 'string' || !entry.id) continue;
    try { config.profiles.push(profile(entry)); } catch { /* ignorar somente o perfil incompatível */ }
  }
  const last = config.lastPreset;
  if (typeof last?.kind === 'string' && last.kind) {
    const options = presetOptions(last.options);
    config.lastPreset = { kind: last.kind, options };
    presets[last.kind] = options;
  } else {
    config.lastPreset = null;
  }
  config.lastPresets = presets;
  return config;
}

/**
 * Garante que a pasta de config existe.
 */
function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

/**
 * Carrega a config do usuário (ou defaults se não existir).
 */
function loadConfig() {
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      return normalizeConfig();
    }
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    return normalizeConfig(JSON.parse(raw));
  } catch (err) {
    console.warn('Falha ao ler config, usando defaults:', err.message);
    return normalizeConfig();
  }
}

/**
 * Salva a config no disco.
 */
function saveConfig(config) {
  ensureConfigDir();
  const next = normalizeConfig(config);
  const temp = path.join(CONFIG_DIR, randomUUID()+'.tmp');
  try {
    fs.writeFileSync(temp, JSON.stringify(next, null, 2), {encoding:'utf8', flag:'wx'});
    fs.renameSync(temp, CONFIG_FILE);
  } finally {
    fs.rmSync(temp, {force:true});
  }
  return next;
}

/**
 * Faz merge da config atual com um patch e salva.
 */
function updateConfig(patch) {
  return saveConfig({ ...loadConfig(), ...patch });
}

/**
 * Lembra o último preset usado para um tipo de conversão.
 * Ex: rememberLastPreset("image", { targetFormat: "webp", width: 1024, quality: 80 })
 */
function rememberLastPreset(kind, options) {
  if (typeof kind !== 'string' || !kind) return;
  try { return updateConfig({
    lastPreset: { kind, options },
    lastPresetUpdatedAt: new Date().toISOString(),
  }).lastPreset; } catch (error) {
    console.warn("Não foi possível lembrar os ajustes.", error.code);
    return null;
  }
}

/**
 * Retorna somente as options do último preset para o tipo informado,
 * ou null se não houver.
 *
 * Ex: getLastPreset("image") => { targetFormat: "webp", width: 1024, quality: 80 } | null
 */
function getLastPreset(kind) {
  if (typeof kind !== 'string' || !kind) return null;
  return loadConfig().lastPresets[kind] || null;
}

module.exports = {
  changeProfile,
  CONFIG_DIR,
  CONFIG_FILE,
  loadConfig,
  saveConfig,
  updateConfig,
  rememberLastPreset,
  getLastPreset,
};
