const { contextBridge, ipcRenderer } = require("electron");
const invoke =
  (name) =>
  (...args) =>
    ipcRenderer.invoke("eb:" + name, ...args);
contextBridge.exposeInMainWorld("nativeEB", {
  conversion: invoke("conversion"),
  folder: invoke("folder"),
  writeRender: invoke("writeRender"),
  plan: invoke("plan"),
  save: invoke("save"),
  open: invoke("open"),
  recent: invoke("recent"),
  recover: invoke("recover"),
  autosave: invoke("autosave"),
  cacheAssets: invoke("cacheAssets"),
  library: invoke("library"),
  metrics: invoke("metrics"),
  dirty: invoke("dirty"),
  onAction: (fn) => ipcRenderer.on("eb-action", (_, name) => fn(name)),
});
