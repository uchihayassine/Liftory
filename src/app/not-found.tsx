'use client';

import { t } from '@/i18n';
import { LinkButton } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="grid min-h-[60dvh] content-center justify-items-center gap-4 text-center">
      <h1 className="headline text-3xl">{t('Page not found')}</h1>
      <LinkButton href="/" look="primary">{t('Go home')}</LinkButton>
    </div>
  );
}
