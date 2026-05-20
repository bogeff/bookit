import { getAccessToken } from "@/lib/auth";
import { apiRequest } from "@/lib/api";
import { Avatar, Badge } from "@bookit/ui";
import { StaffForm } from "../StaffForm";
import { ScheduleOverrides } from "./ScheduleOverrides";

interface StaffDetail {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  photoUrl: string | null;
  isActive: boolean;
  scheduleOverrides: Array<{
    id: string;
    date: string;
    openTime: string | null;
    closeTime: string | null;
  }>;
}

export default async function StaffDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = await getAccessToken();
  let member: StaffDetail | null = null;

  try {
    member = await apiRequest<StaffDetail>(`/api/v1/client/staff/${id}`, { token: token ?? undefined });
  } catch {
    return (
      <div className="p-4 sm:p-8">
        <p className="text-gray-500">Staff member not found.</p>
      </div>
    );
  }

  if (!member) return null;

  return (
    <div className="p-4 sm:p-8 max-w-2xl">
      <a href="/client/staff" className="text-sm text-[#E80819] hover:text-[#E80819]">&larr; Back</a>

      <div className="mt-4 flex items-center gap-4">
        <Avatar src={member.photoUrl} name={`${member.firstName} ${member.lastName}`} size="lg" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{member.firstName} {member.lastName}</h1>
          {!member.isActive && <Badge color="red">Inactive</Badge>}
        </div>
      </div>

      {/* Edit details */}
      <div className="mt-6 rounded-xl border bg-white p-6">
        <h2 className="text-sm font-semibold text-gray-800 mb-4">Edit details</h2>
        <StaffForm initial={member} />
      </div>

      {/* Schedule overrides */}
      <div className="mt-6 rounded-xl border bg-white p-6">
        <h2 className="text-sm font-semibold text-gray-800 mb-4">Schedule overrides</h2>
        <p className="text-sm text-gray-500 mb-4">
          Set specific dates where this staff member has different hours or is off.
        </p>
        <ScheduleOverrides staffId={member.id} existing={member.scheduleOverrides} />
      </div>
    </div>
  );
}
