"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@bookit/ui";

interface Props {
  initial?: {
    id: string;
    name: string;
    description: string | null;
    durationMinutes: number;
    price: string;
  };
}

export function ServiceForm({ initial }: Props) {
  const router = useRouter();
  const isEdit = !!initial;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [duration, setDuration] = useState(String(initial?.durationMinutes ?? "30"));
  const [price, setPrice] = useState(String(initial?.price ?? ""));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const body = {
      name,
      description: description || undefined,
      durationMinutes: parseInt(duration, 10),
      price: parseFloat(price),
    };

    try {
      const url = isEdit ? `/api/client/services/${initial!.id}` : "/api/client/services";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.error?.message ?? "Failed to save service");
        return;
      }

      router.push("/client/services");
      router.refresh();
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Service name" value={name} onChange={(e) => setName(e.target.value)} required />
      <Input label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Duration (minutes)" type="number" min="5" max="480" value={duration} onChange={(e) => setDuration(e.target.value)} required />
        <Input label="Цена (денари)" type="number" min="0" step="1" value={price} onChange={(e) => setPrice(e.target.value)} required />
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <Button type="submit" loading={loading} className="w-full">
        {isEdit ? "Save changes" : "Add service"}
      </Button>
    </form>
  );
}
