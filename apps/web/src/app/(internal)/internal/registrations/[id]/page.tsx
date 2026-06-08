import { getAccessToken } from "@/lib/auth";
import { apiRequest } from "@/lib/api";
import type { BusinessStatus } from "@bookit/types";
import { EditBusinessForm } from "./EditBusinessForm";

interface BusinessDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  phone2: string | null;
  email: string | null;
  ebms: string | null;
  edbs: string | null;
  website: string | null;
  mapsUrl: string | null;
  facebook: string | null;
  instagram: string | null;
  tiktok: string | null;
  logoUrl: string | null;
  status: BusinessStatus;
  isFeatured: boolean;
  isOnlineBookingEnabled: boolean;
  createdAt: string;
  owner: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    createdAt: string;
    twoFactorEnabled: boolean;
    twoFactorConfigured: boolean;
  };
  subscription?: {
    id: string;
    plan: string;
    status: string;
    monthlyFee: number;
    startDate: string;
    trialEndDate: string | null;
    subscriptionModel?: {
      id: string;
      name: string;
      monthlyPrice: number;
      trialDays: number;
      features: string[];
    } | null;
  } | null;
}

export default async function RegistrationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const token = await getAccessToken();
  let business: BusinessDetail | null = null;

  try {
    business = await apiRequest<BusinessDetail>(
      `/api/v1/internal/registrations/${id}`,
      { token: token ?? undefined }
    );
  } catch {
    return (
      <div className="p-8">
        <p className="text-gray-500">Business not found or unable to load.</p>
      </div>
    );
  }

  if (!business) return null;

  return <EditBusinessForm business={business} />;
}
