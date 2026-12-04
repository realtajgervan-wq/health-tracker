"use client";

// Account: who is signed in, and Sign out. Signing out clears this device's
// per-person local data (coach history, Wrapped memory, …) before the server
// action ends the session and returns to /sign-in.

import { useFormStatus } from "react-dom";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { clearLocalUserData } from "@/lib/auth/clearLocal";
import { ICON_STROKE, quietClass } from "@/components/goals/form";
import s from "@/components/ui/screen.module.css";

function SignOutButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${quietClass} mt-4 w-full`}>
      <LogOut aria-hidden size={16} strokeWidth={ICON_STROKE} />
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}

export function AccountSection({ email }: { email: string | null }) {
  return (
    <section aria-labelledby="account-title">
      <h2 id="account-title" className={s.sectionTitle}>
        Account
      </h2>
      {email && <p className={`${s.sectionMeta} mt-1 truncate`}>Signed in as {email}</p>}
      <form action={signOut} onSubmit={() => clearLocalUserData()}>
        <SignOutButton />
      </form>
    </section>
  );
}
