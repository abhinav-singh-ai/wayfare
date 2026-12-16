import { EmptyState } from '@wayfare/ui';
import { Compass } from 'lucide-react';
import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <EmptyState
      className="mt-16"
      icon={<Compass className="size-8" />}
      title="Off the map"
      body="We couldn't find that page."
      action={
        <Link to="/trips" className="text-sm font-semibold text-accent hover:underline">
          Back to my trips
        </Link>
      }
    />
  );
}
