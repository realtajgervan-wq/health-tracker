"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { CelebrationLayer } from "@/components/motion/CelebrationLayer";
import { RewardProvider } from "@/components/motion/RewardProvider";
import { AddFlowProvider } from "@/components/log/AddFlow";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1 },
        },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <RewardProvider>
        <AddFlowProvider>
          {children}
          <CelebrationLayer />
        </AddFlowProvider>
      </RewardProvider>
    </QueryClientProvider>
  );
}
