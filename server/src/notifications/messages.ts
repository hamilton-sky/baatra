import type { OutboxIntent } from '../moderation/registry.js';

/** The Hebrew body for an intent; the name and reason are inserted verbatim. Only a rejection carries the link. */
export function messageFor(
  kind: OutboxIntent['kind'], payload: OutboxIntent['payload'], resubmitLink?: string,
): string {
  switch (kind) {
    case 'submitted':
      return `קיבלנו את הרישום של "${payload.name}". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.`;
    case 'approved':
      return `הרישום של "${payload.name}" אושר והעסק מופיע עכשיו בבאתרא.`;
    case 'rejected':
      return `הרישום של "${payload.name}" לא אושר. סיבה: ${payload.reason}` +
        (resubmitLink ? `\nלתיקון ולשליחה מחדש: ${resubmitLink}` : '');
  }
}
