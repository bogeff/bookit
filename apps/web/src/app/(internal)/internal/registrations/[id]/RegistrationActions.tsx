"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@bookit/ui";
import type { BusinessStatus } from "@bookit/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

interface Props {
  businessId: string;
  currentStatus: BusinessStatus;
}

export function RegistrationActions({ businessId, currentStatus }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleAction(status: "approved" | "suspended") {
    setLoading(status);
    setError(null);

    try {
      const res = await fetch("/api/internal/registrations/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId, status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message ?? "Action failed");
        return;
      }
      router.refresh();
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div>
      {error && (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      )}
      <div className="flex gap-3">
        {currentStatus !== "approved" && (
          <Button
            variant="primary"
            loading={loading === "approved"}
            disabled={loading !== null}
            onClick={() => handleAction("approved")}
          >
            Approve
          </Button>
        )}
        {currentStatus !== "suspended" && (
          <Button
            variant="danger"
            loading={loading === "suspended"}
            disabled={loading !== null}
            onClick={() => handleAction("suspended")}
          >
            Suspend
          </Button>
        )}
      </div>
    </div>
  );
}
