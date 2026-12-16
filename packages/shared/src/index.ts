export * from './types';
export * from './schemas';
export * from './money';
export * from './dates';

export const ROLE_RANK = { viewer: 0, editor: 1, owner: 2 } as const;

export const COVER_COLORS = ['#C8553D', '#2F6B4F', '#2D5D7B', '#B5838D', '#E0A458', '#6D597A', '#3D405B', '#8AA29E'] as const;

export const STOP_KIND_LABELS = {
  sight: 'Sight',
  food: 'Food & drink',
  stay: 'Stay',
  transport: 'Getting around',
  activity: 'Activity',
} as const;

export const EXPENSE_CATEGORY_LABELS = {
  food: 'Food & drink',
  lodging: 'Lodging',
  transport: 'Transport',
  activity: 'Activities',
  shopping: 'Shopping',
  other: 'Other',
} as const;

export const PACKING_CATEGORY_LABELS = {
  documents: 'Documents',
  clothing: 'Clothing',
  toiletries: 'Toiletries',
  tech: 'Tech',
  health: 'Health',
  gear: 'Gear',
  other: 'Other',
} as const;
