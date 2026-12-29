import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-[14vh]">
      <h1 className="text-5xl">This page does not exist</h1>
      <p className="mt-5 font-serif text-xl leading-relaxed text-ink-soft">The link may be old, or the address may have a typo.</p>
      <Button asChild className="mt-8">
        <Link to="/">Back to home</Link>
      </Button>
    </div>
  );
}
