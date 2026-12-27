import { declareIndexPlugin, SelectionType, WidgetLocation, type RNPlugin } from '@remnote/plugin-sdk';
import { REM_LIMIT } from './deck';

function validId(id: unknown): id is string {
  return typeof id === 'string' && id.trim().length > 0;
}

async function roots(plugin: RNPlugin, current: () => boolean) {
  const selection = await plugin.editor.getSelection();
  if (!current()) return [];
  if (selection?.type === SelectionType.Rem) return Array.isArray(selection.remIds) ? selection.remIds : [];
  if (selection?.type === SelectionType.Text) return [selection.remId];
  if (selection != null) return [];
  const rem = await plugin.focus.getFocusedRem();
  if (!current()) return [];
  if (rem != null) return [rem._id];
  const pane = await plugin.window.getFocusedPaneId();
  if (!current() || !validId(pane)) return [];
  const documentId = await plugin.window.getOpenPaneRemId(pane);
  return documentId ? [documentId] : [];
}

async function notify(plugin: RNPlugin, message: string) {
  try { await plugin.app.toast(message); } catch { /* The host may have disconnected. */ }
}

let active: { plugin: RNPlugin } | undefined;
// An open already sent to the host cannot be recalled, even across reactivation.
const opening = new WeakMap<RNPlugin, Promise<void>>();
declareIndexPlugin(async plugin => {
  if (active?.plugin === plugin) return;
  const session = { plugin };
  active = session;
  let request = 0;
  try {
    await plugin.app.registerWidget('worksheet', WidgetLocation.Popup, {
      dimensions: { width: 'min(640px, 92vw)', height: 'auto' },
    });
    if (active !== session) return;
    await plugin.app.registerCommand({
      id: 'printable-worksheets', name: 'Printable Flashcard Worksheets',
      description: 'Make a study sheet or paper practice test from this outline.',
      action: async () => {
        if (active !== session) return;
        const token = ++request;
        const current = () => active === session && token === request;
        try {
          const ids = await roots(plugin, current);
          if (!current()) return;
          const selected = Array.from(ids.slice(0, REM_LIMIT));
          if (!selected.length || !selected.every(validId)) {
            return notify(plugin, 'Select an outline or focus a Rem first.');
          }
          const previous = opening.get(plugin);
          if (previous) await previous.catch(() => {});
          if (!current()) return;
          const popup = plugin.widget.openPopup('worksheet', {
            roots: selected, moreRoots: ids.length > REM_LIMIT,
          });
          opening.set(plugin, popup);
          try { await popup; } finally { opening.delete(plugin); }
        } catch {
          if (current()) await notify(plugin, 'Could not open worksheets. Reselect your outline and try again.');
        }
      },
    });
  } catch {
    if (active !== session) return;
    active = undefined;
    await notify(plugin, 'Could not start worksheets. Try re-enabling the plugin.');
  }
}, async plugin => {
  if (active?.plugin === plugin) active = undefined;
});
