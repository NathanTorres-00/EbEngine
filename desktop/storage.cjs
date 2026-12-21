const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
async function atomic(file, body) {
  const temp = file + "." + crypto.randomUUID() + ".tmp";
  try {
    await fs.writeFile(temp, body, { flag: "wx", mode: 0o600 });
    await fs.rename(temp, file);
  } finally {
    await fs.rm(temp, { force: true });
  }
}
function storage(root) {
  const cache = path.join(root, "Library"),
    recovery = path.join(root, "Recovery.json"),
    history = path.join(root, "recent.json");
  const init = fs.mkdir(cache, { recursive: true });
  async function read(file, fallback) {
    try {
      return JSON.parse(await fs.readFile(file, "utf8"));
    } catch (e) {
      if (e.code === "ENOENT") return fallback;
      throw e;
    }
  }
  const recent = () => read(history, []);
  async function remember(file) {
    const files = await recent();
    await atomic(
      history,
      JSON.stringify([file, ...files.filter((p) => p !== file)].slice(0, 8)),
    );
  }
  // Native recovery keeps one copy of each asset, even across successive edits.
  const idFile = (id) => {
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(id))
      throw Error("Invalid asset identifier");
    return path.join(cache, id + ".json");
  };
  async function cacheAssets(assets) {
    await init;
    for (const a of assets) {
      const file = idFile(a.id);
      try {
        await fs.access(file);
      } catch {
        await atomic(file, JSON.stringify(a));
      }
    }
  }
  async function library(id) {
    await init;
    if (id) return read(idFile(id), null);
    const files = await fs.readdir(cache);
    const rows = [];
    for (const f of files.filter((f) => f.endsWith(".json"))) {
      const a = await read(path.join(cache, f));
      rows.push({ name: a.name, kind: a.kind, id: a.id });
    }
    return rows;
  }
  async function autosave(doc, assets) {
    await cacheAssets(assets);
    await atomic(recovery, JSON.stringify(doc));
  }
  async function recover() {
    const doc = await read(recovery, null);
    if (!doc) return;
    doc.assets = await Promise.all(doc.assets.map((id) => library(id)));
    return JSON.stringify(doc);
  }
  return {
    recent,
    remember,
    library,
    autosave,
    cacheAssets,
    recover,
    clear: () => fs.rm(recovery, { force: true }),
    atomic,
  };
}
module.exports = { storage, atomic };
