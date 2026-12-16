// Evolutions — pure data. Recipe: weapon `from` at max level + passive `passive`
// (any level >= 1) → open a chest → weapon becomes this evolved weapon.
// `stats` uses the same schema as the base weapon's level table (+ extra flags).

export const evolutions = {
  plasma: {
    id: 'plasma', name: 'Plazma Fırtınası', from: 'bolt', passive: 'cooldown', behavior: 'bolt', maxLevel: 1,
    desc: 'Birden çok hedefe yağan, isabette patlayan plazma okları.',
    icon: { shape: 'bolt', color: '#7df9ff' },
    proj: { shape: 'orb', color: '#7df9ff', r: 9 },
    stats: { dmg: 30, cd: 0.35, count: 3, speed: 520, pierce: 3, r: 9, range: 560, knock: 90, spread: 0.1,
             multiTarget: true, explode: 48, explodeMult: 0.6 },
  },
  galaxy: {
    id: 'galaxy', name: 'Galaksi Çarkı', from: 'orbit', passive: 'area', behavior: 'orbit', maxLevel: 1,
    desc: 'İki ters yönlü halkada dönen dev küreler.',
    icon: { shape: 'orb', color: '#d68bff' },
    proj: { shape: 'orb', color: '#d68bff' },
    stats: { dmg: 28, count: 6, radius: 105, rotSpeed: 3.8, orbR: 15, hitInterval: 0.4, knock: 140, rings: 2 },
  },
  redgiant: {
    id: 'redgiant', name: 'Kızıl Dev', from: 'nova', passive: 'might', behavior: 'nova', maxLevel: 1,
    desc: 'Art arda patlayan, düşmanları yavaşlatan devasa halkalar.',
    icon: { shape: 'ring', color: '#ff4d6d' },
    proj: { shape: 'ring', color: '#ff4d6d' },
    stats: { dmg: 60, cd: 1.4, radius: 200, expand: 0.42, count: 3, gap: 0.2, knock: 240, slow: 1.2 },
  },
  tesla: {
    id: 'tesla', name: 'Tesla Fırtınası', from: 'chain', passive: 'projSpeed', behavior: 'chain', maxLevel: 1,
    desc: 'Kalabalığı baştan sona tarayan, sersemleten yıldırım ağı.',
    icon: { shape: 'star', color: '#ffffff' },
    proj: { kind: 1 },
    stats: { dmg: 34, cd: 0.85, count: 3, jumps: 10, range: 420, jumpRange: 170, falloff: 0.95, slow: 0.8 },
  },
  titan: {
    id: 'titan', name: 'Titan Işını', from: 'laser', passive: 'maxHp', behavior: 'laser', maxLevel: 1,
    desc: 'Etrafında dönerek her şeyi kesen dört kalın ışın.',
    icon: { shape: 'diamond', color: '#ff7aa2' },
    proj: { shape: 'orb', color: '#ff7aa2', r: 9 },
    stats: { dmg: 20, tick: 0.1, cd: 2.0, dur: 2.6, count: 4, length: 460, width: 24, sweep: 1.6 },
  },
  cyclone: {
    id: 'cyclone', name: 'Neon Kasırga', from: 'boomerang', passive: 'moveSpeed', behavior: 'boomerang', maxLevel: 1,
    desc: 'Her yöne savrulup geri dönen disk kasırgası.',
    icon: { shape: 'triangle', color: '#b6ff3d' },
    proj: { shape: 'triangle', color: '#b6ff3d', r: 18 },
    stats: { dmg: 42, cd: 1.2, count: 8, speed: 480, decel: 380, r: 18, knock: 160, spread: 0.4, hitInterval: 0.3, radial: true },
  },
  graviton: {
    id: 'graviton', name: 'Çekim Mayını', from: 'mine', passive: 'magnet', behavior: 'mine', maxLevel: 1,
    desc: 'Patlamadan önce düşmanları kendine çeken mayınlar.',
    icon: { shape: 'hex', color: '#ffc04d' },
    proj: { shape: 'hex', color: '#ffc04d', r: 10 },
    stats: { dmg: 95, cd: 1.6, count: 3, blast: 130, trigger: 36, arm: 0.4, life: 10, scatter: 70, maxMines: 18, knock: 260, pullR: 170, pullSpeed: 150 },
  },
  lifefield: {
    id: 'lifefield', name: 'Yaşam Alanı', from: 'aura', passive: 'regen', behavior: 'aura', maxLevel: 1,
    desc: 'Düşmanları eriten ve seni iyileştiren dev alan.',
    icon: { shape: 'circle', color: '#7dff9a' },
    proj: { shape: 'orb', color: '#7dff9a', r: 48 },
    stats: { dmg: 18, tick: 0.33, radius: 130, slow: 0.5, heal: 0.5 },
  },
};
