import { LinkButton } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="grid min-h-[60dvh] content-center justify-items-center gap-4 text-center">
      <h1 className="headline text-3xl">Page not found</h1>
      <LinkButton href="/" look="primary">Go home</LinkButton>
    </div>
  );
}
