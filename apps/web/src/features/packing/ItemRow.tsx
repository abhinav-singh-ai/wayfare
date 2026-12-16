import { CSS } from '@dnd-kit/utilities';
import type { useSortable } from '@dnd-kit/sortable';
import { PACKING_CATEGORY_LABELS, type Member, type PackingItem } from '@wayfare/shared';
import { Avatar, Badge, IconButton, cn } from '@wayfare/ui';
import { Check, GripVertical, Minus, Pencil, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';

export type SortableState = ReturnType<typeof useSortable>;

interface ItemRowProps {
  item: PackingItem;
  canEdit: boolean;
  /** Can tick this item: editors always, viewers only on items assigned to them. */
  canToggle?: boolean;
  /** Category view shows who the item belongs to. Person view already groups by assignee. */
  showAssignee?: boolean;
  assignee?: Member | null;
  /** Present when the row lives in a sortable section. */
  sortable?: SortableState;
  onToggle: (checked: boolean) => void;
  onRename: (label: string) => void;
  onEdit: () => void;
  onQuantity: (quantity: number) => void;
  onDelete: () => void;
}

export function ItemRow({ item, canEdit, canToggle = canEdit, showAssignee, assignee, sortable, onToggle, onRename, onEdit, onQuantity, onDelete }: ItemRowProps) {
  const checkboxId = `packing-check-${item.id}`;
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(item.label);
  // Enter, Escape and blur can all fire for one edit. The first one wins.
  const settled = useRef(false);

  const startRename = () => {
    settled.current = false;
    setDraft(item.label);
    setRenaming(true);
  };
  const finishRename = (save: boolean) => {
    if (settled.current) return;
    settled.current = true;
    setRenaming(false);
    const next = draft.trim();
    if (save && next && next !== item.label) onRename(next);
  };

  const dragging = sortable?.isDragging ?? false;

  return (
    <li
      ref={sortable?.setNodeRef}
      style={sortable ? { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition } : undefined}
      data-testid={`packing-item-${item.id}`}
      className={cn('group flex items-center gap-2 py-2.5 sm:gap-3', dragging && 'relative z-10 rounded-xl bg-card shadow-lg')}
    >
      {sortable && (
        <IconButton
          ref={sortable.setActivatorNodeRef}
          label={`Reorder ${item.label}`}
          size="sm"
          className="shrink-0 cursor-grab touch-none text-muted/60 hover:text-ink active:cursor-grabbing"
          {...sortable.attributes}
          {...sortable.listeners}
          data-testid={`packing-grip-${item.id}`}
        >
          <GripVertical className="size-4" />
        </IconButton>
      )}

      <label htmlFor={checkboxId} className={cn('flex min-w-0 flex-1 items-center gap-3.5', canToggle ? 'cursor-pointer' : 'cursor-default')}>
        {/* Real checkbox, visually hidden. The siblings after it are styled from its checked state via peer-*. */}
        <input
          id={checkboxId}
          type="checkbox"
          className="peer sr-only"
          checked={item.checked}
          disabled={!canToggle}
          aria-label={item.label}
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

        {renaming ? (
          <input
            aria-label="Item name"
            autoFocus
            value={draft}
            maxLength={80}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                finishRename(true);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                finishRename(false);
              }
            }}
            onBlur={() => finishRename(true)}
            className="min-w-0 flex-1 rounded-lg border border-line bg-card px-2 py-1 text-[15px] text-ink focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        ) : canEdit ? (
          <button
            type="button"
            onClick={startRename}
            title="Rename"
            className="min-w-0 flex-1 truncate rounded text-left text-[15px] transition-colors duration-200 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent peer-checked:text-muted peer-checked:line-through peer-checked:decoration-moss/60 peer-checked:decoration-2"
          >
            {item.label}
          </button>
        ) : (
          <span className="min-w-0 flex-1 truncate text-[15px] transition-colors duration-200 peer-checked:text-muted peer-checked:line-through peer-checked:decoration-moss/60 peer-checked:decoration-2">
            {item.label}
          </span>
        )}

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
        <div className="flex shrink-0 items-center">
          <div className="flex items-center opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none">
            <IconButton label={`Decrease quantity of ${item.label}`} size="sm" disabled={item.quantity <= 1} onClick={() => onQuantity(item.quantity - 1)}>
              <Minus className="size-3.5" />
            </IconButton>
            <IconButton label={`Increase quantity of ${item.label}`} size="sm" disabled={item.quantity >= 99} onClick={() => onQuantity(item.quantity + 1)}>
              <Plus className="size-3.5" />
            </IconButton>
          </div>
          <IconButton label={`Edit ${item.label}`} size="sm" className="text-muted/70" onClick={onEdit} data-testid={`packing-edit-${item.id}`}>
            <Pencil className="size-3.5" />
          </IconButton>
          <IconButton label={`Remove ${item.label}`} size="sm" className="text-muted/70 hover:text-danger" onClick={onDelete} data-testid={`packing-delete-${item.id}`}>
            <X className="size-4" />
          </IconButton>
        </div>
      )}
    </li>
  );
}
