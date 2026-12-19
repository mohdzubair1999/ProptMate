// Text messages through Twilio. Off until three settings exist on the server (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM):
// until then every send quietly does nothing, so the rest of the app is never affected. Only people who switch texts on (and give their own
// mobile number) are ever texted. No tenant is texted: the numbers belong to staff.

export function smsConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM);
}

// UK mobile in any common spelling -> +447xxxxxxxxx, or null. Only UK mobiles (07...) are accepted.
export function normaliseUkMobile(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let d = input.replace(/[\s()\-.]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "44" + d.slice(1);
  return /^447\d{9}$/.test(d) ? `+${d}` : null;
}

export function clipSms(text: string, max = 300): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1).trimEnd() + "…";
}

export function dayAheadText(jobs: { address: string; at: Date | null }[], dayLabel: string): string | null {
  if (jobs.length === 0) return null;
  const time = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" }).format(d) : null);
  const first = [...jobs].sort((a, b) => (a.at?.getTime() ?? Infinity) - (b.at?.getTime() ?? Infinity))[0];
  const t = time(first.at);
  return clipSms(`ProptMate: ${jobs.length} inspection${jobs.length === 1 ? "" : "s"} ${dayLabel}. First: ${first.address}${t ? ` at ${t}` : ""}. Open My day for the order.`);
}

export function checkOutText(address: string, when: Date | null): string {
  const d = when ? new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short" }).format(when) : "soon";
  return clipSms(`ProptMate: check-out coming up at ${address} (${d}).`);
}

// Sends one text. true only if Twilio accepted it. Never throws.
export async function sendSms(to: string, body: string, env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    if (!smsConfigured(env)) return false;
    const num = normaliseUkMobile(to);
    if (!num) return false;
    const sid = env.TWILIO_ACCOUNT_SID!;
    const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: num, From: env.TWILIO_FROM!, Body: clipSms(body) }).toString(),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
