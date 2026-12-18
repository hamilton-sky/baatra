import type { OutboxIntent } from '../moderation/registry.js';

/** The Hebrew body for an intent; the name and reason are inserted verbatim. */
export function messageFor(kind: OutboxIntent['kind'], payload: OutboxIntent['payload']): string {
  switch (kind) {
    case 'submitted':
      return `קיבלנו את הרישום של "${payload.name}". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.`;
    case 'approved':
      return `הרישום של "${payload.name}" אושר והעסק מופיע עכשיו בבאתרא.`;
    case 'rejected':
      return `הרישום של "${payload.name}" לא אושר. סיבה: ${payload.reason}`;
  }
}
