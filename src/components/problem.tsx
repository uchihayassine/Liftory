import { Button } from './ui';

export const Problem = ({ onRetry }: { onRetry: () => void }) => (
  <div className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6 text-center">
    <h1 className="headline text-3xl">Something went wrong</h1>
    <p className="text-muted">
      Your saved workouts were not deleted. If this keeps happening, check that you are not in a private
      browsing window and that this device has free storage.
    </p>
    <Button look="primary" onClick={onRetry}>Try again</Button>
  </div>
);
