// Inspector controls. Every control reports phases so one drag = one undo step.
import { evalMath, fmtNum, h, svg } from "./dom.ts";
import { icon } from "./icons.ts";
import type { Store } from "../core/store.ts";

export type Phase = "start" | "drag" | "end" | "commit";

export interface NumberOpts {
  label: string;
  value: number;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  digits?: number;
  slider?: boolean;
  title?: string;
  key?: { state: "none" | "animated" | "key"; onKey: () => void };
  onChange: (v: number, phase: Phase) => void;
  disabled?: boolean;
}

const clampTo = (v: number, o: NumberOpts) => Math.min(o.max ?? Infinity, Math.max(o.min ?? -Infinity, v));

export function numberField(o: NumberOpts): HTMLElement {
  const digits = o.digits ?? 3;
  const step = o.step ?? 0.1;
  const input = h("input", { class: "num-input", type: "text", inputmode: "decimal", value: fmtNum(o.value, digits), spellcheck: "false", "aria-label": o.label, disabled: o.disabled });
  const label = h("label", { class: "field-label scrub", title: o.title ?? `${o.label}: drag to scrub (Shift ×10, Alt ×0.1)` }, o.label);
  let current = o.value;
  const set = (v: number, phase: Phase) => {
    current = clampTo(v, o);
    input.value = fmtNum(current, digits);
    if (bar) bar.style.setProperty("--t", String(frac(current)));
    o.onChange(current, phase);
  };
  const frac = (v: number) => (o.min !== undefined && o.max !== undefined ? (v - o.min) / (o.max - o.min) : 0);
  // scrub on the label
  label.addEventListener("pointerdown", (e) => {
    if (o.disabled) return;
    e.preventDefault();
    label.setPointerCapture(e.pointerId);
    const x0 = e.clientX, v0 = current;
    let moved = false;
    o.onChange(current, "start");
    const move = (ev: PointerEvent) => {
      const mul = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1;
      const dx = ev.clientX - x0;
      if (Math.abs(dx) > 1) moved = true;
      set(v0 + Math.round(dx) * step * mul, "drag");
    };
    const up = () => {
      label.removeEventListener("pointermove", move);
      label.removeEventListener("pointerup", up);
      o.onChange(current, "end");
      if (!moved) input.focus();
    };
    label.addEventListener("pointermove", move);
    label.addEventListener("pointerup", up);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { commit(); input.blur(); }
    else if (e.key === "Escape") { input.value = fmtNum(current, digits); input.blur(); }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const mul = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      set(current + (e.key === "ArrowUp" ? 1 : -1) * step * mul, "commit");
    }
    e.stopPropagation();
  });
  const commit = () => {
    const v = evalMath(input.value);
    if (v === null) { input.value = fmtNum(current, digits); input.classList.add("invalid"); setTimeout(() => input.classList.remove("invalid"), 600); return; }
    if (v !== current) set(v, "commit");
  };
  input.addEventListener("blur", commit);
  let bar: HTMLElement | null = null;
  if (o.slider && o.min !== undefined && o.max !== undefined) {
    bar = h("div", { class: "slider", style: { "--t": String(frac(o.value)) } as any });
    bar.addEventListener("pointerdown", (e) => {
      if (o.disabled) return;
      bar!.setPointerCapture(e.pointerId);
      const r = bar!.getBoundingClientRect();
      const at = (ev: PointerEvent) => o.min! + Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * (o.max! - o.min!);
      o.onChange(current, "start");
      set(roundTo(at(e), step), "drag");
      const move = (ev: PointerEvent) => set(roundTo(at(ev), step), "drag");
      const up = () => { bar!.removeEventListener("pointermove", move); bar!.removeEventListener("pointerup", up); o.onChange(current, "end"); };
      bar!.addEventListener("pointermove", move);
      bar!.addEventListener("pointerup", up);
    });
  }
  const keyBtn = o.key
    ? h("button", { class: `key-btn key-${o.key.state}`, title: o.key.state === "key" ? "Key on this frame (click to update)" : "Set key (I)", onclick: () => o.key!.onKey() }, svg(icon(o.key.state === "key" ? "keyFilled" : "key")))
    : null;
  return h("div", { class: `field number-field${o.slider ? " has-slider" : ""}${o.disabled ? " disabled" : ""}` }, label,
    h("div", { class: "field-control" }, bar, h("div", { class: "num-wrap" }, input, o.unit ? h("span", { class: "unit" }, o.unit) : null)), keyBtn);
}

const roundTo = (v: number, step: number) => Math.round(v / step) * step;

export function vec3Field(label: string, value: number[], onChange: (v: [number, number, number], phase: Phase) => void, opts: { step?: number; unit?: string; digits?: number; disabled?: boolean } = {}): HTMLElement {
  const cur = [...value] as [number, number, number];
  const axes = ["X", "Y", "Z"];
  return h("div", { class: "field vec3-field" }, h("span", { class: "field-label" }, label),
    h("div", { class: "vec3" }, ...axes.map((ax, i) => {
      const f = numberField({ label: ax, value: value[i], step: opts.step ?? 0.05, unit: opts.unit, digits: opts.digits ?? 3, disabled: opts.disabled,
        onChange: (v, phase) => { cur[i] = v; onChange([...cur] as [number, number, number], phase); } });
      f.classList.add(`axis-${ax.toLowerCase()}`);
      return f;
    })));
}

