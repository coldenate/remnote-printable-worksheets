// Browser fixture only. Pause the real widget at its initial read with Cancel available.
import { createElement, type ComponentType } from 'react';
import { render, unmountComponentAtNode } from 'react-dom';
export { BuiltInPowerupCodes, RemType, WidgetLocation } from '@remnote/plugin-sdk/dist/index.js';

let widget: ComponentType;
let restored = false;
const host = { widget: {
  getWidgetContext: () => new Promise(() => {}),
  closePopup: async (restore: boolean) => { restored = restore; },
} };
export function renderWidget(component: ComponentType) { widget = component; }
export function usePlugin() { return host; }

export function checkPopupKeys() {
  const container = document.body.appendChild(document.createElement('div'));
  try {
    render(createElement(widget), container);
    const popup = container.querySelector('main')!;
    const cancel = container.querySelector('button')!;
    for (const key of ['Tab', 'Shift+Tab', 'Escape']) {
      // Static text clicks focus the nearest focusable ancestor, outside the tab order.
      const target = container.querySelector('h1')!.closest<HTMLElement>('[tabindex]');
      if (target !== popup || popup.tabIndex !== -1) throw new Error('Heading loses popup keyboard focus');
      popup.focus();
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', {
        key: key === 'Escape' ? key : 'Tab', shiftKey: key === 'Shift+Tab', bubbles: true, cancelable: true,
      }));
      if (key === 'Escape' ? !restored : document.activeElement !== cancel) {
        throw new Error(key + ' failed from static worksheet text');
      }
    }
  } finally {
    unmountComponentAtNode(container);
    container.remove();
  }
}
