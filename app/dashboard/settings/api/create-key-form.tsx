"use client";

import { useActionState } from "react";
import { createApiKey } from "@/lib/actions/apiKeys";

export default function CreateKeyForm() {
  const [state, action, pending] = useActionState(createApiKey, undefined);
  return (
    <form action={action} className="bg-white border border-line rounded-xl p-5 space-y-3">
      <label className="block text-sm text-ink" htmlFor="key-name">Name for the new key</label>
      <input id="key-name" name="name" maxLength={60} required placeholder="e.g. Our reporting dashboard" className="w-full border border-line rounded-lg px-3 py-2 text-sm" />
      <button disabled={pending} className="bg-signal text-white px-4 py-2 rounded-full text-sm font-medium disabled:opacity-60" data-testid="create-key">{pending ? "Creating..." : "Create key"}</button>
      {state?.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      {state?.key && (
        <div className="border border-amber-300 bg-amber-50 rounded-lg p-3" data-testid="new-key">
          <p className="text-sm text-ink font-medium">Copy this key now. It is shown only once.</p>
          <code className="block mt-2 text-xs break-all select-all">{state.key}</code>
        </div>
      )}
    </form>
  );
}
