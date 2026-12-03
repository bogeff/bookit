'use client';

import { useEffect, useState, useCallback } from 'react';
import { ErrorState } from '@bookit/ui';
import { useLanguage } from '@/contexts/LanguageContext';

interface SubscriptionModel {
  id: string;
  name: string;
  monthlyPrice: number;
  trialDays: number;
  features: string[];
  isPopular: boolean;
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

interface ConfirmModal {
  planId: string;
  planName: string;
  direction: 'upgrade' | 'downgrade';
}

export default function BillingPage() {
  const { t } = useLanguage();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<SubscriptionModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [changing, setChanging] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmModal | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetch(`/api/client/subscription`);
      const json = await res.json();
      if (!json.success) throw new Error('subscription unavailable');
      setSubscription(json.data.subscription);
      setPlans(json.data.plans ?? []);
    } catch {
      // Swallowing this showed a business on no plan. → Backlog IMP-41
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function doChangePlan(planId: string) {
    setChanging(true);
    setConfirm(null);
    try {
      const res = await fetch(`/api/client/subscription`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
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

  const isFree = Number(subscription?.monthlyFee ?? 0) === 0;
  const trialDaysLeft = !isFree && subscription?.status === 'trial' && subscription.trialEndDate
    ? Math.max(0, Math.ceil((new Date(subscription.trialEndDate).getTime() - Date.now()) / 86400000))
    : null;

  const currentModelId = subscription?.subscriptionModel?.id ?? null;

  if (loadError) {
    return (
      <div className="p-4 sm:p-8">
        <div className="rounded-xl border border-line/15 bg-surface">
          <ErrorState
            title={t.couldNotLoadBilling ?? 'Could not load billing'}
            description={t.couldNotLoadDesc ?? 'It could not be reached. That is not the same as there being nothing here.'}
            onRetry={() => { void load(); }}
            retryLabel={t.retry ?? 'Try again'}
          />
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-6 sm:p-8 max-w-5xl">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-48 bg-line/10 rounded" />
          <div className="h-40 bg-line/10 rounded-xl" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => <div key={i} className="h-64 bg-line/10 rounded-2xl" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8 max-w-5xl">

      {/* Current subscription banner */}
      {subscription ? (
        <div className="bg-surface rounded-xl border border-line/15 overflow-hidden mb-8 sm:mb-10">
          <div className={`px-5 sm:px-6 py-4 sm:py-5 ${
            isFree
              ? 'bg-gradient-to-r from-gray-50 to-slate-50 border-b border-line/10'
              : subscription.status === 'trial'
              ? 'bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-100'
              : subscription.status === 'active'
              ? 'bg-gradient-to-r from-red-50 to-blue-50 border-b border-danger/20'
              : 'bg-well border-b border-line/15'
          }`}>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-lg font-bold text-ink">{subscription.plan}</span>
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isFree
                    ? 'bg-line/[.06] text-muted'
                    : subscription.status === 'trial'
                    ? 'bg-warn/10 text-warn'
                    : subscription.status === 'active'
                    ? 'bg-ok/10 text-green-800'
                    : 'bg-line/[.06] text-muted'
                }`}>
                  {isFree
                    ? (t.freePlan ?? 'Free plan')
                    : subscription.status === 'trial'
                    ? (t.trial ?? 'Trial')
                    : subscription.status === 'active'
                    ? (t.active ?? 'Active')
                    : (t.cancelled ?? 'Cancelled')}
                </span>
              </div>
              {isFree ? (
                <span className="text-lg font-semibold text-muted">{t.freePlan ?? 'Free plan'}</span>
              ) : (
                <span className="text-2xl font-bold text-ink">
                  {Number(subscription.monthlyFee).toLocaleString()} <span className="text-sm font-normal text-muted">{t.denarsMonthly ?? 'denars monthly'}</span>
                </span>
              )}
            </div>

            {trialDaysLeft !== null && (
              <div className="mt-3 flex items-center gap-2 text-sm text-warn">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>
                  {t.trialEndsIn ?? 'Trial ends in'} <strong>{trialDaysLeft} {t.days ?? 'days'}</strong>
                  {' '}({new Date(subscription.trialEndDate!).toLocaleDateString()})
                </span>
              </div>
            )}
          </div>

          <div className="px-5 sm:px-6 py-4 sm:py-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm mb-4">
              <div>
                <span className="text-muted">{t.startDate ?? 'Start date'}</span>
                <p className="font-medium text-ink mt-0.5">{new Date(subscription.startDate).toLocaleDateString()}</p>
              </div>
              {!isFree && subscription.trialEndDate && (
                <div>
                  <span className="text-muted">{t.trialEndsOn ?? 'Trial ends on'}</span>
                  <p className="font-medium text-warn mt-0.5">{new Date(subscription.trialEndDate).toLocaleDateString()}</p>
                </div>
              )}
              <div>
                <span className="text-muted">{t.status ?? 'Status'}</span>
                <p className="font-medium text-ink mt-0.5">
                  {isFree
                    ? (t.freePlan ?? 'Free plan')
                    : subscription.status === 'trial'
                    ? (t.trial ?? 'Trial')
                    : subscription.status === 'active'
                    ? (t.active ?? 'Active')
                    : (t.cancelled ?? 'Cancelled')}
                </p>
              </div>
            </div>

            {subscription.subscriptionModel?.features && subscription.subscriptionModel.features.length > 0 && (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {subscription.subscriptionModel.features.map((f, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm text-muted">
                    <svg className="w-4 h-4 text-green-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    {f}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-surface rounded-xl border border-line/15 flex flex-col items-center justify-center py-16 text-center px-8 mb-8">
          <div className="w-16 h-16 rounded-2xl bg-well flex items-center justify-center mb-5">
            <svg className="w-8 h-8 text-ghost" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          </div>
          <p className="text-sm text-muted">{t.noSubscription ?? 'No subscription assigned'}</p>
        </div>
      )}

      {/* Plan cards — styled like the homepage pricing section */}
      {plans.length > 0 && (
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-ink mb-4 sm:mb-6">{t.availablePlans ?? 'Available plans'}</h2>
          <div className={`grid gap-4 items-start ${
            plans.length === 1 ? 'max-w-xs' :
            plans.length === 2 ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl' :
            plans.length === 3 ? 'grid-cols-1 sm:grid-cols-3' :
            'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
          }`}>
            {plans.map((plan) => {
              const isCurrent = plan.id === currentModelId;
              const currentFee = Number(subscription?.monthlyFee ?? 0);
              const isUpgrade = plan.monthlyPrice > currentFee;
              const isDowngrade = plan.monthlyPrice < currentFee;
              const highlighted = plan.isPopular && !isCurrent;

              return (
                <div
                  key={plan.id}
                  className={`relative rounded-2xl flex flex-col transition-all duration-300 ${
                    isCurrent
                      ? 'bg-gray-900 text-white shadow-2xl shadow-red-900/30 ring-2 ring-brand/50'
                      : highlighted
                      ? 'bg-surface border-2 border-danger/30 shadow-lg hover:shadow-xl hover:-translate-y-1'
                      : 'bg-surface border border-line/15 shadow-sm hover:shadow-md hover:border-danger/30 hover:-translate-y-1'
                  }`}
                >
                  {/* Current plan badge */}
                  {isCurrent && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-brand to-accent-2 px-4 py-1 text-xs font-bold text-white shadow-lg uppercase tracking-wide">
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                        {t.currentPlan ?? 'Current plan'}
                      </span>
                    </div>
                  )}

                  <div className="p-5 sm:p-6 flex flex-col flex-1">
                    <div className="text-center mb-4">
                      <h3 className={`text-xl font-bold tracking-tight ${isCurrent ? 'text-white' : 'text-ink'}`}>
                        {plan.name}
                      </h3>
                      <div className={`mt-2 h-0.5 w-8 rounded-full mx-auto ${isCurrent ? 'bg-danger/100' : 'bg-red-200'}`} />
                    </div>

                    {plan.monthlyPrice === 0 ? (
                      <div className="flex items-center justify-center mb-1 mt-2">
                        <span className={`text-2xl font-bold ${isCurrent ? 'text-white' : 'text-ink'}`}>
                          {t.freePlan ?? 'Free plan'}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1.5 justify-center mb-1">
                        <span className={`text-4xl font-extrabold tracking-tight ${isCurrent ? 'text-white' : 'text-ink'}`}>
                          {plan.monthlyPrice.toLocaleString()}
                        </span>
                        <span className={`text-sm font-medium self-end mb-1 ${isCurrent ? 'text-danger-3' : 'text-muted'}`}>
                          {t.denarsMonthly ?? 'denars monthly'}
                        </span>
                      </div>
                    )}

                    {plan.monthlyPrice > 0 && plan.trialDays > 0 && !isCurrent && (
                      <p className={`text-xs font-semibold text-center mb-3 ${isCurrent ? 'text-danger-3' : 'text-accent'}`}>
                        {plan.trialDays} {t.trialDaysLabel ?? 'day free trial'}
                      </p>
                    )}

                    <div className={`my-4 h-px ${isCurrent ? 'bg-brand/90' : 'bg-line/[.06]'}`} />

                    <ul className="space-y-2.5 flex-1 mb-5">
                      {plan.features.map((f, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm">
                          <div className={`mt-0.5 flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center ${isCurrent ? 'bg-emerald-400/20' : 'bg-ok/10'}`}>
                            <svg className={`w-2.5 h-2.5 ${isCurrent ? 'text-emerald-400' : 'text-ok-dot'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          </div>
                          <span className={isCurrent ? 'text-red-100' : 'text-muted'}>{f}</span>
                        </li>
                      ))}
                    </ul>

                    {isCurrent ? (
                      <div className="w-full py-2.5 rounded-xl text-center text-sm font-semibold bg-brand/90/50 text-red-200">
                        {t.currentPlan ?? 'Current plan'}
                      </div>
                    ) : isUpgrade ? (
                      <button
                        disabled={changing}
                        onClick={() => setConfirm({ planId: plan.id, planName: plan.name, direction: 'upgrade' })}
                        className="w-full py-2.5 rounded-xl text-sm font-bold bg-ok/100 text-white hover:bg-emerald-600 active:scale-[0.98] transition-all shadow-md shadow-emerald-500/20 disabled:opacity-50"
                      >
                        {t.upgradeToday ?? 'Upgrade today'}
                      </button>
                    ) : isDowngrade ? (
                      <button
                        disabled={changing}
                        onClick={() => setConfirm({ planId: plan.id, planName: plan.name, direction: 'downgrade' })}
                        className="w-full py-2.5 rounded-xl text-sm font-bold bg-danger/100 text-white hover:bg-danger active:scale-[0.98] transition-all disabled:opacity-50"
                      >
                        {t.downgrade ?? 'Downgrade'}
                      </button>
                    ) : (
                      <button
                        disabled={changing}
                        onClick={() => setConfirm({ planId: plan.id, planName: plan.name, direction: 'upgrade' })}
                        className="w-full py-2.5 rounded-xl text-sm font-bold bg-brand text-white hover:bg-brand/90 active:scale-[0.98] transition-all disabled:opacity-50"
                      >
                        {t.selectPlan ?? 'Select plan'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Confirmation modal */}
      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setConfirm(null)} />
          <div className="relative w-full max-w-sm bg-surface rounded-2xl shadow-2xl p-6">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 mx-auto ${
              confirm.direction === 'upgrade' ? 'bg-ok/10' : 'bg-danger/10'
            }`}>
              {confirm.direction === 'upgrade' ? (
                <svg className="w-6 h-6 text-ok-dot" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                </svg>
              ) : (
                <svg className="w-6 h-6 text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                </svg>
              )}
            </div>
            <h3 className="text-base font-semibold text-ink text-center mb-2">
              {confirm.direction === 'upgrade' ? (t.confirmUpgrade ?? 'Confirm upgrade') : (t.confirmDowngrade ?? 'Confirm downgrade')}
            </h3>
            <p className="text-sm text-muted text-center mb-6">
              {confirm.direction === 'upgrade'
                ? (t.upgradeConfirmText ?? `You are about to upgrade to the ${confirm.planName} plan.`).replace('{plan}', confirm.planName)
                : (t.downgradeConfirmText ?? `You are about to downgrade to the ${confirm.planName} plan. Some features may be lost.`).replace('{plan}', confirm.planName)}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirm(null)}
                className="flex-1 rounded-xl border border-line/15 py-2.5 text-sm font-medium text-ink-2 hover:bg-line/[.04] transition-colors"
              >
                {t.cancel ?? 'Cancel'}
              </button>
              <button
                onClick={() => doChangePlan(confirm.planId)}
                disabled={changing}
                className={`flex-1 rounded-xl py-2.5 text-sm font-bold text-white transition-colors disabled:opacity-50 ${
                  confirm.direction === 'upgrade' ? 'bg-ok/100 hover:bg-emerald-600' : 'bg-danger/100 hover:bg-danger'
                }`}
              >
                {changing ? '...' : confirm.direction === 'upgrade' ? (t.upgradeToday ?? 'Upgrade') : (t.downgrade ?? 'Downgrade')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
