import { z } from 'zod';
import { CURRENCY_CODES } from './money';

// Request-body schemas. The API validates with these; the web app can reuse them for forms.

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const currency = z.enum(CURRENCY_CODES);

export const roleSchema = z.enum(['owner', 'editor', 'viewer']);
export const memberRoleSchema = z.enum(['editor', 'viewer']);

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1, 'Password is required'),
});

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(1).max(60),
  password: z.string().min(8, 'At least 8 characters'),
});

const tripFields = {
  name: z.string().trim().min(1, 'Give the trip a name').max(80),
  destination: z.string().trim().min(1, 'Where are you going?').max(80),
  startDate: isoDate,
  endDate: isoDate,
  currency,
  coverColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
};

export const createTripSchema = z
  .object({ ...tripFields, coverColor: tripFields.coverColor.optional() })
  .refine((t) => t.endDate >= t.startDate, { message: 'End date must be on or after the start date', path: ['endDate'] });

export const updateTripSchema = z
  .object(tripFields)
  .partial()
  .refine((t) => !t.startDate || !t.endDate || t.endDate >= t.startDate, {
    message: 'End date must be on or after the start date',
    path: ['endDate'],
  });

export const stopKindSchema = z.enum(['sight', 'food', 'stay', 'transport', 'activity']);

export const createStopSchema = z.object({
  title: z.string().trim().min(1, 'Name the stop').max(100),
  kind: stopKindSchema.default('sight'),
  dayIndex: z.number().int().min(0).nullable().default(null),
  placeName: z.string().trim().max(120).default(''),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
  startTime: hhmm.nullable().default(null),
  durationMin: z.number().int().min(0).max(24 * 60).nullable().default(null),
  notes: z.string().max(2000).default(''),
  costEstimateCents: z.number().int().min(0).nullable().default(null),
});

export const updateStopSchema = createStopSchema.partial();

export const reorderStopsSchema = z.object({
  moves: z
    .array(z.object({ id: z.string(), dayIndex: z.number().int().min(0).nullable(), position: z.number().int().min(0) }))
    .min(1),
});

export const expenseCategorySchema = z.enum(['food', 'lodging', 'transport', 'activity', 'shopping', 'other']);

export const createExpenseSchema = z
  .object({
    title: z.string().trim().min(1, 'What was it for?').max(100),
    originalAmountCents: z.number().int().positive('Amount must be more than zero'),
    originalCurrency: currency,
    category: expenseCategorySchema.default('other'),
    paidBy: z.string(),
    spentOn: isoDate,
    splitType: z.enum(['equal', 'custom']).default('equal'),
    /** equal: the user ids sharing it. custom: userId → share in *original* currency cents. */
    participants: z.array(z.string()).min(1).optional(),
    customShares: z.array(z.object({ userId: z.string(), shareCents: z.number().int().min(0) })).optional(),
  })
  .refine((e) => (e.splitType === 'equal' ? !!e.participants?.length : !!e.customShares?.length), {
    message: 'Choose who shares this expense',
    path: ['participants'],
  });

export const updateExpenseSchema = createExpenseSchema;

export const createSettlementSchema = z.object({
  fromUserId: z.string(),
  toUserId: z.string(),
  amountCents: z.number().int().positive(),
});

export const packingCategorySchema = z.enum(['documents', 'clothing', 'toiletries', 'tech', 'health', 'gear', 'other']);

export const createPackingItemSchema = z.object({
  label: z.string().trim().min(1, 'What needs packing?').max(80),
  category: packingCategorySchema.default('other'),
  assigneeId: z.string().nullable().default(null),
  quantity: z.number().int().min(1).max(99).default(1),
});

export const updatePackingItemSchema = createPackingItemSchema.partial().extend({ checked: z.boolean().optional() });

export const reorderPackingSchema = z.object({ ids: z.array(z.string()).min(1) });

export const createInviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: memberRoleSchema.default('editor'),
});

export const updateMemberSchema = z.object({ role: memberRoleSchema });

export const saveTemplateSchema = z.object({
  name: z.string().trim().min(1, 'Give the template a name').max(80).optional(),
});

/** Start a new trip from a template. End date follows from the template's length. */
export const useTemplateSchema = z.object({
  startDate: isoDate,
  name: tripFields.name.optional(),
  destination: tripFields.destination.optional(),
  currency: currency.optional(),
  coverColor: tripFields.coverColor.optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type CreateTripInput = z.infer<typeof createTripSchema>;
export type UpdateTripInput = z.infer<typeof updateTripSchema>;
export type CreateStopInput = z.input<typeof createStopSchema>;
export type UpdateStopInput = z.input<typeof updateStopSchema>;
export type ReorderStopsInput = z.infer<typeof reorderStopsSchema>;
export type CreateExpenseInput = z.input<typeof createExpenseSchema>;
export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;
export type CreatePackingItemInput = z.input<typeof createPackingItemSchema>;
export type UpdatePackingItemInput = z.input<typeof updatePackingItemSchema>;
export type CreateInviteInput = z.input<typeof createInviteSchema>;
export type SaveTemplateInput = z.infer<typeof saveTemplateSchema>;
export type UseTemplateInput = z.infer<typeof useTemplateSchema>;
