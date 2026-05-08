import { redirect } from "next/navigation";

export default function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string };
}) {
  const params = new URLSearchParams({ login: "1" });
  if (searchParams.next) params.set("next", searchParams.next);
  redirect(`/?${params}`);
}
