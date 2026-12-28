import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { ComponentPropsWithoutRef } from 'react';
import { X } from 'lucide-react';
import { UI_CONTROL } from '../../styles/tokens';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export function SheetContent({
  className = '',
  children,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/35" />
      <DialogPrimitive.Content
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90vh] w-full max-w-[520px] overflow-y-auto rounded-t-[2px] border border-ink bg-surface p-4 text-ink sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[2px] sm:p-6 ${className}`}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function SheetHeader({
  className = '',
  children,
  ...props
}: ComponentPropsWithoutRef<'div'>) {
  return (
    <div
      className={`flex items-center justify-between gap-3 ${className}`}
      {...props}
    >
      {children}
      <DialogPrimitive.Close
        aria-label="Close"
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-ink bg-surface text-ink transition-colors hover:bg-bg ${UI_CONTROL.focus}`}
      >
        <X className="h-4 w-4" />
      </DialogPrimitive.Close>
    </div>
  );
}

export function SheetTitle({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={`text-[22px] font-semibold leading-[1.25] text-ink ${className}`}
      {...props}
    />
  );
}

export function SheetDescription({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={`text-[13px] text-muted ${className}`}
      {...props}
    />
  );
}
