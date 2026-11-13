import { QueryClient } from "@tanstack/react-query";
import { errCode } from "./api";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (count, e) => !["UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "PAYMENT_REQUIRED", "PRECONDITION_FAILED"].includes(errCode(e)) && count < 2,
    },
  },
});
