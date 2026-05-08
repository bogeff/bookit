import { redirect } from "next/navigation";

// The forgot-password flow is now a modal. Any direct visit opens the home
// page with the forgot-password modal auto-triggered via ?forgot=1.
export default function ForgotPasswordPage() {
  redirect("/?forgot=1");
}
