import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useUIStore } from '@/stores/uiStore';

/** Mounted once in AppShell. Open it with useUIStore.getState().confirm(...). */
export function ConfirmDialog() {
  const confirmation = useUIStore((state) => state.confirmation);
  const confirm = useUIStore((state) => state.confirm);
  return (
    <Dialog open={Boolean(confirmation)} onOpenChange={(open) => !open && confirm(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{confirmation?.title}</DialogTitle>
          <DialogDescription>{confirmation?.description}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => confirm(null)}>Keep it</Button>
          <Button
            variant="destructive"
            onClick={() => {
              confirmation?.onConfirm();
              confirm(null);
            }}
          >
            {confirmation?.action}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
