import { BuiltInPowerupCodes as Power, RemType, type PluginRem, type RichTextInterface } from '@remnote/plugin-sdk';

export const REM_LIMIT = 500;
const CARD_LIMIT = 200;
// Invalid and repeated links cost work even though they do not trigger SDK reads.
const ENTRY_LIMIT = REM_LIMIT * 10;
export type Card = { question: string; answer: string; reverse: boolean; twoWay?: boolean };
export type Selection = { roots: string[]; moreRoots: boolean };
export type OutlineRem = Pick<PluginRem, 'children' | 'type' | 'text' | 'backText' | 'getCards' |
  'getEnablePractice' | 'getPracticeDirection' | 'isCardItem' | 'isSlot' | 'hasPowerup'>;
export type Reader = {
  find: (id: string) => Promise<OutlineRem | undefined>;
  plain: (text: RichTextInterface) => Promise<string>;
  unsupported: (text: string) => string | undefined;
};
export type Deck = {
  cards: Card[]; visited: number; skipped: number; reasons: Map<string, number>; limit?: string;
  invalidLinks?: boolean;
};

function complex(text?: RichTextInterface) {
  if (text != null && !Array.isArray(text)) return 'Malformed data';
  for (const part of text ?? []) {
    if (typeof part === 'string') continue;
    if (!part || typeof part !== 'object' || (part.i === 'm' && typeof part.text !== 'string')) return 'Malformed data';
    if (part.i === 'i' && part.blocks?.length) return 'Image occlusion';
    if (part.i === 'i' || part.i === 'a') return 'Media';
    if (part.i !== 'm') return 'Complex content';
    if (part.cId != null || part.hiddenCloze || part.revealedCloze || part['cloze-hint']) return 'Cloze';
    if (part.sup || part.sub || part.str || part['card-hint-front'] || part['card-hint-back'] ||
        part['multiline-card-item-hint']) return 'Complex content';
  }
}

function normalize(value: string) {
  return value.normalize('NFC').replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[^\S\n]+/gu, ' ').trim();
}

async function inspect(rem: OutlineRem, reader: Reader, signal: AbortSignal): Promise<string | Card[]> {
  const issue = complex(rem.text) ?? complex(rem.backText);
  if (issue) return issue;
  if (rem.type !== RemType.DEFAULT_TYPE && rem.type !== RemType.CONCEPT) return 'Complex card or portal';
  if (!rem.backText?.length) {
    if (rem.children?.length && await rem.hasPowerup(Power.MultiLineCard)) return 'Multiline card';
    return 'No answer side';
  }
  if (!rem.text?.length) return 'No question side';
  const [enabled, direction, item, slot, multiline, choice, disabled] = await Promise.all([
    rem.getEnablePractice(), rem.getPracticeDirection(), rem.isCardItem(), rem.isSlot(),
    rem.hasPowerup(Power.MultiLineCard), rem.hasPowerup(Power.MultipleChoice), rem.hasPowerup(Power.DisableCards),
  ]);
  signal.throwIfAborted();
  if (choice || item || slot || multiline) return 'Complex card';
  if (enabled !== true || disabled || direction === 'none') return 'Practice disabled';
  const actual = await rem.getCards();
  signal.throwIfAborted();
  if (!Array.isArray(actual)) return 'Malformed data';
  if (actual.length > 2) return 'Complex card';
  for (const card of actual) {
    if (card?.type == null) return 'Malformed data';
    if (typeof card.type !== 'string') return 'Cloze';
    if (card.type !== 'forward' && card.type !== 'backward') return 'Malformed data';
  }
  const forward = (direction === 'forward' || direction === 'both') && actual.some(card => card.type === 'forward');
  const backward = (direction === 'backward' || direction === 'both') && actual.some(card => card.type === 'backward');
  if (!forward && !backward) return 'No active card';
  if (direction === 'both' && !(forward && backward)) return 'Incomplete two-way card';
  const sides = await Promise.all([reader.plain(rem.text), reader.plain(rem.backText)]);
  signal.throwIfAborted();
  if (sides.some(side => typeof side !== 'string')) return 'Malformed data';
  const [front, back] = sides.map(normalize);
  if (!front || !back) return 'Empty side';
  const code = reader.unsupported(front) ?? reader.unsupported(back);
  if (code) return `Unsupported character (${code})`;
  const cards: Card[] = [];
  if (forward) cards.push({ question: front, answer: back, reverse: false, twoWay: backward });
  if (backward) cards.push({ question: back, answer: front, reverse: true, twoWay: forward });
  return cards;
}

export async function scan(selection: Selection, reader: Reader, signal: AbortSignal, progress: (count: number) => void) {
  if (!Array.isArray(selection?.roots)) throw new Error('Invalid worksheet selection.');
  const deck: Deck = { cards: [], visited: 0, skipped: 0, reasons: new Map() };
  const seen = new Set<string>();
  // Keep a cursor per level instead of copying potentially wide child lists onto the stack.
  const stack = [{ ids: selection.roots, next: 0 }];
  let entries = 0;
  while (stack.length) {
    signal.throwIfAborted();
    const level = stack[stack.length - 1];
    if (level.next >= level.ids.length) { stack.pop(); continue; }
    if (entries === ENTRY_LIMIT) { deck.limit = `${ENTRY_LIMIT} outline entries`; break; }
    entries++;
    const id = level.ids[level.next++];
    if (typeof id !== 'string' || !id.trim()) { deck.invalidLinks = true; continue; }
    if (seen.has(id)) continue;
    if (deck.cards.length === CARD_LIMIT) { deck.limit = '200 questions'; break; }
    if (seen.size === REM_LIMIT) { deck.limit = '500 Rem'; break; }
    seen.add(id);
    deck.visited++;
    progress(deck.visited);
    const rem = await reader.find(id);
    signal.throwIfAborted();
    if (rem?.type !== RemType.PORTAL && rem?.children != null) {
      if (!Array.isArray(rem.children)) deck.invalidLinks = true;
      else if (rem.children.length) stack.push({ ids: rem.children, next: 0 });
    }
    const result = rem ? await inspect(rem, reader, signal) : 'Unavailable Rem';
    signal.throwIfAborted();
    if (typeof result === 'string') {
      deck.skipped++;
      deck.reasons.set(result, (deck.reasons.get(result) ?? 0) + 1);
    } else {
      for (const card of result) {
        if (deck.cards.length === CARD_LIMIT) { deck.limit = '200 questions'; break; }
        deck.cards.push(card);
      }
    }
  }
  if (selection.moreRoots && !deck.limit) deck.limit = '500 selected roots';
  return deck;
}
