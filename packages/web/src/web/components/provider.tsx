import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { errCode, orpc } from "@/lib/api";

const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      retry: (count, e) => !["UNAUTHORIZED", "FORBIDDEN", "PAYMENT_REQUIRED", "PRECONDITION_FAILED", "NOT_FOUND"].includes(errCode(e) ?? "") && count < 2,
    },
  },
  queryCache: new QueryCache({
    onError: (e, q) => {
      const code = errCode(e);
      // Access changed mid-session (subscription lapsed, password reset): re-evaluate the gate.
      if ((code === "PAYMENT_REQUIRED" || code === "PRECONDITION_FAILED" || code === "UNAUTHORIZED") && (q.queryKey[0] as string[])?.[0] !== "me") {
        queryClient.invalidateQueries({ queryKey: orpc.me.key() });
      }
    },
  }),
});

interface ProviderProps {
  children: React.ReactNode;
}

// App-level providers — add theme/context providers here, wrapping children.
// QueryClientProvider must stay (all API calls run through TanStack Query).
export function Provider({ children }: ProviderProps) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
