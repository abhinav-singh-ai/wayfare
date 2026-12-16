import { PACKING_CATEGORY_LABELS, type Member, type PackingItem } from '@wayfare/shared';
import { Avatar, Badge, IconButton, cn } from '@wayfare/ui';
import { Check, X } from 'lucide-react';

interface ItemRowProps {
  item: PackingItem;
  canEdit: boolean;
  /** Category view shows who the item belongs to. Person view already groups by assignee. */
  showAssignee?: boolean;
  assignee?: Member | null;
  onToggle: (checked: boolean) => void;
  onDelete: () => void;
}

export function ItemRow({ item, canEdit, showAssignee, assignee, onToggle, onDelete }: ItemRowProps) {
  const checkboxId = `packing-check-${item.id}`;
  return (
    <li data-testid={`packing-item-${item.id}`} className="group flex items-center gap-3 py-2.5">
      <label htmlFor={checkboxId} className={cn('flex min-w-0 flex-1 items-center gap-3.5', canEdit ? 'cursor-pointer' : 'cursor-default')}>
        {/* Real checkbox, visually hidden. The sibling elements after it are styled from its checked state via peer-*. */}
        <input
          id={checkboxId}
          type="checkbox"
          className="peer sr-only"
          checked={item.checked}
          disabled={!canEdit}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <span
          aria-hidden
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-lg border-2 border-line bg-paper transition-[background-color,border-color,transform] duration-200 ease-out motion-reduce:transition-none',
            'peer-checked:scale-105 peer-checked:border-moss peer-checked:bg-moss',
            '[&>svg]:scale-0 peer-checked:[&>svg]:scale-100',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card',
            'peer-disabled:opacity-60',
          )}
        >
          <Check strokeWidth={3} className="size-4 text-white transition-transform duration-200 ease-out motion-reduce:transition-none" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[15px] transition-colors duration-200 peer-checked:text-muted peer-checked:line-through peer-checked:decoration-moss/60 peer-checked:decoration-2">
          {item.label}
        </span>
        {item.quantity > 1 && (
          <span data-testid={`packing-qty-${item.id}`} className="shrink-0 rounded-md bg-sand/70 px-1.5 py-0.5 text-xs font-bold tabular-nums text-ink/80">
            ×{item.quantity}
          </span>
        )}
      </label>

      {showAssignee &&
        (assignee ? <Avatar name={assignee.name} color={assignee.avatarColor} size={24} /> : <Badge tone="neutral">Shared</Badge>)}
      <Badge>{PACKING_CATEGORY_LABELS[item.category]}</Badge>

      {canEdit && (
        <IconButton label={`Remove ${item.label}`} size="sm" className="text-muted/70 hover:text-danger" onClick={onDelete} data-testid={`packing-delete-${item.id}`}>
          <X className="size-4" />
        </IconButton>
      )}
    </li>
  );
}
