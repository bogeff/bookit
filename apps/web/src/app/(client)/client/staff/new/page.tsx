import { StaffForm } from "../StaffForm";

export default function NewStaffPage() {
  return (
    <div className="p-8 max-w-lg">
      <a href="/client/staff" className="text-sm text-indigo-600 hover:text-indigo-500">&larr; Back</a>
      <h1 className="mt-4 text-2xl font-bold text-gray-900">Add staff member</h1>
      <div className="mt-6 rounded-xl border bg-white p-6">
        <StaffForm />
      </div>
    </div>
  );
}
