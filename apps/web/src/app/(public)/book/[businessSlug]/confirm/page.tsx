import { apiRequest } from "@/lib/api";
import { ConfirmBooking } from "./ConfirmBooking";
import { BookingHeader } from "../BookingHeader";

interface BusinessPublic {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  mapsUrl: string | null;
  facebook: string | null;
  instagram: string | null;
  tiktok: string | null;
  logoUrl: string | null;
  averageRating: number | null;
  reviewCount: number;
  services: Array<{ id: string; name: string }>;
  staff: Array<{ id: string; firstName: string; lastName: string; photoUrl: string | null }>;
  businessHours: Array<{ dayOfWeek: string; openTime: string; closeTime: string }>;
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
      <div className="flex min-h-screen items-center justify-center p-8">
        <p className="text-gray-500">
          Missing booking details.{" "}
          <a href={`/book/${businessSlug}`} className="text-indigo-600">
            Start over
          </a>
        </p>
      </div>
    );
  }

  let business: BusinessPublic | null = null;
  try {
    business = await apiRequest<BusinessPublic>(
      `/api/v1/public/businesses/${businessSlug}`,
      { cache: "no-store" }
    );
  } catch {
    // Non-fatal — show without header
  }

  const appointmentDate = new Date(sp.startTime).toLocaleDateString("mk-MK", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const appointmentTime = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/Skopje",
  }).format(new Date(sp.startTime));

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Persistent business header */}
      {business && <BookingHeader business={business} businessSlug={businessSlug} />}

      {/* Confirm content */}
      <div className="mx-auto max-w-md px-4 py-8">
        <a
          href={`/book/${businessSlug}/slots/${sp.serviceId}${sp.staffId ? `?staffId=${sp.staffId}` : ""}`}
          className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:text-indigo-500 font-medium"
        >
          ← {appointmentDate}
        </a>

        <p className="mt-3 text-sm text-gray-600">
          <span className="font-medium">{appointmentDate}</span>
          {" — "}
          <span className="font-medium">{appointmentTime}</span>
          {sp.staffName && (
            <span className="text-gray-500"> · {sp.staffName}</span>
          )}
        </p>

        <div className="mt-6">
          <ConfirmBooking
            businessSlug={businessSlug}
            serviceId={sp.serviceId}
            staffId={sp.staffId}
            startTime={sp.startTime}
          />
        </div>
      </div>
    </div>
  );
}
