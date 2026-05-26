/**
 * Redirect: /internal/businesses/[id] → /internal/registrations/[id]
 *
 * Old notification links (stored in the DB before the URL was updated) point
 * to /internal/businesses/:id. This page silently redirects them so the
 * correct business detail page opens.
 */
import { redirect } from 'next/navigation';

export default function BusinessDetailRedirect({
  params,
}: {
  params: { id: string };
}) {
  redirect(`/internal/registrations/${params.id}`);
}
