import { declareIndexPlugin, SelectionType, WidgetLocation, type RNPlugin } from '@remnote/plugin-sdk';
import { REM_LIMIT } from './deck';

async function roots(plugin: RNPlugin) {
  const selection = await plugin.editor.getSelection();
  if (selection?.type === SelectionType.Rem) return selection.remIds;
  if (selection?.type === SelectionType.Text) return [selection.remId];
  if (selection) return [];
  const rem = await plugin.focus.getFocusedRem();
  if (rem) return [rem._id];
  const pane = await plugin.window.getFocusedPaneId();
  const documentId = await plugin.window.getOpenPaneRemId(pane);
  return documentId ? [documentId] : [];
}

let active: RNPlugin | undefined;
declareIndexPlugin(async plugin => {
  active = plugin;
  await plugin.app.registerWidget('worksheet', WidgetLocation.Popup, {
    dimensions: { width: 'min(640px, 92vw)', height: 'auto' },
  });
  if (active !== plugin) return;
  await plugin.app.registerCommand({
    id: 'printable-worksheets', name: 'Printable Flashcard Worksheets',
    description: 'Make a study sheet or paper practice test from this outline.',
    action: async () => {
      if (active !== plugin) return;
      try {
        const ids = await roots(plugin);
        if (active !== plugin) return;
        if (!ids.length) return plugin.app.toast('Select an outline or focus a Rem first.');
        await plugin.widget.openPopup('worksheet', {
          roots: ids.slice(0, REM_LIMIT), moreRoots: ids.length > REM_LIMIT,
        });
      } catch {
        if (active === plugin) await plugin.app.toast('Could not open worksheets. Reselect your outline and try again.');
      }
    },
  });
}, async plugin => {
  if (active === plugin) active = undefined;
});
