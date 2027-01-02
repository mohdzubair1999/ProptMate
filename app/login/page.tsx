import Link from "next/link";
import LoginForm from "./login-form";

export const metadata = { title: "Log in · ProptMate" };

// A server page: the form is sent already drawn, so it appears at once instead of after the scripts have run.
export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => { const v = sp?.[k]; return Array.isArray(v) ? v[0] ?? null : v ?? null; };
  return (
    <main className="min-h-screen bg-paper flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <Link href="/" className="font-display font-700 text-lg text-ink">
          ProptMate
        </Link>
        <h1 className="font-display font-600 text-2xl text-ink mt-6">Log in</h1>
        <LoginForm reset={one("reset") === "1"} deleted={one("deleted") === "1"} reason={one("reason") ?? ""} nextRaw={one("next")} />
      </div>
    </main>
  );
}
