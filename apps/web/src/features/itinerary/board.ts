import type { Stop, StopKind } from '@wayfare/shared';
import { Landmark, UtensilsCrossed, BedDouble, TramFront, Ticket, type LucideIcon } from 'lucide-react';

export const KIND_ICONS: Record<StopKind, LucideIcon> = {
  sight: Landmark,
  food: UtensilsCrossed,
  stay: BedDouble,
  transport: TramFront,
  activity: Ticket,
};

/** Column ids: 'col-0', 'col-1', … and 'col-u' for Unscheduled. */
export const UNSCHEDULED = 'col-u';
export const colId = (dayIndex: number | null) => (dayIndex === null ? UNSCHEDULED : `col-${dayIndex}`);
export const colDay = (id: string): number | null => (id === UNSCHEDULED ? null : Number(id.slice(4)));
export const colTestKey = (dayIndex: number | null) => (dayIndex === null ? 'unscheduled' : String(dayIndex));

export type Board = Record<string, string[]>;

export function buildBoard(stops: Stop[], days: number): Board {
  const board: Board = { [UNSCHEDULED]: [] };
  for (let i = 0; i < days; i++) board[colId(i)] = [];
  const sorted = [...stops].sort((a, b) => a.position - b.position);
  for (const s of sorted) {
    // Stops past the trip's end (e.g. after the dates were shortened) fall back to Unscheduled visually.
    const key = s.dayIndex !== null && s.dayIndex < days ? colId(s.dayIndex) : UNSCHEDULED;
    board[key]!.push(s.id);
  }
  return board;
}

export function findColumn(board: Board, id: string): string | undefined {
  if (id in board) return id;
  return Object.keys(board).find((k) => board[k]!.includes(id));
}

export function formatDuration(min: number | null): string | null {
  if (min === null || min <= 0) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
}

/** Apply a board layout to the stops list (new dayIndex/position, ordered by day then position). */
export function applyBoard(stops: Stop[], board: Board): Stop[] {
  const byId = new Map(stops.map((s) => [s.id, s]));
  const out: Stop[] = [];
  const keys = Object.keys(board).sort((a, b) => (a === UNSCHEDULED ? 1 : b === UNSCHEDULED ? -1 : colDay(a)! - colDay(b)!));
  for (const k of keys) {
    board[k]!.forEach((id, position) => {
      const s = byId.get(id);
      if (s) out.push({ ...s, dayIndex: colDay(k), position });
    });
  }
  return out;
}

/** Moves for every stop in each column whose contents or order changed. */
export function diffMoves(before: Board, after: Board): { id: string; dayIndex: number | null; position: number }[] {
  const moves: { id: string; dayIndex: number | null; position: number }[] = [];
  for (const k of Object.keys(after)) {
    const a = after[k]!;
    const b = before[k] ?? [];
    if (a.length === b.length && a.every((id, i) => id === b[i])) continue;
    a.forEach((id, position) => moves.push({ id, dayIndex: colDay(k), position }));
  }
  return moves;
}
