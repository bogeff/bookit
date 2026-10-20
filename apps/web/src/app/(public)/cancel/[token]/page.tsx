import { CancelBooking } from "./CancelBooking";

// Not in any theme scope — always light, like the other token-landing pages.
export default async function CancelBookingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <CancelBooking token={token} />;
}
