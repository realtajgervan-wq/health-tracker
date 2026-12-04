import type { Metadata } from "next";
import { AuthForm } from "../AuthForm";

export const metadata: Metadata = { title: "Create account · Health Tracker" };

export default function SignUpPage() {
  return <AuthForm mode="sign-up" />;
}
