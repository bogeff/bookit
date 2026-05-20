import { getAccessToken } from "@/lib/auth";
import { apiRequest } from "@/lib/api";
import Link from "next/link";
import { Badge } from "@bookit/ui";
import { ServiceActions } from "./ServiceActions";

interface ServiceItem {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  price: string;
  isActive: boolean;
}

export default async function ServicesPage() {
  const token = await getAccessToken();
  let services: ServiceItem[] = [];

  try {
    services = await apiRequest<ServiceItem[]>("/api/v1/client/services", { token: token ?? undefined });
  } catch {}

  return (
    <div className="p-4 sm:p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Services</h1>
        <Link
          href="/client/services/new"
          className="rounded-lg bg-[#E80819] px-4 py-2 text-sm font-medium text-white hover:bg-[#cc0614] active:bg-[#9b0010] touch-manipulation"
        >
          Add service
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((s) => (
          <div key={s.id} className="rounded-xl border bg-white p-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">{s.name}</h3>
                {s.description && (
                  <p className="mt-1 text-sm text-gray-500">{s.description}</p>
                )}
              </div>
              {!s.isActive && <Badge color="red">Inactive</Badge>}
            </div>
            <div className="mt-3 flex items-center gap-4 text-sm text-gray-600">
              <span>{s.durationMinutes} min</span>
              <span className="font-medium text-gray-900">{Number(s.price).toLocaleString()} ден.</span>
            </div>
            <div className="mt-3">
              <ServiceActions serviceId={s.id} isActive={s.isActive} />
            </div>
          </div>
        ))}
        {services.length === 0 && (
          <p className="col-span-full text-center py-12 text-gray-400">
            No services yet. Add your first service to get started.
          </p>
        )}
      </div>
    </div>
  );
}
