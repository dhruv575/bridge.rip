import { createRoot } from "react-dom/client";
import { App } from "./App";
import {useState} from "react";
import {Onboarding} from "./Onboarding";
import "./style.css";
import "./workspace.css";
// A standalone review route never mounts App or its account/network hooks.
function OnboardingPlayground(){const [run,restart]=useState(0);return <div style={{height:"100dvh",display:"flex",overflow:"hidden"}}><Onboarding key={run} onClose={()=>restart(n=>n+1)}/></div>;}
createRoot(document.getElementById("root")!).render(new URLSearchParams(location.search).get("preview")==="onboarding"?<OnboardingPlayground/>:<App />);

import "./tools.css";
import "./chat-polish.css";
import "./servers.css";
import "./dark.css";

// Keep keyboard navigation immediate while pointer interactions retain tactile feedback.
document.addEventListener("keydown", () => { document.documentElement.dataset.input = "keyboard"; }, true);
document.addEventListener("pointerdown", () => { document.documentElement.dataset.input = "pointer"; }, true);
import "./signal-desktop.css";

import "./liquid-glass.css";
