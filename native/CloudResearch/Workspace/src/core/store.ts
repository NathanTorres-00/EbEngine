// The shared project store: one project document, one command registry, one history.
// Every workspace, panel, shortcut, palette entry and script edits through dispatch().
import type { Id, Op, Path, Project, WorkspaceId } from "./types.ts";
import { applyOps, clone, getPath, invertOps, mergeOps, setOp, spliceOp, touched } from "./ops.ts";

export interface Session {
  selection: Id[];
  frame: number;
  playing: boolean;
  workspace: WorkspaceId;
  lookThrough: Id | null;   // camera the viewport looks through, or null for the free view
  tool: "select" | "move" | "rotate" | "scale";
}

export interface Tx {
  readonly project: Project;
  readonly session: Readonly<Session>;
  get(path: Path): unknown;
  set(path: Path, value: unknown): void;
  splice(path: Path, index: number, remove: number, insert?: unknown[]): void;
  push(path: Path, value: unknown): void;
  newId(prefix: string): Id;
  select(ids: Id[]): void;
}

export interface CommandDef<A = any> {
  id: string;
  label: string | ((args: A) => string);
  category: string;
  shortcut?: string;
  /** Shown in the command palette (must work with no args, from the session context). */
  palette?: boolean;
  /** false: applied and saved but not recorded in undo history (operational state). */
  undoable?: boolean;
  /** UI availability for argument-less invocation (palette, menus, shortcuts); commands still
   * validate their own arguments when dispatched. */
  enabled?: (project: Project, session: Session) => boolean;
  run: (tx: Tx, args: A) => unknown;
}

export interface HistoryEntry {
  seq: number;
  command: string;
  label: string;
  args: unknown;
  ops: Op[];
  merge: string | null;
  sealed: boolean;
  time: number;
}

