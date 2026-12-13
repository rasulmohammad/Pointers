// Pure checks for the Create account and Log in forms. No React, no storage.

export type AuthField = "name" | "email" | "password";
export type AuthErrors = Partial<Record<AuthField, string>>;
export type AuthCheck = { ok: true } | { ok: false; errors: AuthErrors };

export const PASSWORD_MIN = 8;

const ERR = {
  name: "Enter your name.",
  email: "Enter an email like you@example.com.",
  passwordShort: `Use ${PASSWORD_MIN} characters or more.`,
  passwordEmpty: "Enter your password.",
};

/** Simple x@y.z shape. Not a full RFC check. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function result(errors: AuthErrors): AuthCheck {
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };
}

export function checkCreateAccount(v: { name: string; email: string; password: string }): AuthCheck {
  const errors: AuthErrors = {};
  if (!v.name.trim()) errors.name = ERR.name;
  if (!isEmail(v.email)) errors.email = ERR.email;
  if (v.password.length < PASSWORD_MIN) errors.password = ERR.passwordShort;
  return result(errors);
}

export function checkLogIn(v: { email: string; password: string }): AuthCheck {
  const errors: AuthErrors = {};
  if (!isEmail(v.email)) errors.email = ERR.email;
  if (!v.password) errors.password = ERR.passwordEmpty;
  return result(errors);
}
