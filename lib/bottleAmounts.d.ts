export const ML: number;
export function recentAmounts(entries: any[], kind: string, now?: number, opts?: { days?: number; max?: number }): number[];
export function suggest(entries: any[], kind: string, unit: 'ml' | 'oz', now?: number): { last: number | null; usual: number | null; quick: number[] };
