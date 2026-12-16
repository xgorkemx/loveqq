// Weapons — pure data. Per-level stat tables; levels[i] = stats at level i+1,
// levels[i].desc = what reaching level i+1 adds (level 1: base description).
// Units: world units, seconds, radians. `pierce` = EXTRA enemies a projectile
// passes through (0 = dies on first hit). `slow` = slow duration (s) applied on hit.

export const combat = {
  critChance: 0.08,       // × stats.luck
  critMult: 1.8,
  fireEmitInterval: 0.1,  // min seconds between 'weapon:fire' events per weapon
  maxCount: 16,           // hard cap on count + amount for any weapon
};

export const weapons = {
  bolt: {
    id: 'bolt', name: 'Şimşek Oku', behavior: 'bolt', maxLevel: 5,
    desc: 'En yakın düşmana enerji oku fırlatır.',
    icon: { shape: 'bolt', color: '#00f0ff' },
    proj: { shape: 'orb', color: '#00f0ff', r: 6 },
    evolvesWith: 'cooldown', evolution: 'plasma',
    levels: [
      { dmg: 12, cd: 0.9, count: 1, speed: 400, pierce: 0, r: 6, range: 480, knock: 70, spread: 0.14, desc: 'En yakın düşmana enerji oku fırlatır.' },
      { dmg: 12, cd: 0.9, count: 2, speed: 400, pierce: 0, r: 6, range: 480, knock: 70, spread: 0.14, desc: '+1 ok.' },
      { dmg: 16, cd: 0.8, count: 2, speed: 420, pierce: 1, r: 6, range: 500, knock: 75, spread: 0.14, desc: '+%33 hasar, oklar 1 düşmanı deler, daha hızlı atış.' },
      { dmg: 16, cd: 0.75, count: 3, speed: 420, pierce: 1, r: 7, range: 500, knock: 75, spread: 0.14, desc: '+1 ok, daha hızlı atış.' },
      { dmg: 22, cd: 0.65, count: 4, speed: 460, pierce: 2, r: 7, range: 520, knock: 80, spread: 0.13, desc: '+1 ok, +%35 hasar, +1 delme.' },
    ],
  },

  orbit: {
    id: 'orbit', name: 'Yörünge Küresi', behavior: 'orbit', maxLevel: 5,
    desc: 'Etrafında dönen küreler değdiği düşmanı yakar.',
    icon: { shape: 'orb', color: '#b66bff' },
    proj: { shape: 'orb', color: '#b66bff' },
    evolvesWith: 'area', evolution: 'galaxy',
    levels: [
      { dmg: 9, count: 2, radius: 70, rotSpeed: 3.0, orbR: 9, hitInterval: 0.55, knock: 90, desc: 'Etrafında dönen 2 küre değdiği düşmanı yakar.' },
      { dmg: 9, count: 3, radius: 70, rotSpeed: 3.0, orbR: 9, hitInterval: 0.55, knock: 90, desc: '+1 küre.' },
      { dmg: 13, count: 3, radius: 78, rotSpeed: 3.2, orbR: 10, hitInterval: 0.5, knock: 100, desc: '+%45 hasar, daha geniş yörünge.' },
      { dmg: 13, count: 4, radius: 80, rotSpeed: 3.6, orbR: 10, hitInterval: 0.5, knock: 100, desc: '+1 küre, daha hızlı dönüş.' },
      { dmg: 17, count: 5, radius: 84, rotSpeed: 3.8, orbR: 11, hitInterval: 0.45, knock: 110, desc: '+1 küre, +%30 hasar.' },
    ],
  },

  nova: {
    id: 'nova', name: 'Nova Darbesi', behavior: 'nova', maxLevel: 5,
    desc: 'Etrafına genişleyen bir enerji halkası yayar.',
    icon: { shape: 'ring', color: '#ff3df0' },
    proj: { shape: 'ring', color: '#ff3df0' },
    evolvesWith: 'might', evolution: 'redgiant',
    levels: [
      { dmg: 16, cd: 2.4, radius: 110, expand: 0.38, count: 1, gap: 0.22, knock: 160, slow: 0, desc: 'Etrafına genişleyen, düşmanları iten bir halka yayar.' },
      { dmg: 20, cd: 2.4, radius: 125, expand: 0.38, count: 1, gap: 0.22, knock: 170, slow: 0, desc: '+%25 hasar, daha geniş dalga.' },
      { dmg: 20, cd: 2.2, radius: 125, expand: 0.38, count: 2, gap: 0.22, knock: 170, slow: 0, desc: '+1 dalga, daha sık yayılım.' },
      { dmg: 26, cd: 2.0, radius: 140, expand: 0.4, count: 2, gap: 0.22, knock: 180, slow: 0, desc: '+%30 hasar, daha geniş dalga.' },
      { dmg: 32, cd: 1.8, radius: 150, expand: 0.4, count: 3, gap: 0.2, knock: 190, slow: 0, desc: '+1 dalga, +%25 hasar.' },
    ],
  },

  chain: {
    id: 'chain', name: 'Zincir Şimşek', behavior: 'chain', maxLevel: 5,
    desc: 'Düşmandan düşmana sıçrayan bir yıldırım çakar.',
    icon: { shape: 'star', color: '#fff35c' },
    proj: { kind: 0 },
    evolvesWith: 'projSpeed', evolution: 'tesla',
    levels: [
      { dmg: 13, cd: 1.7, count: 1, jumps: 3, range: 340, jumpRange: 120, falloff: 0.88, slow: 0, desc: 'Düşmandan düşmana 3 kez sıçrayan yıldırım çakar.' },
      { dmg: 13, cd: 1.6, count: 1, jumps: 4, range: 340, jumpRange: 125, falloff: 0.88, slow: 0, desc: '+1 sıçrama.' },
      { dmg: 18, cd: 1.5, count: 1, jumps: 4, range: 360, jumpRange: 130, falloff: 0.9, slow: 0, desc: '+%40 hasar, daha sık çakma.' },
      { dmg: 18, cd: 1.4, count: 2, jumps: 5, range: 360, jumpRange: 135, falloff: 0.9, slow: 0, desc: '+1 yıldırım, +1 sıçrama.' },
      { dmg: 23, cd: 1.3, count: 2, jumps: 6, range: 380, jumpRange: 140, falloff: 0.92, slow: 0, desc: '+%25 hasar, +1 sıçrama.' },
    ],
  },

  laser: {
    id: 'laser', name: 'Neon Lazer', behavior: 'laser', maxLevel: 5,
    desc: 'Düşmana kilitlenip süpürülen, delici bir ışın yakar.',
    icon: { shape: 'diamond', color: '#ff2a6d' },
    proj: { shape: 'orb', color: '#ff2a6d', r: 7 },
    evolvesWith: 'maxHp', evolution: 'titan',
    levels: [
      { dmg: 7, tick: 0.12, cd: 3.2, dur: 1.1, count: 1, length: 300, width: 10, sweep: 0.7, desc: 'Hattaki her düşmana sürekli hasar veren bir ışın yakar.' },
      { dmg: 9, tick: 0.12, cd: 3.0, dur: 1.3, count: 1, length: 310, width: 11, sweep: 0.7, desc: '+%30 hasar, ışın daha uzun sürer.' },
      { dmg: 9, tick: 0.12, cd: 3.0, dur: 1.3, count: 2, length: 320, width: 11, sweep: 0.8, desc: '+1 ışın.' },
      { dmg: 11, tick: 0.11, cd: 2.7, dur: 1.4, count: 2, length: 350, width: 13, sweep: 0.8, desc: '+%20 hasar, daha uzun ve kalın ışın.' },
      { dmg: 13, tick: 0.11, cd: 2.5, dur: 1.6, count: 3, length: 370, width: 14, sweep: 0.9, desc: '+1 ışın, +%20 hasar.' },
    ],
  },

  boomerang: {
    id: 'boomerang', name: 'Bumerang Disk', behavior: 'boomerang', maxLevel: 5,
    desc: 'Fırlatılıp geri dönen, her şeyi delen bir disk.',
    icon: { shape: 'triangle', color: '#39ff14' },
    proj: { shape: 'triangle', color: '#39ff14', r: 12 },
    evolvesWith: 'moveSpeed', evolution: 'cyclone',
    levels: [
      { dmg: 15, cd: 1.8, count: 1, speed: 420, decel: 400, r: 12, knock: 110, spread: 0.4, hitInterval: 0.35, radial: false, desc: 'Geri dönen, delici bir disk fırlatır.' },
      { dmg: 19, cd: 1.7, count: 1, speed: 430, decel: 400, r: 12, knock: 110, spread: 0.4, hitInterval: 0.35, radial: false, desc: '+%25 hasar.' },
      { dmg: 19, cd: 1.6, count: 2, speed: 430, decel: 400, r: 12, knock: 110, spread: 0.4, hitInterval: 0.35, radial: false, desc: '+1 disk.' },
      { dmg: 24, cd: 1.5, count: 2, speed: 460, decel: 400, r: 14, knock: 120, spread: 0.4, hitInterval: 0.33, radial: false, desc: '+%25 hasar, daha büyük ve hızlı disk.' },
      { dmg: 28, cd: 1.4, count: 3, speed: 470, decel: 400, r: 14, knock: 130, spread: 0.4, hitInterval: 0.33, radial: false, desc: '+1 disk, +%15 hasar.' },
    ],
  },

  mine: {
    id: 'mine', name: 'Plazma Mayını', behavior: 'mine', maxLevel: 5,
    desc: 'Yere kurulup yaklaşan düşmanda patlayan mayın bırakır.',
    icon: { shape: 'hex', color: '#ff9f1c' },
    proj: { shape: 'hex', color: '#ff9f1c', r: 8 },
    evolvesWith: 'magnet', evolution: 'graviton',
    levels: [
      { dmg: 32, cd: 2.6, count: 1, blast: 68, trigger: 30, arm: 0.45, life: 9, scatter: 40, maxMines: 12, knock: 200, pullR: 0, pullSpeed: 0, desc: 'Yaklaşan düşmanda patlayan bir mayın bırakır.' },
      { dmg: 38, cd: 2.5, count: 1, blast: 78, trigger: 30, arm: 0.45, life: 9, scatter: 40, maxMines: 12, knock: 210, pullR: 0, pullSpeed: 0, desc: '+%20 hasar, daha geniş patlama.' },
      { dmg: 38, cd: 2.4, count: 2, blast: 78, trigger: 32, arm: 0.45, life: 9, scatter: 55, maxMines: 14, knock: 210, pullR: 0, pullSpeed: 0, desc: '+1 mayın.' },
      { dmg: 48, cd: 2.2, count: 2, blast: 88, trigger: 32, arm: 0.4, life: 9, scatter: 55, maxMines: 14, knock: 220, pullR: 0, pullSpeed: 0, desc: '+%25 hasar, daha geniş patlama.' },
      { dmg: 56, cd: 2.0, count: 3, blast: 92, trigger: 34, arm: 0.4, life: 9, scatter: 65, maxMines: 16, knock: 230, pullR: 0, pullSpeed: 0, desc: '+1 mayın, +%15 hasar.' },
    ],
  },

  aura: {
    id: 'aura', name: 'Statik Alan', behavior: 'aura', maxLevel: 5,
    desc: 'Etrafındaki düşmanlara sürekli hasar verip yavaşlatır.',
    icon: { shape: 'circle', color: '#2de2e6' },
    proj: { shape: 'orb', color: '#2de2e6', r: 48 },
    evolvesWith: 'regen', evolution: 'lifefield',
    levels: [
      { dmg: 5, tick: 0.5, radius: 62, slow: 0.3, heal: 0, desc: 'Etrafındaki düşmanlara sürekli hasar verip yavaşlatır.' },
      { dmg: 6, tick: 0.5, radius: 72, slow: 0.3, heal: 0, desc: 'Daha geniş alan.' },
      { dmg: 8, tick: 0.46, radius: 76, slow: 0.35, heal: 0, desc: '+%33 hasar, daha güçlü yavaşlatma.' },
      { dmg: 8, tick: 0.42, radius: 86, slow: 0.35, heal: 0, desc: 'Daha geniş ve sık hasar.' },
      { dmg: 11, tick: 0.4, radius: 96, slow: 0.4, heal: 0, desc: '+%35 hasar, daha geniş alan.' },
    ],
  },
};