export function selectField<T extends string>(label: string, value: T, options: (T | [T, string])[], onChange: (v: T) => void): HTMLElement {
  const sel = h("select", { class: "select", "aria-label": label, onchange: (e: Event) => onChange((e.target as HTMLSelectElement).value as T) },
    ...options.map((o) => {
      const [v, text] = Array.isArray(o) ? o : [o, o];
      return h("option", { value: v, selected: v === value }, text);
    }));
  return h("div", { class: "field" }, h("label", { class: "field-label" }, label), h("div", { class: "field-control" }, sel));
}

export function segmented<T extends string>(options: [T, string][], value: T, onChange: (v: T) => void, cls = ""): HTMLElement {
  return h("div", { class: `segmented ${cls}`, role: "radiogroup" }, ...options.map(([v, text]) =>
    h("button", { class: v === value ? "on" : "", role: "radio", "aria-checked": v === value ? "true" : "false", onclick: () => onChange(v) }, text)));
}

export function toggleField(label: string, value: boolean, onChange: (v: boolean) => void, hint?: string): HTMLElement {
  const id = `t${Math.random().toString(36).slice(2, 8)}`;
  return h("div", { class: "field toggle-field", title: hint },
    h("label", { class: "field-label", for: id }, label),
    h("div", { class: "field-control" }, h("input", { id, type: "checkbox", class: "switch", checked: value, onchange: (e: Event) => onChange((e.target as HTMLInputElement).checked) })));
}

export function colorField(label: string, value: string, onChange: (v: string, phase: Phase) => void): HTMLElement {
  const inp = h("input", { type: "color", value, class: "color", "aria-label": label });
  inp.addEventListener("input", () => onChange(inp.value, "drag"));
  inp.addEventListener("change", () => onChange(inp.value, "end"));
  inp.addEventListener("focus", () => onChange(inp.value, "start"));
  return h("div", { class: "field" }, h("label", { class: "field-label" }, label), h("div", { class: "field-control" }, inp, h("span", { class: "mono dim" }, value)));
}

export function textField(label: string, value: string, onCommit: (v: string) => void): HTMLElement {
  const inp = h("input", { type: "text", class: "text-input", value, spellcheck: "false", "aria-label": label });
  const go = () => { if (inp.value !== value) onCommit(inp.value); };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") inp.blur(); if (e.key === "Escape") { inp.value = value; inp.blur(); } e.stopPropagation(); });
  inp.addEventListener("blur", go);
  return h("div", { class: "field" }, h("label", { class: "field-label" }, label), h("div", { class: "field-control" }, inp));
}

export function readout(label: string, value: string, cls = ""): HTMLElement {
  return h("div", { class: `field readout ${cls}` }, h("span", { class: "field-label" }, label), h("span", { class: "readout-value mono" }, value));
}

export function badge(kind: "simulated" | "estimated" | "historical" | "hypothesized" | "measured", text?: string): HTMLElement {
  return h("span", { class: `badge badge-${kind}`, title: BADGE_HINT[kind] }, text ?? kind.toUpperCase());
}

const BADGE_HINT: Record<string, string> = {
  simulated: "Simulated in the browser prototype; no EB Engine integration",
  estimated: "Estimated from a model; see the basis text",
  historical: "Quoted from measurements committed in the repository (M1 Pro)",
  hypothesized: "Untested target or assumption",
  measured: "Measured in this browser session",
};

const openState = new Map<string, boolean>();

export function section(title: string, body: (HTMLElement | null)[], opts: { id?: string; open?: boolean; extra?: HTMLElement | null; role?: string } = {}): HTMLElement {
  const key = opts.id ?? title;
  const open = openState.get(key) ?? opts.open ?? true;
  const content = h("div", { class: "section-body" }, ...body);
  const s = h("section", { class: `section${open ? " open" : ""}`, dataset: { role: opts.role ?? "" } },
    h("header", { class: "section-head", tabindex: "0", role: "button", "aria-expanded": open ? "true" : "false",
      onclick: () => toggle(), onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } } },
      svg(icon("chevronDown"), "icon chevron"), h("span", { class: "section-title" }, title), h("span", { class: "spacer" }), opts.extra ?? null),
    content);
  const toggle = () => {
    const now = !s.classList.contains("open");
    s.classList.toggle("open", now);
    openState.set(key, now);
    s.querySelector(".section-head")!.setAttribute("aria-expanded", now ? "true" : "false");
  };
  return s;
}

/** Bind a control's phases to a store command so a drag becomes one merged undo step. */
export function binder(store: Store, command: string, mergeKey: string) {
  return (args: unknown, phase: Phase) => {
    if (phase === "start") { store.beginInteraction(mergeKey); return; }
    if (phase === "end") { store.endInteraction(); return; }
    try {
      store.dispatch(command, args, { merge: mergeKey });
    } catch (e) {
      console.warn(e);
    }
  };
}
