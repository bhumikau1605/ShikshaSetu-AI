import React from 'react';
import { useNotebookStore, useNoteStore, useSourceStore } from '@/stores/notebookStore';
import { NotebookCard } from '@/components/notebooks/NotebookCard';
import { CreateNotebookDialog } from '@/components/notebooks/CreateNotebookDialog';
import { UploadZone } from '@/components/notebooks/UploadZone';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toaster';
import type { Notebook } from '@/types';

export function NotebooksPage() {
  const { notebooks, deleteNotebook, updateNotebook, loading, error } = useNotebookStore();
  const sources = useSourceStore((state) => state.sources);
  const deleteSource = useSourceStore((state) => state.deleteSource);
  const notes = useNoteStore((state) => state.notes);
  const deleteNote = useNoteStore((state) => state.deleteNote);
  const [uploadNotebookId, setUploadNotebookId] = React.useState('');
  const [renameTarget, setRenameTarget] = React.useState<Notebook | null>(null);
  const [renameTitle, setRenameTitle] = React.useState('');

  const handleDelete = (id: string) => {
    const notebook = notebooks.find((item) => item.id === id);
    if (!notebook || !window.confirm(`Delete "${notebook.title}" and its sources and notes?`)) return;
    sources.filter((source) => source.notebookId === id).forEach((source) => {
      if (source.fileUrl) URL.revokeObjectURL(source.fileUrl);
      deleteSource(source.id);
    });
    notes.filter((note) => note.notebookId === id).forEach((note) => deleteNote(note.id));
    deleteNotebook(id);
    toast({ title: 'Notebook deleted', description: `${notebook.title} was removed from your library.` });
  };

  const openRename = (notebook: Notebook) => {
    setRenameTarget(notebook);
    setRenameTitle(notebook.title);
  };

  const handleRename = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = renameTitle.trim();
    if (!renameTarget || !title) return;
    updateNotebook(renameTarget.id, { title, updatedAt: new Date().toISOString() });
    setRenameTarget(null);
    toast({ title: 'Notebook renamed', description: `Notebook is now called ${title}.` });
  };

  return (
    <div className="p-8 space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-serif text-ink">My Notebooks</h1>
          <p className="text-ink-soft">Organise your study materials into notebooks.</p>
        </div>
        <CreateNotebookDialog />
      </div>

      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename notebook</DialogTitle>
            <DialogDescription>Choose a clear name for this collection of study materials.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRename} className="space-y-4 pt-2">
            <Input
              label="Notebook title"
              value={renameTitle}
              onChange={(event) => setRenameTitle(event.target.value)}
              autoFocus
            />
            <div className="flex justify-end">
              <Button type="submit" disabled={!renameTitle.trim()}>Save name</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {error && (
        <div className="rounded-md border border-red-600/30 bg-red-600/10 p-3 text-sm text-red-600">{error}</div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {loading ? (
          <div className="col-span-3 animate-pulse rounded-xl border border-border bg-paper p-8">
            <div className="h-8 w-32 rounded-md bg-border animate-pulse mb-2" />
            <div className="h-4 w-24 rounded-md bg-border animate-pulse" />
          </div>
        ) : notebooks.length === 0 ? (
          <div className="col-span-3 flex flex-col items-center justify-center py-16 text-center">
            <p className="text-ink-soft">No notebooks yet. Create your first one above.</p>
          </div>
        ) : (
          notebooks.map((nb) => (
            <NotebookCard
              key={nb.id}
              notebook={{
                ...nb,
                sourceCount: sources.filter((source) => source.notebookId === nb.id).length,
                noteCount: notes.filter((note) => note.notebookId === nb.id).length,
              }}
              onDelete={handleDelete}
              onRename={openRename}
            />
          ))
        )}
      </div>

      <div className="mt-8 rounded-xl border border-border bg-paper p-6">
        <h3 className="font-serif font-semibold text-ink mb-4">Upload Study Materials</h3>
        {notebooks.length > 0 ? (
          <>
            <label htmlFor="upload-notebook" className="mb-2 block text-sm font-medium text-ink-soft">
              Add this PDF to
            </label>
            <select
              id="upload-notebook"
              value={notebooks.some((notebook) => notebook.id === uploadNotebookId) ? uploadNotebookId : notebooks[0].id}
              onChange={(event) => setUploadNotebookId(event.target.value)}
              className="mb-4 h-10 w-full max-w-sm rounded-md border border-border bg-paper px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
            >
              {notebooks.map((notebook) => (
                <option key={notebook.id} value={notebook.id}>{notebook.title}</option>
              ))}
            </select>
            <UploadZone
              notebookId={notebooks.some((notebook) => notebook.id === uploadNotebookId) ? uploadNotebookId : notebooks[0].id}
            />
          </>
        ) : (
          <p className="text-sm text-ink-soft">Create a notebook before adding study materials.</p>
        )}
      </div>
    </div>
  );
}
