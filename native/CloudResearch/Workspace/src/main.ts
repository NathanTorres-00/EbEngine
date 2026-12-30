// EB Engine 3.0 workspace prototype entry point.
import "../DesignSystem/tokens.css";
import "./styles/app.css";
import { createStore } from "./core/index.ts";
import { riverValleyProject } from "./core/project.ts";
import { readAutosave } from "./core/store.ts";
import { App } from "./ui/app.ts";
import { startQueueRunner } from "./ui/workspaces.ts";

const root = document.getElementById("app")!;
const store = createStore(riverValleyProject());
const app = new App(store, root);
startQueueRunner(app);
const params = new URLSearchParams(location.search);
const ws = params.get("ws");
if (ws) app.switchWorkspace(ws as any);
if (params.has("select")) {
  const name = params.get("select")!.toLowerCase();
  const id = store.project.order.find((i) => store.project.objects[i].name.toLowerCase().includes(name));
  if (id) store.select([id]);
}
if (!params.has("fresh") && readAutosave(localStorage)) app.offerRecovery();
(window as any).ebApp = app;
