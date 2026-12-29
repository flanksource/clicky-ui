import { QueryClient, QueryClientContext, QueryClientProvider } from "@tanstack/react-query";
import { useContext, useState, type ReactNode } from "react";

// QueryClientFallback gives its children the host's react-query client, or one
// of its own in a form whose host has none.
export function QueryClientFallback({ children }: { children: ReactNode }) {
  const hostClient = useContext(QueryClientContext);
  const [ownClient] = useState(() => (hostClient ? undefined : new QueryClient()));
  return ownClient ? <QueryClientProvider client={ownClient}>{children}</QueryClientProvider> : <>{children}</>;
}
