import { Tone } from '../../../shared/ui';

/** Contrat des réponses de l'assistant : des blocs typés rendus par `<nx-ai-blocks>`. */
export interface AiCell { text: string; link?: string; tone?: Tone; mono?: boolean; strong?: boolean; sub?: string }

export type AiAction =
  | { kind: 'link'; label: string; icon: string; link: string; primary?: boolean }
  | { kind: 'remind'; label: string; icon: string; clientIds: string[]; primary?: boolean }
  | { kind: 'notify_managers'; label: string; icon: string; shipmentIds: string[]; primary?: boolean }
  | { kind: 'ask'; label: string; icon: string; question: string };

export interface AiCard {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  hint?: string;
  icon?: string;
  badge?: { text: string; tone: Tone };
  link?: string;
  action?: AiAction;
}

export interface AiBarItem { label: string; value: number; display: string }

export type AiBlock =
  | { type: 'heading'; text: string }
  | { type: 'subheading'; text: string }
  | { type: 'text'; text: string }
  | { type: 'list'; title?: string; items: string[] }
  | { type: 'kpis'; items: { label: string; value: string; hint?: string; tone?: Tone }[] }
  | { type: 'table'; title?: string; columns: { label: string; align?: 'left' | 'right' }[]; rows: AiCell[][] }
  | { type: 'cards'; title?: string; items: AiCard[] }
  | { type: 'bars'; title?: string; items: AiBarItem[] }
  | { type: 'callout'; tone: Tone; text: string }
  | { type: 'actions'; items: AiAction[] };

export interface AiAnswer {
  intent: string;
  blocks: AiBlock[];
  followUps: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  answer?: AiAnswer;
  at: string;
}
