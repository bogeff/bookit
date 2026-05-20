import { getAccessToken } from "@/lib/auth";
import { apiRequest } from "@/lib/api";
import { BusinessHoursForm } from "./BusinessHoursForm";
import { DepositConfigForm } from "./DepositConfigForm";

interface HoursData {
  hours: Array<{ dayOfWeek: string; openTime: string; closeTime: string }>;
  breaks: Array<{ startTime: string; endTime: string; label: string | null }>;
}

interface DepositData {
  mode: "fixed" | "percentage";
  amount: string;
  deadlineHours: number;
  isActive: boolean;
}

export default async function SettingsPage() {
  const token = await getAccessToken();
  let hoursData: HoursData | null = null;
  let depositData: DepositData | null = null;

  try {
    hoursData = await apiRequest<HoursData>("/api/v1/client/business/hours", { token: token ?? undefined });
  } catch {}

  try {
    depositData = await apiRequest<DepositData>("/api/v1/client/business/deposit", { token: token ?? undefined });
  } catch {}

  return (
    <div className="p-4 sm:p-8 max-w-2xl space-y-8">
      <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Settings</h1>

      {/* Business Hours */}
      <div className="rounded-xl border bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Business Hours</h2>
        <p className="text-sm text-gray-500 mb-5">Set your regular working hours for each day of the week.</p>
        <BusinessHoursForm
          initialHours={hoursData?.hours ?? []}
          initialBreaks={hoursData?.breaks ?? []}
        />
      </div>

      {/* Deposit Config */}
      <div className="rounded-xl border bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Deposit Configuration</h2>
        <p className="text-sm text-gray-500 mb-5">Require customers to pay a deposit when booking. If disabled, customers verify by SMS OTP.</p>
        <DepositConfigForm initial={depositData} />
      </div>
    </div>
  );
}
