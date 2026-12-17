import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { restoreTheme } from "./lib/brand";
import { loadSite } from "./lib/platform";

restoreTheme();
loadSite();

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
