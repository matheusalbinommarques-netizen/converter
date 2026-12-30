'use strict';
const { modes } = require('../ui/catalog');
const port = process.parentPort;
const send = message => port ? port.postMessage(message) : process.send(message);
const run = async ({kind, input, options}) => {
  try {
    if (!Object.hasOwn(modes,kind) || !modes[kind].isolated) throw Error('Operação indisponível.');
    const convert=kind==='image' && options.flowName ? require('./workflows').runImageFlow : modes[kind].load();
    const value=await convert(input,options);
    send({value});
  } catch(e) { send({error:e.message,code:e.code}); }
};
if (port) port.on('message',e=>run(e.data));
else process.on('message',run);
