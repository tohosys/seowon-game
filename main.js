const { app, BrowserWindow } = require('electron');

app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport');

function createWindow(){
  const win=new BrowserWindow({
    width:1280,height:800,
    title:'서원 게임 No1. 추석 불꽃놀이',
    autoHideMenuBar:true,
    webPreferences:{contextIsolation:true,nodeIntegration:false}
  });
  win.loadFile('index.html');
  win.webContents.on('console-message', (_event, level, message) => {
    console.log('[renderer]', message);
  });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12') win.webContents.toggleDevTools();
  });
}

app.whenReady().then(()=>{
  createWindow();
  app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow()});
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
