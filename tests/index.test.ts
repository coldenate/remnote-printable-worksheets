import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import './runtime';
import { SelectionType, type ReactRNPlugin } from '@remnote/plugin-sdk';
import type { Selection } from '../src/deck';

// Capture the real entry point's callbacks instead of mounting the SDK's React host.
type Hook = (plugin: ReactRNPlugin) => Promise<void>;
let activate: Hook, deactivate: Hook;
const sdk = require.cache[require.resolve('@remnote/plugin-sdk')]!;
const original = sdk.exports;
try {
  sdk.exports = { ...original, declareIndexPlugin(on: Hook, off: Hook) { activate = on; deactivate = off; } };
  require('../src/index');
} finally {
  sdk.exports = original;
}

type Action = () => Promise<void>;
function host() {
  const commands: Action[] = [], popups: Selection[] = [], messages: string[] = [];
  const api = {
    app: {
      registerWidget: async () => {},
      registerCommand: async ({ action }: { action: Action }) => { commands.push(action); },
      toast: async (message: string) => { messages.push(message); },
    },
    editor: { getSelection: async (): Promise<unknown> => ({ type: SelectionType.Text, remId: 'chosen' }) },
    focus: { getFocusedRem: async (): Promise<unknown> => undefined },
    window: {
      getFocusedPaneId: async () => 'pane',
      getOpenPaneRemId: async () => 'document',
    },
    widget: { openPopup: async (_name: string, data: Selection) => { popups.push(data); } },
  };
  const plugin = api as unknown as ReactRNPlugin;
  return { api, commands, popups, messages, start: () => activate(plugin), stop: () => deactivate(plugin) };
}
const fail = async (): Promise<never> => { throw new Error('host unavailable'); };

test('the latest invocation wins when earlier selection reads resolve or fail late', async () => {
  const h = host();
  await h.start();
  const old = Promise.withResolvers<unknown>(), failed = Promise.withResolvers<unknown>();
  h.api.editor.getSelection = () => old.promise;
  const first = h.commands[0]();
  h.api.editor.getSelection = () => failed.promise;
  const second = h.commands[0]();
  h.api.editor.getSelection = async () => ({ type: SelectionType.Rem, remIds: ['new'] });
  await h.commands[0]();
  old.resolve({ type: SelectionType.Text, remId: 'old' });
  failed.reject(new Error('late'));
  await Promise.all([first, second]);
  assert.deepEqual(h.popups, [{ roots: ['new'], moreRoots: false }]);
  assert.deepEqual(h.messages, []);
});

for (const reactivate of [false, true]) {
  test(`a pending popup cannot supersede a newer one${reactivate ? ' after reactivation' : ''}`, async () => {
    const h = host();
    await h.start();
    const started = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
    h.api.widget.openPopup = async (_name, data) => {
      if (data.roots[0] === 'chosen') { started.resolve(); await release.promise; }
      h.popups.push(data);
    };
    const old = h.commands[0]();
    await started.promise;
    if (reactivate) { await h.stop(); await h.start(); }
    h.api.editor.getSelection = async () => ({ type: SelectionType.Text, remId: 'latest' });
    const latest = h.commands.at(-1)!();
    await setImmediate();
    release.resolve();
    await Promise.all([old, latest]);
    assert.deepEqual(h.popups.map(data => data.roots), [['chosen'], ['latest']]);
  });
}

test('malformed selections, focus and pane IDs never expand to a different document', async () => {
  const h = host();
  await h.start();
  for (const value of [false, 0, '', { type: SelectionType.Rem, remIds: 'abc' },
    { type: SelectionType.Rem, remIds: ['valid', null] }, { type: SelectionType.Text, remId: '  ' },
    { type: SelectionType.Text }, { type: SelectionType.PDF }]) {
    h.api.editor.getSelection = async () => value;
    await h.commands[0]();
  }
  h.api.editor.getSelection = async () => undefined;
  h.api.focus.getFocusedRem = async () => ({ _id: undefined });
  await h.commands[0]();
  h.api.focus.getFocusedRem = async () => undefined;
  h.api.window.getFocusedPaneId = async () => '';
  await h.commands[0]();
  assert.deepEqual(h.popups, []);
  assert.equal(h.messages.length, 10);
});

test('selection, popup and toast failures are contained and the next command still works', async () => {
  const h = host();
  await h.start();
  h.api.app.toast = fail;
  h.api.editor.getSelection = fail;
  await h.commands[0]();
  h.api.editor.getSelection = async () => ({ type: SelectionType.Rem, remIds: [] });
  await h.commands[0]();
  h.api.editor.getSelection = async () => undefined;
  const open = h.api.widget.openPopup;
  h.api.widget.openPopup = fail;
  await h.commands[0]();
  h.api.widget.openPopup = open;
  await h.commands[0]();
  assert.deepEqual(h.popups, [{ roots: ['document'], moreRoots: false }]);
});

test('duplicate activations and a delayed widget registration create only one live command', async () => {
  const h = host();
  const gate = Promise.withResolvers<void>();
  h.api.app.registerWidget = () => gate.promise;
  const old = h.start();
  await h.stop();
  h.api.app.registerWidget = async () => {};
  await Promise.all([h.start(), h.start()]);
  gate.resolve();
  await old;
  assert.equal(h.commands.length, 1);
});

test('reactivating the same host invalidates old commands and pending fallback reads', async () => {
  const h = host();
  await h.start();
  const selection = Promise.withResolvers<unknown>();
  let reads = 0;
  h.api.editor.getSelection = () => selection.promise;
  h.api.focus.getFocusedRem = async () => { reads++; return { _id: 'wrong' }; };
  const old = h.commands[0]();
  await h.stop();
  await h.start();
  selection.resolve(undefined);
  await old;
  h.api.editor.getSelection = async () => ({ type: SelectionType.Text, remId: 'new' });
  await h.commands[0]();
  await h.commands[1]();
  assert.equal(reads, 0);
  assert.deepEqual(h.popups, [{ roots: ['new'], moreRoots: false }]);
});

test('a rejected registration allows retry even when toasts are unavailable', async () => {
  const h = host();
  h.api.app.toast = fail;
  h.api.app.registerWidget = fail;
  await h.start();
  h.api.app.registerWidget = async () => {};
  const register = h.api.app.registerCommand;
  h.api.app.registerCommand = fail;
  await h.start();
  h.api.app.registerCommand = register;
  await h.start();
  assert.equal(h.commands.length, 1);
});

test('validation keeps a bounded snapshot and rejects holes in the selected IDs', async () => {
  const h = host();
  await h.start();
  const remIds = Array.from({ length: 501 }, (_, i) => 'id' + i);
  Object.defineProperty(remIds, 500, { get() { throw new Error('outside scan budget'); } });
  h.api.editor.getSelection = async () => ({ type: SelectionType.Rem, remIds });
  await h.commands[0]();
  delete remIds[10];
  await h.commands[0]();
  assert.equal(h.popups.length, 1);
  assert.equal(h.popups[0].roots.length, 500);
  assert.equal(h.popups[0].roots[10], 'id10');
  assert.equal(h.popups[0].moreRoots, true);
  assert.equal(h.messages.length, 1);
});
