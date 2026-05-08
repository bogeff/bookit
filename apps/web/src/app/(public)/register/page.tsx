import { redirect } from "next/navigation";

// The registration form is now a modal. Any direct visit to /register opens
// the home page with the register modal auto-triggered.
export default function RegisterPage() {
  redirect("/?register=1");
}
