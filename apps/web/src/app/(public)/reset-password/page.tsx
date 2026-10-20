import { Suspense } from "react";
import { ResetPasswordForm } from "./ResetPasswordForm";

// Not in any theme scope, like /login and /forgot-password — always light.
// → Calendra_brain/03-Architecture/Theming-and-Design-Tokens.md
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
