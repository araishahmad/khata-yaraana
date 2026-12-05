import { CloudOff, SearchX } from 'lucide-react';
import { href } from '../hooks/useHashRoute';
import { BrandMark } from '../components/Brand';
import { Button, ButtonLink } from '../components/Button';
import { Card, EmptyState } from '../components/Display';
import { HeroBackdrop, PageBody, PageHero } from '../components/PageHero';

export function SplashScreen() {
  return (
    <div className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-forest text-paper" role="status" aria-live="polite">
      <HeroBackdrop />
      <div className="flex flex-col items-center gap-6 animate-fade-in">
        <div className="relative grid size-20 place-items-center">
          <span className="absolute inset-0 animate-spin rounded-full border-2 border-brass/15 border-t-brass [animation-duration:1.1s]" />
          <BrandMark className="size-11 text-brass-light" />
        </div>
        <p className="text-sm font-medium tracking-wide text-paper/80">Opening your khata…</p>
      </div>
    </div>
  );
}

/** Placeholder shown in-page while a lazily loaded screen is fetched. */
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="relative isolate h-64 bg-forest">
        <HeroBackdrop />
        <div className="mx-auto max-w-6xl px-5 pt-28 sm:px-8">
          <div className="h-3 w-24 rounded-full bg-paper/15" />
          <div className="mt-4 h-10 w-72 max-w-full rounded-lg bg-paper/10" />
        </div>
      </div>
      <PageBody>
        <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl skeleton" />
          ))}
        </div>
        <div className="mt-6 h-80 rounded-2xl skeleton lg:mt-8" />
      </PageBody>
    </div>
  );
}

export function ConnectionErrorScreen({ message, onRetry, onSignOut }: { message: string; onRetry: () => void; onSignOut: () => void }) {
  return (
    <div className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-forest p-5">
      <HeroBackdrop />
      <Card className="w-full max-w-md animate-dialog-in">
        <EmptyState
          icon={CloudOff}
          title="We couldn't load your data"
          action={
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button onClick={onRetry}>Try again</Button>
              <Button variant="secondary" onClick={onSignOut}>
                Sign out
              </Button>
            </div>
          }
        >
          {message}
        </EmptyState>
      </Card>
    </div>
  );
}

export function NotFoundView() {
  return (
    <>
      <PageHero title="Page not found" />
      <PageBody>
        <Card className="reveal">
          <EmptyState
            icon={SearchX}
            title="This group isn't here"
            action={<ButtonLink href={href({ name: 'dashboard' })}>Go to your groups</ButtonLink>}
          >
            It may have been deleted, or the link is wrong.
          </EmptyState>
        </Card>
      </PageBody>
    </>
  );
}
