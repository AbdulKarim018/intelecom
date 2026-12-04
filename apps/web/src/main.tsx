import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import { createRoot } from "react-dom/client";
import "./styles.css";

import { App } from "./app";

createRoot(document.getElementById("root")!).render(<App />);
