const { createWriteStream } = require("node:fs");
const fs = require("node:fs/promises");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { pipeline } = require("node:stream/promises");
const { Transform } = require("node:stream");
const exec = require("node:util").promisify(
  require("node:child_process").execFile,
);
const { createHash } = require("node:crypto");
let busy = false;
module.exports = async function convert(req, kind, root, script) {
  if (
    busy ||
    req.method !== "POST" ||
    !req.body ||
    req.headers.get("content-type") !==
      (kind === "blend" ? "application/x-blender" : "application/x-openvdb")
  )
    return new Response(null, { status: 409 });
  busy = true;
  let dir;
  try {
    dir = await fs.mkdtemp(join(tmpdir(), "eb-convert-"));
    const blend = kind === "blend",
      file = join(dir, "scene." + kind),
      out = join(dir, blend ? "model.glb" : "cloud.ebv");
    const hash = createHash("sha256");
    let size = 0;
    await pipeline(
      req.body,
      new Transform({
        transform(bytes, enc, done) {
          size += bytes.length;
          if (size > (blend ? 1 : 4) * 1024 ** 3)
            return done(Error("File too large"));
          hash.update(bytes);
          done(null, bytes);
        },
      }),
      createWriteStream(file, { flags: "wx" }),
    );
    const cache = join(root, "Volumes"),
      cached = join(cache, hash.digest("hex") + ".ebv");
    if (blend) {
      await exec(
        process.env.EB_BLENDER ||
          "/Applications/Blender.app/Contents/MacOS/Blender",
        [
          "--background",
          "--factory-startup",
          "--disable-autoexec",
          "--offline-mode",
          file,
          "--python-exit-code",
          "1",
          "--python-expr",
          "import bpy,sys; bpy.ops.export_scene.gltf(filepath=sys.argv[-1],export_format='GLB',export_apply=True,export_cameras=False,export_lights=False)",
          "--",
          out,
        ],
        { cwd: dir, timeout: 180000, maxBuffer: 4194304 },
      );
    } else {
      await fs.mkdir(cache, { recursive: true });
      try {
        await fs.copyFile(cached, out);
      } catch {
        await exec(
          process.env.EB_VDB_PYTHON ||
            "/Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13",
          ["-I", script, file, out],
          { cwd: dir, timeout: 600000 },
        );
        await fs.copyFile(out, cached);
      }
    }
    return new Response(await fs.readFile(out), {
      headers: {
        "content-type": blend
          ? "model/gltf-binary"
          : "application/octet-stream",
      },
    });
  } catch {
    return new Response(
      "Conversion failed. Check Blender, the file size and packed dependencies.",
      { status: 422 },
    );
  } finally {
    busy = false;
    if (dir) await fs.rm(dir, { recursive: true, force: true });
  }
};
