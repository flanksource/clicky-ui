import type { ChatModel } from "@flanksource/clicky-ui/chat";
import type { RuntimeCatalogFamily } from "@flanksource/clicky-ui/ai";
import { requestJson } from "../api";
import { RUNTIME_PROFILES_MODELS_ROUTE, RUNTIME_PROFILES_RUNTIMES_ROUTE } from "../routes";


export function fetchRuntimeCatalog(): Promise<RuntimeCatalogFamily[]> {
  return requestJson<RuntimeCatalogFamily[]>(RUNTIME_PROFILES_RUNTIMES_ROUTE);
}

export function fetchModelCatalog(): Promise<ChatModel[]> {
  return requestJson<ChatModel[]>(RUNTIME_PROFILES_MODELS_ROUTE);
}
