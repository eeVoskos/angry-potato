import * as THREE from 'three';
import { PaperPuppet } from '../art/paperPuppet';
import { createShadowTexture, createSlashArcTexture } from '../art/spriteFactory';
import type { AudioManager } from '../audio/audioManager';
import { BOSS_KO, bossKnockoutPose, fallingMobPose } from '../game/koTiming';
import { MobHealthBar } from '../game/mobHealthBar';
import { mobInk } from '../game/mobShots';
import type { VfxSystem } from '../game/vfxSystem';
import { disposeMeshes, HEIGHT_PIXELS, LANE_PIXELS, paperParts, PIXELS, plane, texture, worldZ } from './chapterScene';
import { impactBeat, MOVES, PARADE_PICKUPS, SPLIT_EXPOSURE, SPOON_SWEEP, type MarkedAttack } from './kitchenMoves';
import { paintKitchenMark, kitchenProjectile } from './kitchenTells';
import { BARON_DOCK_INSET, CHICKEN_KICK, COLONEL_SLAM, isMeatBoss, VIEW_WIDTH, type MeatKind, type MeatView } from './contracts';
import { BossTells } from './bossTells';
import { canvasArt, oval } from './ink';
import { ladyLadleArt } from './rescueCast';
import { COMIC_CELL_SIZE, COMIC_FOOT_ROW, comicEnemyScale, comicMeat, comicTexture, type MeatCel } from '../art/comicArt';
import { EnemyWeapon } from '../art/enemyWeapon';
import { meatWeapon } from '../data/enemyEquipment';

const CUTOUT = {
  rasher: { width:95, height:99, feet:95, length:115, lane:29, ink:'#cd6b55' },
  meatball: { width:92, height:88, feet:83, length:82, lane:26, ink:'#ae6749' },
  chop: { width:76, height:76, feet:71, length:258, lane:23, ink:'#c1796e' },
  stacker: { width:168, height:131, feet:124, length:139, lane:49, ink:'#d8945d' },
  shortorder: { width:150, height:156, feet:150, length:180, lane:41, ink:'#e3936d' },
  doubledeck: { width:165, height:172, feet:167, length:340, lane:32, ink:'#d49d4f' },
  ladle: { width:153, height:159, feet:153, length:152, lane:40, ink:'#a46c56' },
  conductor: { width:157, height:164, feet:158, length:375, lane:27, ink:'#b57150' },
  hock: { width:159, height:166, feet:159, length:290, lane:25, ink:'#cc817e' },
  steak: { width:194, height:194, feet:184, length:194, lane:52, ink:'#c56751' },
  sausage: { width: 72, height: 96, feet: 90, length: 270, lane: 25, ink: '#da6349' },
  burger: { width: 97, height: 83, feet: 77, length: 95, lane: 30, ink: '#e6a35b' },
  baron: { width: 142, height: 151, feet: 144, length: 550, lane: 34, ink: '#c24f4c' },
  chicken: { width: 90, height: 97, feet: 93, length: CHICKEN_KICK.reach, lane: CHICKEN_KICK.lane, ink: '#e79c40' },
  colonel: { width: 155, height: 161, feet: 153, length: 2 * COLONEL_SLAM.radiusX, lane: COLONEL_SLAM.radiusZ, ink: '#bf7a44' },
};
const ACCENT = '#ffc755';
const FRIENDLY = '#79e4dc';

interface PoultryPoses {
  marker: THREE.Texture;
  airborne: THREE.Texture;
  cocked?: THREE.Texture;
}

