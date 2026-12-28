'use strict';

const DD = 'https://ddragon.leagueoflegends.com';
const CD = 'https://raw.communitydragon.org/latest';
const POS_ICON = r => `${CD}/plugins/rcp-fe-lol-clash/global/default/assets/images/position-selector/positions/icon-position-${r}.png`;
const CREST = t => `${CD}/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/${t}.svg`;

const MODES = [
  { id: 'solo', label: 'Dereceli', sub: 'Tek/Çift', queue: 420, icon: CREST('challenger'), desc: 'Rol, şampiyonun ve rakiplerine göre; Tek/Çift rankın hesaba katılır.' },
  { id: 'flex', label: 'Dereceli', sub: 'Esnek', queue: 440, icon: CREST('master'), desc: 'Rol, şampiyonun ve rakiplerine göre; Esnek rankın hesaba katılır.' },
  { id: 'aram', label: 'ARAM', sub: 'Sonsuz Uçurum', queue: 450, icon: `${DD}/cdn/6.8.1/img/map/map12.png`, desc: 'Sadece şampiyonunu seç; en güçlü rün ve eşya seti otomatik eklenir.' },
];
const ROLES = [
  { id: 'TOP', label: 'Üst', icon: 'top' },
  { id: 'JUNGLE', label: 'Orman', icon: 'jungle' },
  { id: 'MID', label: 'Orta', icon: 'middle' },
  { id: 'ADC', label: 'ADC', icon: 'bottom' },
  { id: 'SUPPORT', label: 'Destek', icon: 'utility' },
];
// ADC'de rakip destek, destekte rakip ADC de hesaba katılır.
const ENEMY_SLOTS = {
  TOP: ['Rakip Üst'],
  JUNGLE: ['Rakip Orman'],
  MID: ['Rakip Orta'],
  ADC: ['Rakip ADC', 'Rakip Destek'],
  SUPPORT: ['Rakip Destek', 'Rakip ADC'],
};
const RARITY = {
  kTranscendent: [7, 'Transcendent'], kExalted: [6, 'Exalted'], kUltimate: [5, 'Ultimate'],
  kMythic: [4, 'Mythic'], kLegendary: [3, 'Legendary'], kEpic: [2, 'Epic'], kNoRarity: [1, 'Standart'],
};

const state = {
  version: null, champs: [], trees: [], itemsEn: {}, itemsTr: {}, newItemIds: [],
  mode: null, role: null, me: null, enemies: [], slot: null,
  ranks: { solo: null, flex: null }, account: null, lobbyQueue: null, manualTier: null,
  result: null, build: null,
};

const $ = id => document.getElementById(id);
const champIcon = c => `${DD}/cdn/${state.version}/img/champion/${c.image.full}`;
const runeIcon = r => `${DD}/cdn/img/${r.icon}`;
const stripHtml = s => (s || '').replace(/<[^>]+>/g, '');
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const champById = id => state.champs.find(c => c.id === id);
const isAram = () => state.mode === 'aram';

