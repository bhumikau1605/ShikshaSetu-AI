import { useState, type ReactNode } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PopoverProps {
  trigger: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'bottom';
  className?: string;
}

export function Popover({ trigger, children, align = 'end', side = 'bottom', className }: PopoverProps) {
  const [open, setOpen] = useState(false);
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align={align}
          side={side}
          sideOffset={8}
          collisionPadding={12}
          className={cn('z-50 min-w-52 rounded-xl bg-white p-1.5 text-ink shadow-panel outline-none data-[state=open]:animate-panel-in data-[state=closed]:animate-panel-out', className)}
        >
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

export interface MenuAction {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
}

export function ActionMenu({ actions, ...props }: { actions: MenuAction[] } & Omit<PopoverProps, 'children'>) {
  return (
    <Popover {...props}>
      {(close) =>
        actions.map(({ label, icon: Icon, onSelect, danger }) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              close();
              onSelect();
            }}
            className={cn('flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition hover:bg-paper-soft', danger && 'text-red-700 hover:bg-red-50')}
          >
            <Icon className="h-4 w-4 shrink-0" /> {label}
          </button>
        ))
      }
    </Popover>
  );
}
