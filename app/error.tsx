"use client";

import ErrorPanel from "@/components/ErrorPanel";

// Shown instead of a blank page if something on a page fails (see components/ErrorPanel.tsx).
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel error={error} reset={reset} where="app" />;
}
