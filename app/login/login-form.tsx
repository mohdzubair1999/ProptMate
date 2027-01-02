"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "@/lib/auth-client";
import Link from "next/link";
import PasswordInput from "@/components/PasswordInput";
import { safeNextPath, destinationAfterLogin } from "@/lib/safeRedirect";
import { clearSessionHint } from "@/lib/sessionHint";

// The address parts that change what the page says come from the server (see page.tsx), so the form is part of the page itself rather than drawn afterwards.
export default function LoginForm({ reset, deleted, reason, nextRaw }: { reset: boolean; deleted: boolean; reason: string; nextRaw: string | null }) {
  const router = useRouter();
  const justReset = reset;
  const justDeleted = deleted;
  const sessionExpired = reason === "expired";
  // the page they were on when the session ended; checked here as well, because anyone can type anything into an address
  const next = safeNextPath(nextRaw);
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // After an account deletion or a password reset they are not signed in, so the "was signed in" marker must not linger
  useEffect(() => {
    if (justDeleted || justReset) clearSessionHint();
  }, [justDeleted, justReset]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const res = await signIn.email(
      { email: form.email, password: form.password },
      {
        onSuccess(context) {
          // Checked explicitly here rather than relying solely on the plugin's own
          // onTwoFactorRedirect config — this is the pattern Better Auth's own docs show
          // most consistently, and having both is a safety net, not a conflict, since only
          // one path actually runs depending on whether 2FA is required.
          if ((context.data as any)?.twoFactorRedirect) {
            window.location.href = "/two-factor-verify" + (next ? `?next=${encodeURIComponent(next)}` : "");
          }
        },
      }
    );
    setLoading(false);

    if (res.error) {
      setError("Invalid email or password");
      return;
    }

    // If 2FA was required, onSuccess above already redirected — this only runs for accounts
    // without 2FA enabled, where the session is already fully established.
    if (!(res.data as any)?.twoFactorRedirect) {
      const role = (res.data?.user as any)?.role;
      router.push(destinationAfterLogin(next, role));
    }
  };

  return (
    <>
      {sessionExpired && (
        <div role="status" className="mt-6 bg-white border border-line rounded-lg p-3">
          <p className="text-sm text-slate">Your session expired. Log in again to carry on.</p>
        </div>
      )}

      {justReset && (
        <div className="mt-6 bg-verified/10 border border-verified/20 rounded-lg p-3">
          <p className="text-sm text-verified">Your password has been reset — log in with your new password below.</p>
        </div>
      )}

      {justDeleted && (
        <div className="mt-6 bg-white border border-line rounded-lg p-3">
          <p className="text-sm text-slate">Your account has been permanently deleted.</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="login-email" className="text-sm text-slate">Email</label>
          <input id="login-email" type="email" required onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal" />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="text-sm text-slate">Password</label>
            <Link href="/forgot-password" className="text-xs text-slate hover:text-ink underline inline-block py-2 px-1">
              Forgot password?
            </Link>
          </div>
          <PasswordInput id="login-password" required onChange={(e) => setForm({ ...form, password: e.target.value })} className="mt-1 w-full border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-signal" />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button type="submit" disabled={loading} className="w-full bg-signal text-white rounded-full py-2.5 font-medium hover:opacity-90 transition-opacity disabled:opacity-50">
          {loading ? "Logging in..." : "Log in"}
        </button>
      </form>

      <button onClick={() => signIn.social({ provider: "google", callbackURL: next ?? "/dashboard" })} className="mt-3 w-full border border-line rounded-full py-2.5 font-medium text-ink hover:border-ink transition-colors">
        Continue with Google
      </button>
      <button onClick={() => signIn.social({ provider: "microsoft", callbackURL: next ?? "/dashboard" })} className="mt-2 w-full border border-line rounded-full py-2.5 font-medium text-ink hover:border-ink transition-colors">
        Continue with Microsoft
      </button>

      <p className="text-sm text-slate mt-6 text-center">
        Don't have an account?{" "}
        <Link href="/signup" className="text-ink underline">
          Get started free
        </Link>
      </p>
    </>
  );
}

