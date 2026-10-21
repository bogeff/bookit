import { apiRequest } from "@/lib/api";
import { SlotPicker } from "../SlotPicker";
import { BookingShell } from "@/components/book/BookingChrome";
import { BookingSteps } from "@/components/book/BookingSteps";
import { BusinessProfile, type BusinessProfileData } from "@/components/book/BusinessProfile";
import { BackLink } from "@/components/book/ui";

interface BusinessPublic extends BusinessProfileData {
  id: string;
  slug: string;
  services: Array<{ id: string; name: string; durationMinutes: number; customSlots: string[] | null }>;
  staff: Array<{ id: string; firstName: string; lastName: string; photoUrl: string | null }>;
  depositConfig: unknown;
}

export default async function SlotsPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessSlug: string; serviceId: string }>;
  searchParams: Promise<{ staffId?: string }>;
}) {
  const { businessSlug, serviceId } = await params;
  const sp = await searchParams;
  const staffId = sp.staffId;

  let business: BusinessPublic | null = null;
  let hasActiveStaff = true;

  try {
    business = await apiRequest<BusinessPublic>(`/api/v1/public/businesses/${businessSlug}`, {
      cache: "no-store",
    });
    hasActiveStaff = (business?.staff?.length ?? 0) > 0;
  } catch {
    // If the fetch fails, optimistically assume staff exists — the picker's own
    // availability call will surface the real state.
  }

  const service = business?.services?.find((s) => s.id === serviceId);
  const serviceName = service?.name;
  // A zero-duration service is booked at fixed, hand-entered times rather than
  // on the availability grid.
  const customSlots = service?.durationMinutes === 0 ? (service.customSlots ?? undefined) : undefined;

  const staffMember = staffId ? business?.staff?.find((s) => s.id === staffId) : undefined;
  const staffName = staffMember ? `${staffMember.firstName} ${staffMember.lastName}` : undefined;

  return (
    <BookingShell businessName={business?.name ?? ""}>
      {business && <BusinessProfile business={business} variant="compact" />}

      <div className="mt-7">
        <BookingSteps current={2} />
      </div>

      <div className="mt-6">
        <BackLink href={`/book/${businessSlug}`}>
          {serviceName ?? "Back"}
          {staffName ? ` · ${staffName}` : ""}
        </BackLink>
      </div>

      <div className="mt-5">
        <SlotPicker
          businessSlug={businessSlug}
          serviceId={serviceId}
          staffId={staffId}
          hasActiveStaff={hasActiveStaff}
          customSlots={customSlots}
          staffName={staffName}
          staffCount={business?.staff?.length ?? 0}
        />
      </div>
    </BookingShell>
  );
}
