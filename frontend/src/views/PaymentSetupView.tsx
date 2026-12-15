import { useEffect, useId, useRef, useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useAppData } from '../lib/store';
import type { PaymentType } from '../lib/types';
import { BrandLockup } from '../components/Brand';
import { Button } from '../components/Button';
import { Card } from '../components/Display';
import { HeroBackdrop } from '../components/PageHero';
import { PaymentMethodForm } from '../components/PaymentMethodForm';

/**
 * Required step after signing in for anyone without payment details. There is no way
 * around it except signing out; saving the first account opens the app.
 */
export function PaymentSetupView() {
  const { logout } = useAppData();
  const [type, setType] = useState<PaymentType>('bank');
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Screen readers and keyboards start at the explanation, not wherever the last screen left off.
  useEffect(() => {
    document.title = 'Add your payment details · KhataYaarana';
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-forest text-paper">
      <HeroBackdrop />
      <div className="mx-auto flex max-w-xl flex-col px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] sm:px-6 sm:pt-8">
        <div className="flex items-center justify-between gap-3">
          <BrandLockup light />
          <Button variant="heroGhost" size="sm" icon={LogOut} onClick={logout} disabled={busy}>
            Sign out
          </Button>
        </div>

        <main className="mt-8 sm:mt-12">
          <p className="eyebrow text-brass-light">One last step</p>
          <h1 ref={headingRef} tabIndex={-1} className="heading mt-2 text-balance text-[2.1rem] outline-none sm:text-[2.6rem]">
            Where should friends pay you?
          </h1>
          <p className="mt-3 text-[0.95rem] leading-relaxed text-paper/80">
            Add a bank account or mobile wallet to continue. When someone owes you, they’ll see where to send the money.
          </p>

          <Card className="mt-6 p-4 text-ink min-[360px]:p-5 sm:mt-8 sm:p-8">
            <PaymentMethodForm formId={formId} type={type} onTypeChange={setType} busy={busy} onBusyChange={setBusy} />
            <Button type="submit" form={formId} size="lg" loading={busy} className="mt-7 w-full">
              Save and continue
            </Button>
            <p className="mt-4 flex items-start gap-2 text-[0.8rem] leading-snug text-ink-muted">
              <ShieldCheck size={15} className="mt-px shrink-0 text-positive" aria-hidden />
              Only people in your groups can see this. You can change it any time in your profile.
            </p>
          </Card>
        </main>
      </div>
    </div>
  );
}
