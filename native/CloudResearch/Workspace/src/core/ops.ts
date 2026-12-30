// Reversible edit operations on a JSON document.
// Every command is a list of ops; the inverse of a list is the reversed list of inverted ops.
import type { Op, Path } from "./types.ts";

export const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

export function getPath(doc: unknown, path: Path): unknown {
  let cur: any = doc;
  for (const k of path) {
    if (cur == null) return undefined;
    cur = cur[k as any];
  }
  return cur;
}

function parentOf(doc: unknown, path: Path): any {
  if (!path.length) throw new Error("empty path");
  const parent = getPath(doc, path.slice(0, -1));
  if (parent == null || typeof parent !== "object") {
    throw new Error(`no container at ${path.slice(0, -1).join(".")}`);
  }
  return parent;
}

/** Set a value and return the op that records it (with the previous value). */
export function setOp(doc: unknown, path: Path, value: unknown): Op {
  const parent = parentOf(doc, path);
  const key = path[path.length - 1] as any;
  const existed = Object.prototype.hasOwnProperty.call(parent, key);
  const before = clone(parent[key]);
  const after = clone(value);
  if (after === undefined) delete parent[key];
  else parent[key] = after;
  return { op: "set", path: path.slice(), before, after: clone(after), existed };
}

export function spliceOp(doc: unknown, path: Path, index: number, removeCount: number, insert: unknown[] = []): Op {
  const arr = getPath(doc, path);
  if (!Array.isArray(arr)) throw new Error(`not an array at ${path.join(".")}`);
  if (index < 0 || index > arr.length) throw new Error(`splice index ${index} out of range`);
  const inserted = insert.map(clone);
  const removed = arr.splice(index, removeCount, ...inserted.map(clone));
  return { op: "splice", path: path.slice(), index, removed: removed.map(clone), inserted };
}

export function applyOp(doc: unknown, op: Op): void {
  if (op.op === "set") {
    const parent = parentOf(doc, op.path);
    const key = op.path[op.path.length - 1] as any;
    if (op.after === undefined) delete parent[key];
    else parent[key] = clone(op.after);
  } else {
    const arr = getPath(doc, op.path) as unknown[];
    arr.splice(op.index, op.removed.length, ...op.inserted.map(clone));
  }
}

export function invertOp(op: Op): Op {
  if (op.op === "set") {
    return { op: "set", path: op.path, before: op.after, after: op.existed ? op.before : undefined, existed: true };
  }
  return { op: "splice", path: op.path, index: op.index, removed: op.inserted, inserted: op.removed };
}

export function applyOps(doc: unknown, ops: Op[]): void {
  for (const op of ops) applyOp(doc, op);
}

export function invertOps(ops: Op[]): Op[] {
  return ops.slice().reverse().map(invertOp);
}

/** Merge two op lists produced by successive edits of the same continuous interaction. */
export function mergeOps(first: Op[], second: Op[]): Op[] {
  const out = first.slice();
  for (const op of second) {
    if (op.op === "set") {
      const key = JSON.stringify(op.path);
      const prev = out.findIndex((o) => o.op === "set" && JSON.stringify(o.path) === key);
      if (prev >= 0) {
        const p = out[prev] as Extract<Op, { op: "set" }>;
        out[prev] = { ...p, after: op.after };
        continue;
      }
    }
    out.push(op);
  }
  return out;
}

/** Path prefixes touched by ops, as dotted strings (for change notification). */
export function touched(ops: Op[]): string[] {
  return [...new Set(ops.map((o) => o.path.join(".")))];
}