export class MeatActor {
  readonly root = new THREE.Group();
  readonly parts: THREE.Mesh[];
  readonly id: number;
  readonly kind: MeatKind;
  z = 0;
  frame = 0;
  private readonly performer = new THREE.Group();
  private readonly body: THREE.Mesh<PaperPuppet, THREE.MeshBasicMaterial>;
  private readonly standing: THREE.Texture;
  private readonly artworkScale: number;
  private readonly weapon?: EnemyWeapon;
  private readonly poses?: PoultryPoses;
  private readonly shadow = plane(1, 1, { map: createShadowTexture(), opacity: .46 });
  private readonly tell: ReturnType<typeof plane>;
  private readonly trail = plane(1, 1);
  private readonly health: MobHealthBar | null;
  private previous?: MeatView['action'];
  private progress = 0;
  private hp: number;
  private flash = 0;
  private burst = false;
  private fallHeight = 0;
  private airborne = false;
  private marked?: MarkedAttack;
  private footprint?: ReturnType<typeof paintKitchenMark>;
  private markTexture?: THREE.CanvasTexture;
  private sauce?: ReturnType<typeof plane>;
  private projectileMove?: MarkedAttack['move'];
  private splashShown = false;
  private plannedTells?: BossTells;
  private split?: { top: ReturnType<typeof plane>; bottom: THREE.Texture };
  private spoonless?: THREE.Texture;

  constructor(m: MeatView, standing: THREE.Texture, scene: THREE.Scene, poses?: PoultryPoses,
    private readonly alley?: { guard: THREE.Texture; open: THREE.Texture; barrel: THREE.Texture; shove: THREE.Texture },
    private readonly crew?: { ready: THREE.Texture; release: THREE.Texture },
    private readonly comic = false) {
    this.kind = m.kind;
    if (isMeatBoss(m.kind)) this.plannedTells = new BossTells(this.root);
    this.id = m.id;
    this.hp = m.maxHp;
    this.standing = standing;
    this.poses = poses;
    const spec = CUTOUT[m.kind];
    this.artworkScale = comic ? comicEnemyScale(standing, spec.height / HEIGHT_PIXELS,
      isMeatBoss(m.kind) ? 'boss' : m.kind === 'stacker' ? 'bruiser' : 'regular') : 1;
    this.body = new THREE.Mesh(new PaperPuppet(1), new THREE.MeshBasicMaterial({
      map: standing, transparent: true, alphaTest: .05, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
    }));
    this.body.scale.set((comic ? spec.height : spec.width) * this.artworkScale / PIXELS,
      spec.height * this.artworkScale / HEIGHT_PIXELS, 1);
    this.performer.add(this.body);
    const equipment = meatWeapon(m.kind, m.stage);
    if (comic && equipment) {
      this.weapon = new EnemyWeapon(equipment, this.body, 1);
    }
    this.tell = plane(1, 1, { map: poses?.marker ?? mobInk('lane') });
    this.shadow.rotation.x = this.tell.rotation.x = -Math.PI / 2;
    this.shadow.position.y = .035;
    this.shadow.renderOrder = -2001;
    this.tell.renderOrder = -2002;
    this.tell.scale.set(spec.length / PIXELS, 2 * spec.lane / LANE_PIXELS, 1);
    this.root.add(this.shadow, this.tell, this.trail, this.performer);
    this.health = isMeatBoss(m.kind) ? null : new MobHealthBar(spec.width / 90);
    this.parts = this.weapon ? [this.trail, this.weapon.mesh, this.body] : [this.trail, this.body];
    if (this.health) {
      this.root.add(this.health);
      this.parts.push(...paperParts(this.health));
    }
    scene.add(this.root);
  }

