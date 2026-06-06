import { apiRequest } from "@/lib/api";
import { SlotPicker } from "../SlotPicker";
import { BookingHeader } from "../../BookingHeader";

interface BusinessPublic {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  phone2: string | null;
  email: string | null;
  website: string | null;
  mapsUrl: string | null;
  facebook: string | null;
  instagram: string | null;
  tiktok: string | null;
  logoUrl: string | null;
  averageRating: number | null;
  reviewCount: number;
  services: Array<{ id: string; name: string; durationMinutes: number; customSlots: string[] | null }>;
  staff: Array<{ id: string; firstName: string; lastName: string; photoUrl: string | null }>;
  businessHours: Array<{ dayOfWeek: string; openTime: string; closeTime: string }>;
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
    business = await apiRequest<BusinessPublic>(
      `/api/v1/public/businesses/${businessSlug}`,
      { cache: "no-store" }
    );
    hasActiveStaff = (business?.staff?.length ?? 0) > 0;
  } catch {
    // If fetch fails, optimistically assume staff exists
  }

  // Find the service for page title and custom slots
  const service = business?.services?.find((s) => s.id === serviceId);
  const serviceName = service?.name;
  const customSlots = service?.durationMinutes === 0 ? (service.customSlots ?? undefined) : undefined;

  // Resolve staff name for custom-slot bookings
  const staffMember = staffId ? business?.staff?.find((s) => s.id === staffId) : undefined;
  const staffName = staffMember
    ? `${staffMember.firstName} ${staffMember.lastName}`
    : undefined;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Persistent business header */}
      {business && <BookingHeader business={business} businessSlug={businessSlug} />}

      {/* Slot picker content */}
      <div className="mx-auto max-w-2xl px-4 py-8">
        <a
          href={`/book/${businessSlug}`}
          className="inline-flex items-center gap-1 text-sm text-[#E80819] hover:text-[#E80819] font-medium"
        >
          ← {serviceName ?? "Back"}{staffName ? ` · ${staffName}` : ""}
        </a>
        <div className="mt-6">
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
      </div>
    </div>
  );
}