function store(key, val) {
  try { val == null ? localStorage.removeItem(key) : localStorage.setItem(key, val); } catch (e) { /* yok say */ }
}
function load(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function loadJson(key, def) {
  try { return JSON.parse(load(key)) || def; } catch (e) { return def; }
}

// ---------- Veri ----------
async function loadData() {
  const versions = await fetch(`${DD}/api/versions.json`).then(r => r.json());
  state.version = versions[0];
  const base = `${DD}/cdn/${state.version}/data/tr_TR`;
  const [champs, runes, itemsTr, itemsEn] = await Promise.all([
    fetch(`${base}/champion.json`).then(r => r.json()),
    fetch(`${base}/runesReforged.json`).then(r => r.json()),
    fetch(`${base}/item.json`).then(r => r.json()),
    fetch(`${DD}/cdn/${state.version}/data/en_US/item.json`).then(r => r.json()),
  ]);
  state.champs = Object.values(champs.data).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  state.trees = runes;
  state.itemsTr = itemsTr.data;
  state.itemsEn = itemsEn.data;
  detectPatch();
}

// Yama takibi: sürüm değişince yeni eşyaları bul ve istemcideki RA setlerini yenilemek üzere işaretle.
function detectPatch() {
  const last = load('ra-last-version');
  const ids = Object.keys(state.itemsEn);
  if (last && last !== state.version) {
    const prev = new Set(loadJson('ra-item-ids', []));
    state.newItemIds = prev.size ? ids.filter(id => !prev.has(id)) : [];
    store('ra-new-items', JSON.stringify(state.newItemIds));
    store('ra-pending-patch', `${last} → ${state.version}`);
    showBanner(`Yeni yama algılandı (${last} → ${state.version}): eşya önerileri bu yamanın değerleriyle yeniden hesaplanıyor` +
      (state.newItemIds.length ? `, ${state.newItemIds.length} yeni eşya aday listesine eklendi.` : '.'));
  } else {
    state.newItemIds = loadJson('ra-new-items', []);
  }
  if (last !== state.version) store('ra-item-ids', JSON.stringify(ids));
  store('ra-last-version', state.version);
}

function showBanner(text) {
  const b = $('banner');
  b.textContent = text;
  b.hidden = false;
}

// ---------- Rank ----------
function currentRank() {
  if (state.manualTier) return state.manualTier === 'UNRANKED' ? null : { tier: state.manualTier };
  return state.mode === 'flex' ? state.ranks.flex : state.ranks.solo;
}

function renderRank(subText) {
  const rank = currentRank();
  const emblem = $('rank-emblem');
  if (rank && !isAram()) {
    emblem.src = CREST(rank.tier.toLowerCase());
    emblem.hidden = false;
    emblem.onerror = () => { emblem.hidden = true; };
  } else {
    emblem.hidden = true;
  }
  const b = RuneEngine.eloBracket(rank);
  $('rank-label').textContent = isAram() ? 'ARAM · rank etkisiz'
    : rank ? b.label + (rank.lp != null && !state.manualTier ? ` · ${rank.lp} LP` : '') : 'Ranksız';
  if (subText != null) $('rank-name').textContent = subText;
}

function rankSubText() {
  const q = state.mode === 'flex' ? 'Esnek' : state.mode === 'aram' ? 'ARAM' : 'Tek/Çift';
  return `${state.account || 'Elle seçim'} · ${q}${state.manualTier ? ' (elle seçim aktif)' : ''}`;
}

async function fetchRank() {
  try {
    const res = await fetch('/api/rank', { cache: 'no-store' }).then(r => r.json());
    if (!res.ok) {
      state.ranks = { solo: null, flex: null };
      state.lobbyQueue = null;
      renderRank(`${res.error} Rank'ı elle seçebilirsin.`);
      return false;
    }
    state.account = res.name;
    state.ranks = { solo: res.solo || null, flex: res.flex || null };
    state.lobbyQueue = res.queueId > 0 ? res.queueId : null;
    renderRank(rankSubText());
    markDetectedMode();
    return true;
  } catch (e) {
    renderRank('Yerel sunucu yok — uygulamayı masaüstü kısayolundan aç. Şimdilik elle seç.');
    return false;
  }
}

function setupRankSelect() {
  const sel = $('rank-manual');
  sel.add(new Option('Ranksız', 'UNRANKED'));
  for (const t of RuneEngine.TIER_ORDER) sel.add(new Option(RuneEngine.TIER_TR[t], t));
  state.manualTier = load('ra-manual-tier');
  if (state.manualTier) sel.value = state.manualTier;
  const changed = () => {
    renderRank(rankSubText());
    if (!$('step-result').hidden && !isAram()) showResult();
  };
  sel.onchange = () => {
    state.manualTier = sel.value || null;
    store('ra-manual-tier', state.manualTier);
    if (!state.manualTier) sel.selectedIndex = 0;
    changed();
  };
  $('rank-refresh').onclick = async () => {
    state.manualTier = null; store('ra-manual-tier', null); sel.selectedIndex = 0;
    await fetchRank();
    changed();
  };
}

// ---------- Arka plan: en pahalı kostüm ----------
async function setBackground(champ) {
  const cap = $('skin-caption');
  try {
    const data = await fetch(`${CD}/plugins/rcp-be-lol-game-data/global/default/v1/champions/${champ.key}.json`).then(r => r.json());
    const score = s => (RARITY[s.rarity] || [1])[0];
    const best = data.skins.slice().sort((a, b) => score(b) - score(a) || (a.isLegacy - b.isLegacy) || b.id - a.id)[0];
    const path = (best.uncenteredSplashPath || best.splashPath).replace('/lol-game-data/assets/', '').toLowerCase();
    const url = `${CD}/plugins/rcp-be-lol-game-data/global/default/${path}`;
    await new Promise((ok, fail) => { const img = new Image(); img.onload = ok; img.onerror = fail; img.src = url; });
    if (state.me !== champ) return;
    const bg = $('bg');
    bg.classList.add('fade');
    setTimeout(() => { bg.style.backgroundImage = `url("${url}")`; bg.classList.remove('fade'); }, 300);
    cap.textContent = `${best.name} · ${(RARITY[best.rarity] || [0, best.rarity])[1]}`;
    cap.hidden = false;
  } catch (e) {
    $('bg').style.backgroundImage = `url("${DD}/cdn/img/champion/splash/${champ.id}_0.jpg")`;
    cap.hidden = true;
  }
}

// ---------- Adımlar ----------
function show(step) {
  for (const id of ['step-mode', 'step-role', 'step-pick', 'step-result']) $(id).hidden = id !== step;
  renderCrumbs();
}

function renderCrumbs() {
  const el = $('crumbs');
  el.innerHTML = '';
  const add = (img, label, sub, onclick) => {
    const b = document.createElement('button');
    b.className = 'crumb';
    b.innerHTML = `${img ? `<img src="${img}" alt="">` : ''}<span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    b.onclick = onclick;
    el.appendChild(b);
  };
  if (!state.mode) return;
  const mode = MODES.find(m => m.id === state.mode);
  add(mode.icon, `${mode.label} ${mode.id === 'aram' ? '' : mode.sub}`.trim(), 'mod', () => { reset(); show('step-mode'); });
  if (state.role) {
    const role = ROLES.find(r => r.id === state.role);
    add(POS_ICON(role.icon), role.label, 'rol', () => { const m = state.mode; reset(); state.mode = m; show('step-role'); });
  }
  if (state.me) add(champIcon(state.me), state.me.name, 'sen', () => openPicker('me'));
  state.enemies.forEach((e, i) => {
    if (e) add(champIcon(e), e.name, ENEMY_SLOTS[state.role][i].toLowerCase(), () => openPicker(i));
  });
}

function cancelResult() { resultToken++; $('loading').hidden = true; }

function reset() {
  cancelResult();
  state.mode = null; state.role = null; state.me = null; state.enemies = []; state.result = null;
  $('bg').style.backgroundImage = '';
  $('skin-caption').hidden = true;
  renderRank(rankSubText());
}

function renderModes() {
  const el = $('modes');
  for (const m of MODES) {
    const b = document.createElement('button');
    b.className = 'mode';
    b.dataset.mode = m.id;
    b.innerHTML = `<span class="badge" hidden>Lobiden algılandı</span>
      <img src="${m.icon}" alt=""><div class="t">${m.label}</div>
      <div class="d"><b>${m.sub}</b><br>${m.desc}</div>`;
    b.onclick = () => chooseMode(m.id);
    el.appendChild(b);
  }
}

function markDetectedMode() {
  const m = MODES.find(x => x.queue === state.lobbyQueue);
  document.querySelectorAll('.mode').forEach(b => {
    const on = !!m && b.dataset.mode === m.id;
    b.classList.toggle('detected', on);
    b.querySelector('.badge').hidden = !on;
  });
  $('mode-hint').textContent = m ? `İstemcide ${m.label} ${m.id === 'aram' ? '' : m.sub} lobisindesin — şampiyon seçimi başlayınca koridorun ve şampiyonun otomatik algılanır.`
    : 'Şampiyon seçimi başlayınca mod, koridorun ve şampiyonun otomatik algılanır.';
}

function chooseMode(id) {
  state.mode = id;
  renderRank(rankSubText());
  if (id === 'aram') {
    state.role = null;
    state.enemies = [];
    openPicker('me');
  } else {
    show('step-role');
  }
}

function renderRoles() {
  const el = $('roles');
  for (const r of ROLES) {
    const b = document.createElement('button');
    b.className = 'role';
    b.innerHTML = `<img src="${POS_ICON(r.icon)}" alt=""><div>${r.label}</div>`;
    b.onclick = () => {
      state.role = r.id;
      state.enemies = ENEMY_SLOTS[r.id].map(() => null);
      if (state.me) advance(); else openPicker('me'); // şampiyon istemciden zaten biliniyorsa atla
    };
    el.appendChild(b);
  }
}

function openPicker(slot) {
  cancelResult();
  state.slot = slot;
  if (slot === 'me') {
    $('pick-title').textContent = 'Şampiyonunu seç';
    $('pick-hint').textContent = isAram()
      ? 'ARAM: seçtiğin anda en güçlü rün sayfası ve eşya seti hazırlanıp oyuna eklenir.'
      : 'Seçtiğin şampiyonun en pahalı kostümü arka plan olacak.';
  } else {
    const label = ENEMY_SLOTS[state.role][slot];
    $('pick-title').textContent = `${label} şampiyonunu seç`;
    $('pick-hint').textContent = state.enemies.length > 1
      ? 'Alt koridorda iki rakip birlikte hesaba katılır; ikisini de seçince rünler ve eşyalar oyuna eklenir.'
      : 'Seçtiğin anda rünler ve eşyalar bu rakibe göre hazırlanıp oyuna eklenir.';
  }
  $('search').value = '';
  renderGrid();
  show('step-pick');
  $('search').focus();
}

function takenIds() {
  const ids = new Set();
  if (state.me && state.slot !== 'me') ids.add(state.me.id);
  state.enemies.forEach((e, i) => { if (e && i !== state.slot) ids.add(e.id); });
  return ids;
}

function filteredChamps() {
  const q = $('search').value.trim().toLocaleLowerCase('tr');
  const taken = takenIds();
  const list = state.champs.filter(c => !taken.has(c.id) &&
    (!q || c.name.toLocaleLowerCase('tr').includes(q) || c.id.toLowerCase().includes(q)));
  if (state.slot === 'me' || !live.enemies.length) return list;
  // Rakip seçerken istemcide görünen rakip şampiyonlar en başta
  const isEnemy = c => live.enemies.includes(c);
  return [...list.filter(isEnemy), ...list.filter(c => !isEnemy(c))];
}

function renderGrid() {
  const list = filteredChamps();
  const seen = state.slot === 'me' ? 0 : list.filter(c => live.enemies.includes(c)).length;
  const grid = $('grid');
  grid.innerHTML = '';
  const frag = document.createDocumentFragment();
  const heading = text => {
    const h = document.createElement('div');
    h.className = 'grid-head';
    h.textContent = text;
    frag.appendChild(h);
  };
  if (seen) heading('Rakip takımın seçtikleri');
  list.forEach((c, i) => {
    if (seen && i === seen) heading('Diğer şampiyonlar');
    const b = document.createElement('button');
    b.className = 'champ' + (i < seen ? ' enemy' : '') + (i === 0 && $('search').value ? ' first' : '');
    b.innerHTML = `<img src="${champIcon(c)}" alt="" loading="lazy"><span>${esc(c.name)}</span>`;
    b.onclick = () => pick(c);
    frag.appendChild(b);
  });
  grid.appendChild(frag);
}

function pick(c) {
  if (state.slot === 'me') {
    state.me = c;
    setBackground(c);
    if (!isAram()) OPGG.prefetch({ mode: state.mode, role: state.role, me: c, rank: currentRank() });
  } else {
    state.enemies[state.slot] = c;
  }
  advance();
}

// Sıradaki eksik seçime, hepsi tamamsa sonuca geç.
function advance() {
  const next = state.enemies.findIndex(e => !e);
  if (!state.me) openPicker('me');
  else if (next >= 0) openPicker(next);
  else {
    showResult().then(ok => { if (ok) autoAdd(); });
  }
}

// ---------- Canlı takip: mod, koridor ve şampiyon istemciden ----------
// Şampiyon seçimi başlayınca bilinen adımlar atlanır; yalnızca rakipler elle seçilir.
// Elle yapılan değişiklikler, istemcideki değer değişmedikçe ezilmez.
const LIVE_ROLE = { top: 'TOP', jungle: 'JUNGLE', middle: 'MID', bottom: 'ADC', utility: 'SUPPORT' };
const LIVE_PHASES = ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'];
const live = { active: false, inGame: false, mode: null, role: null, me: null, pending: null, prefetched: null, enemies: [] };

function liveMode(d) {
  if (d.gameMode === 'ARAM' || d.gameMode === 'KIWI') return 'aram'; // KIWI: ARAM Şamata
  if (d.queueId === 440) return 'flex';
  if (d.mapId === 11 && (d.gameMode === 'CLASSIC' || d.gameMode === 'SWIFTPLAY')) return 'solo';
  return null;
}

function renderLive(d, mode) {
  const el = $('live');
  el.hidden = !mode && !live.active;
  if (!mode) { el.textContent = 'Bu oyun modu desteklenmiyor; istersen modu elle seç.'; return; }
  const m = MODES.find(x => x.id === mode);
  const name = mode === 'aram' ? 'ARAM' : d.queueId === 420 || d.queueId === 440 ? `Dereceli ${m.sub}` : 'Normal maç (Tek/Çift istatistikleri)';
  const parts = [name];
  if (mode !== 'aram') parts.push(live.role ? ROLES.find(r => r.id === live.role).label : 'koridor belirsiz');
  parts.push(live.me ? live.me.name + (d.locked ? '' : ' (kilitlenmedi)') : 'şampiyon bekleniyor');
  el.textContent = `İstemciden algılandı: ${parts.join(' · ')}`;
}

function applyLive(d) {
  if (!LIVE_PHASES.includes(d.phase)) {
    live.active = false; live.inGame = false; live.enemies = [];
    $('live').hidden = true;
    return;
  }
  const mode = liveMode(d);
  const role = mode && mode !== 'aram' ? LIVE_ROLE[d.position] || null : null;
  const me = d.championId > 0 ? state.champs.find(c => +c.key === d.championId) || null : null;
  live.inGame = d.phase !== 'ChampSelect';

  if (!live.active) { // yeni şampiyon seçimi (ya da uygulama maç sırasında açıldı)
    Object.assign(live, { active: true, mode: null, role: null, me: null, pending: null, prefetched: null, enemies: [] });
    if (mode) reset();
  }
  const enemies = (d.enemies || []).map(id => state.champs.find(c => +c.key === id)).filter(Boolean);
  const enemiesChanged = enemies.map(c => c.id).join() !== live.enemies.map(c => c.id).join();
  live.enemies = enemies;
  // Üzerinde gezinirken her adımda atlamamak için şampiyon iki okumada aynı kalmalı.
  const stable = d.locked || live.pending === me;
  live.pending = me;
  const modeChanged = mode && mode !== live.mode;
  const roleChanged = role && role !== live.role;
  const meChanged = me && stable && me !== live.me;
  if (modeChanged) live.mode = mode;
  if (roleChanged) live.role = role;
  if (meChanged) live.me = me;
  renderLive(d, mode);
  if (!mode) return;

  if (modeChanged) { state.mode = mode; if (mode === 'aram') { state.role = null; state.enemies = []; } }
  if (roleChanged) { state.role = role; state.enemies = ENEMY_SLOTS[role].map(() => null); }
  if (meChanged) {
    state.me = me;
    state.enemies = state.enemies.map(e => (e === me ? null : e));
    setBackground(me);
  }
  if (d.locked && live.me && live.prefetched !== live.me && state.role && !isAram()) {
    live.prefetched = live.me;
    OPGG.prefetch({ mode: state.mode, role: state.role, me: live.me, rank: currentRank() });
  }
  if (!modeChanged && !roleChanged && !meChanged) {
    if (enemiesChanged && !$('step-pick').hidden && state.slot !== 'me') renderGrid();
    return;
  }
  renderRank(rankSubText());
  if (!isAram() && !state.role) { show('step-role'); return; }
  // Kullanıcı rakip ararken yalnızca şampiyon değiştiyse aramasını bozma.
  if (!modeChanged && !roleChanged && !$('step-pick').hidden && state.slot !== 'me') { renderGrid(); renderCrumbs(); return; }
  advance();
}

async function pollLive() {
  let wait = 2000;
  try {
    const d = await fetch('/api/live', { cache: 'no-store' }).then(r => r.json());
    if (d.ok) applyLive(d); else wait = 5000;
  } catch (e) { wait = 5000; }
  setTimeout(pollLive, wait);
}

// ---------- Hesaplama (arayüzden bağımsız; yama güncellemesinde de kullanılır) ----------
// Önce OP.GG'nin gerçek maç verisi; ulaşılamazsa yerel kural motoru.
async function compute(params, nocache) {
  const local = computeLocal(params);
  try {
    const res = await OPGG.recommend(params, {
      trees: state.trees, itemsEn: state.itemsEn, itemsTr: state.itemsTr, localBuild: local.b,
    }, nocache);
    return { ...res, source: 'opgg' };
  } catch (e) {
    local.b.note = `OP.GG verisi alınamadı (${e.message}); yerel kurallarla hesaplandı. ${local.b.note}`;
    return { ...local, source: 'local' };
  }
}

function computeLocal({ mode, role, me, enemies, rank }) {
  const aram = mode === 'aram';
  const r = RuneEngine.recommend({ role, me, enemies, rank, trees: state.trees, aram });
  const b = BuildEngine.recommend({
    role: r.role,
    me: RuneEngine.profile(me),
    enemies: enemies.map(RuneEngine.profile),
    elo: r.elo.key,
    aram,
    itemsEn: state.itemsEn, itemsTr: state.itemsTr,
    newIds: state.newItemIds,
  });
  return { r, b };
}

function itemSetFor({ mode, me, enemies }, b) {
  const counted = list => {
    const out = [];
    for (const it of list) {
      const e = out.find(x => x.id === String(it.id));
      if (e) e.count++; else out.push({ id: String(it.id), count: 1 });
    }
    return out;
  };
  const block = (type, items) => ({ type, items, showIfSummonerSpell: '', hideIfSummonerSpell: '' });
  const blocks = [
    block('1) Başlangıç', counted(b.starter.items)),
    block(`2) Sırasıyla al: 1 → ${b.sequence.length}`, b.sequence.map(it => ({ id: String(it.id), count: 1 }))),
  ];
  if (b.alternatives.length) blocks.push(block('3) Gerekirse (durumsal)', counted(b.alternatives)));
  const aram = mode === 'aram';
  const title = (aram ? `RA ARAM: ${me.name}` : `RA: ${me.name} vs ${enemies.map(e => e.name).join('+')}`).slice(0, 60);
  return {
    title, type: 'custom', map: 'any', mode: 'any', sortrank: 0, startedFrom: 'blank',
    associatedChampions: [+me.key], associatedMaps: [aram ? 12 : 11], preferredItemSlots: [], blocks,
    uid: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random())),
  };
}

// Kayıt: yama gelince yeniden hesaplamak için hangi setlerin eklendiği (harita+şampiyon başına bir tane).
function registryKey(set) { return `${set.associatedMaps[0]}:${set.associatedChampions[0]}`; }

// Setleri istemciye yazar. Kullanıcının kendi setleri korunur; aynı harita+şampiyon için önceki RA seti değiştirilir.
async function writeItemSets(entries) {
  const cur = await fetch('/api/itemsets', { cache: 'no-store' }).then(x => x.json());
  if (!cur.ok) throw new Error(cur.error);
  const data = cur.data || {};
  const keys = new Set(entries.map(e => registryKey(e.set)));
  const sets = (data.itemSets || []).filter(s => !(/^RA( ARAM)?: /.test(String(s.title || '')) &&
    keys.has(`${(s.associatedMaps || [])[0]}:${(s.associatedChampions || [])[0]}`)));
  sets.unshift(...entries.map(e => e.set));
  const res = await fetch('/api/itemsets', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-RA': '1' },
    body: JSON.stringify({ ...data, itemSets: sets, timestamp: Date.now() }),
  }).then(x => x.json());
  if (!res.ok) throw new Error(res.error);
  const reg = loadJson('ra-registry', {});
  for (const e of entries) reg[registryKey(e.set)] = e.params;
  store('ra-registry', JSON.stringify(reg));
}

// Yeni yamada, daha önce eklenmiş tüm RA eşya setlerini bu yamanın değerleriyle yeniden yazar.
async function applyPendingPatch() {
  const pending = load('ra-pending-patch');
  if (!pending || !state.version) return;
  const reg = loadJson('ra-registry', {});
  const entries = [];
  for (const p of Object.values(reg)) {
    const me = champById(p.me);
    const enemies = (p.enemies || []).map(champById);
    if (!me || enemies.some(e => !e)) continue;
    const params = { mode: p.mode, role: p.role, me, enemies, rank: p.tier ? { tier: p.tier } : null };
    const { b } = await compute(params, true);
    entries.push({ set: itemSetFor(params, b), params: p });
  }
  if (!entries.length) { store('ra-pending-patch', null); return; }
  try {
    await writeItemSets(entries);
    store('ra-pending-patch', null);
    showBanner(`Yama ${pending}: oyundaki ${entries.length} eşya seti bu yamaya göre otomatik güncellendi.`);
  } catch (e) {
    // İstemci kapalı: bir sonraki rank kontrolünde tekrar denenir.
    showBanner(`Yama ${pending}: ${entries.length} eşya seti güncellenecek — League istemcisi açılınca otomatik yapılacak.`);
  }
}

// ---------- Sonuç ----------
let resultToken = 0;
async function showResult() {
  const params = { mode: state.mode, role: state.role, me: state.me, enemies: state.enemies.slice(), rank: currentRank() };
  const token = ++resultToken;
  $('loading').textContent = 'OP.GG istatistikleri alınıyor…';
  $('loading').hidden = false;
  for (const id of ['step-mode', 'step-role', 'step-pick', 'step-result']) $(id).hidden = true;
  const { r, b, source } = await compute(params);
  if (token !== resultToken) return false; // bu arada başka bir seçim yapıldı
  $('loading').hidden = true;
  state.source = source;
  state.result = r;
  state.build = b;
  state.params = params;

  $('matchup').innerHTML = isAram()
    ? `<div class="side"><img src="${champIcon(state.me)}" title="${esc(state.me.name)}" alt=""></div>
       <div class="vs">ARAM</div>
       <div class="elo-tag">Mod: ARAM · eşdeğer rol: ${esc(ROLES.find(x => x.id === r.role).label)}</div>`
    : `<div class="side"><img src="${champIcon(state.me)}" title="${esc(state.me.name)}" alt=""></div>
       <div class="vs">VS</div>
       <div class="side enemy">${state.enemies.map(e => `<img src="${champIcon(e)}" title="${esc(e.name)}" alt="">`).join('')}</div>
       <div class="elo-tag">${state.mode === 'flex' ? 'Esnek' : 'Tek/Çift'} · Rank etkisi: ${esc(r.elo.label)}${r.dangerous ? ' · zorlu eşleşme' : ''}</div>`;

  const runeRow = (p, cls = '') => `
    <div class="rune ${cls}" title="${esc(stripHtml(p.rune.shortDesc))}">
      <img src="${runeIcon(p.rune)}" alt="">
      <div><div class="nm">${esc(p.rune.name)}</div>${p.why ? `<div class="sm">${esc(p.why)}</div>` : ''}</div>
    </div>`;
  const treeHead = t => `<h3><img src="${runeIcon(t)}" alt="">${esc(t.name)}</h3>`;

  $('rune-page').innerHTML = `
    <div class="tree">
      ${treeHead(r.primary.tree)}
      ${runeRow({ rune: r.primary.keystone }, 'keystone')}
      ${r.primary.runes.map(p => runeRow(p)).join('')}
    </div>
    <div class="tree">
      ${treeHead(r.secondary.tree)}
      ${r.secondary.runes.map(p => runeRow(p)).join('')}
    </div>
    <div class="shards">
      ${r.shards.map(s => `<div class="shard" title="${esc(s.why)}"><img src="${s.iconUrl}" alt="">${esc(s.name)}</div>`).join('')}
    </div>`;

  $('reasons').innerHTML = r.reasons.map(x => `<li><b>${esc(x.t)}:</b> ${esc(x.d)}</li>`).join('');
  renderBuild(b);
  $('import-msg').textContent = '';
  $('import-msg').className = 'hint';
  show('step-result');
  return true;
}

function renderBuild(b) {
  $('itemset-msg').textContent = '';
  $('itemset-msg').className = 'hint';
  const icon = it => `${DD}/cdn/${state.version}/img/item/${it.image}`;
  $('build-note').textContent = `Yama ${state.version} · ${b.note}`;
  $('build-start').innerHTML = `<span class="lbl">Başlangıç</span>
    ${b.starter.items.map(it => `<img src="${icon(it)}" title="${esc(it.name)}" alt="">`).join('')}
    <span class="sm">${esc(b.starter.items.map(i => i.name).filter((n, i, a) => a.indexOf(n) === i).join(' + '))} — ${esc(b.starter.why)}</span>`;
  $('build-seq').innerHTML = b.sequence.map((it, i) => `
    <li class="item ${it.tag.includes('urumsal') ? 'situ' : ''}" title="${esc(it.desc)}">
      <div class="num">${i + 1}</div>
      <img src="${icon(it)}" alt="">
      <div class="nm">${esc(it.name)}</div>
      <div class="tag">${esc(it.tag)} · ${it.gold}g</div>
      <div class="sm">${esc(it.why)}</div>
    </li>`).join('');
}

async function exportItemSet() {
  const msg = $('itemset-msg');
  const btn = $('itemset-btn');
  btn.disabled = true;
  msg.className = 'hint';
  msg.textContent = 'Oyuna ekleniyor…';
  try {
    const p = state.params;
    const set = itemSetFor(p, state.build);
    await writeItemSets([{
      set,
      params: {
        mode: p.mode, role: p.role, me: p.me.id, enemies: p.enemies.map(e => e.id),
        tier: p.rank ? p.rank.tier : null,
      },
    }]);
    msg.className = 'hint ok';
    msg.textContent = `"${set.title}" eklendi. ${isAram() ? 'ARAM\'da' : 'Oyunda'} mağazayı açınca ${p.me.name} için eşya setlerinde görünür; her yeni yamada otomatik güncellenir.`;
    return true;
  } catch (e) {
    msg.className = 'hint err';
    msg.textContent = e.message === 'Failed to fetch'
      ? 'Yerel sunucuya ulaşılamadı — uygulamayı masaüstü kısayolundan aç.' : e.message;
    return false;
  } finally {
    btn.disabled = false;
  }
}

async function importRunes() {
  const r = state.result;
  const msg = $('import-msg');
  const btn = $('import-btn');
  btn.disabled = true;
  msg.className = 'hint';
  msg.textContent = 'Aktarılıyor…';
  try {
    const name = (isAram() ? `ARAM: ${state.me.name}` : `${state.me.name} vs ${state.enemies[0].name}`).slice(0, 22);
    const res = await fetch('/api/runes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-RA': '1' },
      body: JSON.stringify({
        name, primaryStyleId: r.primary.tree.id, subStyleId: r.secondary.tree.id, selectedPerkIds: r.perkIds,
      }),
    }).then(x => x.json());
    msg.className = res.ok ? 'hint ok' : 'hint err';
    msg.textContent = res.ok ? 'Rün sayfası istemciye eklendi ve seçildi.' : res.error;
  } catch (e) {
    msg.className = 'hint err';
    msg.textContent = 'Yerel sunucuya ulaşılamadı — uygulamayı masaüstü kısayolundan aç.';
  } finally {
    btn.disabled = false;
  }
}

// Seçimler tamamlanınca rün sayfası ve eşya seti otomatik eklenir. Art arda gelen seçimler
// sırayla işlenir: eşya setleri okunup geri yazıldığı için aynı anda iki yazma birbirini ezebilir.
let addQueue = Promise.resolve();
function autoAdd() {
  const token = resultToken;
  addQueue = addQueue.then(async () => {
    if (token !== resultToken) return; // bu arada seçim değişti; yenisi sırada
    if (live.inGame) { // maç başladı: rünler artık değişmez
      $('import-msg').textContent = 'Maç başladığı için rünler otomatik eklenmedi.';
      if (isAram()) return; // uygulama maç sırasında açılınca kendiliğinden yazmasın
    } else {
      await importRunes();
      if (token !== resultToken) return;
    }
    await exportItemSet();
  });
}

// ---------- Başlat ----------
async function init() {
  setupRankSelect();
  renderModes();
  renderRoles();
  $('search').oninput = renderGrid;
  $('search').onkeydown = e => {
    if (e.key === 'Enter') { const first = filteredChamps()[0]; if (first) pick(first); }
  };
  $('import-btn').onclick = importRunes;
  $('itemset-btn').onclick = exportItemSet;
  $('restart-btn').onclick = () => {
    reset();
    show('step-mode');
    live.active = false; // canlı seçim sürüyorsa bir sonraki okumada yeniden uygulanır
  };
  renderRank('İstemci kontrol ediliyor…');
  const clientOk = fetchRank();
  try {
    await loadData();
    $('loading').hidden = true;
    show('step-mode');
    pollLive();
  } catch (e) {
    $('loading').textContent = 'Oyun verileri yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.';
    return;
  }
  if (await clientOk) applyPendingPatch();
}

document.querySelectorAll('.step').forEach(s => { s.hidden = true; });
init();

// Uygulama penceresi açık olduğu sürece sunucuya "buradayım" sinyali; kesilince sunucu kapanır.
const ping = () => fetch('/api/ping', { cache: 'no-store' }).catch(() => {});
ping();
setInterval(ping, 5000);
// Rank/lobi değişirse (LP, kuyruk) güncelle; istemci yeni açıldıysa bekleyen yama güncellemesini yap.
const rankKey = () => JSON.stringify(currentRank() && [currentRank().tier, currentRank().division]);
setInterval(async () => {
  const before = rankKey();
  const ok = await fetchRank();
  if (ok && load('ra-pending-patch')) applyPendingPatch();
  // Sonuç ekranı yalnızca rank grubu değiştiyse yeniden hesaplanır (mesajlar silinmesin).
  if (!$('step-result').hidden && !isAram() && rankKey() !== before) showResult();
}, 30000);
