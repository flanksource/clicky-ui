import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ErrorWrapper, setFallbackIconProvider } from "@flanksource/clicky-ui";
import { clickyIconProvider } from "@flanksource/clicky-ui/icons";
import { FlanksourceIcon } from "@flanksource/clicky-ui/connections";
import { queryClient } from "./query-client";
import { VocabularyProvider } from "./vocabularies/config";
import "@flanksource/clicky-ui/styles.css";
import "./styles.css";
const bookmarklet =
  new URLSearchParams(location.search).get("bookmarklet") === "1";
const App = lazy(() =>
  import("./App").then((module) => ({ default: module.App })),
);
const BookmarkletPanel = lazy(() =>
  import("./bookmarklet/BookmarkletPanel").then((module) => ({ default: module.BookmarkletPanel })),
);
if (!bookmarklet) void import("@flanksource/clicky-ui/react-grab");

// Schema-driven surfaces carry icons as runtime strings (x-enum-icons, x-icon,
// <Icon name="...">), which no import can resolve. Registering this package's
// own generated set is what turns those names into glyphs instead of `?`;
// FlanksourceIcon then resolves product logos such as connection types.
setFallbackIconProvider(clickyIconProvider(FlanksourceIcon));

// react-rnd (used by ChatWindow's draggable frame) reads `process.env` in its
// drag logger; the browser has no `process`, so provide a minimal shim.
(globalThis as { process?: { env: Record<string, string> } }).process ??= {
  env: {},
};

const root = document.getElementById("app");
if (!root) throw new Error("#app root not found");
createRoot(root).render(
  <ErrorWrapper>
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<p>Loading playground…</p>}>
        <VocabularyProvider>
          {bookmarklet ? <BookmarkletPanel /> : <App />}
        </VocabularyProvider>
      </Suspense>
    </QueryClientProvider>
  </ErrorWrapper>,
);
