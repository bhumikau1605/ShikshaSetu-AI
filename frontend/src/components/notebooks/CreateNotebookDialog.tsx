import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useNotebookStore } from '@/stores/notebookStore';
import { useUIStore } from '@/stores/uiStore';
import { toast } from '@/components/ui/toaster';

/** Mounted once in AppShell. Open it from anywhere with setCreateNotebookOpen(true). */
export function CreateNotebookDialog() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const open = useUIStore((state) => state.createNotebookOpen);
  const setOpen = useUIStore((state) => state.setCreateNotebookOpen);
  const { addNotebook } = useNotebookStore();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a title');
      return;
    }
    const notebookTitle = title.trim();
    const id = `nb-${Date.now()}`;
    addNotebook({
      id,
      title: notebookTitle,
      sourceCount: 0,
      noteCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setTitle('');
    setError(undefined);
    setOpen(false);
    toast({ title: 'Notebook created', description: 'Add a PDF to start studying.' });
    navigate(`/notebooks/${id}`);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Notebook</DialogTitle>
          <DialogDescription>
            Organise your study materials into a new notebook.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <Input
            label="Notebook title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Biology 101"
            error={error ?? undefined}
            autoFocus
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={!title.trim()}>
              Create
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
