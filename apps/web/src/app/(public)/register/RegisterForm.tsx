"use client";
import { useState } from "react";
import { Button, Input } from "@bookit/ui";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const INPUT_CLS =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#E80819] focus:outline-none focus:ring-1 focus:ring-[#E80819] bg-white";

const CITIES: { value: string; label: string }[] = [
  { value: "Скопје", label: "Skopje" },
  { value: "Битола", label: "Bitola" },
  { value: "Куманово", label: "Kumanovo" },
  { value: "Прилеп", label: "Prilep" },
  { value: "Тетово", label: "Tetovo" },
  { value: "Охрид", label: "Ohrid" },
  { value: "Велес", label: "Veles" },
  { value: "Штип", label: "Shtip" },
  { value: "Кочани", label: "Kochani" },
  { value: "Кавадарци", label: "Kavadarci" },
  { value: "Струмица", label: "Strumica" },
  { value: "Гостивар", label: "Gostivar" },
  { value: "Дебар", label: "Debar" },
  { value: "Кичево", label: "Kichevo" },
  { value: "Свети Николе", label: "Sveti Nikole" },
  { value: "Струга", label: "Struga" },
  { value: "Радовиш", label: "Radovish" },
  { value: "Гевгелија", label: "Gevgelija" },
  { value: "Делчево", label: "Delchevo" },
  { value: "Виница", label: "Vinica" },
  { value: "Неготино", label: "Negotino" },
  { value: "Берово", label: "Berovo" },
  { value: "Демир Хисар", label: "Demir Hisar" },
  { value: "Крушево", label: "Krushevo" },
  { value: "Кратово", label: "Kratovo" },
  { value: "Пробиштип", label: "Probistip" },
  { value: "Валандово", label: "Valandovo" },
  { value: "Богданци", label: "Bogdanci" },
  { value: "Ресен", label: "Resen" },
  { value: "Македонска Каменица", label: "Makedonska Kamenica" },
  { value: "Македонски Брод", label: "Makedonski Brod" },
];

export function RegisterForm() {
  const [step, setStep] = useState<"form" | "success">("form");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    password: "",
    businessName: "",
    address: "",
    city: "",
    ebms: "",
    edbs: "",
    businessPhone: "",
    businessEmail: "",
  });

  function set(field: string) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  function setPhone(field: "phone" | "businessPhone") {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value.replace(/\D/g, "").slice(0, 9);
      setForm((prev) => ({ ...prev, [field]: val }));
    };
  }

  function setDigits(field: "ebms" | "edbs", max: number) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value.replace(/\D/g, "").slice(0, max);
      setForm((prev) => ({ ...prev, [field]: val }));
    };
  }

  function setCity(e: React.ChangeEvent<HTMLSelectElement>) {
    setForm((prev) => ({ ...prev, city: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/v1/registrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, email: form.businessEmail.toLowerCase() }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.error?.message ?? "Registration failed");
        return;
      }

      setStep("success");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (step === "success") {
    return (
      <div className="text-center py-6">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
          <svg className="h-6 w-6 text-green-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-gray-900">Application submitted</h2>
        <p className="mt-2 text-sm text-gray-500">
          Our team will review your business registration within 24 hours. You'll receive a notification once it's approved.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Owner details */}
      <div>
        <h3 className="text-sm font-semibold text-gray-800 mb-3">Owner details</h3>
        <div className="grid grid-cols-2 gap-3">
          <Input label="First name" value={form.firstName} onChange={set("firstName")} required />
          <Input label="Last name" value={form.lastName} onChange={set("lastName")} required />
        </div>
        <div className="mt-3 space-y-3">
          <Input label="Phone" type="tel" inputMode="numeric" value={form.phone} onChange={setPhone("phone")} placeholder="07XXXXXXX" hint="9 digits, starting with 07" required />
        </div>
      </div>

      {/* Business details */}
      <div>
        <h3 className="text-sm font-semibold text-gray-800 mb-3">Business details</h3>
        <div className="space-y-3">
          <Input label="Business name" value={form.businessName} onChange={set("businessName")} required />
          <Input label="Address" value={form.address} onChange={set("address")} />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
            <select value={form.city} onChange={setCity} required className={INPUT_CLS}>
              <option value="">Select a city</option>
              {CITIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="EBMS (company ID)" inputMode="numeric" value={form.ebms} onChange={setDigits("ebms", 7)} placeholder="XXXXXXX" hint="Exactly 7 digits" required />
            <Input label="EDBS (tax number)" inputMode="numeric" value={form.edbs} onChange={setDigits("edbs", 13)} placeholder="XXXXXXXXXXXXX" hint="Exactly 13 digits" required />
          </div>
          <Input label="Business phone" type="tel" inputMode="numeric" value={form.businessPhone} onChange={setPhone("businessPhone")} placeholder="07XXXXXXX" hint="9 digits, starting with 07" required />
          <Input label="Business email" type="email" value={form.businessEmail} onChange={set("businessEmail")} required />
          <Input label="Password" type="password" value={form.password} onChange={set("password")} hint="At least 8 characters" required />
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      )}

      <Button type="submit" loading={loading} className="w-full">
        Submit application
      </Button>
    </form>
  );
}
