import type { Metadata } from "next";
import { safeNext } from "@/lib/auth/redirect";
import { AuthForm } from "../AuthForm";

export const metadata: Metadata = { title: "Sign in · Health Tracker" };

const NOTICES: Record<string, string> = {
  link: "That link has expired or was already used. Sign in, or create the account again.",
};

export default async function SignInPage(props: PageProps<"/sign-in">) {
  const sp = await props.searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined, "");
  const error = typeof sp.error === "string" ? NOTICES[sp.error] : undefined;
  return <AuthForm mode="sign-in" next={next || undefined} notice={error} />;
}
