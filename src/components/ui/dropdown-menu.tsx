import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import type { ComponentPropsWithoutRef } from 'react';
import { UI_CONTROL } from '../../styles/tokens';

export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
export const DropdownMenuGroup = DropdownMenuPrimitive.Group;

export function DropdownMenuContent({
  className = '',
  sideOffset = 8,
  align = 'end',
  ...props
}: ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        align={align}
        className={`z-50 w-72 rounded-[2px] border border-ink bg-surface p-2 text-ink ${className}`}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item>) {
  return (
    <DropdownMenuPrimitive.Item
      className={`flex min-h-[44px] w-full cursor-pointer select-none items-center justify-between rounded-[2px] px-3 text-[13px] font-medium text-ink outline-none transition-colors hover:bg-bg focus:bg-bg data-[disabled]:pointer-events-none data-[disabled]:opacity-45 ${UI_CONTROL.focus} ${className}`}
      {...props}
    />
  );
}

export function DropdownMenuCheckboxItem({
  className = '',
  checked,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>) {
  return (
    <DropdownMenuPrimitive.CheckboxItem
      checked={checked}
      className={`flex min-h-[44px] w-full cursor-pointer select-none items-center justify-between gap-3 rounded-[2px] px-3 text-[13px] font-medium text-ink outline-none transition-colors hover:bg-bg focus:bg-bg ${UI_CONTROL.focus} ${className}`}
      {...props}
    >
      <span>{children}</span>
      <span
        aria-hidden="true"
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border border-ink text-[13px] ${
          checked ? 'bg-ink text-surface' : 'bg-surface text-transparent'
        }`}
      >
        ✓
      </span>
    </DropdownMenuPrimitive.CheckboxItem>
  );
}

export function DropdownMenuSeparator({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      className={`my-2 h-px bg-line ${className}`}
      {...props}
    />
  );
}

export function DropdownMenuLabel({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label>) {
  return (
    <DropdownMenuPrimitive.Label
      className={`px-3 py-1.5 text-[13px] text-muted ${className}`}
      {...props}
    />
  );
}
