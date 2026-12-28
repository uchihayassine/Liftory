'use client';

import { direction, locale } from '@/i18n';
import { Problem } from '@/components/problem';
import './globals.css';

export default function GlobalError() {
  return (
    <html lang={locale()} dir={direction()} className="dark">
      <body><Problem onRetry={() => location.reload()} /></body>
    </html>
  );
}
