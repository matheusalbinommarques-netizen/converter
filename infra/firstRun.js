'use strict';
const path=require('node:path');
const {app,BrowserWindow,dialog,shell}=require('electron');
const {ready,provision}=require('../scripts/acquire.cjs');

async function startWithEngines(open){
  const resources=process.resourcesPath;
  if(ready(resources)) return open();
  const notices=path.join(resources,'third-party');
  for(;;){
    const {response}=await dialog.showMessageBox({
      type:'question', title:'Universal Converter · Primeira configuração',
      message:'Preparar as conversões offline',
      detail:'O aplicativo precisa do Ghostscript, FFmpeg, LibreOffice, Sharp e 7-Zip. Baixe cerca de 512 MB diretamente dos fornecedores ou escolha uma pasta preparada antes. Reserve 4 GB livres. Nenhum arquivo pessoal será enviado.',
      buttons:['Baixar e verificar','Escolher pasta offline','Ver licenças','Sair'],defaultId:1,cancelId:3,
    });
    if(response===3) return app.quit();
    if(response===2){await shell.openPath(notices);continue;}
    let offline;
    if(response===1){
      const selected=await dialog.showOpenDialog({title:'Pasta com os cinco pacotes originais',properties:['openDirectory']});
      if(selected.canceled) continue;
      offline=selected.filePaths[0];
    }
    const win=new BrowserWindow({width:565,height:230,title:'Universal Converter',autoHideMenuBar:true,
      resizable:false,closable:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
    await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'">'+
      '<style>body{font:15px Segoe UI;color:#19223a;margin:30px}progress{width:100%;accent-color:#6250e7}</style>'+
      '<h3>Preparando as conversões offline</h3><progress></progress><p>Verificando os componentes…</p>'));
    try{
      await provision(resources,offline,text=>{
        if(!win.isDestroyed()) win.webContents.executeJavaScript('document.querySelector("p").textContent='+JSON.stringify(text)).catch(()=>{});
      });
      open();
      win.destroy();
      return;
    }catch(error){
      await dialog.showMessageBox(win,{type:'error',message:'A preparação não foi concluída.',
        detail:error.message.slice(0,420)+'\n\nVerifique a pasta, a conexão e o espaço livre. Feche outras instalações do Windows antes de tentar novamente.'});
      win.hide();
      // Mantenha o aplicativo ativo enquanto o usuário escolhe como tentar novamente.
      win.destroy();
    }
  }
}
module.exports=startWithEngines;
