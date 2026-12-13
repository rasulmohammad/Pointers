// Create account and Log in forms. Presentational only: props in, callbacks out.
// The parent stores the account and passes a server or store error in `error`.

import { useId, useRef, useState, type ChangeEvent, type FormEvent, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { Button } from "./components";
import { StateBox } from "./states";
import { checkCreateAccount, checkLogIn, type AuthErrors, type AuthField } from "./auth-logic";
import "./auth.css";

const FIELD_ORDER: AuthField[] = ["name", "email", "password"];

// ---------- Shared parts ----------

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  inputRef: Ref<HTMLInputElement>;
}

function Field({ label, error, inputRef, ...input }: FieldProps) {
  const id = useId();
  const errorId = useId();
  return (
    <div className="auth__field">
      <label htmlFor={id} className="auth__label">
        {label}
      </label>
      <input
        id={id}
        ref={inputRef}
        className="auth__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...input}
      />
      {error && (
        <p id={errorId} className="auth__error">
          {error}
        </p>
      )}
    </div>
  );
}

interface ShellProps {
  title: string;
  lead?: string;
  onBack: () => void;
  onSubmit: (e: FormEvent) => void;
  error?: string | null;
  busy?: boolean;
  submitLabel: string;
  switchText: string;
  switchLabel: string;
  onSwitch: () => void;
  children: ReactNode;
}

function AuthShell(p: ShellProps) {
  return (
    <form className="auth" onSubmit={p.onSubmit} noValidate>
      <button type="button" className="auth__back" aria-label="Back" onClick={p.onBack}>
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <header className="auth__header">
        <h1 className="auth__title">{p.title}</h1>
        {p.lead && <p className="auth__lead">{p.lead}</p>}
      </header>

      <div className="auth__fields">{p.children}</div>

      <div className="auth__footer">
        {p.error && <StateBox tone="error" role="alert" title={p.error} />}
        <Button type="submit" block disabled={p.busy}>
          {p.submitLabel}
        </Button>
        <p className="auth__switch">
          {p.switchText}{" "}
          <button type="button" className="auth__link" onClick={p.onSwitch}>
            {p.switchLabel}
          </button>
        </p>
      </div>
    </form>
  );
}

/** Field refs plus a helper that focuses the first field with an error. */
function useFieldRefs() {
  const refs = {
    name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
  };
  const focusFirst = (errors: AuthErrors) => {
    const first = FIELD_ORDER.find((f) => errors[f]);
    if (first) refs[first].current?.focus();
  };
  return { refs, focusFirst };
}

// ---------- Create account ----------

export interface CreateAccountFormProps {
  onSubmit: (v: { name: string; email: string; password: string }) => void;
  onLogIn: () => void;
  onBack: () => void;
  error?: string | null;
  busy?: boolean;
}

export function CreateAccountForm({ onSubmit, onLogIn, onBack, error, busy }: CreateAccountFormProps) {
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<AuthErrors>({});
  const { refs, focusFirst } = useFieldRefs();

  const set = (key: "name" | "email" | "password") => (e: ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const check = checkCreateAccount(values);
    if (!check.ok) {
      setErrors(check.errors);
      focusFirst(check.errors);
      return;
    }
    setErrors({});
    onSubmit({ name: values.name.trim(), email: values.email.trim(), password: values.password });
  };

  return (
    <AuthShell
      title="Create your account"
      lead="Takes under a minute."
      onBack={onBack}
      onSubmit={submit}
      error={error}
      busy={busy}
      submitLabel="Create account"
      switchText="Have an account?"
      switchLabel="Log in"
      onSwitch={onLogIn}
    >
      <Field
        label="Name"
        inputRef={refs.name}
        error={errors.name}
        type="text"
        autoComplete="name"
        value={values.name}
        onChange={set("name")}
      />
      <Field
        label="Email"
        inputRef={refs.email}
        error={errors.email}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        value={values.email}
        onChange={set("email")}
      />
      <Field
        label="Password"
        inputRef={refs.password}
        error={errors.password}
        type="password"
        autoComplete="new-password"
        placeholder="8 characters or more"
        value={values.password}
        onChange={set("password")}
      />
    </AuthShell>
  );
}

// ---------- Log in ----------

export interface LogInFormProps {
  onSubmit: (v: { email: string; password: string }) => void;
  onCreateAccount: () => void;
  onBack: () => void;
  error?: string | null;
  busy?: boolean;
}

export function LogInForm({ onSubmit, onCreateAccount, onBack, error, busy }: LogInFormProps) {
  const [values, setValues] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<AuthErrors>({});
  const { refs, focusFirst } = useFieldRefs();

  const set = (key: "email" | "password") => (e: ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const check = checkLogIn(values);
    if (!check.ok) {
      setErrors(check.errors);
      focusFirst(check.errors);
      return;
    }
    setErrors({});
    onSubmit({ email: values.email.trim(), password: values.password });
  };

  return (
    <AuthShell
      title="Welcome back"
      onBack={onBack}
      onSubmit={submit}
      error={error}
      busy={busy}
      submitLabel="Log in"
      switchText="New here?"
      switchLabel="Create account"
      onSwitch={onCreateAccount}
    >
      <Field
        label="Email"
        inputRef={refs.email}
        error={errors.email}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        value={values.email}
        onChange={set("email")}
      />
      <Field
        label="Password"
        inputRef={refs.password}
        error={errors.password}
        type="password"
        autoComplete="current-password"
        value={values.password}
        onChange={set("password")}
      />
    </AuthShell>
  );
}
