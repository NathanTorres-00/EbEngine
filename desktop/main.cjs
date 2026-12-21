const {
  app,
  BrowserWindow,
  session,
  protocol,
  ipcMain,
  net,
  dialog,
  Menu,
} = require("electron");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os");
const { pathToFileURL } = require("node:url");
const { execFile } = require("node:child_process");
const { storage, atomic } = require("./storage.cjs");
const bench = process.argv.includes("--bench"),
  base = "eb://studio/",
  page = base + "valley.html";
const dist = path.join(__dirname, app.isPackaged ? "dist" : "../dist");
const root = bench
  ? require("node:fs").mkdtempSync(path.join(os.tmpdir(), "eb-bench-"))
  : path.join(app.getPath("appData"), "EB Engine");
app.setName("EB Engine");
app.setPath("userData", root);
const store = storage(root);
protocol.registerSchemesAsPrivileged([
  {
    scheme: "eb",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);
let win,
  current,
  dirty = false,
  planning = false,
  opening = false,
  allowClose = false,
  launchFile;
if (!bench && !app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => win?.focus());
const send = (id) => win?.webContents.send("eb-action", id);
app.on("open-file", (e, file) => {
  e.preventDefault();
  if (file.endsWith(".ebproject")) {
    launchFile = file;
    if (win) send("launch");
  }
});
async function menu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(require("./menu.cjs")(send, await store.recent())),
  );
}
function handle(name, fn) {
  ipcMain.handle("eb:" + name, (e, ...args) => {
    if (
      e.sender !== win.webContents ||
      e.senderFrame !== win.webContents.mainFrame ||
      e.senderFrame.url !== page
    )
      throw Error("Unavailable");
    return fn(...args);
  });
}
function plan(text) {
  if (planning || typeof text !== "string" || text.length > 800) return [];
  planning = true;
  return new Promise((resolve) => {
    const proc = execFile(
      path.join(__dirname, app.isPackaged ? "EBPlanner" : "dist/EBPlanner"),
      [],
      { timeout: 30000, maxBuffer: 4096 },
      (err, out) => {
        planning = false;
        resolve(
          err
            ? []
            : out
                .trim()
                .split(",")
                .filter((k) => k && !["none", "unavailable"].includes(k)),
        );
      },
    );
    proc.stdin.on("error", () => {});
    proc.stdin.end(text);
  });
}
const filters = [{ name: "EB Studio Project", extensions: ["ebproject"] }];
let candidate,
  queue = Promise.resolve();
