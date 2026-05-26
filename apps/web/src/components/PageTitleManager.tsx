'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/contexts/LanguageContext';

type Portal = 'client' | 'internal';

function resolvePageKey(portal: Portal, pathname: string): string | null {
  if (portal === 'client') {
    if (pathname === '/client/dashboard') return 'dashboard';
    if (pathname.startsWith('/client/business/appointments')) return 'appointments';
    if (pathname.startsWith('/client/business/bookings')) return 'bookingsNav';
    if (pathname.startsWith('/client/business/campaigns')) return 'promotionalCampaigns';
    if (pathname.startsWith('/client/business/employees')) return 'employees';
    if (pathname.startsWith('/client/business/profile')) return 'businessProfile';
    if (pathname.startsWith('/client/config/availability')) return 'availability';
    if (pathname.startsWith('/client/config/documents')) return 'documents';
    if (pathname.startsWith('/client/config/services')) return 'services';
    if (pathname.startsWith('/client/finance/billing')) return 'billingAndSubscription';
    if (pathname.startsWith('/client/payouts')) return 'payouts';
    if (pathname.startsWith('/client/schedule')) return 'schedule';
    if (pathname === '/client/services/new') return 'addService';
    if (/^\/client\/services\/[^/]+$/.test(pathname)) return 'editService';
    if (pathname.startsWith('/client/services')) return 'services';
    if (pathname.startsWith('/client/settings')) return 'settings';
    if (pathname === '/client/staff/new') return 'inviteEmployee';
    if (/^\/client\/staff\/[^/]+$/.test(pathname)) return 'editEmployee';
    if (pathname.startsWith('/client/staff')) return 'staff';
    return null;
  }

  // internal portal
  if (pathname === '/internal/dashboard') return 'dashboard';
  if (pathname.startsWith('/internal/businesses/invite')) return 'inviteABusiness';
  if (pathname.startsWith('/internal/businesses')) return 'businesses';
  if (pathname.startsWith('/internal/appointments')) return 'bookingsNav';
  if (pathname.startsWith('/internal/customers')) return 'customers';
  if (pathname.startsWith('/internal/payouts')) return 'payouts';
  if (pathname.startsWith('/internal/registrations')) return 'editBusinessTitle';
  if (pathname.startsWith('/internal/subscriptions')) return 'subscriptionsPageTitle';
  if (pathname.startsWith('/internal/config/homepage')) return 'homepage';
  if (pathname.startsWith('/internal/config/notifications')) return 'notifications';
  if (pathname.startsWith('/internal/config/subscription-models')) return 'subscriptionModels';
  if (pathname.startsWith('/internal/config')) return 'configuration';
  return null;
}

export default function PageTitleManager({ portal }: { portal: Portal }) {
  const pathname = usePathname();
  const { t } = useLanguage();

  useEffect(() => {
    const key = resolvePageKey(portal, pathname);
    const portalLabel = portal === 'client' ? t.pageTitlePortalClient : t.pageTitlePortalAdmin;
    const pageName = key ? t[key] : undefined;

    document.title = pageName
      ? `Calendra | ${portalLabel} | ${pageName}`
      : `Calendra | ${portalLabel}`;
  }, [pathname, t, portal]);

  return null;
}
