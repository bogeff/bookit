import { StaffForm } from "../StaffForm";

export default function NewStaffPage() {
  return (
    <div className="p-4 sm:p-8 max-w-lg">
      <a href="/client/staff" className="text-sm text-[#E80819] hover:text-[#E80819]">&larr; Back</a>
      <h1 className="mt-4 text-2xl font-bold text-gray-900">Add staff member</h1>
      <div className="mt-6 rounded-xl border bg-white p-6">
        <StaffForm />
      </div>
    </div>
  );
}
