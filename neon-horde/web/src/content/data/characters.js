// Characters + their supers — pure data (PLAN §7).
// base: any key of player.stats (missing keys use defaults in stats.js).

export const characters = {
  volt: {
    id: 'volt', name: 'VOLT', title: 'Şimşek Avcısı',
    desc: 'Dengeli ve hızlı. Süper: Aşırı Yük — ekrandaki her düşmana yıldırım yağdırır.',
    color: '#00f0ff', shape: 'player', startWeapon: 'bolt', unlockCost: 0, super: 'overload',
    superName: 'Aşırı Yük',
    base: { maxHp: 100, moveSpeed: 150, might: 1, armor: 0, regen: 0, magnet: 60 },
  },
  nova: {
    id: 'nova', name: 'NOVA', title: 'Yıldız Kalbi',
    desc: 'Dayanıklı ve güçlü ama yavaş. Süper: Süpernova — dev bir şok dalgası düşman mermilerini de siler.',
    color: '#ff3df0', shape: 'player', startWeapon: 'nova', unlockCost: 500, super: 'supernova',
    superName: 'Süpernova',
    base: { maxHp: 125, moveSpeed: 140, might: 1.1, armor: 1, regen: 0, magnet: 60, area: 1.1 },
  },
  orbita: {
    id: 'orbita', name: 'ORBITA', title: 'Yerçekimi Ustası',
    desc: 'Kırılgan ama çevik, kendini onarır. Süper: Kara Delik — düşmanları 3 saniye içine çekip parçalar.',
    color: '#b66bff', shape: 'player', startWeapon: 'orbit', unlockCost: 1200, super: 'blackhole',
    superName: 'Kara Delik',
    base: { maxHp: 90, moveSpeed: 162, might: 1, armor: 0, regen: 0.2, magnet: 80, cooldown: 0.92 },
  },
};

// Super tunables (content/super.js). dmg scales with might and (1 + levelScale·(level-1)).
export const supers = {
  overload: {
    id: 'overload', name: 'Aşırı Yük', dmg: 45, strikes: 3, interval: 0.35, levelScale: 0.05,
    bossMult: 3, color: 0,   // color = lightning segment kind (see behaviors/common.js)
  },
  supernova: {
    id: 'supernova', name: 'Süpernova', dmg: 140, time: 0.7, radiusMult: 1.25, knock: 420,
    levelScale: 0.05, iframes: 1.0, color: '#ff3df0',
  },
  blackhole: {
    id: 'blackhole', name: 'Kara Delik', dur: 3, pullR: 300, coreR: 120, pullSpeed: 240,
    tick: 0.2, dmg: 16, levelScale: 0.05, color: '#b66bff',
  },
};
