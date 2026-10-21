import { apiRequest } from "@/lib/api";
import { ConfirmBooking } from "./ConfirmBooking";
import { BookingShell } from "@/components/book/BookingChrome";
import { BookingSteps } from "@/components/book/BookingSteps";
import { BusinessProfile, type BusinessProfileData } from "@/components/book/BusinessProfile";
import { BookingSummary } from "./BookingSummary";
import { BackLink } from "@/components/book/ui";

interface BusinessPublic extends BusinessProfileData {
  id: string;
  slug: string;
  services: Array<{ id: string; name: string }>;
  staff: Array<{ id: string; firstName: string; lastName: string; photoUrl: string | null }>;
  depositConfig: unknown;
}

export default async function ConfirmPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessSlug: string }>;
  searchParams: Promise<{
    serviceId?: string;
    staffId?: string;
    startTime?: string;
    staffName?: string;
  }>;
}) {
  const { businessSlug } = await params;
  const sp = await searchParams;

  if (!sp.serviceId || !sp.staffId || !sp.startTime) {
    return (
      <BookingShell businessName="">
        <div className="py-16 text-center">
          <p className="text-sm text-muted">
            Missing booking details.{" "}
            <a href={`/book/${businessSlug}`} className="font-semibold text-link underline underline-offset-4">
              Start over
            </a>
          </p>
        </div>
      </BookingShell>
    );
  }

  let business: BusinessPublic | null = null;
  try {
    business = await apiRequest<BusinessPublic>(`/api/v1/public/businesses/${businessSlug}`, {
      cache: "no-store",
    });
  } catch {
    // Non-fatal — the summary and form still work without the profile header.
  }

  const serviceName = business?.services?.find((s) => s.id === sp.serviceId)?.name;
  const staffMember = business?.staff?.find((s) => s.id === sp.staffId);
  const staffDisplayName = sp.staffName
    ? decodeURIComponent(sp.staffName)
    : staffMember
      ? `${staffMember.firstName} ${staffMember.lastName}`
      : null;

  const backHref = `/book/${businessSlug}/slots/${sp.serviceId}${sp.staffId ? `?staffId=${sp.staffId}` : ""}`;

  return (
    <BookingShell businessName={business?.name ?? ""}>
      {business && <BusinessProfile business={business} variant="compact" />}

      <div className="mt-7">
        <BookingSteps current={3} />
      </div>

      <div className="mt-6">
        <BackLink href={backHref}>
          {serviceName ?? "Back"}
          {staffDisplayName ? ` · ${staffDisplayName}` : ""}
        </BackLink>
      </div>

      <div className="mt-5">
        <BookingSummary
          serviceName={serviceName}
          staffName={staffDisplayName}
          startTime={sp.startTime}
        />
      </div>

      <div className="mt-5">
        <ConfirmBooking
          businessSlug={businessSlug}
          serviceId={sp.serviceId}
          staffId={sp.staffId}
          startTime={sp.startTime}
        />
      </div>
    </BookingShell>
  );
}
