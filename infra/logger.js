// infra/logger.js
const fs = require('fs');
const path = require('path');
const os = require('os');

const LOG_DIR = path.join(os.homedir(), 'Downloads', 'UniversalConverterLogs');
let enabled = true;
try {
  fs.mkdirSync(LOG_DIR, { recursive: true });
} catch {
  enabled = false;
}

const LOG_FILE = path.join(LOG_DIR, 'app.log');

function write(level, message) {
  if (!enabled) return;
  const line = `[${new Date().toISOString()}] [${level}] ${message}\n`;

  // Grava em arquivo
  fs.appendFile(LOG_FILE, line, (err) => {
    if (err) {
      // último recurso, tenta ao menos mostrar em console
      console.error('[LOGGER] Falha ao escrever log:', err.message);
    }
  });

  // Em dev, ainda mostra no console pra você
  if (!process.env.NODE_ENV || process.env.NODE_ENV === 'development') {
    if (level === 'ERROR') console.error(line);
    else console.log(line);
  }
}

function info(msg) {
  write('INFO', msg);
}

function error(msg) {
  write('ERROR', msg);
}

module.exports = {
  info,
  error,
  LOG_FILE,
};
