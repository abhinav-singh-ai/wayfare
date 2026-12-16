import { PACKING_CATEGORY_LABELS, type Member, type PackingCategory } from '@wayfare/shared';
import { Button, Input, Select } from '@wayfare/ui';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

const CATEGORIES = Object.keys(PACKING_CATEGORY_LABELS) as PackingCategory[];

export interface QuickAddInput {
  label: string;
  category: PackingCategory;
  assigneeId: string | null;
}

interface QuickAddProps {
  /** Used for the test id, e.g. "shared", a user id, or a category. */
  section: string;
  /** Human name for the section, used in accessible names. */
  sectionName: string;
  defaultCategory: PackingCategory;
  /** Person view: the section fixes the assignee (null = shared). */
  fixedAssigneeId?: string | null;
  /** Category view: pass the members and the form gets an "Assigned to" picker instead. */
  members?: Member[];
  /** Resolves when saved. The field is cleared only on success, so a failed add keeps the text. */
  onAdd: (input: QuickAddInput) => Promise<unknown>;
}

export function QuickAdd({ section, sectionName, defaultCategory, fixedAssigneeId = null, members, onAdd }: QuickAddProps) {
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<PackingCategory>(defaultCategory);
  const [pickedAssignee, setPickedAssignee] = useState('');
  const [saving, setSaving] = useState(false);
  const trimmed = label.trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await onAdd({ label: trimmed, category, assigneeId: members ? pickedAssignee || null : fixedAssigneeId });
      setLabel('');
    } catch {
      /* the mutation's onError already tells the user */
    } finally {
      setSaving(false);
    }
  };

  return (
    <form data-testid={`packing-add-${section}`} onSubmit={submit} className="flex flex-wrap items-center gap-2 border-b border-dashed border-line pb-4">
      <div className="min-w-0 flex-1 basis-40">
        <Input
          aria-label={`Add an item to ${sectionName}`}
          placeholder="Add something to pack"
          value={label}
          maxLength={80}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <div className="w-40 shrink-0">
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as PackingCategory)}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {PACKING_CATEGORY_LABELS[c]}
            </option>
          ))}
        </Select>
      </div>
      {members && (
        <div className="w-40 shrink-0">
          <Select aria-label="Assigned to" value={pickedAssignee} onChange={(e) => setPickedAssignee(e.target.value)}>
            <option value="">Shared</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>
      )}
      <Button type="submit" variant="secondary" size="md" icon={<Plus className="size-4" />} disabled={!trimmed} loading={saving}>
        Add
      </Button>
    </form>
  );
}
