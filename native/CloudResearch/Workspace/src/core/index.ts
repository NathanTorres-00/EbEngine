export * from "./types.ts";
export * from "./math.ts";
export * from "./ops.ts";
export * from "./store.ts";
export * from "./commands.ts";
export * from "./project.ts";
export * from "./serialize.ts";
export * from "./lens.ts";
export * from "./sun.ts";
export * from "./animation.ts";
export * from "./terrain.ts";
export * from "./estimate.ts";
export * from "./deps.ts";
export * from "./cpu-render.ts";

import { Store } from "./store.ts";
import { registerBuiltins } from "./commands.ts";
import type { Project } from "./types.ts";

/** A store with every built-in command registered. */
export function createStore(project: Project): Store {
  const s = new Store(project);
  registerBuiltins(s);
  return s;
}
