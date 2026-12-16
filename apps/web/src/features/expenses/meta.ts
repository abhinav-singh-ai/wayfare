import type { ExpenseCategory } from '@wayfare/shared';
import { BedDouble, Receipt, ShoppingBag, Ticket, TrainFront, UtensilsCrossed, type LucideIcon } from 'lucide-react';

export const CATEGORY_ORDER: ExpenseCategory[] = ['food', 'lodging', 'transport', 'activity', 'shopping', 'other'];

export const CATEGORY_ICONS: Record<ExpenseCategory, LucideIcon> = {
  food: UtensilsCrossed,
  lodging: BedDouble,
  transport: TrainFront,
  activity: Ticket,
  shopping: ShoppingBag,
  other: Receipt,
};

/** Theme colours: accent, sky, moss, then the day palette. */
export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  food: '#C8553D',
  lodging: '#2D5D7B',
  transport: '#2F6B4F',
  activity: '#E0A458',
  shopping: '#6D597A',
  other: '#8AA29E',
};
