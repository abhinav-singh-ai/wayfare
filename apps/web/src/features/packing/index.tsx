import { PACKING_CATEGORY_LABELS, type Member, type PackingCategory, type PackingItem } from '@wayfare/shared';
import { Avatar, EmptyState, ErrorState, ProgressBar, SegmentedControl, Skeleton, useToast } from '@wayfare/ui';
import { Luggage } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTripContext } from '../../lib/trips';
import { usePacking, usePackingMutations } from './data';
import { ItemRow } from './ItemRow';
import { QuickAdd } from './QuickAdd';

type View = 'person' | 'category';

const CATEGORIES = Object.keys(PACKING_CATEGORY_LABELS) as PackingCategory[];

export default function PackingPage() {
  const { trip, canEdit, members, memberById } = useTripContext();
  const { data, isLoading, error, refetch } = usePacking(trip.id);
  const { setChecked, add, remove, restore } = usePackingMutations(trip.id);
  const toast = useToast();
  const [view, setView] = useState<View>('person');
  const [hidePacked, setHidePacked] = useState(false);

  if (isLoading) return <PackingSkeleton />;
  if (error || !data) {
    return <ErrorState title="Could not load the packing list" message={(error as Error | null)?.message} onRetry={() => refetch()} />;
  }

  const items = data.items;
  const packedCount = items.filter((i) => i.checked).length;

  const toggle = (item: PackingItem, checked: boolean) => {
    setChecked.mutate({ id: item.id, checked });
    toast({
      title: checked ? `Packed ${item.label}` : `Unpacked ${item.label}`,
      tone: checked ? 'success' : 'neutral',
      action: { label: 'Undo', onClick: () => setChecked.mutate({ id: item.id, checked: item.checked }) },
    });
  };

  const removeItem = (item: PackingItem) => {
    const index = items.findIndex((i) => i.id === item.id);
    remove.mutate(item.id, {
      onSuccess: () =>
        toast({
          title: `Removed ${item.label}`,
          action: { label: 'Undo', onClick: () => void restore(item, index) },
        }),
    });
  };

  const addItem = ({ label, category, assigneeId }: { label: string; category: PackingCategory; assigneeId: string | null }) =>
    add.mutateAsync({ label, category, assigneeId, quantity: 1 });

  const sections: SectionModel[] =
    view === 'person'
      ? [
          {
            key: 'shared',
            title: 'Shared',
            items: items.filter((i) => !i.assigneeId || !memberById(i.assigneeId)),
            fixedAssigneeId: null,
            defaultCategory: 'other',
          },
          ...members.map((m) => ({
            key: m.id,
            title: m.name,
            member: m,
            items: items.filter((i) => i.assigneeId === m.id),
            fixedAssigneeId: m.id,
            defaultCategory: 'other' as PackingCategory,
          })),
        ]
      : CATEGORIES.map((c) => ({
          key: c,
          title: PACKING_CATEGORY_LABELS[c],
          items: items.filter((i) => i.category === c),
          defaultCategory: c,
        }));

  return (
    <div className="space-y-8">
      <header className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 space-y-3" data-testid="packing-progress">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Packing</p>
            <p className="font-display text-3xl leading-none sm:text-4xl">
              {packedCount} of {items.length} packed
            </p>
            <ProgressBar value={packedCount} max={items.length} label={`${packedCount} of ${items.length} packed`} className="max-w-md" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl<View>
              label="Group packing items"
              value={view}
              onChange={setView}
              options={[
                { value: 'person', label: 'By person' },
                { value: 'category', label: 'By category' },
              ]}
            />
            <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border border-line bg-card px-3 text-xs font-semibold text-ink/80 hover:border-ink/30">
              <input type="checkbox" className="size-3.5 accent-moss" checked={hidePacked} onChange={(e) => setHidePacked(e.target.checked)} />
              Hide packed
            </label>
          </div>
        </div>
      </header>

      {items.length === 0 && (
        <EmptyState
          icon={<Luggage className="size-8" />}
          title="Nothing to pack yet"
          body={canEdit ? 'Add the first item in any section below. Shared items are for everyone; personal ones belong to one traveller.' : 'The packing list is empty for now.'}
        />
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {sections.map((s) => {
          const sectionItems = s.items;
          const visible = hidePacked ? sectionItems.filter((i) => !i.checked) : sectionItems;
          const sectionPacked = sectionItems.filter((i) => i.checked).length;
          return (
            <PackingSection
              key={s.key}
              id={s.key}
              title={s.title}
              avatar={s.member}
              count={`${sectionPacked} / ${sectionItems.length} packed`}
              emptyText={sectionItems.length === 0 ? 'Nothing here yet.' : 'Everything here is packed.'}
              visible={visible}
              quickAdd={
                canEdit ? (
                  <QuickAdd
                    section={s.key}
                    sectionName={s.title}
                    defaultCategory={s.defaultCategory}
                    fixedAssigneeId={view === 'person' ? s.fixedAssigneeId ?? null : undefined}
                    members={view === 'category' ? members : undefined}
                    onAdd={addItem}
                  />
                ) : null
              }
              renderRow={(item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  canEdit={canEdit}
                  showAssignee={view === 'category'}
                  assignee={memberById(item.assigneeId)}
                  onToggle={(checked) => toggle(item, checked)}
                  onDelete={() => removeItem(item)}
                />
              )}
            />
          );
        })}
      </div>
    </div>
  );
}

interface SectionModel {
  key: string;
  title: string;
  member?: Member;
  items: PackingItem[];
  /** Person view only: who new items in this section belong to. */
  fixedAssigneeId?: string | null;
  defaultCategory: PackingCategory;
}

function PackingSection({
  id,
  title,
  avatar,
  count,
  emptyText,
  visible,
  quickAdd,
  renderRow,
}: {
  id: string;
  title: string;
  avatar?: Member;
  count: string;
  emptyText: string;
  visible: PackingItem[];
  quickAdd: ReactNode;
  renderRow: (item: PackingItem) => ReactNode;
}) {
  return (
    <section data-testid={`packing-section-${id}`} aria-labelledby={`packing-title-${id}`} className="rounded-3xl border border-line bg-card p-5 shadow-[0_1px_0_rgba(31,27,22,0.04),0_8px_24px_-16px_rgba(31,27,22,0.18)] sm:p-6">
      <header className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {avatar ? (
            <Avatar name={avatar.name} color={avatar.avatarColor} size={36} />
          ) : (
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper">
              <Luggage className="size-4" />
            </span>
          )}
          <h2 id={`packing-title-${id}`} className="truncate font-display text-2xl leading-tight">
            {title}
          </h2>
        </div>
        <p className="shrink-0 text-[11px] font-bold uppercase tracking-[0.12em] text-muted tabular-nums">{count}</p>
      </header>

      {quickAdd}

      {visible.length > 0 ? (
        <ul className="divide-y divide-line">{visible.map(renderRow)}</ul>
      ) : (
        <p className="py-8 text-center text-sm text-muted">{emptyText}</p>
      )}
    </section>
  );
}

function PackingSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true">
      <div className="space-y-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-2 w-full max-w-md" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-56 rounded-3xl" />
        ))}
      </div>
      <span className="sr-only">Loading packing list</span>
    </div>
  );
}
