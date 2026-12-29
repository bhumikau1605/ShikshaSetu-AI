import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ANNOTATION_COLORS } from '@/components/reader/annotationStyles';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useAnnotationStore } from '@/stores/collections';
import type { Annotation } from '@/types';

const TITLES = { highlight: 'Highlight', underline: 'Underline', comment: 'Comment', sticky: 'Sticky note', bookmark: 'Bookmark' };

export function AnnotationEditor({ annotation, onClose }: { annotation: Annotation; onClose: () => void }) {
  const update = useAnnotationStore((state) => state.update);
  const remove = useAnnotationStore((state) => state.remove);
  const [comment, setComment] = useState(annotation.comment ?? '');
  const needsText = annotation.kind === 'sticky' || annotation.kind === 'comment';

  // An empty sticky note or comment has nothing to keep.
  const finish = () => {
    if (needsText && !comment.trim()) remove(annotation.id);
    else if (comment !== (annotation.comment ?? '')) {
      update(annotation.id, { comment: comment.trim(), kind: annotation.kind === 'highlight' && comment.trim() ? 'comment' : annotation.kind });
    }
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && finish()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{TITLES[annotation.kind]}, page {annotation.page}</DialogTitle>
          <DialogDescription className="line-clamp-3">{annotation.text || 'A note on this spot of the page.'}</DialogDescription>
        </DialogHeader>
        <textarea
          autoFocus
          aria-label="Comment"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          rows={4}
          placeholder="Write a comment"
          className="w-full resize-y rounded-xl bg-paper p-3 outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
        />
        <div className="flex items-center gap-2">
          {ANNOTATION_COLORS.map((color) => (
            <button
              key={color.value}
              type="button"
              aria-label={color.label}
              aria-pressed={annotation.color === color.value}
              onClick={() => update(annotation.id, { color: color.value })}
              className={cn('h-9 w-9 rounded-full border-4 border-white transition hover:scale-110', annotation.color === color.value && 'ring-2 ring-ink')}
              style={{ background: color.fill }}
            />
          ))}
          <Button
            variant="ghost"
            className="ml-auto text-red-700 hover:bg-red-50 hover:text-red-700"
            onClick={() => {
              remove(annotation.id);
              onClose();
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete
          </Button>
          <Button onClick={finish}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
