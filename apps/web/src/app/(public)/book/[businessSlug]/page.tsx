import { apiRequest } from "@/lib/api";
import { BookingPageContent } from "./BookingPageContent";
import { BusinessNotFound } from "./BusinessNotFound";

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
  services: Array<{
    id: string;
    name: string;
    description: string | null;
    durationMinutes: number;
    price: string;
    noShowDeposit: boolean;
    depositType: string | null;
    depositValue: string | null;
    customSlots: string[] | null;
    staffServices?: Array<{ staff: { id: string; firstName: string; lastName: string; photoUrl: string | null; showOnPublicProfile?: boolean } }>;
  }>;
  staff: Array<{
    id: string;
    firstName: string;
    lastName: string;
    photoUrl: string | null;
    showOnPublicProfile: boolean;
  }>;
  businessHours: Array<{
    dayOfWeek: string;
    openTime: string;
    closeTime: string;
  }>;
  depositConfig: {
    mode: string;
    amount: string;
    deadlineHours: number;
    isActive: boolean;
  } | null;
  isOnlineBookingEnabled?: boolean;
  activeClosure: { reason: string | null } | null;
}

export default async function BookBusinessPage({
  params,
}: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await params;

  let business: BusinessPublic | null = null;
  try {
    business = await apiRequest<BusinessPublic>(`/api/v1/public/businesses/${businessSlug}`, { cache: 'no-store' });
  } catch {
    return <BusinessNotFound />;
  }

  if (!business) return null;

  return <BookingPageContent business={business} businessSlug={businessSlug} />;
}
