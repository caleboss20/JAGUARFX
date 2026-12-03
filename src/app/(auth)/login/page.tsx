import type { Metadata } from "next";
import { AuthScreen } from "@/features/auth/components/auth-screen";

export const metadata: Metadata = { title: "Log in" };

export default function LogInPage() {
  return <AuthScreen mode="login" />;
}
