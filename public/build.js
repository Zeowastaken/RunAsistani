// Eşya (build) öneri motoru.
// Çekirdek eşyalar, arketipe uygun aday havuzundan O YAMANIN verileriyle puanlanarak seçilir:
// her stat'ın altın değeri temel eşyaların güncel fiyatından hesaplanır, eşyanın verimi buna göre çıkar.
// Böylece her LoL güncellemesinde (değer/fiyat değişimi, eşya ekleme/kaldırma) build kendiliğinden değişir.
// Durumsal eşyalar rakiplerin hasar tipi, iyileşmesi, dayanıklılığı, patlaması ve kitle kontrolüne göre eklenir.
'use strict';

const BuildEngine = (() => {
  const HEALERS = new Set(('Aatrox Soraka Yuumi Vladimir DrMundo Warwick Sylas Fiddlesticks Swain Briar Olaf Illaoi ' +
    'Samira Nami Sona Seraphine Milio Senna Volibear Trundle Kayn Belveth Viego Udyr Zac Nasus Irelia Darius ' +
    'Gwen Kindred Renata Taric Maokai Sett Elise Ekko Mordekaiser Yorick Rumble Kled Ambessa Aphelios').split(' '));
  const ONHIT = new Set('Vayne KogMaw Kalista Varus Twitch Kaisa Kindred'.split(' '));
  const BATTLE_MAGE = new Set(('Cassiopeia Ryze Vladimir Swain Brand Zyra Karthus Malzahar Rumble Anivia Taliyah ' +
    'Heimerdinger Singed Lillia Fiddlesticks Seraphine AurelionSol Aurora').split(' '));
  const OFFENSIVE = new Set(["Mortal Reminder", "Lord Dominik's Regards", 'Void Staff', 'Morellonomicon',
    'Chempunk Chainsword', "Serylda's Grudge", 'Black Cleaver']);
  const JUGGERNAUT = new Set('Darius Garen Sett Olaf Illaoi Urgot Trundle Volibear Yorick Skarner DrMundo Udyr Ambessa'.split(' '));

  // Arketip başına aday havuzu (soldaki biraz öncelikli). Yamanın değerleri en iyi 3'ü belirler.
  const POOL = {
    crit: ['Yun Tal Wildarrows', 'Infinity Edge', 'Phantom Dancer', 'Navori Flickerblade', 'The Collector',
      'Kraken Slayer', 'Bloodthirster', "Runaan's Hurricane", 'Rapid Firecannon', 'Essence Reaver'],
    onhit: ['Blade of The Ruined King', "Guinsoo's Rageblade", 'Kraken Slayer', "Wit's End", 'Terminus', "Runaan's Hurricane"],
    mageBurst: ["Luden's Echo", 'Shadowflame', "Rabadon's Deathcap", 'Stormsurge', 'Blackfire Torch', 'Malignance', 'Horizon Focus'],
    mageDps: ["Liandry's Torment", "Rylai's Crystal Scepter", "Rabadon's Deathcap", 'Blackfire Torch', 'Riftmaker', 'Cryptbloom'],
    apAssassin: ['Lich Bane', 'Shadowflame', "Rabadon's Deathcap", 'Stormsurge', 'Hextech Rocketbelt', 'Cosmic Drive'],
    adAssassin: ["Youmuu's Ghostblade", 'Hubris', "Serylda's Grudge", 'Profane Hydra', 'Voltaic Cyclosword', 'Axiom Arc', 'Edge of Night'],
    bruiser: ['Trinity Force', 'Black Cleaver', "Sterak's Gage", 'Sundered Sky', 'Eclipse', 'Spear of Shojin', 'Experimental Hexplate'],
    juggernaut: ['Stridebreaker', "Sterak's Gage", "Dead Man's Plate", 'Black Cleaver', "Overlord's Bloodmail", 'Sundered Sky', 'Spear of Shojin'],
    apFighter: ['Riftmaker', "Liandry's Torment", "Zhonya's Hourglass", 'Cosmic Drive', "Nashor's Tooth", "Rabadon's Deathcap"],
    tank: ['Sunfire Aegis', 'Heartsteel', 'Unending Despair', 'Hollow Radiance', "Jak'Sho, The Protean", 'Kaenic Rookern', 'Thornmail'],
    enchanter: ['Moonstone Renewer', 'Ardent Censer', 'Staff of Flowing Water', 'Echoes of Helia', 'Redemption', 'Dawncore', "Shurelya's Battlesong"],
    supTank: ['Locket of the Iron Solari', "Knight's Vow", "Zeke's Convergence", 'Bandlepipes', 'Frozen Heart', 'Redemption'],
  };
  // Arketipe uymayan şampiyonların imza eşyaları (yamada varsa güçlü öncelik alır).
  const CORE_OVERRIDE = {
    Ezreal: ['Manamune', 'Trinity Force', "Serylda's Grudge"],
    Jhin: ['The Collector', 'Infinity Edge', 'Rapid Firecannon'],
    MissFortune: ["Youmuu's Ghostblade", 'The Collector', 'Infinity Edge'],
    Lucian: ['Essence Reaver', 'Navori Flickerblade', 'Infinity Edge'],
    Samira: ['The Collector', 'Infinity Edge', 'Bloodthirster'],
    Kaisa: ['Kraken Slayer', "Nashor's Tooth", "Guinsoo's Rageblade"],
    Kayle: ["Nashor's Tooth", "Guinsoo's Rageblade", "Rabadon's Deathcap"],
    Gwen: ["Nashor's Tooth", 'Riftmaker', "Rabadon's Deathcap"],
    Nasus: ['Trinity Force', 'Iceborn Gauntlet', "Sterak's Gage"],
    Ryze: ["Archangel's Staff", 'Rod of Ages', "Rabadon's Deathcap"],
    Kassadin: ['Rod of Ages', 'Lich Bane', "Rabadon's Deathcap"],
    Vladimir: ['Riftmaker', 'Cosmic Drive', "Rabadon's Deathcap"],
    Jax: ['Trinity Force', 'Blade of The Ruined King', "Sterak's Gage"],
    Fiora: ['Ravenous Hydra', 'Trinity Force', "Death's Dance"],
    Riven: ['Eclipse', 'Profane Hydra', "Death's Dance"],
    Yasuo: ['Phantom Dancer', 'Infinity Edge', 'Bloodthirster'],
    Yone: ['Phantom Dancer', 'Infinity Edge', 'Blade of The Ruined King'],
    Tryndamere: ['Navori Flickerblade', 'Infinity Edge', 'Blade of The Ruined King'],
    MasterYi: ['Blade of The Ruined King', "Guinsoo's Rageblade", "Wit's End"],
    Belveth: ['Blade of The Ruined King', "Guinsoo's Rageblade", "Sterak's Gage"],
    Pyke: ["Youmuu's Ghostblade", 'Umbral Glaive', 'Axiom Arc'],
    Sylas: ['Hextech Rocketbelt', 'Shadowflame', "Rabadon's Deathcap"],
    Ekko: ['Hextech Rocketbelt', 'Shadowflame', "Rabadon's Deathcap"],
    Katarina: ["Nashor's Tooth", 'Shadowflame', "Rabadon's Deathcap"],
  };

  // Arketip başına stat ağırlıkları (1 = tam değer).
  const WEIGHTS = {
    crit: { AD: 1, CRIT: 1, AS: 1, LS: 0.6, MS: 0.4, MSP: 0.4, APEN: 0.8, LETH: 0.3 },
    onhit: { AS: 1, AD: 0.9, LS: 0.6, MS: 0.4, MSP: 0.4, HP: 0.3, AP: 0.4, CRIT: 0.2, MR: 0.3 },
    mageBurst: { AP: 1, AH: 0.8, MPEN: 1, MANA: 0.4, HP: 0.2, MS: 0.3, MSP: 0.3 },
    mageDps: { AP: 1, HP: 0.6, AH: 0.7, MPEN: 0.8, MANA: 0.3 },
    apAssassin: { AP: 1, MPEN: 1, AH: 0.6, MS: 0.5, MSP: 0.5, HP: 0.3, AR: 0.3 },
    adAssassin: { AD: 1, LETH: 1, AH: 0.8, MS: 0.5, MSP: 0.5, APEN: 0.6 },
    bruiser: { AD: 1, HP: 0.9, AH: 0.9, AR: 0.5, MR: 0.5, AS: 0.4, OMNI: 0.6, MS: 0.4, MSP: 0.4, TEN: 0.4 },
    juggernaut: { AD: 0.9, HP: 1, AR: 0.7, MR: 0.6, AH: 0.7, MS: 0.5, MSP: 0.5, TEN: 0.5 },
    apFighter: { AP: 1, HP: 0.8, AH: 0.7, OMNI: 0.6, AR: 0.4, MR: 0.4, MPEN: 0.6, AS: 0.3 },
    tank: { HP: 1, AR: 1, MR: 1, AH: 0.7, HREG: 0.4, TEN: 0.5, MS: 0.4, MSP: 0.4 },
    enchanter: { AP: 0.5, HSP: 1, AH: 1, MREG: 0.8, MANA: 0.4, HP: 0.4, MS: 0.4, MSP: 0.4 },
    supTank: { HP: 1, AR: 0.9, MR: 0.9, AH: 1, MS: 0.4, MSP: 0.4, HREG: 0.3 },
  };

  // ---------- Yama verisinden stat ve altın değerleri ----------
  const STAT_NAMES = {
    'Attack Damage': 'AD', 'Ability Power': 'AP', 'Health': 'HP', 'Armor': 'AR', 'Magic Resist': 'MR',
    'Attack Speed': 'AS', 'Critical Strike Chance': 'CRIT', 'Ability Haste': 'AH', 'Mana': 'MANA',
    'Lethality': 'LETH', 'Magic Penetration': 'MPEN', 'Armor Penetration': 'APEN', 'Life Steal': 'LS',
    'Move Speed': 'MS', 'Movement Speed': 'MS', 'Omnivamp': 'OMNI', 'Heal and Shield Power': 'HSP',
    'Tenacity': 'TEN', 'Base Health Regen': 'HREG', 'Health Regen': 'HREG', 'Base Mana Regen': 'MREG', 'Mana Regen': 'MREG',
  };
  const statCache = new WeakMap();
  function parseStats(it) {
    if (statCache.has(it)) return statCache.get(it);
    const out = {};
    const block = (it.description || '').match(/<stats>([\s\S]*?)<\/stats>/);
    if (block) {
      const re = /<attention>\s*([\d.]+)(%?)\s*<\/attention>\s*([^<]+)/g;
      let m;
      while ((m = re.exec(block[1]))) {
        let key = STAT_NAMES[m[3].trim()];
        if (!key) continue;
        if (key === 'MS' && m[2]) key = 'MSP';
        out[key] = (out[key] || 0) + parseFloat(m[1]);
      }
    }
    statCache.set(it, out);
    return out;
  }

  function statGoldValues(itemsEn) {
    // Varsayılanlar: veri çözülemezse kullanılır.
    const v = { AD: 35, AP: 20, HP: 2.67, AR: 20, MR: 18, AS: 25, CRIT: 40, AH: 50, MANA: 1.4, LETH: 30, MPEN: 46,
      APEN: 42, LS: 37.5, MS: 12, MSP: 40, OMNI: 40, HSP: 60, TEN: 15, HREG: 3, MREG: 4 };
    const base = name => {
      const e = Object.entries(itemsEn).find(([id, i]) => i.name === name && +id < 10000);
      return e ? e[1] : null;
    };
    const direct = (name, key) => {
      const it = base(name); const s = it && parseStats(it);
      if (s && s[key]) v[key] = it.gold.total / s[key];
    };
    const derived = (name, key) => {
      const it = base(name); if (!it) return;
      const s = parseStats(it); if (!s[key]) return;
      let rest = it.gold.total;
      for (const k in s) if (k !== key) rest -= (v[k] || 0) * s[k];
      if (rest > 0) v[key] = rest / s[key];
    };
    direct('Long Sword', 'AD'); direct('Amplifying Tome', 'AP'); direct('Ruby Crystal', 'HP');
    direct('Cloth Armor', 'AR'); direct('Null-Magic Mantle', 'MR'); direct('Dagger', 'AS');
    direct('Cloak of Agility', 'CRIT'); direct('Sapphire Crystal', 'MANA'); direct('Boots', 'MS');
    direct('Rejuvenation Bead', 'HREG'); direct('Faerie Charm', 'MREG');
    derived("Caulfield's Warhammer", 'AH'); derived('Serrated Dirk', 'LETH'); derived('Vampiric Scepter', 'LS');
    derived('Last Whisper', 'APEN'); derived('Blighting Jewel', 'MPEN');
    return v;
  }

  // Eşya kimliği seçimi: aynı adlı birden çok kayıt varsa normal (4 haneli) kimlik,
  // sonra moda özel varyant tercih edilir; eski oyun modlarının 77xxxx kayıtları en sona kalır.
  function idRank(id) { return +id < 10000 ? 0 : String(id).startsWith('77') ? 2 : 1; }

  function makeResolver(itemsEn, itemsTr, map) {
    const byName = {};
    for (const [id, it] of Object.entries(itemsEn)) {
      if (!it.maps || !it.maps[map] || !it.gold || !it.gold.purchasable) continue;
      if (idRank(id) === 2) continue; // 77xxxx: eski/özel mod eşyaları, normal ARAM'da yok
      const cur = byName[it.name];
      if (!cur || idRank(id) < idRank(cur) || (idRank(id) === idRank(cur) && +id < +cur)) byName[it.name] = id;
    }
    const fromId = id => {
      const en = itemsEn[id]; if (!en) return null;
      const tr = itemsTr[id] || en;
      return { id: +id, name: tr.name, gold: tr.gold.total, desc: tr.plaintext || '', image: tr.image.full, en };
    };
    const resolve = name => (byName[name] ? fromId(byName[name]) : null);
    resolve.fromId = fromId;
    return resolve;
  }

  // ---------- Durumsal eşyalar ----------
  function situational(arch, f) {
    const L = [];
    // add: rakibe özel koşullu eşya (threat); fill: koşulsuz genel doldurma
    const add = (cond, item, why) => { if (cond) L.push({ item, why, threat: true }); };
    const fill = (item, why) => L.push({ item, why, threat: false });
    switch (arch) {
      case 'crit': case 'onhit':
        add(f.ccHeavy, 'Mercurial Scimitar', `${f.ccNames} kitle kontrolünü kırmak için.`);
        add(f.adBurst, 'Guardian Angel', `${f.adBurstNames} seni bir kombo ile indirebilir — ikinci can.`);
        add(f.apBurst, arch === 'onhit' ? "Wit's End" : 'Maw of Malmortius', `${f.apBurstNames} büyü patlamasına karşı.`);
        add(f.healers, 'Mortal Reminder', `${f.healerNames} iyileşmesini keser.`);
        add(f.tanky, "Lord Dominik's Regards", `${f.tankyNames} zırhını deler.`);
        fill('Bloodthirster', 'Can çalma ve kalkan; geç oyun hayatta kalma.');
        fill("Lord Dominik's Regards", 'Geç oyun zırh delme.');
        fill('Guardian Angel', 'Takım savaşlarında ikinci şans.');
        break;
      case 'mageBurst': case 'mageDps': case 'apAssassin':
        add(f.adBurst || f.adHeavy, "Zhonya's Hourglass", `${f.adBurstNames || f.adNames} fiziksel hasarına karşı zırh + aktif.`);
        add(f.apBurst || f.ccHeavy, "Banshee's Veil", `${f.apBurstNames || f.ccNames} yeteneklerini kalkanla engeller.`);
        add(f.healers, 'Morellonomicon', `${f.healerNames} iyileşmesini keser.`);
        add(f.tanky, 'Void Staff', `${f.tankyNames} büyü direncini deler.`);
        fill('Void Staff', 'Geç oyunda büyü direnci delme.');
        fill("Zhonya's Hourglass", 'Takım savaşlarında güvenlik.');
        fill("Banshee's Veil", 'Ek güvenlik.');
        break;
      case 'adAssassin':
        add(f.ccHeavy || f.burst, 'Edge of Night', `${f.ccNames || f.burstNames} karşısında büyü kalkanı.`);
        add(f.apBurst, 'Maw of Malmortius', `${f.apBurstNames} büyü patlamasına karşı.`);
        add(f.healers, 'Chempunk Chainsword', `${f.healerNames} iyileşmesini keser.`);
        add(f.tanky, "Lord Dominik's Regards", `${f.tankyNames} zırhını deler.`);
        fill('Edge of Night', 'Kritik bir yeteneği engelleyen kalkan.');
        fill('Axiom Arc', 'Ulti bekleme süresini düşürür.');
        fill('Guardian Angel', 'Geç oyun güvenlik.');
        break;
      case 'bruiser': case 'juggernaut':
        add(f.adHeavy || f.adBurst, "Death's Dance", `${f.adNames} fiziksel hasarını zamana yayar.`);
        add(f.apHeavy || f.apBurst, arch === 'bruiser' ? 'Maw of Malmortius' : 'Spirit Visage', `${f.apNames} büyü hasarına karşı.`);
        add(f.healers, 'Chempunk Chainsword', `${f.healerNames} iyileşmesini keser.`);
        add(f.tanky, arch === 'bruiser' ? "Serylda's Grudge" : 'Black Cleaver', `${f.tankyNames} zırhını azaltır.`);
        fill("Death's Dance", 'Hayatta kalma.');
        fill('Spirit Visage', 'Büyü direnci ve iyileşme gücü.');
        fill('Guardian Angel', 'Geç oyun güvenlik.');
        break;
      case 'apFighter':
        add(f.adHeavy || f.adBurst, "Zhonya's Hourglass", `${f.adNames} fiziksel hasarına karşı.`);
        add(f.apHeavy || f.apBurst, 'Spirit Visage', `${f.apNames} büyü hasarına karşı.`);
        add(f.healers, 'Morellonomicon', `${f.healerNames} iyileşmesini keser.`);
        add(f.tanky, 'Void Staff', `${f.tankyNames} büyü direncini deler.`);
        fill("Rabadon's Deathcap", 'Geç oyun güç artışı.');
        fill('Void Staff', 'Büyü direnci delme.');
        fill('Spirit Visage', 'Hayatta kalma.');
        break;
      case 'tank':
        add(f.apHeavy || f.apBurst, 'Force of Nature', `${f.apNames} büyü hasarına karşı.`);
        add(f.critCarry, "Randuin's Omen", `${f.critNames} kritik vuruşlarını azaltır.`);
        add(f.healers || f.adHeavy, 'Thornmail', f.healers ? `${f.healerNames} iyileşmesini keser.` : `${f.adNames} temel saldırılarına karşı.`);
        add(f.adHeavy, 'Frozen Heart', 'Saldırı hızı yavaşlatma ve zırh.');
        fill("Jak'Sho, The Protean", 'Uzun savaşlarda karma direnç.');
        fill('Spirit Visage', 'Büyü direnci ve iyileşme.');
        fill("Warmog's Armor", 'Geç oyun can.');
        break;
      case 'enchanter':
        add(f.ccHeavy, "Mikael's Blessing", `${f.ccNames} kitle kontrolünü takım arkadaşından temizler.`);
        add(f.burst, 'Locket of the Iron Solari', `${f.burstNames} patlamasına karşı takım kalkanı.`);
        fill('Redemption', 'Takım savaşlarında alan iyileştirmesi.');
        fill("Mikael's Blessing", 'Kitle kontrolü temizleme.');
        fill('Imperial Mandate', 'Hasar desteği.');
        break;
      case 'supTank':
        add(f.apHeavy || f.apBurst, 'Abyssal Mask', `${f.apNames} büyü hasarına karşı.`);
        add(f.healers || f.adHeavy, 'Thornmail', f.healers ? `${f.healerNames} iyileşmesini keser.` : `${f.adNames} saldırılarına karşı.`);
        add(f.adHeavy, 'Frozen Heart', 'Saldırı hızı yavaşlatma.');
        fill('Redemption', 'Takım iyileştirmesi.');
        fill('Frozen Heart', 'Zırh ve yavaşlatma aurası.');
        break;
    }
    return L;
  }

  function archetype(p, role) {
    if (role === 'SUPPORT' && p.marksman) return 'crit';
    if (role === 'SUPPORT') {
      if (p.tags[0] === 'Mage') return BATTLE_MAGE.has(p.id) ? 'mageDps' : 'mageBurst';
      if (p.tags.includes('Tank') || p.melee) return 'supTank';
      return 'enchanter';
    }
    if (p.marksman && p.tags[0] === 'Marksman') return ONHIT.has(p.id) ? 'onhit' : 'crit';
    if (p.tags[0] === 'Tank') return 'tank';
    if (p.tags[0] === 'Mage' || (p.mage && p.ap && !p.fighter && !p.assassin)) return BATTLE_MAGE.has(p.id) ? 'mageDps' : 'mageBurst';
    if (p.assassin && p.tags[0] === 'Assassin') return p.ap ? 'apAssassin' : 'adAssassin';
    if (p.ap) return 'apFighter';
    if (JUGGERNAUT.has(p.id)) return 'juggernaut';
    if (p.assassin) return p.ap ? 'apAssassin' : 'adAssassin';
    return 'bruiser';
  }

  // Bu yamanın değerleriyle çekirdek 3 eşyayı seç.
  function chooseCore(arch, meId, resolve, gv, newIds, f) {
    const w = { ...(WEIGHTS[arch] || {}) };
    // Savunma statları rakibin hasar tipine göre: tamamen fiziksel rakibe büyü direnci daha az değerli (ve tersi).
    if (f && f.adHeavy && !f.apHeavy && w.MR) w.MR *= 0.4;
    if (f && f.apHeavy && !f.adHeavy && w.AR) w.AR *= 0.4;
    const efficiency = (it, weights) => {
      const s = parseStats(it.en);
      let val = 0;
      for (const k in s) val += (weights ? (weights[k] || 0) : 1) * (gv[k] || 0) * s[k];
      return it.gold > 0 ? val / it.gold : 0;
    };
    const override = CORE_OVERRIDE[meId] || [];
    const names = [...override, ...POOL[arch]].filter((n, i, a) => a.indexOf(n) === i);
    const cands = [];
    names.forEach((n, i) => {
      const it = resolve(n); if (!it || cands.some(c => c.id === it.id)) return;
      const fit = efficiency(it, w);
      const bonus = override.includes(n) ? 0.25 : Math.max(0, 0.08 - 0.012 * (i - override.length));
      cands.push({ ...it, fit, eff: efficiency(it, null), total: fit + bonus, isNew: false });
    });
    // Bu yamada eklenen tamamlanmış eşyalar arketipe en az mevcut en iyi aday kadar uyuyorsa aday olur.
    const bestFit = Math.max(0, ...cands.map(c => c.fit));
    for (const id of newIds || []) {
      const it = resolve.fromId(id);
      if (!it || cands.some(c => c.id === it.id)) continue;
      const en = it.en;
      if ((en.into && en.into.length) || it.gold < 2200 || (en.tags || []).includes('Boots') || (en.tags || []).includes('Consumable')) continue;
      const fit = efficiency(it, w);
      if (fit >= bestFit && fit > 0) cands.push({ ...it, fit, eff: efficiency(it, null), total: fit, isNew: true });
    }
    return cands.sort((a, b) => b.total - a.total).map(c => ({
      item: c.name, resolved: c,
      why: c.isNew ? `Bu yamada yeni eşya; stat değeri bu tarza çok uygun (verim %${Math.round(c.eff * 100)}).`
        : override.includes(c.en.name) ? `Şampiyona özel eşya (bu yamada verim %${Math.round(c.eff * 100)}).`
        : `Bu yamanın değerleriyle en iyi seçeneklerden (verim %${Math.round(c.eff * 100)}).`,
    }));
  }

  function starter(arch, role, me, f) {
    if (role === 'SUPPORT') return { items: ['World Atlas', 'Health Potion'], why: 'Destek görev eşyası; görevi tamamlayınca otomatik yükselir.' };
    if (role === 'JUNGLE') {
      const pet = ['tank', 'juggernaut'].includes(arch) ? 'Mosstomper Seedling'
        : ['adAssassin', 'apAssassin', 'onhit', 'crit'].includes(arch) ? 'Gustwalker Hatchling' : 'Scorchclaw Pup';
      return { items: [pet, 'Health Potion'], why: 'Orman yoldaşı; oyun tarzına göre seçildi.' };
    }
    if (['mageBurst', 'mageDps', 'apAssassin', 'apFighter'].includes(arch) || me.enchanter) {
      return { items: ["Doran's Ring", 'Health Potion', 'Health Potion'], why: 'Mana yenilemesi ve erken büyü gücü.' };
    }
    if (me.melee && f.poke) return { items: ["Doran's Shield", 'Health Potion'], why: `${f.pokeNames} dürtmesine karşı can yenilemesi.` };
    if (arch === 'tank') return { items: ["Doran's Shield", 'Health Potion'], why: 'Koridorda dayanıklılık.' };
    return { items: ["Doran's Blade", 'Health Potion'], why: 'Erken hasar ve can çalma.' };
  }

  // ARAM başlangıcı: ilk çekirdek eşyanın parçalarından başlangıç altınına sığanlar.
  function aramStarter(first, resolve, budget = 1400) {
    const items = [];
    let left = budget;
    const parts = ((first && first.en.from) || []).map(id => resolve.fromId(id))
      .filter(it => it && idRank(it.id) !== 2 && it.en.maps && it.en.maps['12']).sort((a, b) => b.gold - a.gold);
    for (const p of parts) if (p.gold <= left) { items.push(p); left -= p.gold; }
    const pot = resolve('Health Potion');
    for (let i = 0; pot && i < 2 && left >= pot.gold; i++) { items.push(pot); left -= pot.gold; }
    return { items, why: first ? `ARAM başlangıç altınıyla ${first.name} parçalarına yatırım.` : 'ARAM başlangıcı.' };
  }

  function boots(arch, f) {
    if (['crit', 'onhit'].includes(arch)) return { item: "Berserker's Greaves", why: 'Saldırı hızı.' };
    if (['enchanter', 'adAssassin'].includes(arch)) return { item: 'Ionian Boots of Lucidity', why: 'Yetenek ve büyü bekleme süreleri.' };
    if (['mageBurst', 'mageDps', 'apAssassin'].includes(arch)) return { item: "Sorcerer's Shoes", why: 'Büyü delme.' };
    if (f.apHeavy || f.ccHeavy || (f.ccCount && !f.adHeavy)) return { item: "Mercury's Treads", why: `${f.ccNames || f.apNames} karşısında büyü direnci ve direnç.` };
    return { item: 'Plated Steelcaps', why: `${f.adNames || 'Karışık hasar'} karşısında zırh.` };
  }

  // Rakiplere karşı mantıklı karşı eşyalar (OP.GG seçenekleri arasından seçim yaparken kullanılır).
  function counterItems({ role, me, enemies, elo, aram, itemsEn, itemsTr }) {
    const resolve = makeResolver(itemsEn, itemsTr, aram ? '12' : '11');
    const f = threatFlags(enemies, elo);
    return situational(archetype(me, role), f).filter(s => s.threat)
      .map(s => ({ ...resolve(s.item), why: s.why })).filter(x => x.id);
  }

  function threatFlags(enemies, elo) {
    const names = list => list.map(e => e.name).join(' ve ');
    const ads = enemies.filter(e => !e.ap), aps = enemies.filter(e => e.ap);
    const heal = enemies.filter(e => HEALERS.has(e.id)), tanks = enemies.filter(e => e.tanky);
    const apB = enemies.filter(e => e.burst && e.ap), adB = enemies.filter(e => e.burst && !e.ap);
    const ccs = enemies.filter(e => e.cc), crit = enemies.filter(e => e.marksman), pokes = enemies.filter(e => e.poke);
    return {
      adHeavy: ads.length > 0 && ads.length >= aps.length, adNames: names(ads),
      apHeavy: aps.length > 0 && aps.length >= ads.length, apNames: names(aps),
      healers: heal.length > 0, healerNames: names(heal),
      tanky: tanks.length > 0, tankyNames: names(tanks),
      apBurst: apB.length > 0, apBurstNames: names(apB),
      adBurst: adB.length > 0, adBurstNames: names(adB),
      burst: apB.length + adB.length > 0, burstNames: names([...apB, ...adB]),
      ccCount: ccs.length, ccHeavy: ccs.length >= 2 || (ccs.length >= 1 && elo === 'high'), ccNames: names(ccs),
      critCarry: crit.length > 0, critNames: names(crit),
      poke: pokes.length > 0, pokeNames: names(pokes),
    };
  }

  function recommend({ role, me, enemies, elo, aram, itemsEn, itemsTr, newIds }) {
    const resolve = makeResolver(itemsEn, itemsTr, aram ? '12' : '11');
    const gv = statGoldValues(itemsEn);
    const names = list => list.map(e => e.name).join(' ve ');
    const ads = enemies.filter(e => !e.ap), aps = enemies.filter(e => e.ap);
    const heal = enemies.filter(e => HEALERS.has(e.id)), tanks = enemies.filter(e => e.tanky);
    const apB = enemies.filter(e => e.burst && e.ap), adB = enemies.filter(e => e.burst && !e.ap);
    const ccs = enemies.filter(e => e.cc), crit = enemies.filter(e => e.marksman), pokes = enemies.filter(e => e.poke);
    const f = {
      adHeavy: ads.length > 0 && ads.length >= aps.length, adNames: names(ads),
      apHeavy: aps.length > 0 && aps.length >= ads.length, apNames: names(aps),
      healers: heal.length > 0, healerNames: names(heal),
      tanky: tanks.length > 0, tankyNames: names(tanks),
      apBurst: apB.length > 0, apBurstNames: names(apB),
      adBurst: adB.length > 0, adBurstNames: names(adB),
      burst: apB.length + adB.length > 0, burstNames: names([...apB, ...adB]),
      ccCount: ccs.length, ccHeavy: ccs.length >= 2 || (ccs.length >= 1 && elo === 'high'), ccNames: names(ccs),
      critCarry: crit.length > 0, critNames: names(crit),
      poke: pokes.length > 0, pokeNames: names(pokes),
    };

    const arch = archetype(me, role);
    const ranked = chooseCore(arch, me.id, resolve, gv, newIds, f);
    const core = ranked.slice(0, 3);
    const extra = ranked.slice(3); // dizi kısa kalırsa sıradaki en verimli adaylar
    const sit = situational(arch, f);
    const st = aram ? aramStarter(core[0] && core[0].resolved, resolve) : starter(arch, role, me, f);
    const bt = boots(arch, f);

    // Sıra: çekirdek 1 → bot → çekirdek 2 → (tehlikede savunma | çekirdek 3) → durumsal…
    // Rank: düşük elo'da savunma geç (5.), yüksek elo'da erken (3.) alınır.
    const used = new Set();
    const seq = [];
    const push = (x, tag) => {
      const it = x && (x.resolved || resolve(x.item));
      if (!it || used.has(it.id)) return false;
      used.add(it.id);
      const { en, ...plain } = it;
      seq.push({ ...plain, why: x.why, tag });
      return true;
    };
    // Acil = rakibe özel savunma eşyası (iyileşme kesme / delme eşyaları değil).
    const urgent = sit.find(s => s.threat && !OFFENSIVE.has(s.item));
    const earlyDefense = !aram && !!urgent && elo !== 'low' && (elo === 'high' || f.burst || f.ccHeavy);

    push(core[0], 'Çekirdek');
    push(bt, 'Bot');
    push(core[1], 'Çekirdek');
    if (earlyDefense) push(urgent, 'Erken durumsal');
    push(core[2], 'Çekirdek');
    for (const s of sit) { if (seq.length >= 6) break; push(s, 'Durumsal'); }
    for (const x of extra) { if (seq.length >= 6) break; push(x, 'Ek'); }
    // Sıraya girmeyen durumsal eşyalar: oyun içi sette "gerekirse" satırı olarak gösterilir.
    const alternatives = sit.map(s => resolve(s.item)).filter(it => it && !used.has(it.id))
      .filter((it, i, a) => a.findIndex(x => x.id === it.id) === i)
      .map(({ en, ...plain }) => plain);

    const note = aram
      ? 'ARAM: rakipler belli olmadığı için bu yamanın değerlerine göre en güçlü genel dizilim.'
      : {
        low: 'Düşük elo: hasar eşyaları önce, savunma sonraya bırakıldı — maçlar skorla kazanılır.',
        mid: 'Orta elo: çekirdek eşyalar önce, ardından rakibe göre durumsal eşyalar.',
        high: 'Yüksek elo: rakibin ana tehdidine karşı savunma eşyası erkene çekildi.',
      }[elo];

    return {
      archetype: arch,
      starter: { items: st.items.map(x => (typeof x === 'string' ? resolve(x) : x)).filter(Boolean).map(({ en, ...p }) => p), why: st.why },
      sequence: seq,
      alternatives,
      note: earlyDefense ? 'Tehlikeli eşleşme: 3. eşya olarak savunma eşyası öne alındı. ' + note : note,
    };
  }

  return { recommend, counterItems, parseStats, statGoldValues };
})();
