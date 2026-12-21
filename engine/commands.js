// Both direct edits and agent proposals use the same numeric domain.
// Validate the whole transaction before touching resources or histories.
export function commands(schema, read, write) {
  const registry = new Map(schema.map((s) => [s.id, s])),
    past = [],
    future = [];
  function preview(patch) {
    if (!patch || Array.isArray(patch) || typeof patch !== "object")
      throw Error("Expected a settings object");
    return Object.entries(patch)
      .map(([id, value]) => {
        const spec = registry.get(id);
        if (!spec) throw Error("Unknown control " + id);
        const { label, min, max, step, type } = spec;
        if (
          type === "boolean"
            ? typeof value !== "boolean"
            : !Number.isFinite(value) ||
              value < min ||
              value > max ||
              Math.abs(
                (value - min) / step - Math.round((value - min) / step),
              ) > 1e-6
        )
          throw Error(
            label +
              " needs " +
              (type === "boolean"
                ? "true or false"
                : min + " to " + max + " in steps of " + step),
          );
        return { id, label, before: read(id), after: value };
      })
      .filter((c) => c.before !== c.after);
  }
  function run(changes, key) {
    const rollback = [];
    try {
      for (const c of changes) {
        rollback.push([c.id, read(c.id)]);
        write(c.id, c[key]);
      }
    } catch (e) {
      for (const [id, value] of rollback.reverse()) write(id, value);
      throw e;
    }
  }
  function remember(changes) {
    if (!changes.length) return;
    past.push(changes);
    if (past.length > 100) past.shift();
    future.length = 0;
  }
  function replay(from, to, key) {
    if (!from.length) return false;
    const changes = from.at(-1);
    if (changes.restore) changes.restore(key);
    else run(changes, key);
    to.push(from.pop());
    return true;
  }
  return {
    snapshot: () => Object.fromEntries(schema.map((s) => [s.id, read(s.id)])),
    search: (term = "") =>
      schema
        .filter((s) =>
          (s.label + " " + s.id + " " + s.group)
            .toLowerCase()
            .includes(term.toLowerCase()),
        )
        .map((s) => ({ ...s, value: read(s.id) })),
    preview,
    // Temporary scene previews never enter undo history.
    transient(patch) {
      run(preview(patch), "after");
    },
    apply(patch) {
      const changes = preview(patch);
      run(changes, "after");
      remember(changes);
      return changes;
    },
    remember,
    transaction(restore) {
      remember({ restore, length: 1 });
    },
    clear() {
      past.length = 0;
      future.length = 0;
    },
    undo: () => replay(past, future, "before"),
    redo: () => replay(future, past, "after"),
  };
}
