// Sign-up and password guardrails shown before anything is sent. The API's own
// limits (routes/auth.js) are the floor: name 1-150 characters, email of up to
// 255 characters in a basic address shape, password 12-128 characters. The
// strength rules here are stricter, and the API doesn't enforce them yet.

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
const PASSPHRASE_LENGTH = 16;

// The most common leaked passwords that still pass a 12-character minimum.
const COMMON = new Set([
  "password1234", "password12345", "password123!", "123456789012", "1234567890123",
  "qwertyuiop12", "qwerty123456", "iloveyou1234", "adminadmin12", "letmein12345",
  "welcome12345", "abc123456789", "000000000000", "111111111111", "passw0rd1234",
  "tracelink123", "tracelink1234",
]);

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function nameError(value) {
  const name = value.trim();
  if (!name) return "Enter your full name.";
  if (name.length < 2) return "Enter your full name, at least 2 characters.";
  if (name.length > 150) return "Keep your name to 150 characters.";
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(name)) {
    return "Use letters, spaces, apostrophes, periods or hyphens in your name.";
  }
  return "";
}

export function emailError(value) {
  const email = value.trim().toLowerCase();
  if (!email) return "Enter your email address.";
  if (email.length > 255 || !EMAIL_SHAPE.test(email)) return "Enter an email address such as name@example.com.";
  return "";
}

// Each rule: { id, label, met }. "strong" is true when every rule is met.
export function checkPassword(password, { email = "", fullName = "" } = {}) {
  const lower = password.toLowerCase();
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  const isPassphrase = password.length >= PASSPHRASE_LENGTH;

  const personal = [email.split("@")[0]?.toLowerCase(), ...fullName.toLowerCase().split(/\s+/)].filter(
    (part) => part && part.length >= 3
  );

  const rules = [
    {
      id: "length",
      label: `${PASSWORD_MIN} to ${PASSWORD_MAX} characters`,
      met: password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX,
    },
    {
      id: "mix",
      label: `Three of: lowercase, uppercase, number, symbol (or ${PASSPHRASE_LENGTH}+ characters)`,
      met: classes >= 3 || isPassphrase,
    },
    {
      id: "personal",
      label: "Doesn't contain your name or email",
      met: password.length > 0 && !personal.some((part) => lower.includes(part)),
    },
    { id: "common", label: "Isn't a commonly used password", met: password.length > 0 && !COMMON.has(lower) },
  ];

  const metCount = rules.filter((rule) => rule.met).length;
  const strong = metCount === rules.length;
  // 0-4 for the meter; long, varied passwords get the top mark.
  const score = !password ? 0 : strong ? (isPassphrase && classes >= 3 ? 4 : 3) : Math.min(metCount, 2);
  const label = ["", "Weak", "Fair", "Good", "Strong"][score];
  return { rules, strong, score, label };
}
