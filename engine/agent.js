import { commands } from "./commands.js";
export function attachCommands(schema, read, write, blocked) {
  const $ = (id) => document.getElementById(id);
  const api = commands(schema, read, (key, value) => {
    if (blocked()) throw Error("Wait for measurement or export to finish");
    write(key, value);
  });
  const message = $("proposal"),
    entry = $("agentInput"),
    apply = $("acceptPatch");
  let pending;
  function say(text) {
    message.textContent = text;
  }
  function attempt(fn) {
    try {
      fn();
    } catch (e) {
      say(e.message);
    }
  }
  function cancel() {
    pending = null;
    apply.disabled = true;
  }
  entry.oninput = () => {
    cancel();
    say("");
  };
  $("previewPatch").onclick = () =>
    attempt(() => {
      cancel();
      const patch = JSON.parse(entry.value),
        changes = api.preview(patch);
      say(
        changes
          .map((c) => c.label + "  " + c.before + " → " + c.after)
          .join("\n") || "No changes",
      );
      if (changes.length) {
        pending = patch;
        apply.disabled = false;
      }
    });
  apply.onclick = () =>
    attempt(() => {
      const changes = api.apply(pending);
      cancel();
      say("Applied " + changes.length + " changes");
    });
  for (const action of ["undo", "redo"])
    $(action).onclick = () =>
      attempt(() => {
        cancel();
        say(api[action]() ? "Updated settings" : "No more changes");
      });
  $("findControl").oninput = () => {
    const q = $("findControl").value.trim(),
      results = $("foundControls");
    results.replaceChildren();
    if (!q) return;
    for (const c of api.search(q).slice(0, 8)) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = c.label + " · " + c.value;
      b.onclick = () => {
        const el = $(c.id);
        for (let a = el.parentElement; a; a = a.parentElement)
          if (a.tagName === "DETAILS") a.open = true;
        el.scrollIntoView({ block: "center" });
        el.focus();
        entry.value = JSON.stringify({ [c.id]: c.value });
        cancel();
      };
      results.append(b);
    }
  };
  const before = new Map();
  for (const { id } of schema) {
    const el = $(id);
    if (!el) throw Error("Missing control " + id);
    el.addEventListener(
      "input",
      () => {
        cancel();
        if (!before.has(id)) before.set(id, read(id));
      },
      { capture: true },
    );
    el.addEventListener("change", () => {
      const start = before.get(id);
      before.delete(id);
      if (start !== undefined && start !== read(id))
        api.remember([{ id, before: start, after: read(id) }]);
    });
  }
  document.addEventListener("keydown", (e) => {
    if (!(e.metaKey || e.ctrlKey) || blocked()) return;
    if (e.key.toLowerCase() === "k") {
      e.preventDefault();
      $("agent").open = true;
      $("findControl").focus();
    }
    if (
      e.key.toLowerCase() === "z" &&
      !["TEXTAREA", "INPUT"].includes(e.target.tagName)
    ) {
      e.preventDefault();
      $(e.shiftKey ? "redo" : "undo").click();
    }
  });
  return api;
}
