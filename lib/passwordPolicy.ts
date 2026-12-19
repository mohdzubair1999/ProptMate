// What counts as an acceptable new password. Applied when someone signs up, resets or changes a password, or when an admin sets one for a team member.
// Existing passwords keep working; the rule only applies to new ones. Pure code, tested directly. No client-side-only checks: the server enforces the length too.
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

// The passwords attackers try first (long enough to pass a length rule, so they need naming).
const COMMON = new Set([
  "password12", "password123", "password1234", "passw0rd123", "1234567890", "12345678910", "0123456789", "qwertyuiop", "qwerty12345", "qwerty123456",
  "1q2w3e4r5t", "1qaz2wsx3e", "iloveyou12", "iloveyou123", "welcome123", "welcome1234", "letmein123", "letmein1234", "admin12345", "administrator",
  "changeme123", "abc1234567", "abcd123456", "monkey1234", "dragon1234", "football123", "baseball123", "superman123", "trustno1234", "proptmate123",
  "proptmate1", "proptmate12", "property123", "inspection1", "inspector123", "london12345", "london123456", "password!23", "p@ssword123", "p@ssw0rd123",
  "aaaaaaaaaa", "1111111111", "0000000000", "qazwsxedc123", "zaq12wsxcde3", "mypassword1", "mypassword12", "123456789a", "a123456789", "123456789q",
]);

export type PasswordCheck = { ok: true } | { ok: false; reason: string };

export function checkPassword(password: unknown, context: { email?: string | null; name?: string | null } = {}): PasswordCheck {
  if (typeof password !== "string") return { ok: false, reason: "Enter a password." };
  if (password.length < MIN_PASSWORD_LENGTH) return { ok: false, reason: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  if (password.length > MAX_PASSWORD_LENGTH) return { ok: false, reason: `Use at most ${MAX_PASSWORD_LENGTH} characters.` };
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return { ok: false, reason: "That password is too common. Choose something harder to guess." };
  if (/^(.)\1+$/.test(password)) return { ok: false, reason: "A password made of one repeated character is too easy to guess." };
  if (/^(0123456789|1234567890|abcdefghij|qwertyuiop)/i.test(password) && new Set(password).size <= 10) return { ok: false, reason: "That is an easy pattern to guess. Choose something harder." };
  const local = String(context.email ?? "").split("@")[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) return { ok: false, reason: "Do not use your email address in your password." };
  return { ok: true };
}
