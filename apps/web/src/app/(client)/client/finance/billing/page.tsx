'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

interface SubscriptionModel {
  id: string;
  name: string;
  monthlyPrice: number;
  trialDays: number;
  features: string[];
}

interface Subscription {
  id: string;
  plan: string;
  status: string;
  monthlyFee: number;
  startDate: string;
  trialEndDate: string | null;
  subscriptionModel?: SubscriptionModel | null;
}

export default function BillingPage() {
  const { t } = useLanguage();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<SubscriptionModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const token = document.cookie.match(/(?:^|;\s*)token=([^;]*)/)?.[1];
        const res = await fetch(`${API_URL}/api/v1/client/subscription`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const json = await res.json();
        if (json.success) {
          setSubscription(json.data.subscription);
          setPlans(json.data.plans);
        }
      } catch { /* ignore */ } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function handleChangePlan(planId: string) {
    setChanging(true);
    try {
      const token = document.cookie.match(/(?:^|;\s*)token=([^;]*)/)?.[1];
      const res = await fetch(`${API_URL}/api/v1/client/subscription`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ subscriptionModelId: planId }),
      });
      const json = await res.json();
      if (json.success) {
        setSubscription(json.data);
      }
    } catch { /* ignore */ } finally {
      setChanging(false);
    }
  }

  const trialDaysLeft = subscription?.status === 'trial' && subscription.trialEndDate
    ? Math.max(0, Math.ceil((new Date(subscription.trialEndDate).getTime() - Date.now()) / 86400000))
    : null;

  const isActive = subscription?.status === 'active' || subscription?.status === 'trial';

  if (loading) {
    return (
      <div className="p-6 sm:p-8 max-w-4xl">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-48 bg-gray-200 rounded" />
          <div className="h-40 bg-gray-200 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-8 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">{t.billingAndSubscription ?? 'Billing & Subscription'}</h1>
      </div>

      {/* Subscription banner */}
      {subscription ? (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {/* Header banner */}
          <div className={`px-6 py-5 ${
            subscription.status === 'trial'
              ? 'bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-100'
              : subscription.status === 'active'
              ? 'bg-gradient-to-r from-indigo-50 to-blue-50 border-b border-indigo-100'
              : 'bg-gray-50 border-b border-gray-200'
          }`}>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <span className="text-lg font-bold text-gray-900">{subscription.plan}</span>
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  subscription.status === 'trial'
                    ? 'bg-amber-100 text-amber-800'
                    : subscription.status === 'active'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {subscription.status === 'trial'
                    ? (t.trial ?? 'Trial')
                    : subscription.status === 'active'
                    ? (t.active ?? 'Active')
                    : (t.cancelled ?? 'Cancelled')}
                </span>
              </div>
              <span className="text-2xl font-bold text-gray-900">
                {Number(subscription.monthlyFee).toLocaleString()} <span className="text-sm font-normal text-gray-500">MKD/{t.perMonth ?? 'mo'}</span>
              </span>
            </div>

            {trialDaysLeft !== null && (
              <div className="mt-3 flex items-center gap-2 text-sm text-amber-700">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>
                  {t.trialEndsIn ?? 'Trial ends in'} <strong>{trialDaysLeft} {t.days ?? 'days'}</strong>
                  {' '}({new Date(subscription.trialEndDate!).toLocaleDateString()})
                </span>
              </div>
            )}
          </div>

          {/* Details */}
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <span className="text-gray-500">{t.startDate ?? 'Start date'}</span>
                <p className="font-medium text-gray-900 mt-0.5">{new Date(subscription.startDate).toLocaleDateString()}</p>
              </div>
              {subscription.trialEndDate && (
                <div>
                  <span className="text-gray-500">{t.trialEndsOn ?? 'Trial ends on'}</span>
                  <p className="font-medium text-amber-700 mt-0.5">{new Date(subscription.trialEndDate).toLocaleDateString()}</p>
                </div>
              )}
              <div>
                <span className="text-gray-500">{t.status ?? 'Status'}</span>
                <p className="font-medium text-gray-900 mt-0.5 capitalize">{subscription.status}</p>
              </div>
            </div>

            {/* Features */}
            {subscription.subscriptionModel?.features && subscription.subscriptionModel.features.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">{t.includedFeatures ?? 'Included features'}</h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {subscription.subscriptionModel.features.map((f, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm text-gray-600">
                      <svg className="w-4 h-4 text-green-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 flex flex-col items-center justify-center py-16 text-center px-8">
          <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mb-5">
            <svg className="w-8 h-8 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          </div>
          <p className="text-sm text-gray-500">{t.noSubscription ?? 'No subscription assigned'}</p>
        </div>
      )}

      {/* Upgrade / Downgrade section */}
      {isActive && plans.length > 1 && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">{t.changePlan ?? 'Change plan'}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {plans.map((p) => {
              const isCurrent = p.id === subscription?.subscriptionModel?.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border-2 p-5 transition-colors ${
                    isCurrent
                      ? 'border-indigo-300 bg-indigo-50'
                      : 'border-gray-200 bg-white hover:border-indigo-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-gray-900">{p.name}</h3>
                    {isCurrent && (
                      <span className="inline-flex items-center rounded-full bg-indigo-100 text-indigo-700 px-2 py-0.5 text-xs font-medium">
                        {t.currentPlan ?? 'Current'}
                      </span>
                    )}
                  </div>
                  <p className="text-2xl font-bold text-gray-900 mb-1">
                    {p.monthlyPrice.toLocaleString()} <span className="text-sm font-normal text-gray-500">MKD/{t.perMonth ?? 'mo'}</span>
                  </p>
                  {p.features.length > 0 && (
                    <ul className="mt-3 space-y-1.5 mb-4">
                      {p.features.slice(0, 4).map((f, i) => (
                        <li key={i} className="flex items-center gap-2 text-xs text-gray-600">
                          <svg className="w-3.5 h-3.5 text-green-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          {f}
                        </li>
                      ))}
                      {p.features.length > 4 && (
                        <li className="text-xs text-gray-400">+{p.features.length - 4} more</li>
                      )}
                    </ul>
                  )}
                  <button
                    disabled={isCurrent || changing}
                    onClick={() => handleChangePlan(p.id)}
                    className={`w-full mt-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                      isCurrent
                        ? 'bg-gray-100 text-gray-400 cursor-default'
                        : 'bg-indigo-900 text-white hover:bg-indigo-800'
                    }`}
                  >
                    {isCurrent
                      ? (t.currentPlan ?? 'Current')
                      : Number(p.monthlyPrice) > Number(subscription?.monthlyFee ?? 0)
                      ? (t.upgrade ?? 'Upgrade')
                      : (t.downgrade ?? 'Downgrade')}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
