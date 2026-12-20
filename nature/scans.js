import { TextureLoader, RepeatWrapping, SRGBColorSpace } from "three/webgpu";
import { texture } from "three/tsl";

export async function loadScans() {
  const loader = new TextureLoader();
  return Object.fromEntries(
    await Promise.all(
      Object.entries({
        wood: "bark_willow_02",
        soil: "grass_path_2",
        rock: "rock_01",
      }).map(async ([key, asset]) => {
        const maps = await Promise.all(
          ["diff", "nor_gl", "arm"].map(async (type) => {
            const map = await loader.loadAsync(
              "/scans/" + asset + "_" + type + "_1k.jpg",
            );
            map.wrapS = map.wrapT = RepeatWrapping;
            if (type === "diff") map.colorSpace = SRGBColorSpace;
            map.anisotropy = 2;
            return map;
          }),
        );
        return [
          key,
          Object.assign((uv) => maps.map((map) => texture(map, uv)), {
            diffuse: maps[0],
          }),
        ];
      }),
    ),
  );
}