  private placeTell(m: MeatView, left: number) {
    const spec = CUTOUT[m.kind], p = m.actionProgress;
    if (m.special?.plan) {
      this.tell.visible = false;
      return;
    }
    if (m.special) {
      const mark = m.special;
      if (this.marked !== mark) {
        if (!this.markTexture) {
          const canvas = document.createElement('canvas');
          canvas.width = 320; canvas.height = 128;
          this.markTexture = texture(canvas);
        }
        this.footprint = paintKitchenMark(this.markTexture.image, mark);
        this.markTexture.needsUpdate = true;
        this.tell.material.map = this.markTexture;
        this.tell.material.needsUpdate = true;
        this.marked = mark;
        this.splashShown = false;
      }
      const {x,z,width,depth} = this.footprint!;
      this.tell.scale.set(width/PIXELS, depth/LANE_PIXELS,1);
      this.tell.position.set((x-m.x)/PIXELS,.07,(z-m.z)/LANE_PIXELS);
      const motion = MOVES[mark.move].motion;
      this.tell.visible = m.action === 'windup' || (m.action === 'attack' &&
        (motion === 'dash' || motion === 'skate' || p < impactBeat(mark.move)));
      this.tell.material.opacity = m.action === 'windup' ? .36+.28*p : .42;
      return;
    }
    this.tell.visible = m.action === 'windup' || (m.action === 'leap' && !!this.poses);
    if (!this.tell.visible) return;
    this.tell.material.opacity = m.action === 'windup' ? .55 + .42 * p : .95;
    if (!this.poses || m.landingX === undefined || m.landingZ === undefined) {
      if (m.kind === 'baron') {
        const edge = left + (m.facing < 0 ? BARON_DOCK_INSET : VIEW_WIDTH - BARON_DOCK_INSET);
        const reach = m.alley ? Math.min(604, Math.max(12, (edge - m.x) * m.facing)) : spec.length;
        this.tell.scale.set(reach / PIXELS, 2 * spec.lane / LANE_PIXELS, 1);
        const laneInk = mobInk('lane');
        if (this.tell.material.map !== laneInk) {
          this.tell.material.map = laneInk;
          this.tell.material.needsUpdate = true;
        }
        this.tell.position.set(m.facing * reach / (2 * PIXELS), .07, 0);
        return;
      }
      this.tell.position.set(m.facing * spec.length / (2 * PIXELS), .07, 0);
      return;
    }
    let center = m.landingX;
    if (m.kind === 'chicken') {
      // The kick's swept region starts on descent and ends one boot past
      // the landing point. Both ends stay put as the puppet travels over it.
      const remaining = m.action === 'leap' ? Math.max(.0001, 1 - p) : 1;
      const descentTravel = (1 - CHICKEN_KICK.fromProgress) * Math.abs(m.landingX - m.x) / remaining;
      const length = descentTravel + CHICKEN_KICK.reach;
      center += m.facing * (CHICKEN_KICK.reach - descentTravel) / 2;
      this.tell.scale.x = m.facing * length / PIXELS;
    }
    this.tell.position.set((center - m.x) / PIXELS, .07, (m.landingZ - m.z) / LANE_PIXELS);
  }

  private placePatty(m: MeatView, mark: MarkedAttack, center: number, width: number, height: number) {
    if (!this.split) {
      const image = this.standing.image as HTMLCanvasElement;
      const seam = Math.round(image.height * (this.comic ? .43 : 87 / 150));
      const top = plane(width, height, { map: texture(canvasArt(image.width, image.height, c => {
        c.drawImage(image, 0, 0, image.width, seam, 0, 0, image.width, seam);
      })) });
      const bottom = texture(canvasArt(image.width, image.height, c => {
        c.drawImage(image, 0, seam, image.width, image.height - seam,
          0, seam, image.width, image.height - seam);
        oval(c, image.width * .48, seam + 4, image.width * .345, 12, '#472c2f');
        oval(c, image.width * .48, seam + 1, image.width * .32, 9, '#f3ba5e');
      }));
      this.root.add(top);
      this.parts.push(top);
      this.split = { top, bottom };
    }
    const { top, bottom } = this.split;
    const p = m.actionProgress;
    const outward = p < SPLIT_EXPOSURE.to;
    const progress = outward ? (p - SPLIT_EXPOSURE.from) / (SPLIT_EXPOSURE.to - SPLIT_EXPOSURE.from) :
      1 - (p - SPLIT_EXPOSURE.to) / (1 - SPLIT_EXPOSURE.to);
    const landing = mark.plan!.prop!;
    const arc = Math.sin(progress * Math.PI);
    top.visible = true;
    top.position.set((landing.x - m.x) * progress / PIXELS, center + arc * (outward ? 3.2 : 1.2),
      (landing.z - m.z) * progress / LANE_PIXELS);
    top.scale.x = m.facing;
    top.rotation.z = m.facing * arc * .14;
    this.body.material.map = bottom;
  }

