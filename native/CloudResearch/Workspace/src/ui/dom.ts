// Minimal DOM helpers (no framework). Components are functions that return elements and
// re-render themselves from the store on events.
type Attrs = Record<string, any>;
type Child = Node | string | number | null | undefined | false | Child[];

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(e.style, v);
    else if (k === "dataset") Object.assign(e.dataset, v);
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "html") e.innerHTML = v;
    else if (v === true) e.setAttribute(k, "");
    else e.setAttribute(k, String(v));
  }
  append(e, kids);
  return e;
}

export function append(parent: Node, kids: Child[]): void {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) append(parent, k);
    else parent.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export function clear(e: Element): void {
  while (e.firstChild) e.removeChild(e.firstChild);
}

export function svg(markup: string, cls = "icon"): HTMLElement {
  const s = document.createElement("span");
  s.className = cls;
  s.innerHTML = markup;
  return s;
}

export const fmtNum = (v: number, digits = 3): string => {
  if (!Number.isFinite(v)) return v > 0 ? "∞" : "—";
  const r = Number(v.toFixed(digits));
  return String(Object.is(r, -0) ? 0 : r);
};

/** Evaluate simple arithmetic typed in a numeric field (digits, + - * / ( ) . e and spaces). */
export function evalMath(text: string): number | null {
  const t = text.trim().replace(/,/g, ".");
  if (!t || !/^[0-9+\-*/().eE\s]+$/.test(t)) return null;
  try {
    // eslint-disable-next-line no-new-func
    const v = Function(`"use strict"; return (${t});`)();
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

export function debounce<T extends (...a: any[]) => void>(fn: T, ms: number): T {
  let handle: any = null;
  return ((...a: any[]) => {
    clearTimeout(handle);
    handle = setTimeout(() => fn(...a), ms);
  }) as T;
}

export function toast(message: string, kind: "info" | "error" | "ok" = "info"): void {
  const host = document.getElementById("toast-host");
  if (!host) return;
  const t = h("div", { class: `toast toast-${kind}`, role: "status" }, message);
  host.appendChild(t);
  setTimeout(() => t.classList.add("out"), 2200);
  setTimeout(() => t.remove(), 2600);
}
