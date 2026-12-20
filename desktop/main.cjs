const { app, BrowserWindow, session } = require("electron");
const origin = "http://127.0.0.1:5176";
const bench = process.argv.includes("--bench");
let win;
app
  .whenReady()
  .then(async () => {
    session.defaultSession.setPermissionRequestHandler((_w, _p, cb) =>
      cb(false),
    );
    win = new BrowserWindow({
      width: bench ? 2240 : 1512,
      height: bench ? 1200 : 940,
      backgroundColor: "#161719",
      title: "EB Engine",
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: !bench,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (event, url) => {
      if (new URL(url).origin !== origin) event.preventDefault();
    });
    await win.loadURL(origin + "/valley.html");
    if (bench) {
      const timeout = setTimeout(() => app.exit(1), 90000);
      await win.webContents.insertCSS(
        "#view{width:1920px!important;height:1080px!important;flex:none!important}",
      );
      const data = await win.webContents.executeJavaScript(`(async()=>{
 while(!window.eb?.commands||document.querySelector('#loading').hidden===false)await new Promise(r=>setTimeout(r,250));
 await new Promise(r=>setTimeout(r,3000));
 const canvas=document.querySelector('#view canvas')
 return {width:canvas.width,height:canvas.height,stats:await window.eb.hold(15000)}
 })()`);
      require("node:fs").writeFileSync(
        require("node:path").join(__dirname, "../measurements/desktop04.json"),
        JSON.stringify(
          {
            electron: process.versions.electron,
            chrome: process.versions.chrome,
            ...data,
          },
          null,
          2,
        ),
      );
      clearTimeout(timeout);
      app.quit();
    }
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
app.on("window-all-closed", () => app.quit());
