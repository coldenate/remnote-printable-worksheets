import assert from 'node:assert/strict';
import test from 'node:test';
import './runtime';
import { scan, type OutlineRem, type Reader } from '../src/deck';
import { RemType, BuiltInPowerupCodes, type Card } from '@remnote/plugin-sdk';
import { worksheet } from '../src/pdf';
import { twoWay } from './fixtures';

function rem(name: string, fields: Partial<OutlineRem> = {}): OutlineRem {
  return {
    text: [name], backText: [name + ' back'], type: RemType.DEFAULT_TYPE, children: [],
    getPracticeDirection: async () => 'forward', getEnablePractice: async () => true,
    getCards: async () => [{ type: 'forward' }, { type: 'backward' }] as Card[],
    isSlot: async () => false, isCardItem: async () => false, hasPowerup: async () => false, ...fields,
  };
}

function read(roots: string[], find: Reader['find'], signal = new AbortController().signal) {
  return scan({ roots, moreRoots: false }, {
    find, plain: async text => text.map(part => typeof part === 'string' ? part : part.i === 'm' ? part.text : '').join(''),
    unsupported: text => text.includes('\u0378') ? 'U+0378' : undefined,
  }, signal, () => {});
}

test('depth-first order, cycles, overlapping roots, reverse, two-way and rich text', async () => {
  const nodes: Record<string, OutlineRem> = {
    a: rem('heading', { backText: undefined, children: ['b', 'c', 'b'] }),
    b: rem('b', { children: ['d'], getPracticeDirection: async () => 'both' }),
    c: rem('c', { getPracticeDirection: async () => 'backward' }),
    d: rem('d', { text: [{ i: 'm', text: 'Cafe\u0301', b: true }], children: ['a'] }),
  };
  const deck = await read(['a', 'd'], async id => nodes[id]);
  assert.equal(deck.visited, 4);
  assert.equal(deck.skipped, 1);
  assert.deepEqual(deck.cards.map(c => [c.question, c.answer]), [['b','b back'], ['b back','b'], ['Café','d back'], ['c back','c']]);
});

test('practice chooses one side per two-way source without changing single directions or study', async () => {
  const nodes: Record<string, OutlineRem> = {
    f: rem('one'),
    pair: rem(twoWay.front, { backText: [twoWay.back], getPracticeDirection: async () => 'both' }),
    r: rem('two', { getPracticeDirection: async () => 'backward' }),
  };
  const deck = await read(['f', 'pair', 'pair', 'r'], async id => nodes[id]);
  const forward = worksheet(deck.cards, 'Practice test');
  assert.deepEqual(forward.rows.map(row => row.prompt), ['one', twoWay.front, 'two back']);
  assert(!JSON.stringify(forward).includes(twoWay.back));
  const reverse = worksheet(deck.cards, 'Practice test', 'Reverse');
  assert.deepEqual(reverse.rows.map(row => row.prompt), ['one', twoWay.back, 'two back']);
  assert(!JSON.stringify(reverse).includes(twoWay.front));
  const study = worksheet(deck.cards, 'Study sheet', 'Reverse');
  assert.deepEqual(study.rows.map(row => row.prompt), ['one', twoWay.front, twoWay.back, 'two back']);
  assert.deepEqual(study.rows.map(row => row.solution), ['one back', twoWay.back, twoWay.front, 'two']);
  assert.equal(deck.skipped, 0);
});

test('skips rather than guessing; portals do not expand', async () => {
  const cases: Partial<OutlineRem>[] = [
    { getEnablePractice: async () => false }, { getPracticeDirection: async () => 'none' },
    { text: [{ i: 'm', text: 'hole', cId: 'cloze' }] }, { backText: [{ i: 'a', url: 'audio' }] },
    { text: [{ i: 'i', url: 'image', blocks: [{} as never] }] }, { text: [] },
    { type: RemType.PORTAL, children: ['must-not-follow'] }, { backText: [' '] },
    { hasPowerup: async code => code === BuiltInPowerupCodes.MultipleChoice }, { backText: ['\u0378'] },
    { getCards: async () => [] }, { isCardItem: async () => true }, { isSlot: async () => true },
  ];
  const deck = await read(cases.map((_, i) => String(i)), async id => rem(id, cases[Number(id)]));
  assert.deepEqual(deck.cards, []);
  assert.equal(deck.visited, cases.length);
  assert.equal(deck.skipped, cases.length);
  assert.deepEqual(Object.fromEntries(deck.reasons), {
    'Practice disabled': 2, Cloze: 1, Media: 1, 'Image occlusion': 1, 'No question side': 1,
    'Complex card or portal': 1, 'Empty side': 1, 'Complex card': 3, 'Unsupported character (U+0378)': 1, 'No active card': 1,
  });
});

