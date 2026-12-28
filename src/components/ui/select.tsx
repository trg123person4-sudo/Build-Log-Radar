import * as SelectPrimitive from '@radix-ui/react-select';
import type { ComponentPropsWithoutRef } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { UI_CONTROL } from '../../styles/tokens';

export const Select = SelectPrimitive.Root;
export const SelectValue = SelectPrimitive.Value;

export function SelectTrigger({
  className = '',
  children,
  ...props
}: ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[2px] border border-ink bg-surface px-3 text-[15px] text-ink transition-colors hover:bg-bg ${UI_CONTROL.focus} ${className}`}
      {...props}
    >
      <span className="truncate">{children}</span>
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="h-4 w-4 shrink-0 text-ink" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({
  className = '',
  children,
  ...props
}: ComponentPropsWithoutRef<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position="popper"
        sideOffset={4}
        className={`z-50 max-h-64 w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[2px] border border-ink bg-surface p-1 text-ink ${className}`}
        {...props}
      >
        <SelectPrimitive.Viewport className="w-full">
          {children}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({
  className = '',
  children,
  ...props
}: ComponentPropsWithoutRef<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={`relative flex min-h-[44px] w-full cursor-pointer select-none items-center justify-between gap-2 rounded-[2px] px-3 text-[13px] text-ink outline-none hover:bg-bg focus:bg-bg data-[disabled]:pointer-events-none data-[disabled]:opacity-45 ${className}`}
      {...props}
    >
      <SelectPrimitive.ItemText className="truncate">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator>
        <Check className="h-4 w-4 shrink-0 text-ink" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}
