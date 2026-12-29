// As amostras não gravam no perfil nem em Downloads do usuário.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'converter-sample-'));
process.env.USERPROFILE = process.env.HOME = home;
console.log('Perfil temporário da amostra', home);
