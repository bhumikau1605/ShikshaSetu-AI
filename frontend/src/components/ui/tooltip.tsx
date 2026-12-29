import { useState, type ReactNode } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';

/** Names an icon beside it, on hover and on keyboard focus. */
export function Tooltip({ label, enabled = true, children }: { label: string; enabled?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <PopoverPrimitive.Root open={enabled && open}>
      <PopoverPrimitive.Anchor asChild>
        <span className="block" onPointerEnter={() => setOpen(true)} onPointerLeave={() => setOpen(false)} onPointerDown={() => setOpen(false)} onFocus={(event) => setOpen(event.target.matches(':focus-visible'))} onBlur={() => setOpen(false)}>{children}</span>
      </PopoverPrimitive.Anchor>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content side="right" sideOffset={10} aria-hidden onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={(event) => event.preventDefault()} className="pointer-events-none z-50 rounded-lg bg-ink px-3 py-1.5 text-sm font-medium text-white outline-none">{label}</PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
