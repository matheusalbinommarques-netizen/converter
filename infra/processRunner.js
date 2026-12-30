'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');
const { resolveFfmpegPath, resolveFfprobePath } = require('./binaryPaths');

// O sinal e as funções permanecem fora das opções serializadas no IPC.
const tasks = new AsyncLocalStorage();
const current = () => tasks.getStore();
function checkpoint() { current()?.signal.throwIfAborted(); }
function report(stage, percent = null, etaMs = null) {
  checkpoint();
  current()?.progress({stage, percent, etaMs});
}

function runProcess(exe, args, {cwd, env, signal = current()?.signal, onData,
  timeoutMs = 30 * 60 * 1000, stage = path.basename(exe)} = {}) {
  return new Promise((resolve,reject) => {
    signal?.throwIfAborted();
    report(stage);
    const child = spawn(exe, args, {cwd, env, windowsHide:true, stdio:['ignore','pipe','pipe']});
    let stdout = '', stderr = '', error, timer;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => stop(Object.assign(new Error(stage + ' sem resposta.'), {code:'ETIMEDOUT'})), timeoutMs);
    };
    function stop(reason) {
      if (error) return;
      error = reason;
      if (!child.pid || child.exitCode != null) return;
      // O lançador do LibreOffice inicia soffice.bin no perfil da tarefa.
      if (process.platform === 'win32') {
        const kill = spawn(path.join(process.env.SystemRoot, 'System32', 'taskkill.exe'),
          ['/PID',String(child.pid),'/T','/F'], {windowsHide:true,stdio:'ignore',timeout:5000});
        kill.on('error', () => child.kill());
        kill.on('close', code => { if (code) child.kill(); });
      } else child.kill('SIGKILL');
    }
    const abort = () => stop(signal.reason);
    signal?.addEventListener('abort',abort,{once:true});
    arm();
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      if (error) return;
      arm();
      if (!onData) stdout = (stdout + chunk).slice(-1024*1024);
      else try { onData(chunk); } catch (e) { stop(e); }
    });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-8192); });
    child.once('error', e => { error ||= e; });
    // Só liberar a pasta temporária quando os descritores estiverem fechados.
    child.once('close', code => {
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
      if (error) return reject(error);
      if (code !== 0) return reject(Object.assign(
        new Error(path.basename(exe) + ' retornou código ' + code + '. ' + stderr.trim()), {code, stderr}));
      resolve(stdout);
    });
  });
}

async function probe(file) {
  const data = await runProcess(resolveFfprobePath(), ['-v','error','-of','json','-show_entries',
    'format=duration:stream=codec_type,r_frame_rate,avg_frame_rate',file],
    {stage:'Analisando mídia',timeoutMs:60000});
  return JSON.parse(data);
}

async function runFfmpeg(args, {duration, stage='Convertendo mídia'} = {}) {
  const file = args[args.indexOf('-i')+1];
  if (duration === undefined && current() && file) {
    try { duration = Number((await probe(file)).format?.duration); }
    catch { checkpoint(); } // Arquivos sem duração conhecida continuam convertíveis.
  }
  const start = performance.now();
  let rest = '', last = -1;
  await runProcess(resolveFfmpegPath(), ['-nostdin','-loglevel','error','-nostats','-progress','pipe:1',...args], {
    stage,
    onData(chunk) {
      const lines = (rest + chunk).split(/\r?\n/);
      rest = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('out_time_us=') || !(duration > 0)) continue;
        const fraction = Number(line.slice(12)) / 1e6 / duration;
        if (!Number.isFinite(fraction) || fraction <= 0) continue;
        const elapsed = performance.now() - start;
        const percent = Math.min(99,Math.floor(fraction*100));
        if (percent < last) continue;
        last = percent;
        const eta = fraction >= 0.02 && fraction < 1 && elapsed >= 1000
          ? Math.round(elapsed * (1-fraction)/fraction) : null;
        report(stage, percent, eta);
      }
    },
  });
}
module.exports = { runProcess, runFfmpeg, probe, checkpoint, report, current,
  withTask: (context,fn) => tasks.run(context,fn) };
