import { PACKING_CATEGORY_LABELS, type Member, type PackingCategory, type PackingItem } from '@wayfare/shared';
import { Button, Field, IconButton, Input, Modal, Select, cn, useToast } from '@wayfare/ui';
import { Minus, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../../lib/api';
import { usePackingMutations } from './data';

const CATEGORIES = Object.keys(PACKING_CATEGORY_LABELS) as PackingCategory[];
const FORM_ID = 'packing-edit-form';

export interface EditValues {
  label: string;
  category: PackingCategory;
  assigneeId: string | null;
  quantity: number;
}

export function EditItemModal({ tripId, item, members, onClose }: { tripId: string; item: PackingItem | null; members: Member[]; onClose: () => void }) {
  const { update } = usePackingMutations(tripId);
  const toast = useToast();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const close = () => {
    setFieldErrors({});
    onClose();
  };

  const save = async (id: string, values: EditValues) => {
    setFieldErrors({});
    try {
      await update.mutateAsync({ id, patch: values });
      toast({ title: 'Item saved', description: values.label, tone: 'success' });
      close();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length > 0) {
        setFieldErrors(err.fields);
      } else {
        toast({ title: 'Could not save that item', description: (err as Error).message, tone: 'error' });
      }
    }
  };

  return (
    <Modal
      open={item !== null}
      onClose={close}
      title="Edit item"
      description="Changes apply to everyone on the trip."
      testId="edit-item-modal"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={update.isPending}>
            Save
          </Button>
        </>
      }
    >
      {item && <EditItemForm key={item.id} item={item} members={members} errors={fieldErrors} onSave={(values) => save(item.id, values)} />}
    </Modal>
  );
}

function EditItemForm({
  item,
  members,
  errors,
  onSave,
}: {
  item: PackingItem;
  members: Member[];
  errors: Record<string, string>;
  onSave: (values: EditValues) => void;
}) {
  const [label, setLabel] = useState(item.label);
  const [category, setCategory] = useState<PackingCategory>(item.category);
  const [assigneeId, setAssigneeId] = useState<string>(item.assigneeId ?? '');
  const [quantity, setQuantity] = useState(item.quantity);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({ label: label.trim(), category, assigneeId: assigneeId || null, quantity });
  };

  return (
    <form id={FORM_ID} onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Item" error={errors.label} className="sm:col-span-2">
        {(p) => <Input {...p} value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} autoFocus />}
      </Field>
      <Field label="Category" error={errors.category}>
        {(p) => (
          <Select {...p} value={category} onChange={(e) => setCategory(e.target.value as PackingCategory)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {PACKING_CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Assigned to" error={errors.assigneeId}>
        {(p) => (
          <Select {...p} value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Shared</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Quantity</span>
        <div className="flex items-center gap-3">
          <div role="group" aria-label="Quantity" className={cn('inline-flex items-center gap-1 rounded-full border bg-card p-1', errors.quantity ? 'border-danger' : 'border-line')}>
            <IconButton label="Decrease quantity" size="sm" disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
              <Minus className="size-3.5" />
            </IconButton>
            <output aria-live="polite" data-testid="packing-edit-quantity" className="min-w-10 text-center text-sm font-bold tabular-nums">
              {quantity}
            </output>
            <IconButton label="Increase quantity" size="sm" disabled={quantity >= 99} onClick={() => setQuantity((q) => Math.min(99, q + 1))}>
              <Plus className="size-3.5" />
            </IconButton>
          </div>
          {errors.quantity && (
            <p role="alert" className="text-xs font-medium text-danger">
              {errors.quantity}
            </p>
          )}
        </div>
      </div>
    </form>
  );
}
