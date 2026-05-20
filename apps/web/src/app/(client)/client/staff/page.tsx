import { getAccessToken } from "@/lib/auth";
import { apiRequest } from "@/lib/api";
import { Avatar, Badge } from "@bookit/ui";
import Link from "next/link";

interface StaffItem {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  photoUrl: string | null;
  isActive: boolean;
}

export default async function StaffPage() {
  const token = await getAccessToken();
  let staff: StaffItem[] = [];

  try {
    staff = await apiRequest<StaffItem[]>("/api/v1/client/staff", { token: token ?? undefined });
  } catch {}

  return (
    <div className="p-4 sm:p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Staff</h1>
        <Link
          href="/client/staff/new"
          className="rounded-lg bg-[#E80819] px-4 py-2 text-sm font-medium text-white hover:bg-[#cc0614] active:bg-[#9b0010] touch-manipulation"
        >
          Add staff
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {staff.map((m) => (
          <Link
            key={m.id}
            href={`/client/staff/${m.id}`}
            className="flex items-center gap-4 rounded-xl border bg-white p-5 hover:shadow-md transition-shadow"
          >
            <Avatar src={m.photoUrl} name={`${m.firstName} ${m.lastName}`} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-gray-900">{m.firstName} {m.lastName}</h3>
                {!m.isActive && <Badge color="red">Inactive</Badge>}
              </div>
              {m.phone && <p className="text-sm text-gray-500">{m.phone}</p>}
            </div>
          </Link>
        ))}
        {staff.length === 0 && (
          <p className="col-span-full text-center py-12 text-gray-400">
            No staff members yet. Add your first team member.
          </p>
        )}
      </div>
    </div>
  );
}
