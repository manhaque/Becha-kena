import { formatDistanceToNow } from 'date-fns';
import { CATEGORIES, CONDITIONS } from './constants';

export function formatBDT(amount: number): string {
  if (!Number.isFinite(amount)) return '৳0';
  return `৳${Math.round(amount).toLocaleString('en-BD')}`;
}

export function formatRelative(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return '';
  return formatDistanceToNow(date, { addSuffix: true });
}

export function conditionLabel(condition: string): string {
  return CONDITIONS.find((c) => c.value === condition)?.label ?? condition;
}

export function categoryLabel(category: string): string {
  return CATEGORIES.find((c) => c.value === category)?.label ?? category;
}

