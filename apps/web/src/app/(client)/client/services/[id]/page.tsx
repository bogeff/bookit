import { getAccessToken } from "@/lib/auth";
import { apiRequest } from "@/lib/api";
import { ServiceForm } from "../ServiceForm";

interface ServiceDetail {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  price: string;
}

export default async function EditServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = await getAccessToken();
  let service: ServiceDetail | null = null;

  try {
    service = await apiRequest<ServiceDetail>(`/api/v1/client/services/${id}`, { token: token ?? undefined });
  } catch {
    return (
      <div className="p-8">
        <p className="text-gray-500">Service not found.</p>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-lg">
      <a href="/client/services" className="text-sm text-indigo-600 hover:text-indigo-500">&larr; Back</a>
      <h1 className="mt-4 text-2xl font-bold text-gray-900">Edit service</h1>
      <div className="mt-6 rounded-xl border bg-white p-6">
        <ServiceForm initial={service!} />
      </div>
    </div>
  );
}
