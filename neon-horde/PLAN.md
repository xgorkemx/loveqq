# NEON HORDE — Uygulama Planı

Pixel Neon Entertainment · paket `com.pixelneon.neonhorde` · yatay survivor-like.

## 0. Varsayımlar (belirsiz noktalar için verilen kararlar)

| Konu | Karar |
|---|---|
| Proje yeri | Repo kökünde `neon-horde/` klasörü (mevcut `README.md`'ye dokunulmaz). |
| Config biçimi | Denge verileri **saf veri dönen JS modülleri** (`web/src/content/data/*.js`). JSON import'u WebView sürümlerinde garanti değil; JS modülleri yorum satırı da taşıyabiliyor. Mantık içermezler. |
| Menü arayüzü | Oyun içi HUD **canvas**'ta; menüler/kartlar **DOM overlay** (neon CSS). İkisi de kodla çizilir, harici görsel yok. |
| Görünen dünya | Dünya birimi sabit yükseklik: ekranda daima ~**460 dünya birimi** yükseklik görünür (`camera.zoom = viewH / 460`). Böylece farklı ekranlarda adil zorluk. |
| Süper yetenek | Öldürmelerle dolar (karakter başına farklı süper efekti, data'da `super` alanı). |
| Zafer | 15:00'te final boss gelir, normal doğumlar azalır; final boss ölünce el kazanılır. |
| Altın | Yerden toplanan altın + öldürme/süre bonusu, `greed` çarpanı. Ölünce de verilir. |
| Geçiş reklamı | Sonuç ekranı kapanırken, son geçiş reklamından beri ≥3 el oynandıysa ve reklam kaldırılmadıysa. |
| targetSdk | **36** (Google Play: 31 Ağustos 2026'dan itibaren yeni uygulama/güncellemeler Android 16 / API 36 hedeflemeli). compileSdk 36, minSdk 24. |
| AGP / Gradle | AGP 8.13.x + Gradle 8.14.3 (wrapper), Kotlin 2.2.x, JDK 21 ile derlenir (jvmTarget 17). |
| Emülatör | Konteynerde `/dev/kvm` yok → emülatör testi yapılamaz; APK `apksigner verify` + `aapt2 dump` ile doğrulanır. |
| Reklam/IAP | AdMob test kimlikleri (Google'ın resmi örnek ID'leri), Play Billing 8.x, ürün `remove_ads`. |

## 1. Klasör yapısı ve dosya sahipliği

Paralel ajanlar **sadece kendi klasörlerine** yazar. Ortak dosyalar (★) entegratöre (ana ajan) aittir; diğer ajanlar onları okur ama değiştirmez. Eksik bir şey gerekiyorsa kendi modülünde geçici çözüm yazıp raporunda belirtir.

```
neon-horde/
  PLAN.md README.md .gitignore            ★ entegratör
  tools/serve.mjs                         ★ statik sunucu (test/masaüstü)
  web/                                    oyunun kaynağı (assets'e kopyalanır)
    index.html                            ★
    styles.css                            C
    src/
      events.js state.js game.js main.js debug.js   ★
      core/      A  loop pool spatialHash input camera world player spawner renderer
      content/   B  data/*.js (denge) + stats upgrades weaponSystem behaviors/* ai super
      ui/        C  ui.js hud.js layout.js save.js screens/*
      fx/        D  sprites.js fx.js particles.js numbers.js audio.js
      platform/  E  native.js (JS köprüsü + mock)
  android/                                E  Gradle projesi (assets'e web/ kopyalanır)
  tests/                                  T  bağımsız test ajanı (Playwright)
```

## 2. Ortak çalışma zamanı (★ dosyalar — imzalar bağlayıcıdır)

### 2.1 `src/events.js` — event bus
```js
export const bus = { on(name, fn), off(name, fn), emit(name, a, b, c, d) }
```
Emit **pozisyonel argüman** alır, nesne üretmez. Dinleyici listeleri dizidir.

### 2.2 `src/state.js` — tek global bağlam `G`
```js
export const G = {
  canvas, ctx, dpr,            // dpr = min(devicePixelRatio, 2)
  viewW, viewH,                // CSS piksel
  scene: 'boot',               // boot|menu|charselect|shop|playing|levelup|chest|paused|gameover|results
  time: 0,                     // el içi simülasyon süresi (s)
  timeScale: 1,                // test hızlandırma (adım/kare çarpanı)
  frame: 0,
  run: null,                   // startRun'da createRun() ile kurulur (aşağıda)
  player: null,                // core/player.js createPlayer
  enemies, projectiles, enemyShots, gems, pickups,   // core/world.js Pool'ları
  hash,                        // core SpatialHash (düşmanlar)
  camera: { x, y, zoom },      // dünya koordinatında ekran merkezi
  shake: { x: 0, y: 0 },       // fx yazar, kamera ekler
  input: { mx, my, dash, superBtn, joy: {active, bx, by, kx, ky} },
  layout: {},                  // ui/layout.js computeLayout yazar
  uiPointer: null,             // ui: (type, x, y, id) => consumed:boolean
  save: null,                  // ui/save.js
  perf: { frameMs: Float32Array(240), idx, updateMs, renderMs, steps },
  debug: { god: false, noSpawn: false },
  content: CONTENT,            // content/index.js
}
export function createRun(charId) { ... } // G.run şekli:
// { charId, level:1, xp:0, xpNext, kills:0, gold:0, weapons:[], passives:[],
//   maxWeapons:6, maxPassives:6, revived:false, superCharge:0,
//   pendingLevelUps:0, bossesSpawned:0, bossesKilled:0, finalBossDead:false,
//   victory:false, evolutions:[], choices:[] (yeniden kullanılan seçim dizisi) }
```

### 2.3 `src/game.js` — sahne akışı ve güncelleme/çizim sırası
Dışa açılan API (UI ve native bunu çağırır):
```js
initGame()                 startRun(charId)        pauseGame()   resumeGame()
chooseUpgrade(index)       closeChest()            revive()      declineRevive()
finishResults(doubled)     quitToMenu()            setScene(name)
```
Sabit adım güncelleme (dt = 1/60, sadece `scene==='playing'`):
1. `updateInput(G)` (A) 2. `updatePlayer(G,dt)` (A) 3. süper basıldıysa ve dolu ise `triggerSuper(G)` (B)
4. `updateSpawner(G,dt)` (A) 5. `updateEnemies(G,dt)` (A — içinde hash yeniden kurulur, her düşman için `updateEnemyAI` (B))
6. `updateWeapons(G,dt)` (B) 7. `updateProjectiles(G,dt)` (A) 8. `updatePickups(G,dt)` (A)
9. `updateFx(G,dt)` (D) 10. `updateCamera(G,dt)` (A) 11. seviye/ölüm/zafer kontrolü (★)

Çizim (her rAF):
```
clear → applyCamera(ctx,G) (A)
 renderWorldUnder(ctx,G)   A  arka plan ızgarası, XP taşları, pickup'lar
 renderWeaponsUnder(ctx,G) B  aura, mayınlar, nova halkası
 renderEnemies(ctx,G)      A
 renderWorldOver(ctx,G)    A  mermiler, düşman mermileri, oyuncu
 renderWeaponsOver(ctx,G)  B  lazer, şimşek, yörünge küreleri, bumerang
 renderFxWorld(ctx,G)      D  partiküller, hasar sayıları
reset transform (dpr)
 renderFxScreen(ctx,G)     D  hasar vinyeti, süper flaşı
 renderHUD(ctx,G)          C  (playing/levelup/chest/paused sahnelerinde)
```

### 2.4 Event listesi (bus)
| Event | Argümanlar | Yayan | Dinleyen |
|---|---|---|---|
| `scene` | (yeni, eski) | ★ | C, D(ses) |
| `run:start` | () | ★ | B, C, D |
| `run:end` | (victory) | ★ | C, D |
| `player:levelup` | (level) | ★ | C, D |
| `player:hurt` | (amount) | A | C, D |
| `player:die` | () | A | ★, D |
| `player:dash` | () | A | D |
| `player:super` | (superId) | B | D |
| `enemy:hit` | (enemy, dmg, crit) | A | D (flaş, sayı, ses) |
| `enemy:die` | (enemy) | A | B(ai onDeath), D |
| `boss:spawn` | (enemy) | A | C (uyarı/boss barı), D |
| `boss:die` | (enemy) | A | ★, D |
| `weapon:fire` | (weaponId) | B | D |
| `gem:pickup` | (value) | A | D |
| `gold:pickup` | (amount) | A | D |
| `heal:pickup` | (amount) | A | D |
| `chest:pickup` | () | A | ★ (openChest→`chest:open`) |
| `chest:open` | (result) | ★ | C, D |
| `evolve` | (evoId) | B | C, D |
| `ui:click` | () | C | D |
| `app:pause` / `app:resume` / `app:back` | () | E | ★, D |
| `ads:changed` | (removed) | E | C |

## 3. Modül sözleşmeleri

### A — Çekirdek (`src/core/`)
- `pool.js`: `class Pool { constructor(factory, capacity); alloc(): obj|null; release(obj); clear(); list; count }` — yoğun dizi + swap-remove (`obj._pi`). İterasyon: `for (let i = pool.count - 1; i >= 0; i--) pool.list[i]` (geri doğru; release güvenli). `alloc()` objeyi `factory.reset(obj)` ile sıfırlar.
- `spatialHash.js`: `class SpatialHash { constructor(cellSize, capacity); clear(); insert(e); query(x,y,r,out): n }` — tipli diziler, sıfır tahsis.
- `loop.js`: `createLoop({ update(dt), render(alpha), G }) → { start(), stop(), step(n) }` — 60 Hz sabit adım, akümülatör, kare başına en çok `5*G.timeScale` adım, `G.perf` doldurur.
- `input.js`: `initInput(G)`, `updateInput(G)`. Pointer: önce `G.uiPointer(type,x,y,id)`; tüketilmediyse sol yarı = beliren joystick, sağ yarı = `G.layout.dashBtn`/`superBtn` (`{x,y,r}`) isabeti. Klavye WASD/oklar, Space=dash, E=süper, Esc/P=duraklat (`bus.emit('app:back')`).
- `camera.js`: `updateCamera(G,dt)`, `applyCamera(ctx,G)`, `isOnScreen(G,x,y,margin)`, `viewHalfW(G)`, `viewHalfH(G)` (dünya biriminde).
- `world.js`: `initWorld(G)`, `resetWorld(G)`,
  `spawnEnemy(G, def, x, y, elite) → e`, `damageEnemy(G, e, amount, kx, ky, weaponId, crit)`, `killEnemy(G,e)`,
  `damagePlayer(G, amount)`, `spawnProjectile(G) → p` (varsayılanlarla, çağıran alanları doldurur),
  `spawnEnemyShot(G, x,y,vx,vy,r,dmg,color)`, `clearEnemyShots(G)`, `spawnGem(G,x,y,value)`,
  `spawnPickup(G, kind, x, y)` (`'chest'|'heal'|'magnet'|'gold'|'bomb'`),
  `queryEnemies(G,x,y,r,out) → n`, `nearestEnemy(G,x,y,maxR) → e|null`, `randomEnemyOnScreen(G) → e|null`,
  `updateEnemies(G,dt)`, `updateProjectiles(G,dt)`, `updatePickups(G,dt)`.
- `player.js`: `createPlayer(G, charDef) → player`, `updatePlayer(G, dt)` (hareket, dash: i-frame + bekleme, regen, can).
- `spawner.js`: `resetSpawner(G)`, `updateSpawner(G,dt)` — `content.waves` tablosunu okur; elips halka (ekranın hemen dışı, yatay yarıçap > dikey, açı dağılımı sol/sağa ağırlıklı); boss zamanları `waves.bosses`.
- `renderer.js`: `initRenderer(G)`, `renderWorldUnder`, `renderEnemies`, `renderWorldOver` — sadece `drawImage` (sprite'lar D'den), kare başına tahsis yok.

**Entity alanları** (factory'de bir kez oluşturulur):
- Enemy: `active,_pi,id,def,x,y,vx,vy,r,hp,maxHp,speed,dmg,xp,elite,boss,flash,kx,ky,t,state,cd,aiA,aiB,sprite,slow,hitCd`
- Projectile (oyuncu): `x,y,vx,vy,r,dmg,pierce,life,weaponId,sprite,knock,hits(Int32Array(16)),nHits,update(fn|null),onHit(fn|null),data0,data1,data2,owner`
  `update(G,p,dt)` false dönerse mermi ölür; `onHit(G,p,e)`.
- EnemyShot: `x,y,vx,vy,r,dmg,life,sprite`
- Gem: `x,y,value,sprite,magnet` · Pickup: `x,y,kind,sprite,t`
- Player: `x,y,vx,vy,r,hp,maxHp,iframes,dashT,dashCd,dashCdMax,facing,alive,stats,charDef,sprite`

### B — İçerik (`src/content/`)
Veri (`data/`): `weapons.js, passives.js, evolutions.js, enemies.js, bosses.js, waves.js, characters.js, meta.js` — saf veri.
- `index.js`: `export const CONTENT = { weapons, passives, evolutions, enemies, bosses, waves, characters, meta }`
- `stats.js`: `computePlayerStats(G)` → `G.player.stats` (önceden ayrılmış nesne): `might, cooldown, area, projSpeed, moveSpeed, magnet, maxHp, regen, armor, amount, duration, luck, greed, xpMult`. Kalıcı yükseltmeler `G.save.meta` + pasifler + karakter tabanı.
- `upgrades.js`: `xpForLevel(level)`, `rollLevelUpChoices(G) → G.run.choices` (3 kart; her kart `{kind:'weapon'|'passive'|'gold'|'heal', id, level, isNew, name, desc, icon:{shape,color}}`), `applyChoice(G, choice)`, `openChest(G) → result` (`{kind:'evolution'|'upgrade'|'gold', id, name, desc, icon, amount}`), `addWeapon(G, id)`, `runRewardGold(G)`.
- `weaponSystem.js`: `initWeapons(G)`, `resetWeapons(G)`, `updateWeapons(G,dt)`, `renderWeaponsUnder(ctx,G)`, `renderWeaponsOver(ctx,G)`, `triggerSuper(G)`.
- `ai.js`: `updateEnemyAI(G, e, dt)` (vx/vy hedef hızını yazar; menzilli ateş, boss kalıpları), `onEnemyDeath(G, e)` (bölünen düşman), `bus` ile `enemy:die` dinler.

### C — Arayüz (`src/ui/`, `web/styles.css`)
- `save.js`: `SAVE_KEY='neonhorde.save'`, `SAVE_VERSION`, `defaultSave()`, `loadSave()`, `writeSave(save)`, `migrate(raw)` — sürümlü şema, bozuk veride yedek + varsayılan.
  Şema v1: `{v, gold, meta:{[id]:rank}, chars:{unlocked:[ids], selected}, settings:{sfx, music, vibration, showFps}, stats:{runs, wins, bestTime, totalKills, bestLevel}, ads:{removed, runsSinceInterstitial}}`
- `layout.js`: `computeLayout(G)` — safe area (CSS `env(safe-area-inset-*)` ölçümü ∨ `Native.getSafeArea()`), `G.layout = { safe:{l,t,r,b}, dashBtn:{x,y,r}, superBtn:{x,y,r}, pauseBtn:{x,y,w,h} }`.
- `hud.js`: `renderHUD(ctx,G)` — üst kenarda XP barı + ortada süre, sol üst can+seviye, sağ üst altın/öldürme/duraklat, boss can barı, dash/süper butonları, joystick. Metinler sadece değer değişince yeniden üretilir.
- `ui.js`: `initUI(G)` — DOM ekranları: ana menü, karakter seçimi, dükkân (kalıcı yükseltmeler + karakter kilidi + Reklamları kaldır), seviye kartları, sandık, duraklatma, oyun sonu (reklamla diril), sonuç (reklamla 2x altın), ayarlar. `G.uiPointer`'ı ayarlar.

### D — Ses ve his (`src/fx/`)
- `sprites.js`: `initSprites()`, `getSprite(shape, color, radius) → { img, flash, half }` — açılışta/ilk istekte offscreen canvas'a shadowBlur ile önceden çizilir, önbelleklenir. Şekiller: `circle, ring, triangle, square, diamond, hex, star, orb, gem, chest, heart, coin, player, skull, cross, bolt`. Çağıranlar sprite'ı spawn/def anında alır ve saklar (render döngüsünde `getSprite` çağrılmaz).
- `fx.js`: `initFx(G)` (bus dinler), `updateFx(G,dt)`, `renderFxWorld(ctx,G)`, `renderFxScreen(ctx,G)`, `burst(x,y,color,n)`, `shake(amount)`. `G.shake.x/y` yazar. Hasar sayıları önceden çizilmiş rakam atlası ile.
- `audio.js`: `initAudio(G)` — WebAudio prosedürel sesler (tümü bus event'lerinden), ilk dokunuşta unlock, `app:pause`'da suspend, sesler aynı anda sınırlı (voice limit), ayarlardan ses seviyesi.

### E — Android (`android/`, `src/platform/native.js`)
- `native.js`: `export const Native` + `window.Native`:
  `isNative, showRewarded(placement, cb(ok)), showInterstitial(cb()), purchaseRemoveAds(cb(ok)), restorePurchases(cb(removed)), isAdsRemoved(), getSafeArea() → {l,t,r,b}, vibrate(ms), exitApp(), log(msg)`; `initNative(G)`.
  Tarayıcıda mock: reklam = 0.8 s'lik "TEST AD" overlay'i, satın alma = onay → localStorage.
- Kotlin köprüsü `AndroidBridge` (`@JavascriptInterface`), geri çağrılar `window.__nativeCallback(id, json)`, olaylar `window.__nativeEvent(name, json)` (`pause|resume|back|insets|ads`).
- Tek Activity, WebViewAssetLoader (`https://appassets.androidplatform.net/assets/game/index.html`), sensorLandscape, immersive, keep-screen-on, onPause'da `webView.onPause()` + JS `pause`, geri tuşu → JS `back`.
- Gradle `web/` klasörünü build sırasında `assets/game/`'e kopyalar (tek kaynak).

## 4. Performans kuralları
- Her şey Pool'dan; render/update döngülerinde `new`, `[]`, `{}`, closure, `.map/.filter/forEach`, şablon string yok.
- shadowBlur sadece sprites.js ön çiziminde.
- `dpr = min(devicePixelRatio, 2)`; düşman üst sınırı 450 (+ bosslar).
- Spatial hash hücresi 64 birim; ayrışma (separation) sadece komşu hücreler.

## 5. Test kancaları (`src/debug.js`, ★)
`window.__NH = { G, game, step(n), setTimeScale(k), setGod(b), startRun(id), choose(i), stats() }` — test ajanı bot'u bunun üzerinden sürer.

## 6. Paralel iş dağılımı
1. ★ Entegratör: PLAN, iskelet (events/state/game/main/debug/index.html/serve).
2. A, B, C, D, E paralel (her biri kendi klasörü).
3. ★ Entegrasyon: modülleri birleştir, akışı uçtan uca çalıştır, APK/AAB üret.
4. T: bağımsız test ajanı (Playwright, 1280×720 ve 2400×1080, hızlandırılmış 15 dk el, ekran görüntüleri, APK imza doğrulaması).

## 7. Ortak veri şemaları (A, B, C hepsi buna uyar — B üretir)

```js
// content/data/enemies.js
export const enemies = {
  grunt: { id:'grunt', name:'Drone', hp:10, speed:62, dmg:8, xp:1, r:11, mass:1,
           shape:'circle', color:'#ff3df0', ai:'chase', goldChance:0.02 },
  // runner(hızlı), tank, shooter(ai:'ranged', range, fireCd, shotSpeed, shotDmg),
  // splitter(splitInto:'mini', splitCount:2), mini, swarm(ai:'swarm')
};
export const elite = { hpMult:8, dmgMult:1.5, rMult:1.35, xpMult:6, speedMult:1.1, chestChance:0.3, goldChance:0.5 };

// content/data/bosses.js  (spawnEnemy ile doğar; def.boss === true)
export const bosses = { warden:{ id, name, boss:true, final:false, hp, speed, dmg, xp, r, mass:50,
                                 shape, color, ai:'boss_warden' }, hydra:{...}, overmind:{..., final:true} };

// content/data/waves.js
export const waves = {
  maxEnemies: 450,
  segments: [ { from:0, to:60, rate:1.2, batch:1, cap:40, hpMult:1, mix:{ grunt:1 }, eliteChance:0 }, ... ],
  events:   [ { at:150, type:'swarm', enemy:'swarm', count:40 }, { at:420, type:'ring', enemy:'tank', count:24 } ],
  bosses:   [ { at:300, id:'warden' }, { at:600, id:'hydra' }, { at:900, id:'overmind' } ],
  afterFinal: { rateMult:0.25 },
  superPerKill: 0.012,
};
//   rate = saniyedeki doğum grubu, batch = grup başına düşman, cap = o segmentte aynı anda en fazla,
//   type 'swarm' = tek yönden akın, 'ring' = oyuncuyu çevreleyen tam halka.

// content/data/characters.js
export const characters = {
  volt: { id:'volt', name:'VOLT', title:'Şimşek Avcısı', desc:'...', color:'#00f0ff', shape:'player',
          startWeapon:'bolt', unlockCost:0, super:'overload',
          base:{ maxHp:100, moveSpeed:150, might:1, armor:0, regen:0, magnet:60 } },
  // + 2 karakter daha (unlockCost > 0), farklı startWeapon ve super
};

// content/data/meta.js — kalıcı yükseltmeler (dükkân)
export const meta = {
  might: { id:'might', name:'Güç', desc:'+5% hasar', icon:{shape:'star', color:'#ff5577'},
           maxRank:5, costs:[100,200,400,700,1100], stat:'might', perRank:0.05 },
  // armor, maxHp, regen, moveSpeed, magnet, greed, cooldown, revival? ...
};
export const economy = { goldPerKill:0.12, goldPerMinute:12, victoryBonus:300, coinValue:5 };
```
Seviye kartı / sandık sonucu: `{ kind, id, level, isNew, name, desc, icon:{shape,color} }` — UI yalnızca bu alanları kullanır.
Tüm oyuncuya görünen metinler Türkçe.
