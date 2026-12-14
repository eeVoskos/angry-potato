import type { ArenaTheme, VeggieKind } from '../types';
import type { HeroId } from './heroes';
import { BOSS_NAMES, REGULAR_NAMES, type MeatKind, type MeatBossKind } from '../meat/contracts.ts';
import { kitchenCrew } from '../meat/kitchenCrews.ts';
import type { RescueStage } from '../meat/rescueRoute.ts';

type RecordedTrackId =
  | 'menu_theme'
  | 'victory_fanfare'
  | 'game_over'
  | 'poolside-kidnap';

type ScoreName = ArenaTheme | 'sausage-alley' | 'poolside-bbq-ambush' | RescueStage;
export type StageTrackId = `stages/${ScoreName}/${'trail' | 'boss'}`;
export type MusicTrackId = RecordedTrackId | StageTrackId;

export function stageTrack(theme: ScoreName, boss = false): StageTrackId {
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
  'vocals/fries-effort', 'vocals/fries-hurt', 'vocals/fries-ko',
  'vocals/crisp-effort', 'vocals/crisp-hurt', 'vocals/crisp-ko',
  'vocals/sweet-effort', 'vocals/sweet-hurt', 'vocals/sweet-ko',
] as const;

export function heroVoice(hero: HeroId, reaction: 'effort' | 'hurt' | 'ko'): SfxId {
  return `vocals/${hero === 'angry' ? 'potato' : hero}-${reaction}`;
}

export const POOLSIDE_FILM_VOICES = ['vocals/giant-steak-growl', 'vocals/mama-scream'] as const;

// Foley uses Waterpark's fighter gains. The AudioManager applies the crowd
// and boss vocal mixes (and their shared voice limit) to the recordings.
export const BOSS_FOLEY = ['entrance', 'tell', 'impact', 'out'] as const;
type BossFoley = typeof BOSS_FOLEY[number];

export function bossSound(kind: VeggieKind | MeatBossKind, cue: BossFoley): SfxId {
  return `fighters/boss-${kind}-${cue}`;
}

export function bossBeatSound(kind: MeatBossKind): SfxId {
  return `fighters/boss-${kind}-beat`;
}

type CrewRole = 'light' | 'guard' | 'bruiser';
type CrewStage = RescueStage | 'poolside-bbq-ambush' | 'sausage-alley';
const crewRoles: readonly CrewRole[] = ['light', 'guard', 'bruiser'];

function crewSound(stage: CrewStage, role: CrewRole): SfxId {
  return `fighters/crew-${stage}-${role}`;
}

export function crewRecording(stage: string | undefined, cue: MeatCue): SfxId | undefined {
  if (!stage || !cue.endsWith('-strike')) return undefined;
  const crew = kitchenCrew(stage);
  if (!crew) return undefined;
  const kind = cue.slice(0, -'-strike'.length);
  const role = kind === crew.light ? 'light' : kind === 'burger' ? 'guard' : kind === 'stacker' ? 'bruiser' : undefined;
  return role && crewSound(stage as CrewStage, role);
}

export function crewRecordings(stage: string | undefined): readonly SfxId[] {
  return stage && kitchenCrew(stage) ? crewRoles.map(role => crewSound(stage as CrewStage, role)) : [];
}

export type MeatCue = `${MeatKind}-${'strike' | 'hurt' | 'out'}` | `${MeatBossKind}-${'entry' | 'tell' | 'beat'}`;
export const MEAT_CUES = {} as Record<MeatCue, {id: SfxId; gain: number}[]>;
for (const kind of Object.keys(REGULAR_NAMES) as (keyof typeof REGULAR_NAMES)[]) {
  MEAT_CUES[`${kind}-strike`] = [{ id: `fighters/${kind}-strike`, gain: .78 }];
  MEAT_CUES[`${kind}-out`] = [{ id: `fighters/${kind}-out`, gain: .82 }];
  MEAT_CUES[`${kind}-hurt`] = [{ id: `vocals/mob-${kind}-hurt`, gain: 1 }];
}
for (const kind of Object.keys(BOSS_NAMES) as MeatBossKind[]) {
  MEAT_CUES[`${kind}-entry`] = [{ id: bossSound(kind, 'entrance'), gain: 1.1 }];
  MEAT_CUES[`${kind}-tell`] = [{ id: bossSound(kind, 'tell'), gain: .85 }];
  MEAT_CUES[`${kind}-beat`] = [{ id: bossBeatSound(kind), gain: .9 }];
  MEAT_CUES[`${kind}-strike`] = [{ id: bossSound(kind, 'impact'), gain: 1.1 }];
  MEAT_CUES[`${kind}-out`] = [{ id: bossSound(kind, 'out'), gain: 1 }];
  // The weapon impact already marks a landed hit. Leave room for tells.
  MEAT_CUES[`${kind}-hurt`] = [];
}
export function isMeatCue(event: string): event is MeatCue {
  return Object.hasOwn(MEAT_CUES, event);
}

export type FighterCue = 'strike' | 'out' | 'boss';
export const PILOT_FOLEY = [
  'fighters/raid-horn', 'fighters/raid-ready', 'fighters/raid-throw', 'fighters/raid-stick',
  'fighters/raid-clap-tell', 'fighters/raid-clap', 'fighters/chop-ready', 'fighters/stacker-ready',
  'fighters/baron-crash', 'fighters/baron-fork',
  'fighters/raid-block', 'fighters/pickle-block',
] as const;
export const VARIED_REACTIONS = [
  'vocals/potato-hurt', 'vocals/sweet-hurt', 'vocals/mob-carrot-hurt', 'vocals/mob-chop-hurt',
] as const;
type ReactionTake = `${typeof VARIED_REACTIONS[number]}-${2 | 3}`;
export type SfxId = typeof CORE_SFX[number] | typeof POOLSIDE_FILM_VOICES[number] |
  typeof PILOT_FOLEY[number] | ReactionTake |
  `fighters/${MeatKind}-${'strike' | 'out'}` | `vocals/mob-${keyof typeof REGULAR_NAMES}-hurt` |
  `fighters/boss-${VeggieKind | MeatBossKind}-${BossFoley}` |
  `fighters/boss-${MeatBossKind}-beat` | `fighters/crew-${CrewStage}-${CrewRole}` |
  `fighters/${VeggieKind}-${FighterCue}` | `vocals/mob-${VeggieKind}-hurt`;
export function fighterCue(kind: VeggieKind, cue: FighterCue): SfxId {
  return `fighters/${kind}-${cue}`;
}

export function sfxPath(id: SfxId): string {
  return `./audio/sfx/${id}.mp3`;
}

export function musicPath(id: MusicTrackId): string {
  if (id === 'poolside-kidnap') return './audio/music/stages/poolside-bbq-ambush/intro.mp3';
  return `./audio/music/${id}.mp3`;
}
