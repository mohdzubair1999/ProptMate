"use client";

import ErrorPanel from "@/components/ErrorPanel";

// A page inside the dashboard that fails: only the page is replaced, the menu stays, so there is always a way to move on.
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel error={error} reset={reset} where="dashboard" />;
}
