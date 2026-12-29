import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { coverTheme } from '@/lib/subject';
import { cn } from '@/lib/utils';
import { useNotebookStore } from '@/stores/notebookStore';
import type { Notebook } from '@/types';

const COLORS = ['cobalt', 'apricot', 'ink', 'lime', 'forest', 'sky'];

export function EditNotebookDialog({ notebook, onClose }: { notebook: Notebook; onClose: () => void }) {
  const updateNotebook = useNotebookStore((state) => state.updateNotebook);
  const [title, setTitle] = useState(notebook.title);
  const [description, setDescription] = useState(notebook.description ?? '');
  const [subject, setSubject] = useState(notebook.subject ?? '');
  const [color, setColor] = useState(notebook.color);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    updateNotebook(notebook.id, { title: title.trim(), description: description.trim() || undefined, subject: subject.trim() || undefined, color, updatedAt: new Date().toISOString() });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit notebook</DialogTitle>
          <DialogDescription>The cover artwork follows the name.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Input label="Name" value={title} onChange={(event) => setTitle(event.target.value)} autoFocus />
          <Input label="Description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What is it about?" />
          <Input label="Subject" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Engineering, Science, Exam prep" />
          <div role="radiogroup" aria-label="Cover colour" className="flex gap-2">
            {COLORS.map((item) => (
              <button key={item} type="button" role="radio" aria-checked={color === item} aria-label={item} onClick={() => setColor(item)} className={cn('h-11 flex-1 rounded-xl transition hover:-translate-y-1', color === item && 'ring-2 ring-ink ring-offset-2')} style={{ background: coverTheme({ id: '', title: '', color: item }).colors.base }} />
            ))}
          </div>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!title.trim()}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
