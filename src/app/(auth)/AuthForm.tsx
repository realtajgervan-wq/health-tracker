"use client";

import Link from "next/link";
import { useActionState, type CSSProperties } from "react";
import { signIn, signUp, type AuthState } from "./actions";
import a from "@/components/ui/flow.module.css";

const COPY = {
  "sign-in": {
    title: "Welcome back",
    lede: "Pick up where you left off.",
    submit: "Sign in",
    pending: "Signing in…",
    switchText: "New here?",
    switchLink: "Create an account",
    switchHref: "/sign-up",
    autocomplete: "current-password",
  },
  "sign-up": {
    title: "Make it yours",
    lede: "Your food, your body, your pace. Private to you.",
    submit: "Create account",
    pending: "Creating…",
    switchText: "Have an account?",
    switchLink: "Sign in",
    switchHref: "/sign-in",
    autocomplete: "new-password",
  },
} as const;

function rise(i: number) {
  return { className: a.rise, style: { "--i": i } as CSSProperties };
}

export function AuthForm({
  mode,
  next,
  notice,
}: {
  mode: "sign-in" | "sign-up";
  next?: string;
  notice?: string;
}) {
  const c = COPY[mode];
  const [state, action, pending] = useActionState<AuthState, FormData>(
    mode === "sign-in" ? signIn : signUp,
    {},
  );

  if (state.sentTo) {
    return (
      <main className={a.screen}>
        <p {...rise(0)}>
          <span className={a.brand}>Health Tracker</span>
        </p>
        <h1 className={`${a.title} ${a.rise}`} style={{ "--i": 1 } as CSSProperties}>
          Check your email
        </h1>
        <p className={`${a.lede} ${a.rise}`} style={{ "--i": 2 } as CSSProperties}>
          We sent a link to <span className="text-white">{state.sentTo}</span>. Open it on this
          device to finish setting up.
        </p>
        <p className={`${a.switch} ${a.rise}`} style={{ "--i": 3 } as CSSProperties}>
          Already confirmed? <Link href="/sign-in">Sign in</Link>
        </p>
      </main>
    );
  }

  return (
    <main className={a.screen}>
      <p {...rise(0)}>
        <span className={a.brand}>Health Tracker</span>
      </p>
      <h1 className={`${a.title} ${a.rise}`} style={{ "--i": 1 } as CSSProperties}>
        {c.title}
      </h1>
      <p className={`${a.lede} ${a.rise}`} style={{ "--i": 2 } as CSSProperties}>
        {c.lede}
      </p>

      <form action={action} className={a.form} noValidate>
        {next && <input type="hidden" name="next" value={next} />}
        <div {...rise(3)}>
          <label htmlFor="email" className={a.label}>
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            defaultValue={state.email ?? ""}
            placeholder="you@example.com"
            className={a.input}
          />
        </div>
        <div {...rise(4)}>
          <label htmlFor="password" className={a.label}>
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={c.autocomplete}
            required
            minLength={mode === "sign-up" ? 8 : undefined}
            placeholder={mode === "sign-up" ? "At least 8 characters" : ""}
            className={a.input}
          />
        </div>

        <div aria-live="polite" className="min-h-5">
          {(state.error ?? notice) && <p className={a.error}>{state.error ?? notice}</p>}
        </div>

        <div {...rise(5)}>
          <button type="submit" disabled={pending} className={a.primary}>
            {pending ? c.pending : c.submit}
          </button>
        </div>
      </form>

      <p className={`${a.switch} ${a.rise}`} style={{ "--i": 6 } as CSSProperties}>
        {c.switchText} <Link href={c.switchHref}>{c.switchLink}</Link>
      </p>
    </main>
  );
}
