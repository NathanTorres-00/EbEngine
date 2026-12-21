import { plan } from "../engine/director.js";
import "./director.css";
export function director({
  api,
  models,
  empty,
  selected,
  stage,
  restricted,
  notify,
}) {
  const d = document.createElement("dialog");
  d.id = "director";
  d.innerHTML = `<header><strong>✦ &nbsp; EB Agent</strong><button aria-label="Close">×</button></header>
 <small id="source"></small>
 <textarea id="brief" rows="4" maxlength="800" placeholder="Describe a change, or ask for a GPU profile…" aria-label="Ask EB Agent"></textarea>
 <div id="ideas"><button>Morning mist</button><button>Calm the river</button><button>Optimize for 60 FPS</button><button>Add a tree</button></div>
 <button id="generate">Propose changes &nbsp; ↵</button>
 <div id="result" role="status"></div><div id="diff"></div><div id="readings"></div>
 <footer><button id="measureAgent">Measure</button><button id="see" disabled>Preview</button><button id="accept" disabled>Apply</button></footer>`;
  document.body.append(d);
  const $ = (q) => d.querySelector(q),
    brief = $("#brief"),
    diff = $("#diff"),
    result = $("#result"),
    source = $("#source"),
    see = $("#see"),
    accept = $("#accept"),
    metrics = $("#readings");
  let staged,
    pending,
    index = 0,
    busy = false,
    comparison;
  function revert() {
    if (staged) {
      staged.cancel();
      staged = null;
    }
    see.textContent = "Preview";
    diff.inert = false;
  }
  function clear() {
    index++;
    revert();
    pending = null;
    comparison = null;
    metrics.textContent = "";
    result.textContent = "";
    diff.replaceChildren();
    see.disabled = accept.disabled = true;
  }
  function lock(flag) {
    busy = flag;
    for (const b of d.querySelectorAll(
      "button:not(header button),textarea,input",
    ))
      b.disabled = flag;
    see.disabled = accept.disabled = flag || !pending;
  }
  function chosen() {
    const patch = {},
      objects = [];
    for (const b of diff.querySelectorAll("input:checked")) {
      const c = pending[+b.value];
      if (c.kind) objects.push(c);
      else patch[c.id] = c.after;
    }
    return { patch, objects };
  }
  function preview() {
    if (staged) return revert();
    const { patch, objects } = chosen();
    if (!Object.keys(patch).length && !objects.length) return;
    staged = stage(patch, objects);
    diff.inert = true;
    see.textContent = "Revert";
  }
  async function measure() {
    const token = index;
    lock(true);
    result.textContent = "Measuring for 3 seconds…";
    try {
      const m = await window.eb.hold(3000);
      if (token !== index) return;
      const top = Object.entries(m.passes)
        .filter(([, p]) => p.median > 0)
        .sort((a, b) => b[1].median - a[1].median)
        .slice(0, 3);
      const line =
        m.fps.toFixed(1) +
        " FPS · " +
        (m.frame.gpu?.p95?.toFixed(2) ?? "—") +
        " ms GPU p95";
      if (!staged) comparison = line;
      metrics.textContent =
        (staged && comparison ? "Before  " + comparison + "\n" : "") +
        (staged ? "Preview  " : "Current  ") +
        line +
        "\n" +
        top
          .map(([name, p]) => name + "   " + p.median.toFixed(2) + " ms")
          .join("\n");
      result.textContent = "Heaviest measured passes · median";
    } catch (e) {
      result.textContent = e.message;
    } finally {
      lock(false);
    }
  }
  async function generate() {
    if (busy || !brief.value.trim()) return;
    clear();
    lock(true);
    const token = index,
      text = brief.value.trim();
    result.textContent = "Interpreting your request…";
    try {
      const ids =
        window.nativeEB &&
        !text.startsWith("{") &&
        !/^set .+ (?:[\d.-]+|true|false|on|off)$/i.test(text)
          ? await window.nativeEB.plan(text)
          : [];
      if (token !== index) return;
      source.textContent = ids.length
        ? "Apple Intelligence · On this Mac"
        : "Local commands · Offline";
      const proposal = plan(
        text,
        ids,
        api.search(),
        models(),
        empty(),
        selected(),
      );
      const rows = [...api.preview(proposal.patch), ...proposal.objects];
      if (rows.length) {
        pending = rows;
        for (const [i, c] of rows.entries()) {
          const label = document.createElement("label"),
            b = document.createElement("input"),
            v = document.createElement("span");
          b.type = "checkbox";
          b.checked = true;
          b.value = i;
          v.textContent =
            c.kind === "Path"
              ? "Replace"
              : c.kind === "Material"
                ? c.before + " → " + c.value
                : c.kind
                  ? "Add"
                  : c.before + " → " + c.after;
          label.append(b, c.label || c.name, v);
          diff.append(label);
        }
        result.textContent = "Proposed changes · " + rows.length;
      } else
        result.textContent =
          "No matching changes. Try “set ev to 0.25” using its control ID, or choose an example.";
      if (proposal.measure) await measure();
    } catch (e) {
      result.textContent = e.message;
    } finally {
      lock(false);
    }
  }
  function open() {
    if (restricted() || d.open) return;
    source.textContent = window.nativeEB
      ? "On-device assistant · Private"
      : "Local commands · Offline";
    d.showModal();
    brief.focus();
  }
  $("#generate").onclick = generate;
  $("#measureAgent").onclick = measure;
  see.onclick = () => {
    try {
      preview();
    } catch (e) {
      result.textContent = e.message;
    }
  };
  accept.onclick = () => {
    try {
      if (!staged) preview();
      if (!staged) return;
      staged.accept();
      staged = null;
      d.close();
      notify("Applied agent proposal · ⌘Z to undo");
    } catch (e) {
      result.textContent = e.message;
    }
  };
  brief.oninput = clear;
  brief.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      generate();
    }
  };
  for (const b of d.querySelectorAll("#ideas button"))
    b.onclick = () => {
      brief.value = b.textContent;
      generate();
    };
  $("header button").onclick = () => d.close();
  d.onclose = clear;
  document.getElementById("askAgent").onclick = open;
  return {
    open,
    active: () => d.open,
    discard: () => {
      clear();
      d.close();
    },
  };
}
