import type { ArenaTheme, VeggieKind } from '../types';

type RecordedTrackId =
  | 'menu_theme'
  | 'victory_fanfare'
  | 'game_over';

export type StageTrackId = `stages/${ArenaTheme}/${'trail' | 'boss'}`;
export type MusicTrackId = RecordedTrackId | StageTrackId;

export function stageTrack(theme: ArenaTheme, boss = false): StageTrackId {
  return `stages/${theme}/${boss ? 'boss' : 'trail'}`;
}

export function sameScore(previous: MusicTrackId | null, next: MusicTrackId): boolean {
  return previous !== null && previous !== next && next.startsWith('stages/') &&
    previous.slice(0, previous.lastIndexOf('/')) === next.slice(0, next.lastIndexOf('/'));
}

export const CORE_SFX = [
  'swing_light', 'swing_heavy', 'hit_slice', 'hit_heavy', 'hit_bat',
  'player_hurt', 'player_ko', 'shield_block', 'jump', 'dodge',
  'anger_full', 'potato_explosion', 'pickup_heal',
  'ui_move', 'ui_select', 'ui_back', 'weapon_unlock',
  'vocals/potato-effort', 'vocals/potato-hurt', 'vocals/potato-ko',
] as const;

export type FighterCue = 'strike' | 'out' | 'boss';
export type SfxId = typeof CORE_SFX[number] | `fighters/${VeggieKind}-${FighterCue}` |
  `vocals/boss-${VeggieKind}-${'call' | 'effort'}` | `vocals/mob-${VeggieKind}-hurt`;
export function fighterCue(kind: VeggieKind, cue: FighterCue): SfxId {
  return `fighters/${kind}-${cue}`;
}

export function sfxPath(id: SfxId): string {
  return `./audio/sfx/${id}.mp3`;
}

export function musicPath(id: MusicTrackId): string {
  return `./audio/music/${id}.mp3`;
}

// The recordings have the same bar clock for seeking; only the boss
// performance pushes the tempo once the new arrangement takes over.
export function musicPlaybackRate(id: MusicTrackId): number {
  return id.endsWith('/boss') ? 1.14 : 1;
}
