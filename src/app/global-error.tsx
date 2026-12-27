'use client';

import { Problem } from '@/components/problem';
import './globals.css';

export default function GlobalError() {
  return (
    <html lang="en" className="dark">
      <body><Problem onRetry={() => location.reload()} /></body>
    </html>
  );
}
