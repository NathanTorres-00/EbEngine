import { bridge } from "./editor/bridge.js";
import { defineConfig } from "vite";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const python =
  process.env.EB_VDB_PYTHON ||
  "/Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13";
const convert = fileURLToPath(new URL("./nature/convert.py", import.meta.url));
let converting = false;
export default defineConfig({
  build: {
    rolldownOptions: { input: { studio: "index.html", valley: "valley.html" } },
  },
  plugins: [
    bridge,
    {
      name: "local-openvdb",
      configureServer(server) {
        server.middlewares.use("/__eb/vdb", async (req, res) => {
          const { host, origin } = req.headers;
          if (
            req.method !== "POST" ||
            !/^(localhost|127\.0\.0\.1):\d+$/.test(host) ||
            origin !== "http://" + host ||
            !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
              req.socket.remoteAddress,
            ) ||
            req.headers["content-type"] !== "application/x-openvdb"
          ) {
            res
              .writeHead(403)
              .end("Use the localhost studio to convert OpenVDB.");
            return;
          }
          if (converting) {
            res.writeHead(409).end("Wait for the running conversion.");
            return;
          }
          if (
            !(
              Number(req.headers["content-length"]) > 0 &&
              Number(req.headers["content-length"]) <= 4 * 1024 ** 3
            )
          ) {
            res.writeHead(413).end("Choose a local VDB smaller than 4 GiB.");
            return;
          }
          converting = true;
          let dir;
          try {
            dir = await mkdtemp(join(tmpdir(), "eb-cloud-"));
            const src = join(dir, "input.vdb"),
              dst = join(dir, "cache.ebv");
            await pipeline(req, createWriteStream(src, { flags: "wx" }));
            const { stdout } = await promisify(execFile)(
              python,
              ["-I", convert, src, dst],
              { timeout: 600000 },
            );
            const info = JSON.parse(stdout);
            res.writeHead(200, {
              "Content-Type": "application/octet-stream",
              "Content-Length": (await stat(dst)).size,
              "Cache-Control": "no-store",
              "X-Bake-Seconds": String(info.seconds),
            });
            await pipeline(createReadStream(dst), res);
          } catch (e) {
            if (!res.headersSent)
              res
                .writeHead(422)
                .end(
                  e.code === "ENOENT"
                    ? "Set EB_VDB_PYTHON to a Python with NumPy and OpenVDB."
                    : "Could not read this VDB. Use a Y-up float density grid under 4 GiB.",
                );
          } finally {
            converting = false;
            if (dir) await rm(dir, { force: true, recursive: true });
          }
        });
      },
    },
  ],
});
