"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";

interface Props {
  serviceId: string;
  isActive: boolean;
}

export function ServiceActions({ serviceId, isActive }: Props) {
  const router = useRouter();

  async function handleDelete() {
    if (!confirm("Are you sure you want to deactivate this service?")) return;
    await fetch(`/api/client/services/${serviceId}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="flex gap-2">
      <Link
        href={`/client/services/${serviceId}`}
        className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
      >
        Edit
      </Link>
      {isActive && (
        <button
          onClick={handleDelete}
          className="text-sm font-medium text-red-600 hover:text-red-500"
        >
          Deactivate
        </button>
      )}
    </div>
  );
}
