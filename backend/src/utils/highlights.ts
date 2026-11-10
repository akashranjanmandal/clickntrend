import { todayIST } from './themeSettings';

/** Highlight tags (new, bestseller, …) still in force today — an end date in the past switches them off */
export const activeHighlights = (row: any): string[] => {
  if (!row?.highlight_until) return row?.highlights || [];
  const until = row.highlight_until instanceof Date ? row.highlight_until.toISOString() : String(row.highlight_until);
  return until.slice(0, 10) >= todayIST() ? (row.highlights || []) : [];
};
