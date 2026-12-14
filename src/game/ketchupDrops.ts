export interface KetchupDrop {
  id: number;
  x: number;
  z: number;
  age: number;
}

interface Hero {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
}

export const KETCHUP = {
  heal: 35,
  lifetime: 14,
  landingGrace: 0.25,
  radius: 1.35,
  color: '#8ac926', // Waterpark's healing popup.
} as const;

export class KetchupDrops {
  private readonly drops: KetchupDrop[] = [];
  private nextId = 1;
  private readonly xUnitsPerWorld: number;
  private readonly zUnitsPerWorld: number;
  private readonly random: () => number;

  constructor(xUnitsPerWorld = 1, zUnitsPerWorld = 1, random = Math.random) {
    this.xUnitsPerWorld = xUnitsPerWorld;
    this.zUnitsPerWorld = zUnitsPerWorld;
    this.random = random;
  }

  get items(): readonly KetchupDrop[] {
    return this.drops;
  }

  spawn(x: number, z: number): void {
    this.drops.push({ id: this.nextId++, x, z, age: 0 });
  }

  roll(x: number, z: number, heroes: readonly Hero[]): void {
    let lowestRatio = Infinity;
    for (const hero of heroes) {
      if (hero.hp > 0) lowestRatio = Math.min(lowestRatio, hero.hp / hero.maxHp);
    }
    if (lowestRatio === Infinity) return;
    const chance = lowestRatio < 0.55 ? 0.25 : lowestRatio < 0.8 ? 0.11 : 0.05;
    if (this.random() < chance) this.spawn(x, z);
  }

  update(dt: number, heroes: readonly Hero[], onCollect: (drop: KetchupDrop, healed: number) => void): void {
    if (dt <= 0) return;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.age += dt;
      if (drop.age >= KETCHUP.lifetime) {
        this.drops.splice(i, 1);
        continue;
      }
      if (drop.age < KETCHUP.landingGrace) continue;

      let nearest: Hero | undefined;
      let nearestDistance = Infinity;
      for (const hero of heroes) {
        if (hero.hp <= 0 || hero.hp >= hero.maxHp) continue;
        const dx = (hero.x - drop.x) / this.xUnitsPerWorld;
        const dz = (hero.z - drop.z) / this.zUnitsPerWorld;
        const distance = Math.hypot(dx, dz);
        if (distance <= KETCHUP.radius && distance < nearestDistance) {
          nearest = hero;
          nearestDistance = distance;
        }
      }
      if (!nearest) continue;
      const healed = Math.min(KETCHUP.heal, nearest.maxHp - nearest.hp);
      nearest.hp += healed;
      this.drops.splice(i, 1);
      onCollect(drop, healed);
    }
  }

  clear(): void {
    this.drops.length = 0;
  }
}
