// Dev entry for the merchant console: /src/merchant/index.html while `npm run dev` runs.
// Add ?fake to save rules in memory, because `npm run dev` does not run Netlify Functions.
// The real route (/merchant) needs a change in src/App.tsx. See plans/ui-foundations.md.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/tokens.css";
import { fakeSaveRule, postRule } from "./api";
import { MerchantConsole } from "./MerchantConsole";

const useFakeSave = new URLSearchParams(location.search).has("fake");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MerchantConsole saveRule={useFakeSave ? fakeSaveRule : postRule} />
  </StrictMode>,
);
