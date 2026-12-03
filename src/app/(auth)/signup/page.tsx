import type { Metadata } from "next";
import { AuthScreen } from "@/features/auth/components/auth-screen";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage() {
  return <AuthScreen mode="signup" />;
}
