// Passives — pure data. Each level adds `perLevel` to stat bonus `stat`.
// mode 'pct': multiplier bonus (+0.10 = +%10; for cooldown it is a reduction).
// mode 'flat': flat addition (maxHp points, regen hp/s).
// levelDesc[i] = what reaching level i+1 gives.

export const passives = {
  might: {
    id: 'might', name: 'Güç Çekirdeği', maxLevel: 5, stat: 'might', perLevel: 0.1, mode: 'pct',
    desc: 'Tüm hasarı artırır.', icon: { shape: 'star', color: '#ff5577' },
    levelDesc: ['Hasar +%10.', 'Hasar +%10 (toplam %20).', 'Hasar +%10 (toplam %30).', 'Hasar +%10 (toplam %40).', 'Hasar +%10 (toplam %50).'],
  },
  cooldown: {
    id: 'cooldown', name: 'Hız Devresi', maxLevel: 5, stat: 'cooldown', perLevel: 0.08, mode: 'pct',
    desc: 'Silahların bekleme süresini kısaltır.', icon: { shape: 'cross', color: '#00f0ff' },
    levelDesc: ['Bekleme süresi -%8.', 'Bekleme süresi -%8 (toplam %16).', 'Bekleme süresi -%8 (toplam %24).', 'Bekleme süresi -%8 (toplam %32).', 'Bekleme süresi -%8 (toplam %40).'],
  },
  area: {
    id: 'area', name: 'Genişletici', maxLevel: 5, stat: 'area', perLevel: 0.1, mode: 'pct',
    desc: 'Silahların etki alanını büyütür.', icon: { shape: 'ring', color: '#b66bff' },
    levelDesc: ['Alan +%10.', 'Alan +%10 (toplam %20).', 'Alan +%10 (toplam %30).', 'Alan +%10 (toplam %40).', 'Alan +%10 (toplam %50).'],
  },
  projSpeed: {
    id: 'projSpeed', name: 'İtici Motor', maxLevel: 5, stat: 'projSpeed', perLevel: 0.12, mode: 'pct',
    desc: 'Mermi, disk ve şimşek hızını artırır.', icon: { shape: 'triangle', color: '#39ff14' },
    levelDesc: ['Mermi hızı +%12.', 'Mermi hızı +%12 (toplam %24).', 'Mermi hızı +%12 (toplam %36).', 'Mermi hızı +%12 (toplam %48).', 'Mermi hızı +%12 (toplam %60).'],
  },
  moveSpeed: {
    id: 'moveSpeed', name: 'Turbo Modül', maxLevel: 5, stat: 'moveSpeed', perLevel: 0.08, mode: 'pct',
    desc: 'Hareket hızını artırır.', icon: { shape: 'diamond', color: '#ffe600' },
    levelDesc: ['Hareket hızı +%8.', 'Hareket hızı +%8 (toplam %16).', 'Hareket hızı +%8 (toplam %24).', 'Hareket hızı +%8 (toplam %32).', 'Hareket hızı +%8 (toplam %40).'],
  },
  magnet: {
    id: 'magnet', name: 'Mıknatıs', maxLevel: 5, stat: 'magnet', perLevel: 0.25, mode: 'pct',
    desc: 'Toplama menzilini artırır.', icon: { shape: 'gem', color: '#7dfcff' },
    levelDesc: ['Toplama menzili +%25.', 'Toplama menzili +%25 (toplam %50).', 'Toplama menzili +%25 (toplam %75).', 'Toplama menzili +%25 (toplam %100).', 'Toplama menzili +%25 (toplam %125).'],
  },
  maxHp: {
    id: 'maxHp', name: 'Kalkan Hücresi', maxLevel: 5, stat: 'maxHp', perLevel: 20, mode: 'flat',
    desc: 'Azami canı artırır.', icon: { shape: 'heart', color: '#ff3b3b' },
    levelDesc: ['Azami can +20.', 'Azami can +20 (toplam +40).', 'Azami can +20 (toplam +60).', 'Azami can +20 (toplam +80).', 'Azami can +20 (toplam +100).'],
  },
  regen: {
    id: 'regen', name: 'Onarım Nanitleri', maxLevel: 5, stat: 'regen', perLevel: 0.25, mode: 'flat',
    desc: 'Zamanla can yeniler.', icon: { shape: 'cross', color: '#7dff5c' },
    levelDesc: ['Saniyede +0.25 can.', 'Saniyede +0.25 can (toplam 0.5).', 'Saniyede +0.25 can (toplam 0.75).', 'Saniyede +0.25 can (toplam 1).', 'Saniyede +0.25 can (toplam 1.25).'],
  },
};
