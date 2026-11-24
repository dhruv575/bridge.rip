import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./style.css";
import "./workspace.css";
createRoot(document.getElementById("root")!).render(<App />);

import "./tools.css";
import "./chat-polish.css";
import "./servers.css";
import "./dark.css";

// Keep keyboard navigation immediate while pointer interactions retain tactile feedback.
document.addEventListener("keydown", () => { document.documentElement.dataset.input = "keyboard"; }, true);
document.addEventListener("pointerdown", () => { document.documentElement.dataset.input = "pointer"; }, true);
import "./signal-desktop.css";

import "./liquid-glass.css";
