'use client';

import { ChevronLeft, X } from 'lucide-react';
import Link from 'next/link';
import { Dialog, Switch as RadixSwitch } from 'radix-ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { t } from '@/i18n';
import { latinDigits } from '@/lib/units';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

const BUTTON = {
  primary: 'bg-primary text-on-primary',
  glass: 'glass',
  plain: 'bg-raised text-text',
  danger: 'border border-danger text-danger',
  ghost: 'text-accent',
};
/** Text with **strong** parts. */
export const rich = (text: string) =>
  text.split('**').map((part, i) => (i % 2 ? <strong key={i} className="text-text">{part}</strong> : part));

type ButtonLook = { look?: keyof typeof BUTTON };
const buttonClass = (look: keyof typeof BUTTON, className?: string) =>
  cx(
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-center font-semibold active:opacity-80 disabled:opacity-50',
    BUTTON[look],
    className,
  );

export const Button = ({ look = 'plain', className, ...props }: ComponentProps<'button'> & ButtonLook) => (
  <button type="button" className={buttonClass(look, className)} {...props} />
);
export const LinkButton = ({ look = 'plain', className, ...props }: ComponentProps<typeof Link> & ButtonLook) => (
  <Link className={buttonClass(look, className)} {...props} />
);

export const IconButton = ({ label, className, ...props }: ComponentProps<'button'> & { label: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cx('grid size-11 shrink-0 place-items-center rounded-full hover:bg-raised disabled:opacity-35', className)}
    {...props}
  />
);

export const Card = ({ className, ...props }: ComponentProps<'section'>) => (
  <section className={cx('glass rounded-[28px] p-4', className)} {...props} />
);

export function PageHeader({ title, back, children }: { title: string; back?: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex min-h-11 items-center gap-2">
      {back && (
        <Link href={back} aria-label={t('Go back')} className="-ms-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-raised">
          <ChevronLeft className="rtl:-scale-x-100" aria-hidden />
        </Link>
      )}
      <h1 className="headline min-w-0 flex-1 text-4xl break-words">{title}</h1>
      {children}
    </header>
  );
}

export const SectionTitle = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="mt-8 mb-3 flex min-h-8 items-center justify-between gap-3">
    <h2 className="headline text-2xl">{children}</h2>
    {action}
  </div>
);

export const Empty = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="rounded-[28px] border border-dashed border-line px-5 py-8 text-center">
    <p className="font-bold">{title}</p>
    <div className="mt-1 text-muted">{children}</div>
  </div>
);

export const Stat = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="glass rounded-[22px] p-3">
    <dt className="text-sm text-muted">{label}</dt>
    <dd className="headline mt-0.5 text-2xl">{value}</dd>
  </div>
);

export const inputClass =
  'min-h-12 w-full min-w-0 rounded-2xl border border-field bg-well px-3 text-text placeholder:text-muted';

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1.5 block font-semibold">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
  </label>
);

export function Switch({ label, hint, checked, onChange }: {
  label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-4 py-1">
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <RadixSwitch.Root
        checked={checked}
        onCheckedChange={onChange}
        className="h-8 w-14 shrink-0 rounded-full border-2 border-field bg-raised data-[state=checked]:border-transparent data-[state=checked]:bg-brand"
      >
        <RadixSwitch.Thumb className="block size-6 translate-x-0.5 rounded-full bg-text transition-transform rtl:-translate-x-0.5 data-[state=checked]:translate-x-6.5 rtl:data-[state=checked]:-translate-x-6.5 data-[state=checked]:bg-ink" />
      </RadixSwitch.Root>
    </label>
  );
}

/** A small set of choices where exactly one is active. */
export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={cx(
              'min-h-11 min-w-9 flex-auto rounded-full px-2.5 font-semibold whitespace-nowrap',
              o.value === value ? 'bg-primary text-on-primary' : 'bg-raised',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Sheet({ open, onClose, title, children, tall }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; tall?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cx(
            'sheet fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] max-w-lg flex-col rounded-t-[32px] border border-edge bg-panel pb-[env(safe-area-inset-bottom)] text-text sm:bottom-auto sm:top-[6dvh] sm:rounded-[32px]',
            tall && 'h-[92dvh] sm:h-[86dvh]',
          )}
        >
          <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
            <Dialog.Title className="headline text-2xl">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton label={t('Close')}><X aria-hidden /></IconButton>
            </Dialog.Close>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pt-1 pb-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ConfirmSheet({ open, onClose, title, body, action, danger, onConfirm }: {
  open: boolean; onClose: () => void; title: string; body: ReactNode; action: string; danger?: boolean;
  onConfirm: () => unknown;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="mb-5 text-muted">{body}</div>
      <div className="grid gap-2">
        <Button
          look={danger ? 'danger' : 'primary'}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onConfirm();
            setBusy(false);
          }}
        >
          {action}
        </Button>
        <Button onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </Sheet>
  );
}

/**
 * A field that saves on every valid keystroke. Text that is not valid yet stays on screen but is
 * not saved, and leaving the field shows the saved value again.
 */
export function LiveInput<T>({ value, format, parse, onSave, allowEmpty, className, ...props }: {
  value: T | null;
  format: (value: T) => string;
  parse: (text: string) => T | null;
  onSave: (value: T | null) => unknown;
  /** Whether clearing the field saves an empty value. */
  allowEmpty?: boolean;
} & Omit<ComponentProps<'input'>, 'value' | 'onChange'>) {
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && draft.trim() !== '' && parse(draft) === null;
  return (
    <input
      {...props}
      autoComplete="off"
      aria-invalid={invalid || undefined}
      value={draft ?? (value === null ? '' : format(value))}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const text = e.currentTarget.value;
        setDraft(text);
        const parsed = parse(text);
        if (parsed !== null) onSave(parsed);
        else if (allowEmpty && text.trim() === '') onSave(null);
      }}
      onBlur={() => {
        // Tries once more if the last keystroke did not reach storage.
        const parsed = draft === null ? null : parse(draft);
        if (parsed !== null && (value === null || format(parsed) !== format(value))) onSave(parsed);
        setDraft(null);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className={cx(inputClass, className, invalid && 'border-danger!')}
    />
  );
}

export const parseWhole = (min: number, max: number) => (text: string) => {
  const value = /^\d{1,4}$/.test(latinDigits(text).trim()) ? Number(latinDigits(text)) : NaN;
  return value >= min && value <= max ? value : null;
};

/** Free text that saves on every keystroke. */
export function LiveText({ value, onSave, multiline, className, ...props }: {
  value: string; onSave: (value: string) => unknown; multiline?: boolean;
  'aria-label'?: string; placeholder?: string; className?: string; maxLength?: number;
}) {
  const [text, setText] = useState(value);
  const shared = {
    maxLength: 1000,
    ...props,
    value: text,
    onChange: (e: { currentTarget: { value: string } }) => {
      setText(e.currentTarget.value);
      onSave(e.currentTarget.value);
    },
  };
  return multiline ? (
    <textarea rows={2} {...shared} className={cx(inputClass, 'py-2.5', className)} />
  ) : (
    <input {...shared} className={cx(inputClass, className)} />
  );
}
