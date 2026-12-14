import { t } from '../i18n/index.ts';

function menuText(value: string): string {
  return value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

export function arcadeChoice(id: string, icon: string, label: string, primary = false): string {
  return `<button id="${menuText(id)}" data-choice="${menuText(id)}" data-focusable="true" data-default-focus="${primary}" type="button">
    <b aria-hidden="true">${menuText(icon)}</b> ${menuText(t(label))}</button>`;
}

type Direction = 'up' | 'down' | 'left' | 'right';

// Waterpark's vertical lists stop at their ends; horizontal browsing wraps.
export function stepMenuFocus(current: number, total: number, direction: Direction): number {
  if (!total) return -1;
  if (direction === 'right') return (current + 1) % total;
  if (direction === 'left') return (current - 1 + total) % total;
  return Math.max(0, Math.min(total - 1, current + (direction === 'down' ? 1 : -1)));
}

interface CampOptions {
  headline: string;
  portrait: string;
  portraitAlt: string;
  actions: string;
  badge?: string;
  detail?: string;
  tally?: string;
  prize?: string;
  backdrop?: string;
  sectionX?: number;
  outcome?: 'victory' | 'defeat';
}

/** The same camp, action list and default-focus contract after either kind of fight. */
export function campScreen(camp: CampOptions): string {
  const setting = camp.backdrop
    ? `style="--setting:url('${menuText(camp.backdrop)}');--section-x:${camp.sectionX ?? 50}%"`
    : '';
  return `<section class="arcade-sheet camp-screen ${camp.outcome ? `camp-${camp.outcome}` : ''} ${camp.backdrop ? '' : 'camp-live'}" ${setting}>
    <div class="camp-scene">
      ${camp.badge ? `<span class="camp-badge">${menuText(t(camp.badge))}</span>` : ''}
      <h2>${menuText(t(camp.headline))}</h2>
      <img class="camp-hero" src="${menuText(camp.portrait)}" alt="${menuText(t(camp.portraitAlt))}">
      ${camp.detail ? `<p class="camp-detail">${menuText(t(camp.detail))}</p>` : ''}
      ${camp.tally ?? ''}${camp.prize ?? ''}
    </div>
    <nav class="arcade-choices camp-actions" aria-label="${menuText(t(camp.headline))}">${camp.actions}</nav>
  </section>`;
}

export interface TrailStop {
  id: string;
  label: string;
  portrait: string;
  badge: string;
  x: number;
  y: number;
  open: boolean;
  selected: boolean;
}

export function trailScreen(title: string, stops: readonly TrailStop[], path: string): string {
  const nodes = stops.map(stop => `<button type="button" class="trail-node" style="left:${stop.x}%;top:${stop.y}%"
    data-level-id="${menuText(stop.id)}" data-focusable="${stop.open}" data-default-focus="${stop.selected}"
    aria-label="${menuText(t(stop.label))}" ${stop.open ? '' : 'disabled'}>
    <img src="${menuText(stop.portrait)}" alt=""><b>${menuText(stop.badge)}</b><span>${menuText(t(stop.label))}</span></button>`).join('');
  return `<section class="trail-screen">
    <header class="arcade-header"><h2>${menuText(t(title))}</h2><button type="button" id="btn-back" aria-label="${t('Back')}" data-focusable="true">↩</button></header>
    <div class="map-frame"><div class="trail-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="${path}"/></svg>${nodes}</div></div>
  </section>`;
}
