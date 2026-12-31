// What the terminal's `theme` answers, and the look it asks for. The switching itself is look.js's.
import type { Look } from '../config/looks.ts';

export function themeCommand(args: string[], now: Look): { text: string; look?: Look } {
  if (args[0] === 'dark') return { text: 'Dark mode it is.', look: 'night' };
  if (args[0] === 'light') return { text: 'Light mode it is.', look: 'day' };
  return { text: now === 'night' ? 'The site is in dark mode. Try: theme light' : 'The site is in light mode. Try: theme dark' };
}