function serial(fn) {
  queue = queue.then(fn, fn);
  return queue;
}
function mark(value) {
  dirty = value;
  win.setDocumentEdited(dirty);
}
async function setProject(file) {
  current = file;
  win.setRepresentedFilename(file || "");
  win.setTitle(file ? path.basename(file) + " — EB Engine" : "EB Engine");
  if (file) {
    await store.remember(file);
    if (!bench) app.addRecentDocument(file);
    await menu();
  }
  mark(false);
}
const uploadToken = require("node:crypto").randomUUID();
function install() {
  handle("conversion", () => uploadToken);
  let folder;
  handle("folder", async () => {
    const result = bench
      ? { filePaths: [root] }
      : await dialog.showOpenDialog(win, {
          title: "Choose render folder",
          properties: ["openDirectory", "createDirectory"],
        });
    folder = result.filePaths[0];
    return !!folder;
  });
  handle("writeRender", async (bytes, format, stamp, index) => {
    if (
      !folder ||
      !(bytes instanceof Uint8Array) ||
      !["png", "mp4"].includes(format)
    )
      throw Error("Choose a render folder");
    const file =
      Number.isSafeInteger(stamp) && Number.isSafeInteger(index)
        ? "EB-" + stamp + "-" + String(index).padStart(6, "0") + "." + format
        : "EB-" + Date.now() + "." + format;
    await fs.writeFile(path.join(folder, file), bytes, { flag: "wx" });
    return file;
  });
  handle("plan", plan);
  handle("dirty", () => mark(true));
  handle("cacheAssets", (assets) => serial(() => store.cacheAssets(assets)));
  handle("library", (id) => store.library(id));
  handle("metrics", () => ({
    free: os.freemem(),
    total: os.totalmem(),
    processes: app
      .getAppMetrics()
      .map((a) => [a.type, a.cpu.percentCPUUsage, a.memory.workingSetSize]),
  }));
  handle("recent", () => store.recent());
  handle("recover", () =>
    fs.access(path.join(root, "Recovery.json")).then(
      () => true,
      () => false,
    ),
  );
  handle("autosave", (doc, assets) =>
    serial(async () => {
      await store.autosave(doc, assets);
      mark(true);
    }),
  );
  handle("save", async (body, name, as) => {
    let file = current;
    if (as || !file) {
      const result = bench
        ? { filePath: path.join(root, "test.ebproject") }
        : await dialog.showSaveDialog(win, {
            title: "Save project",
            defaultPath: path.basename(name) + ".ebproject",
            filters,
          });
      if (result.canceled) return false;
      file = result.filePath;
    }
    if (!file.endsWith(".ebproject"))
      throw Error("Use the .ebproject extension");
    await serial(async () => {
      await atomic(file, body);
      await setProject(file);
      await store.clear();
    });
    return true;
  });
  handle("open", async (mode) => {
    if (mode === "commit") {
      await setProject(candidate);
      candidate = null;
      return;
    }
    if (mode === "new") {
      await setProject(null);
      return;
    }
    if (mode === "startup") return !!launchFile;
    if (opening) return;
    opening = true;
    try {
      candidate = null;
      if (mode === "recover") return store.recover();
      if (mode === "launch") {
        candidate = launchFile;
        launchFile = null;
      } else if (Number.isInteger(mode))
        candidate = (await store.recent())[mode];
      else {
        const { filePaths } = await dialog.showOpenDialog(win, {
          filters,
          properties: ["openFile"],
        });
        candidate = filePaths[0];
      }
      if (candidate?.endsWith(".ebproject"))
        return fs.readFile(candidate, "utf8");
    } finally {
      opening = false;
    }
  });
}
app
  .whenReady()
  .then(async () => {
    session.defaultSession.setPermissionRequestHandler((_w, _p, cb) =>
      cb(false),
    );
    session.defaultSession.setPermissionCheckHandler(() => false);
    protocol.handle("eb", async (req) => {
      const u = new URL(req.url);
      if (u.host !== "studio") return new Response(null, { status: 403 });
      if (["/__eb/vdb", "/__eb/blend"].includes(u.pathname)) {
        if (req.headers.get("x-eb-conversion") !== uploadToken)
          return new Response(null, { status: 403 });
        return require("./convert.cjs")(
          req,
          u.pathname.slice(6),
          root,
          path.join(
            __dirname,
            app.isPackaged ? "convert.py" : "../nature/convert.py",
          ),
        );
      }
      const file = path.resolve(dist, "." + decodeURIComponent(u.pathname));
      if (!file.startsWith(dist + path.sep) || req.method !== "GET")
        return new Response(null, { status: 403 });
      const r = await net.fetch(pathToFileURL(file).href);
      const headers = new Headers(r.headers);
      if (file.endsWith(".html"))
        headers.set(
          "Content-Security-Policy",
          "default-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-src 'none'; base-uri 'none'",
        );
      return new Response(r.body, { status: r.status, headers });
    });
    install();
    win = new BrowserWindow({
      width: bench ? 2418 : 1512,
      height: bench ? 1244 : 940,
      useContentSize: true,
      minWidth: 960,
      minHeight: 640,
      backgroundColor: "#161719",
      title: "EB Engine",
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: !bench,
        preload: path.join(__dirname, "preload.cjs"),
      },
    });
    const wc = win.webContents;
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    wc.on("will-navigate", (e) => e.preventDefault());
    wc.on("page-title-updated", (e) => e.preventDefault());
    wc.on("render-process-gone", (_, details) => {
      if (bench) app.exit(1);
      else if (details.reason !== "clean-exit") wc.reload();
    });
    win.on("close", (e) => {
      if (!bench && !allowClose && !dirty) {
        e.preventDefault();
        wc.executeJavaScript("!!window.eb?.studio?.changed()")
          .then((changed) => {
            if (changed) mark(true);
            else allowClose = true;
            win.close();
          })
          .catch(() => {
            allowClose = true;
            win.close();
          });
        return;
      }
      if (!bench && dirty && !allowClose) {
        const answer = dialog.showMessageBoxSync(win, {
          type: "question",
          buttons: ["Keep Editing", "Close with Recovery"],
          message: "Keep your unsaved work in Recovery?",
          detail: "Save a project copy first if you need a permanent file.",
        });
        if (answer === 0) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        wc.executeJavaScript("window.eb.studio.flush()")
          .then(() => {
            allowClose = true;
            win.close();
          })
          .catch(() =>
            dialog.showErrorBox(
              "Recovery failed",
              "Save a project copy before closing.",
            ),
          );
      }
    });
    await menu();
    if (bench) {
      wc.on("console-message", (d) => {
        if (d.level === "error" || /GPUValidationError/i.test(d.message))
          console.error(d.message.slice(0, 320));
      });
      setTimeout(() => app.exit(2), 480000);
    }
    await win.loadURL(page);
    if (bench) {
      await require("./bench.cjs")(win, root);
      app.quit();
    }
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
app.on("window-all-closed", () => app.quit());
