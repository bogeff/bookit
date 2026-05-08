import { redirect } from "next/navigation";

export default async function SlotsRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessSlug: string }>;
  searchParams: Promise<{ serviceId?: string }>;
}) {
  const { businessSlug } = await params;
  const { serviceId } = await searchParams;

  if (serviceId) {
    redirect(`/book/${businessSlug}/slots/${serviceId}`);
  }

  redirect(`/book/${businessSlug}`);
}
