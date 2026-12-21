module.exports = (send, files) => {
  const item = (label, id, accelerator) => ({
    label,
    accelerator,
    click: () => send(id),
  });
  const menu = (label, ...submenu) => ({ label, submenu });
  return [
    { role: "appMenu" },
    menu(
      "File",
      item("New Scene…", "new", "Cmd+N"),
      item("Open Project…", "open", "Cmd+O"),
      menu("Open Recent", ...files.map((f, i) => item(f, "recent:" + i))),
      item("Save", "save", "Cmd+S"),
      item("Save As…", "saveAs", "Cmd+Shift+S"),
      item("Recover Autosave…", "recover"),
      item("Import Assets…", "import", "Cmd+I"),
      item("Asset Library…", "library"),
      { role: "close" },
    ),
    menu(
      "Edit",
      item("Undo", "undo", "Cmd+Z"),
      item("Redo", "redo", "Cmd+Shift+Z"),
      ...["cut", "copy", "paste", "selectAll"].map((role) => ({ role })),
    ),
    menu(
      "Scene",
      item("Find a Control", "find", "Cmd+K"),
      item("Explore", "Explore"),
      item("Performance", "Performance"),
      item("System Monitor", "monitor"),
    ),
    menu(
      "Object",
      item("Add Object…", "add"),
      item("Duplicate", "duplicate", "Cmd+D"),
      item("Group", "group", "Cmd+G"),
    ),
    menu(
      "World",
      ...[
        "World",
        "Sky",
        "Terrain",
        "River",
        "Lighting",
        "Meadow",
        "Trees",
        "Wind",
      ].map((n) => item(n, n)),
    ),
    menu(
      "Render",
      item("Export & Queue…", "output", "Cmd+Return"),
      item("Camera", "Camera"),
      item("Timeline", "timeline"),
    ),
    menu(
      "Agent",
      item("Ask EB Agent…", "agent", "Cmd+J"),
      item("Structured Commands", "Agent"),
    ),
    { role: "windowMenu" },
    menu(
      "Help",
      item("Film Guide", "filmguide"),
      item("Studio Shortcuts", "help"),
    ),
  ];
};
