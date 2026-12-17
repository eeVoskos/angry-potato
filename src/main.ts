import './styles.css';
import './ui/arcade.css';
import { AudioManager } from './audio/audioManager';
import { CAMPAIGN_LEVELS } from './data/levels';
import { GameEngine } from './game/gameEngine';
import { InputManager } from './input/inputManager';
import { SaveManager } from './storage/saveManager';
import { HudView } from './ui/hud';
import { MenuSystem } from './ui/menuSystem';
import { TouchControls } from './ui/touchControls';
import { HEAVY_COST } from './game/combatBalance';
import { AlleySession } from './meat/alleySession';
import { getLanguage, setLanguage, t } from './i18n/index';
import { loadComicArt } from './art/comicArt';
import { loadEquipmentArt } from './art/equipmentArt';

function bootstrap(): void {
  const canvasContainer = document.getElementById('canvas-container') as HTMLElement;
  const hudLayer = document.getElementById('hud-layer') as HTMLElement;
  const touchLayer = document.getElementById('touch-layer') as HTMLElement;
  const menuLayer = document.getElementById('menu-layer') as HTMLElement;
  const rotateOverlay = document.getElementById('rotate-overlay') as HTMLElement;
  const dismissRotateBtn = document.getElementById('dismiss-rotate-btn') as HTMLButtonElement;

  const save = new SaveManager();
  setLanguage(save.getData().language);
  const audio = new AudioManager();
  audio.setVolumes(save.getData().volumes);

  const input = new InputManager(
    save.getData().selectedControl,
    save.getData().gamepadPreset,
    save.getData().gamepadOverrides,
    save.getData().gamepadMenuSwaps
  );
  const touchControls = new TouchControls(touchLayer, input);

  let engine: GameEngine;
  let menu: MenuSystem;

  const syncTouchVisibility = () => {
    const playing = menu?.getScreen() === 'playing';
    const isTouch = input.getEffectiveScheme() === 'touch';
    const inKnockout = canvasContainer.parentElement?.classList.contains('showing-ko');
    touchControls.setVisible(Boolean(playing && isTouch && !inKnockout && (!engine?.hasParty || engine.localSlot)));
  };

  const hud = new HudView(hudLayer, () => {
    if (menu.getScreen() === 'playing') {
      engine.setPaused(true);
      hud.setVisible(false);
      touchControls.setVisible(false);
      menu.showScreen('paused');
    }
  });
  function refreshLanguage() {
    document.documentElement.lang = getLanguage();
    document.title = t('ANGRY POTATO — Veggie Arena Smash!');
    rotateOverlay.querySelector('h2')!.textContent = t('Rotate to Landscape!');
    rotateOverlay.querySelector('p')!.textContent = t('Angry Potato plays best sideways on phones & tablets.');
    dismissRotateBtn.textContent = `▶ ${t('Play Anyway')}`;
    touchControls.refreshLanguage();
    hud.refreshLanguage();
  }
  refreshLanguage();

  engine = new GameEngine(canvasContainer, audio, input, save, {
    getScreen: () => menu.getScreen(),
    onHudUpdate: (snap) => {
      hud.update(snap);
      const local = snap.party.find(p => p.slot === engine?.localSlot);
      touchControls.setExplosionReady(local ? local.anger >= 100 : snap.angerReady);
      touchControls.setHeavyReady((local?.stamina ?? snap.stamina) >= HEAVY_COST);
      touchControls.setCoop(snap.party.length > 1);
      syncTouchVisibility();
    },
    onRunComplete: (summary) => {
      hud.setVisible(false);
      touchControls.setVisible(false);
      if (summary.isFinalWaterslideVictory) menu.showScreen('credits', summary);
      else menu.showScreen(summary.won ? 'victory' : 'defeat', summary);
    },
    onPauseRequested: () => {
      hud.setVisible(false);
      touchControls.setVisible(false);
      menu.showScreen('paused');
    },
    onSeatsChanged: () => { if (menu.getScreen() === 'paused') menu.showScreen('paused'); },
  });

  menu = new MenuSystem(menuLayer, save, audio, input, {
    exitToDesktop: window.angryPotatoDesktop?.quit,
    onLanguageChange: refreshLanguage,
    missingPlayers: () => engine.missingPlayers,
    onOpenStoryStage: (area, level, party) => {
      input.setGameplayInputEnabled(false);
      hud.setVisible(false);
      touchControls.setVisible(false);
      new AlleySession(menuLayer, audio, area, level, save, engine.renderer, (to, selectedLevel, draft) => {
        input.setGameplayInputEnabled(true);
        menu.returnFromStory(to, selectedLevel, draft);
      }, party);
    },
    onStartGame: (mode, levelId, weaponId, party) => {
      audio.unlock();
      hud.setVisible(true);
      engine.startRun(mode, levelId, weaponId, party);
      syncTouchVisibility();
    },
    onResumeGame: () => {
      hud.setVisible(true);
      engine.setPaused(false);
      syncTouchVisibility();
    },
    onShowcaseLevel: (levelId, weaponId) => {
      const lv = CAMPAIGN_LEVELS.find((l) => l.id === levelId) ?? CAMPAIGN_LEVELS[0];
      engine.showMenuShowcase(lv, weaponId);
    },
  });

  input.onSchemeChange(syncTouchVisibility);

  // Unlock/resume WebAudio on every user gesture so reloads or gamepad-first sessions never stay muted
  const ensureAudioUnlocked = () => {
    audio.unlock();
    if (menu.getScreen() === 'title') {
      audio.playMusic('menu_theme', true);
    }
  };
  window.addEventListener('pointerdown', ensureAudioUnlocked);
  window.addEventListener('keydown', ensureAudioUnlocked);

  // Friendly landscape prompt on mobile/tablet portrait
  let rotateDismissed = false;
  dismissRotateBtn.addEventListener('click', () => {
    rotateDismissed = true;
    rotateOverlay.classList.add('hidden');
  });

  const checkOrientation = () => {
    if (rotateDismissed) return;
    const isPortrait = window.innerHeight > window.innerWidth * 1.05;
    const smallTouch = input.isTouchDevice() && Math.min(window.innerWidth, window.innerHeight) < 760;
    rotateOverlay.classList.toggle('hidden', !(isPortrait && smallTouch));
  };
  window.addEventListener('resize', checkOrientation);
  window.addEventListener('orientationchange', checkOrientation);
  checkOrientation();
}

void Promise.all([loadComicArt(), loadEquipmentArt()]).then(bootstrap);