export type StoreEvent =
  | { type: "project"; paths: string[]; command: string; reason: "do" | "undo" | "redo" | "load" }
  | { type: "session"; keys: (keyof Session)[] };

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export class Store {
  project: Project;
  session: Session;
  undoStack: HistoryEntry[] = [];
  redoStack: HistoryEntry[] = [];
  registry = new Map<string, CommandDef>();
  log: { seq: number; command: string; args: unknown; time: number; undoable: boolean }[] = [];
  dirty = false;
  private listeners = new Set<(e: StoreEvent) => void>();
  private seq = 0;
  private interaction: string | null = null;
  maxHistory = 500;

  constructor(project: Project, session?: Partial<Session>) {
    this.project = project;
    this.session = { selection: [], frame: 0, playing: false, workspace: "world", lookThrough: null, tool: "move", ...session };
  }

  register(def: CommandDef): void {
    if (this.registry.has(def.id)) throw new Error(`command ${def.id} already registered`);
    this.registry.set(def.id, def);
  }

  subscribe(fn: (e: StoreEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(e: StoreEvent): void {
    for (const fn of [...this.listeners]) fn(e);
  }

  label(id: string, args?: unknown): string {
    const d = this.registry.get(id);
    if (!d) return id;
    return typeof d.label === "function" ? d.label(args) : d.label;
  }

  isEnabled(id: string): boolean {
    const d = this.registry.get(id);
    return !!d && (!d.enabled || d.enabled(this.project, this.session));
  }

  /** Run a registered command. With opts.merge, successive calls with the same key inside one
   * interaction (beginInteraction/endInteraction) collapse into one undo step. */
  dispatch<R = unknown>(id: string, args: unknown = {}, opts: { merge?: string } = {}): R {
    const def = this.registry.get(id);
    if (!def) throw new Error(`unknown command ${id}`);
    const ops: Op[] = [];
    let selection: Id[] | null = null;
    const p = this.project;
    const tx: Tx = {
      project: p,
      session: this.session,
      get: (path) => getPath(p, path),
      set: (path, value) => { ops.push(setOp(p, path, value)); },
      splice: (path, index, remove, insert = []) => { ops.push(spliceOp(p, path, index, remove, insert)); },
      push: (path, value) => { const arr = getPath(p, path) as unknown[]; ops.push(spliceOp(p, path, arr.length, 0, [value])); },
      newId: (prefix) => { const n = p.nextId; ops.push(setOp(p, ["nextId"], n + 1)); return `${prefix}${n}`; },
      select: (ids) => { selection = ids.slice(); },
    };
    let result: unknown;
    try {
      result = def.run(tx, args);
    } catch (err) {
      applyOps(p, invertOps(ops)); // roll back a partial command
      throw err;
    }
    this.seq += 1;
    const undoable = def.undoable !== false;
    this.log.push({ seq: this.seq, command: id, args: clone(args), time: Date.now(), undoable });
    if (this.log.length > 2000) this.log.splice(0, this.log.length - 2000);
    if (ops.length) {
      this.dirty = true;
      if (undoable) {
        const label = this.label(id, args);
        const top = this.undoStack[this.undoStack.length - 1];
        const merge = opts.merge && this.interaction ? `${this.interaction}:${opts.merge}` : null;
        if (merge && top && !top.sealed && top.merge === merge) {
          top.ops = mergeOps(top.ops, ops);
          top.time = Date.now();
        } else {
          this.undoStack.push({ seq: this.seq, command: id, label, args: clone(args), ops, merge, sealed: !merge, time: Date.now() });
          if (this.undoStack.length > this.maxHistory) this.undoStack.shift();
        }
        this.redoStack = [];
      }
      this.emit({ type: "project", paths: touched(ops), command: id, reason: "do" });
    }
    if (selection) this.select(selection);
    return result as R;
  }

  beginInteraction(key: string): void {
    this.sealTop();
    this.interaction = `${key}#${this.seq}`;
  }

  endInteraction(): void {
    this.sealTop();
    const was = this.interaction !== null;
    this.interaction = null;
    if (was) this.emit({ type: "session", keys: [] });
  }

  get interacting(): boolean { return this.interaction !== null; }

  private sealTop(): void {
    const top = this.undoStack[this.undoStack.length - 1];
    if (top) top.sealed = true;
  }

  get canUndo(): boolean { return this.undoStack.length > 0; }
  get canRedo(): boolean { return this.redoStack.length > 0; }

  undo(): HistoryEntry | null {
    const e = this.undoStack.pop();
    if (!e) return null;
    e.sealed = true;
    applyOps(this.project, invertOps(e.ops));
    this.redoStack.push(e);
    this.dirty = true;
    this.emit({ type: "project", paths: touched(e.ops), command: e.command, reason: "undo" });
    this.pruneSelection();
    return e;
  }

  redo(): HistoryEntry | null {
    const e = this.redoStack.pop();
    if (!e) return null;
    applyOps(this.project, e.ops);
    this.undoStack.push(e);
    this.dirty = true;
    this.emit({ type: "project", paths: touched(e.ops), command: e.command, reason: "redo" });
    this.pruneSelection();
    return e;
  }

  /** Undo or redo until `seq` is the newest applied entry (0 = before everything). */
  jumpTo(seq: number): void {
    while (this.undoStack.length && this.undoStack[this.undoStack.length - 1].seq > seq) this.undo();
    while (this.redoStack.length && this.redoStack[this.redoStack.length - 1].seq <= seq) this.redo();
  }

  select(ids: Id[], mode: "replace" | "add" | "toggle" = "replace"): void {
    let next: Id[];
    if (mode === "replace") next = ids.slice();
    else if (mode === "add") next = [...new Set([...this.session.selection, ...ids])];
    else {
      const s = new Set(this.session.selection);
      for (const id of ids) s.has(id) ? s.delete(id) : s.add(id);
      next = [...s];
    }
    next = next.filter((id) => this.project.objects[id]);
    if (JSON.stringify(next) === JSON.stringify(this.session.selection)) return;
    this.session.selection = next;
    this.emit({ type: "session", keys: ["selection"] });
  }

  setSession(patch: Partial<Session>): void {
    const keys = (Object.keys(patch) as (keyof Session)[]).filter((k) => JSON.stringify(this.session[k]) !== JSON.stringify(patch[k]));
    if (!keys.length) return;
    Object.assign(this.session, patch);
    this.emit({ type: "session", keys });
  }

  private pruneSelection(): void {
    const kept = this.session.selection.filter((id) => this.project.objects[id]);
    if (kept.length !== this.session.selection.length) {
      this.session.selection = kept;
      this.emit({ type: "session", keys: ["selection"] });
    }
    if (this.session.lookThrough && !this.project.objects[this.session.lookThrough]) this.setSession({ lookThrough: null });
  }

  /** Replace the whole project (open, new, recover). Clears history. */
  load(project: Project): void {
    this.project = project;
    this.undoStack = [];
    this.redoStack = [];
    this.dirty = false;
    this.session.selection = [];
    this.session.lookThrough = null;
    this.emit({ type: "project", paths: [""], command: "project.load", reason: "load" });
    this.emit({ type: "session", keys: ["selection", "lookThrough"] });
  }

  get selected(): Id | null {
    const s = this.session.selection;
    return s.length ? s[s.length - 1] : null;
  }
}

// ---------------------------------------------------------------- autosave

export interface AutosaveRecord {
  savedAt: string;
  name: string;
  project: Project;
}

export const AUTOSAVE_KEY = "eb3.workspace.autosave";
export const PROJECTS_KEY = "eb3.workspace.projects";

/** Debounced autosave of the project to a Storage-like object. Returns a stop function. */
export function autosave(store: Store, storage: StorageLike, opts: { delayMs?: number; now?: () => Date; key?: string; timer?: (fn: () => void, ms: number) => unknown; clear?: (h: unknown) => void } = {}) {
  const delay = opts.delayMs ?? 1200;
  const now = opts.now ?? (() => new Date());
  const timer = opts.timer ?? ((fn, ms) => setTimeout(fn, ms));
  const clear = opts.clear ?? ((h) => clearTimeout(h as any));
  const key = opts.key ?? AUTOSAVE_KEY;
  let handle: unknown = null;
  let saves = 0;
  let savedAt: string | null = null;
  const flush = () => {
    handle = null;
    const rec: AutosaveRecord = { savedAt: now().toISOString(), name: store.project.meta.name, project: store.project };
    storage.setItem(key, JSON.stringify(rec));
    saves += 1;
    savedAt = rec.savedAt;
    store.emit({ type: "session", keys: [] });
  };
  const off = store.subscribe((e) => {
    if (e.type !== "project" || e.reason === "load") return;
    if (handle !== null) clear(handle);
    handle = timer(flush, delay);
  });
  return {
    stop: () => { off(); if (handle !== null) clear(handle); },
    flush: () => { if (handle !== null) clear(handle); flush(); },
    get saves() { return saves; },
    get savedAt() { return savedAt; },
  };
}

export function readAutosave(storage: StorageLike, key = AUTOSAVE_KEY): AutosaveRecord | null {
  const raw = storage.getItem(key);
  if (!raw) return null;
  try { return JSON.parse(raw) as AutosaveRecord; } catch { return null; }
}
