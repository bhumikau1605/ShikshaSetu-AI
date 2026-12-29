import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useNotebookStore } from '@/stores/notebookStore';
import { toast } from '@/components/ui/toaster';

export function CreateNotebookDialog() {
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const { addNotebook } = useNotebookStore();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a title');
      return;
    }
    const notebookTitle = title.trim();
    addNotebook({
      id: `nb-${Date.now()}`,
      title: notebookTitle,
      sourceCount: 0,
      noteCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setTitle('');
    setError(undefined);
    setOpen(false);
    toast({ title: 'Notebook created', description: `${notebookTitle} has been added to your library.` });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Plus className="h-4 w-4" />
          New Notebook
        </Button>
      </DialogTrigger>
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