  update(m: MeatView, time: number, dt: number, vfx: VfxSystem, audio: AudioManager, left: number) {
    const spec = CUTOUT[m.kind], p = m.actionProgress;
    const x = m.x / PIXELS, z = worldZ(m.z);
    this.z = m.z;
    // An Explosion can also stun the Colonel mid-flight. Only throw the
    // impact ring when he actually reaches the center of his locked mark.
    const slamLanded = m.kind === 'colonel' && m.action === 'stunned' && this.tell.visible &&
      (this.previous === 'windup' || this.previous === 'leap') &&
      Math.abs(x - this.root.position.x - this.tell.position.x) < .04 &&
      Math.abs(z - this.root.position.z - this.tell.position.z) < .08;
    this.root.position.set(x, 0, z);
    const width = spec.width * this.artworkScale / PIXELS, height = spec.height * this.artworkScale / HEIGHT_PIXELS;
    const support = this.comic ? height * (COMIC_FOOT_ROW / COMIC_CELL_SIZE - .5) :
      (spec.feet - spec.height / 2) / HEIGHT_PIXELS;
    const walking = m.action === 'move' || m.action === 'entry' || m.action === 'retreat';
    const boss = isMeatBoss(m.kind);
    const barrel = m.special?.move === 'barrel' || m.special?.move === 'bank';
    const barrelRolling = barrel && m.action === 'attack';
    const roll = m.action === 'roll' || m.action === 'launched' || barrelRolling;
    const friendly = m.action === 'launched';
    let stride = walking ? Math.sin(time * 11 + m.id * 2) : 0;
    let lean = stride * .045, angle = stride * .06;
    let lift = Math.abs(stride) * .14, squash = 1, scale = 1;
    let center = support;

    this.flash = Math.max(0, this.flash - dt);
    if (m.hp < this.hp) {
      this.flash = .15;
      vfx.spawnHitBurst(x, 0, z, spec.ink, m.hp && !friendly ? 7 : 14);
      if (friendly) vfx.spawnComicPop(x, .25, z, 'BONK!', ACCENT);
    }
    this.hp = m.hp;
    this.placeTell(m, left);
    if (m.special?.plan) this.plannedTells ??= new BossTells(this.root);
    this.plannedTells?.update(m, left, vfx);
    if (this.sauce) this.sauce.visible = false;
    if (this.split) {
      this.split.top.visible = false;
      this.body.material.map = this.standing;
    }
    const spoonApart = m.special?.move === 'spoon' && (m.action === 'stunned' ||
      m.action === 'attack' && p >= SPOON_SWEEP.from);
    if (!this.comic && m.kind === 'ladle') {
      this.body.material.map = spoonApart ? this.spoonless ??= texture(ladyLadleArt(false)) : this.standing;
    }
    this.trail.visible = roll;
    if (this.poses && !this.comic) this.body.material.map = this.standing;
    if (this.crew) {
      this.body.material.map = m.action === 'windup' ? this.crew.ready : m.action === 'attack' ||
        m.kind === 'burger' && m.action !== 'move' && m.action !== 'entry' ? this.crew.release : this.standing;
    }
    if (this.alley && m.kind === 'burger') {
      this.body.material.map = m.action === 'move' || m.action === 'entry' ? this.alley.guard : this.alley.open;
    }
    if (this.alley && m.kind === 'baron') {
      this.body.material.map = roll || (m.action === 'windup' && (barrel || !m.special)) ? this.alley.barrel : this.standing;
    }
    if (this.alley && m.kind === 'stacker') {
      this.body.material.map = m.action === 'attack' ? this.alley.shove : this.standing;
    }
    if (this.comic) {
      const pose: MeatCel = spoonApart ? 'spoonless' : roll || barrel && m.action === 'windup' ? 'roll' :
        m.action === 'windup' ? 'windup' : m.action === 'attack' || m.action === 'leap' ? 'attack' :
          m.action === 'hurt' || m.action === 'stunned' ? 'hurt' : 'standing';
      const drawing = comicMeat(m.kind, m.stage, pose);
      this.body.material.map = drawing ? comicTexture(drawing) : this.standing;
    }
    switch (m.action) {
      case 'entry':
        lift += .23 * Math.sin(Math.PI * p);
        break;
      case 'windup':
        squash = .96 - .22 * p;
        lean = -.18;
        angle = -.10;
        if (m.kind === 'colonel') {
          const tap = PARADE_PICKUPS.find(beat => p >= beat && p <= beat + .13);
          const stroke = tap === undefined ? 0 : Math.sin((p - tap) / .13 * Math.PI);
          squash = 1 - .33 * p + .14 * stroke;
          lift = .30 * stroke;
          lean = .1 * p;
          angle = .22 * stroke;
        } else if (!this.comic && this.poses?.cocked && p >= .5) {
          this.body.material.map = this.poses.cocked;
          lean = -.07;
          angle = .08;
        }
        break;
      case 'leap': {
        const arc = 4 * p * (1 - p);
        if (m.kind === 'colonel') {
          lift = 3.55 * arc;
          squash = 1 + .12 * arc;
          angle = .13 - .26 * p;
          if (this.poses && !this.comic) this.body.material.map = this.poses.airborne;
        } else {
          const extended = p >= CHICKEN_KICK.fromProgress;
          lift = 1.08 * arc;
          squash = 1 + .08 * arc;
          lean = extended ? -.16 : .08;
          angle = extended ? .22 : -.08;
          if (this.poses && !this.comic) this.body.material.map = extended ? this.poses.airborne : this.poses.cocked ?? this.standing;
        }
        break;
      }
      case 'attack':
        lean = .26;
        squash = 1.08;
        if (m.special) {
          const mark = m.special, move = MOVES[mark.move], beat = impactBeat(mark.move);
          const flight = Math.min(1,p/beat), arc = 4*flight*(1-flight);
          if (mark.plan) {
            switch (mark.move) {
              case 'parade':
                lift = arc * 2.25;
                angle = .28 * arc;
                if (p < beat && this.poses && !this.comic) this.body.material.map = this.poses.airborne;
                break;
              case 'plates': lean = -.32 * Math.sin(p * Math.PI); squash = .85 + .12 * p; break;
              case 'split':
                if (p >= SPLIT_EXPOSURE.from) {
                  this.placePatty(m, mark, support, this.comic ? spec.height * this.artworkScale / PIXELS : width, height);
                }
                break;
              case 'spoon': lean = .36; angle = -.58 + .9 * Math.sin(p * Math.PI / 2); break;
              case 'steam': lean = .40 * (1 - p); lift = .25 * Math.sin(p * Math.PI); break;
               case 'cracks': case 'skateTrace': lean = -.32; angle = .18 - .33 * p; break;
               case 'cross': case 'grillCuts': lean = .37; angle = -.49 * Math.sin(p * Math.PI * 4); break;
               case 'fryVolley': case 'pepperGap': lean = -.25 * Math.sin(p * Math.PI * 2); break;
            }
            break;
          }
          if (move.motion === 'jump') { lift = arc*(boss ? 3.35 : 1.65); angle = .38*arc; }
          if (mark.move === 'tumble') angle = -flight * Math.PI * 2;
          if (move.motion === 'sweep') angle = -.35 + .8*Math.sin(p*Math.PI);
          if (move.motion === 'skate') lean = -.35;
          if (move.motion === 'stamp') squash = 1.2 - .46*Math.sin(Math.PI*flight/2);
          if (mark.move === 'spin') angle = -flight * Math.PI * 2;
          if (move.motion === 'lob' && p < beat) {
            if (!this.sauce) {
              this.sauce = plane(.74,.74);
              this.root.add(this.sauce); this.parts.push(this.sauce);
            }
            if (this.projectileMove !== mark.move) {
              this.sauce.material.map?.dispose();
              this.sauce.material.map = texture(kitchenProjectile(mark.move));
              this.sauce.material.needsUpdate = true;
              this.projectileMove = mark.move;
            }
            this.sauce.visible = true;
            this.sauce.position.set((mark.toX-mark.fromX)*flight/PIXELS,(1-flight)*2+arc*2.8,(mark.toZ-mark.fromZ)*flight/LANE_PIXELS);
          }
          if (!this.splashShown && p >= beat && move.motion !== 'dash' && move.motion !== 'skate') {
            this.splashShown = true;
            const radius = move.rx/PIXELS;
            vfx.spawnShockwaveRing(mark.toX/PIXELS,worldZ(mark.toZ),spec.ink,.18,radius,.27,move.rz/LANE_PIXELS/radius);
          }
        }
        break;
      case 'hurt':
        lift = .15 * Math.sin(p * Math.PI);
        lean = -.21 * (1 - p);
        angle = .18 * (1 - p);
        break;
      case 'stunned':
        lean = -.22;
        squash = .84;
        angle = .12 + .025 * Math.sin(time * 13);
        if (this.alley && m.kind === 'baron' && this.previous !== 'stunned' &&
          (this.previous === 'roll' || barrel)) {
          vfx.spawnHitBurst(x, .22, z, '#b87c54', 13);
          vfx.spawnShockwaveRing(x, z, '#e4c090', .35, 1.25, .28);
        }
        if (m.kind === 'colonel') {
          squash = .70 + .12 * p;
          if (m.special?.move === 'parade') {
            const flourish = (1 - p) * Math.sin(p * Math.PI * 3);
            angle = .44 * flourish;
            lift = .30 * Math.max(0, flourish);
          }
          if (slamLanded) {
            const radius = COLONEL_SLAM.radiusX / PIXELS;
            vfx.spawnShockwaveRing(x, z, '#ffb256', .4, radius, .32, COLONEL_SLAM.radiusZ / LANE_PIXELS / radius);
            vfx.spawnHitBurst(x, -.55, z, spec.ink, 7);
          }
        } else if (m.kind === 'chicken') {
          // Its heel catches the deck; hold the stumble long enough to jab.
          squash = .71 + .17 * p;
          lean = -.30 * (1 - p);
          angle = .13 + .065 * Math.sin(p * Math.PI * 3) * (1 - p);
        }
        if (m.special?.move === 'spoon' || m.special?.move === 'cross') {
          lean = .38 + Math.sin(p * 17) * .11;
          angle = -.44 + .56 * p;
        }
        if (boss && this.previous !== 'stunned') vfx.spawnComicPop(x, .8, z, 'DAZED!', ACCENT);
        break;
      case 'launched':
      case 'roll':
        // The sprite spins about its center. A long cool ribbon belongs to a
        // batted ball; the Baron's short amber wheel is still a threat.
        scale = boss ? .79 : .75;
        angle = -Math.PI * 2 * p * (friendly ? 3.7 : 2.25);
        center = height * .46;
        lift = friendly ? .22 * Math.sin(Math.PI * p) : 0;
        if (this.previous !== m.action) this.trail.material.map = createSlashArcTexture(friendly ? FRIENDLY : ACCENT);
        this.trail.position.set(-m.facing * width * (friendly ? .45 : .15), center * scale + lift, -.04);
        this.trail.scale.set(m.facing * width * (friendly ? 1.8 : 1.2), height * scale, 1);
        break;
      case 'dying': {
        const direction = m.fallDirection ?? -m.facing;
        if (this.previous !== 'dying') {
          this.fallHeight = this.airborne ? this.performer.position.y : 0;
          vfx.spawnComicPop(x, this.fallHeight + (boss ? 1.2 : .65), z, 'SPLAT!', spec.ink);
        }
        if (boss) {
          const seconds = p * BOSS_KO.end;
          const pose = bossKnockoutPose(seconds, m.kind === 'baron', this.fallHeight);
          angle = -m.facing * direction * pose.angle;
          center = height * Math.hypot(.48 * Math.cos(angle), .36 * Math.sin(angle));
          ({ height: lift, squash, lean, stride } = pose);
          const previous = this.previous === 'dying' ? this.progress * BOSS_KO.end : 0;
          if (previous < BOSS_KO.land && seconds >= BOSS_KO.land) {
            vfx.spawnShockwaveRing(x, z, '#ffe1a0', .5, height * .85, .38);
            vfx.spawnHitBurst(x, 0, z, ACCENT, 8);
            audio.playSfx('hit_heavy', { gain: 1.05, pitchJitter: .03 });
          }
          if (seconds >= BOSS_KO.burst) this.finishFall(vfx);
        } else {
          const pose = fallingMobPose(p, direction);
          scale = pose.scale;
          angle = m.facing * pose.rotation;
          lift = this.fallHeight * (1 - p) + 2.7 * p * (1 - p);
          if (p >= 1) this.finishFall(vfx);
        }
        break;
      }
    }
    if (barrelRolling) {
      scale = .79;
      angle = -Math.PI * 4 * p;
      center = height * .46;
      if (this.previous !== 'attack') {
        this.trail.material.map?.dispose();
        this.trail.material.map = createSlashArcTexture(ACCENT);
      }
      this.trail.position.set(-m.facing * width * .15, center * scale, -.04);
      this.trail.scale.set(m.facing * width * 1.2, height * scale, 1);
    }
    if (this.comic && m.action !== 'dying' && !roll) {
      stride *= .45;
      lean *= .42;
      angle *= .52;
      squash = 1 + (squash - 1) * .35;
      if (walking) lift *= .30;
    }
    this.body.geometry.pose(stride, lean, lift > .15 && !this.comic ? .08 : 0);
    if (this.weapon && this.body.material.map) {
      // The barrel, ladle and carving fork have their own moving arena art.
      const move = m.special?.move;
      const stagedTool = spoonApart || move === 'cross' && (m.action === 'attack' || m.action === 'stunned');
      const swing = m.action === 'attack' && (!move || MOVES[move].motion === 'sweep' || move === 'parade');
      this.weapon.pose(this.body.material.map.image as HTMLCanvasElement,
        roll || stagedTool || barrel && m.action === 'windup' || this.burst ? 'away' :
          m.action === 'windup' ? 'tell' : swing ? 'swing' : 'held', p);
    }
    this.body.visible = this.shadow.visible = !this.burst;
    // Squash in the vertical stage axis, after the body topples. Squashing
    // the rotated drawing's local Y would push its long edge under the deck.
    this.performer.scale.set(m.facing * scale / Math.sqrt(squash), scale * squash, 1);
    this.performer.position.y = lift;
    this.body.rotation.z = angle;
    this.body.position.y = center;
    this.body.material.color.setHex(this.flash ? 0xffb9a1 : m.action === 'windup' ? 0xffcf9f : 0xffffff);
    const shadowScale = scale * Math.max(.45, 1 - lift * .12);
    this.shadow.scale.set(width * 1.2 * shadowScale, width * .64 * shadowScale, 1);
    if (this.health) {
      if (m.action === 'retreat') this.health.visible = false;
      else this.health.setHealth(m.hp, m.maxHp);
      this.health.position.set(0, lift + (center + height * .52) * scale * squash + .12, .08);
    }
    this.previous = m.action;
    this.progress = p;
    this.airborne = m.action === 'leap' || (m.action === 'attack' && !!m.special && MOVES[m.special.move].motion === 'jump');
  }

  private finishFall(vfx: VfxSystem) {
    if (this.burst) return;
    this.burst = true;
    const { x, z } = this.root.position;
    const boss = isMeatBoss(this.kind);
    vfx.spawnPaperBurst(x, boss ? .65 : .3, z, CUTOUT[this.kind].ink, boss ? ACCENT : undefined);
  }

  dispose(vfx?: VfxSystem) {
    // The simulation retires the view on the terminal tick. Crossing that
    // tick between renders still emits the scraps exactly once.
    if (vfx && this.previous === 'dying') this.finishFall(vfx);
    this.markTexture?.dispose();
    this.sauce?.material.map?.dispose();
    this.split?.top.material.map?.dispose();
    this.split?.bottom.dispose();
    this.spoonless?.dispose();
    this.plannedTells?.dispose();
    disposeMeshes(this.root);
  }
}
