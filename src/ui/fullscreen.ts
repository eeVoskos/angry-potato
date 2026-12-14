import { t } from '../i18n/index.ts';

// Older Safari versions expose the same document-level operation with a prefix.
type WebKitDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element;
  webkitExitFullscreen?(): void;
};
type WebKitElement = HTMLElement & { webkitRequestFullscreen?(): void };

/** Bind just the visible Video row. Native window changes and browser Esc
 * update it in place, without replacing the button under keyboard/gamepad focus. */
export function bindFullscreen(button: HTMLButtonElement, signal: AbortSignal, onSelect: () => void): void {
  const doc = button.ownerDocument as WebKitDocument;
  const root = doc.documentElement as WebKitElement;
  const desktop = window.angryPotatoDesktop;
  const label = button.querySelector('b')!;
  const note = button.querySelector('small')!;
  let active: boolean | undefined;
  let requesting = false;

  function show(enabled: boolean) {
    if (signal.aborted) return;
    active = enabled;
    label.textContent = t(enabled ? 'On' : 'Off');
    button.setAttribute('aria-pressed', String(enabled));
    note.textContent = '';
  }

  const syncDocument = () => show(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
  if (desktop) {
    const unsubscribe = desktop.onFullscreenChange(show);
    signal.addEventListener('abort', unsubscribe, { once: true });
    void desktop.getFullscreen().then(enabled => {
      if (active === undefined) show(enabled); // A newer window event may have arrived first.
    }).catch(() => { if (!signal.aborted) note.textContent = t('Window state unavailable.'); });
  } else {
    syncDocument();
    if (!(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled)) {
      button.disabled = true;
      note.textContent = t('Fullscreen is unavailable in this browser or embedded player.');
      return;
    }
    doc.addEventListener('fullscreenchange', syncDocument, { signal });
    doc.addEventListener('webkitfullscreenchange', syncDocument, { signal });
  }

  button.onclick = async () => {
    if (requesting || active === undefined) return;
    requesting = true;
    onSelect();
    try {
      if (desktop) await desktop.setFullscreen(!active);
      // Call the browser API directly within the activating click/key gesture.
      else if (active) {
        if (doc.exitFullscreen) await doc.exitFullscreen(); else doc.webkitExitFullscreen?.();
      } else {
        if (root.requestFullscreen) await root.requestFullscreen(); else root.webkitRequestFullscreen?.();
      }
    } catch {
      if (!signal.aborted) note.textContent = t(desktop ? 'Could not change the window mode.' :
        'Fullscreen was blocked. Click Fullscreen or press Enter to try again.');
    } finally {
      requesting = false;
    }
  };
}
