import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createWriteStream, createReadStream } from "node:fs";
import { mkdtemp, rm, stat, readFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const libs = fileURLToPath(
  new URL("../node_modules/three/examples/jsm/libs/", import.meta.url),
);
const decoders = [
  "basis/basis_transcoder.js",
  "basis/basis_transcoder.wasm",
  "draco/gltf/draco_decoder.wasm",
  "draco/gltf/draco_wasm_wrapper.js",
  "draco/gltf/draco_decoder.js",
];
const binary =
  process.env.EB_BLENDER || "/Applications/Blender.app/Contents/MacOS/Blender";
let busy = false;
export const bridge = {
  name: "eb-assets",
  async generateBundle() {
    for (const file of decoders)
      this.emitFile({
        type: "asset",
        fileName: "decoders/" + file,
        source: await readFile(join(libs, file)),
      });
  },
  configureServer(server) {
    server.middlewares.use("/decoders/", (req, res, next) => {
      const file = req.url.slice(1);
      if (!decoders.includes(file)) return next();
      res.setHeader(
        "Content-Type",
        file.endsWith(".wasm") ? "application/wasm" : "application/javascript",
      );
      createReadStream(join(libs, file)).pipe(res);
    });
    server.middlewares.use("/__eb/blend", async (req, res) => {
      const { origin, host } = req.headers;
      if (
        req.method !== "POST" ||
        !/^(localhost|127\.0\.0\.1):\d+$/.test(host) ||
        origin !== "http://" + host ||
        !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
          req.socket.remoteAddress,
        ) ||
        req.headers["content-type"] !== "application/x-blender"
      )
        return res.writeHead(403).end();
      const size = Number(req.headers["content-length"]);
      if (!(size > 0 && size <= 1024 ** 3))
        return res.writeHead(413).end("Choose a Blender project under 1 GiB.");
      if (busy)
        return res.writeHead(409).end("A conversion is already running.");
      busy = true;
      let dir;
      try {
        dir = await mkdtemp(join(tmpdir(), "eb-blender-"));
        const file = join(dir, "scene.blend"),
          out = join(dir, "model.glb");
        await pipeline(req, createWriteStream(file, { flags: "wx" }));
        await promisify(execFile)(
          binary,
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
        const { size } = await stat(out);
        res.writeHead(200, {
          "Content-Type": "model/gltf-binary",
          "Content-Length": size,
          "Cache-Control": "no-store",
        });
        await pipeline(createReadStream(out), res);
      } catch (e) {
        if (!res.headersSent)
          res
            .writeHead(422)
            .end(
              e.code === "ENOENT"
                ? "Install Blender or set EB_BLENDER."
                : "Blender could not export this project. Pack external files and retry.",
            );
      } finally {
        busy = false;
        if (dir) await rm(dir, { recursive: true, force: true });
      }
    });
  },
};
