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
          <a href={`/book/${businessSlug}`} className="text-[#E80819]">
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

  const serviceName = business?.services?.find((s) => s.id === sp.serviceId)?.name;
  const staffMember = business?.staff?.find((s) => s.id === sp.staffId);
  const staffDisplayName = sp.staffName
    ? decodeURIComponent(sp.staffName)
    : staffMember
      ? `${staffMember.firstName} ${staffMember.lastName}`
      : null;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Persistent business header */}
      {business && <BookingHeader business={business} businessSlug={businessSlug} />}

      {/* Confirm content */}
      <div className="mx-auto max-w-md px-4 py-8">
        <a
          href={`/book/${businessSlug}/slots/${sp.serviceId}${sp.staffId ? `?staffId=${sp.staffId}` : ""}`}
          className="inline-flex items-center gap-1 text-sm text-[#E80819] hover:text-[#E80819] font-medium"
        >
          ← {serviceName ?? "Back"}{staffDisplayName ? ` · ${staffDisplayName}` : ""}
        </a>

        {/* Booking summary pill */}
        <div className="mt-4 rounded-xl bg-white border border-gray-200 px-4 py-3 flex flex-col gap-1 shadow-sm">
          {serviceName && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </span>
              <span className="font-semibold text-gray-900">{serviceName}</span>
            </div>
          )}
          {staffDisplayName && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </span>
              <span className="text-gray-700">{staffDisplayName}</span>
            </div>
          )}
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </span>
            <span className="text-gray-700 capitalize">{appointmentDate} во <span className="font-semibold text-gray-900">{appointmentTime}</span></span>
          </div>
        </div>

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