test('500 reads maximum; never fetches the 501st child', async () => {
  let reads = 0;
  const deck = await read(['0'], async id => {
    reads++;
    return rem(id, { backText: undefined, children: [String(Number(id) + 1)] });
  });
  assert.equal(deck.limit, '500 Rem');
  assert.equal(reads, 500);
});

test('200 questions maximum even in the middle of a pair', async () => {
  const deck = await read(Array.from({ length: 101 }, (_, i) => String(i)), async id => rem(id, {
    getPracticeDirection: async () => id === '0' ? 'forward' : 'both',
  }));
  assert.equal(deck.limit, '200 questions');
  assert.equal(deck.cards.length, 200);
  assert.equal(deck.cards[199].question, '100');
  const reverse = worksheet(deck.cards, 'Practice test', 'Reverse');
  assert.equal(reverse.rows.length, 101);
  assert.equal(reverse.rows.at(-1)?.prompt, '100 back');
  assert.equal(worksheet(deck.cards, 'Practice test').rows.at(-1)?.prompt, '100');
});

test('cancellation during read stops traversal and discards results', async () => {
  const controller = new AbortController();
  const ids: string[] = [];
  await assert.rejects(read(['1', '2', '3'], async id => {
    ids.push(id);
    if (id === '2') controller.abort();
    return rem(id);
  }, controller.signal), { name: 'AbortError' });
  assert.deepEqual(ids, ['1', '2']);
});

test('malformed SDK records are counted and skipped without losing neighboring cards', async () => {
  const bad: Partial<OutlineRem>[] = [
    { text: [null as never] },
    { text: 'not an array' as never },
    { backText: [{ i: 'm', text: 42 as never }] },
    { getCards: async () => null as never },
    { getCards: async () => [null as never] },
    { getCards: async () => [{ type: 'forward' }, { type: 'unknown' }] as never },
    { getEnablePractice: async () => 'false' as never },
  ];
  const ids = bad.map((_, i) => String(i));
  const deck = await read(['first', ...ids, 'last'], async id => rem(id, bad[Number(id)]));
  assert.deepEqual(deck.cards.map(c => c.question), ['first', 'last']);
  assert.equal(deck.skipped, bad.length);
  assert.equal(deck.reasons.get('Malformed data'), bad.length - 1);
  assert.equal(deck.reasons.get('Practice disabled'), 1);
});

test('malformed selections cannot turn into arbitrary Rem lookups', async () => {
  const ids: string[] = [];
  const find = async (id: string) => {
    ids.push(id);
    return rem(id, { children: id === 'valid' ? [null as never, 99 as never, 'next'] : 'not an array' as never });
  };
  await assert.rejects(read('abc' as never, find), /selection/i);
  const deck = await read(['', null as never, '  ', 'valid'], find);
  assert.deepEqual(ids, ['valid', 'next']);
  assert.equal(deck.visited, 2);
  assert.equal(deck.cards.length, 2);
  assert.equal(deck.skipped, 0);
  assert.equal(deck.invalidLinks, true);
});

test('a run of duplicate child IDs is bounded and marked as a partial scan', async () => {
  const children = Array(200_000).fill('root');
  children.push('unreached');
  const ids: string[] = [];
  const deck = await read(['root'], async id => {
    ids.push(id);
    return rem(id, { children });
  });
  assert.deepEqual(ids, ['root']);
  assert.equal(deck.cards.length, 1);
  assert.equal(deck.limit, '5000 outline entries');
  const exact = await read(['root'], async id => rem(id, { children: Array(4_999).fill('root') }));
  assert.equal(exact.limit, undefined);
});

test('overlapping and malformed links still leave room for 500 real Rem', async () => {
  const children = Array.from({ length: 499 }, (_, i) => [i as never, String(i), String(i)]).flat();
  const deck = await read(['root'], async id => rem(id, {
    children: id === 'root' ? children : [], backText: undefined,
  }));
  assert.equal(deck.visited, 500);
  assert.equal(deck.skipped, 500);
  assert.equal(deck.limit, undefined);
  assert.equal(deck.invalidLinks, true);
});

test('oversized card metadata cannot produce repeated prompts or hide valid siblings', async () => {
  const deck = await read(['corrupt', 'valid'], async id => id === 'valid' ? rem(id) : rem(id, {
    getCards: async () => Array(100_000).fill({ type: 'forward' }),
  }));
  assert.deepEqual(deck.cards.map(c => c.question), ['valid']);
  assert.equal(deck.skipped, 1);
});

test('cancellation while converting text skips font checks and further reads', async () => {
  const controller = new AbortController();
  let reads = 0, probes = 0;
  await assert.rejects(scan({ roots: ['one', 'two'], moreRoots: false }, {
    find: async id => { reads++; return rem(id); },
    plain: async () => { controller.abort(); return 'Text'; },
    unsupported: () => { probes++; return undefined; },
  }, controller.signal, () => {}), { name: 'AbortError' });
  assert.equal(reads, 1);
  assert.equal(probes, 0);
});
