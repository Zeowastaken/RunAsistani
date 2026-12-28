// Rün öneri motoru.
// Anahtar taş (keystone) şampiyona göre seçilir; rakip(ler) ve rank, yedek anahtar taşı,
// küçük rünleri, ikincil ağacı ve istatistik parçalarını belirler.
'use strict';

const RuneEngine = (() => {
  // "Şampiyon:AnaKeystone/GüvenliKeystone" — güvenli olan, tehlikeli eşleşmelerde kullanılır.
  // "Şampiyon@ROL:..." o role özeldir.
  const KEYSTONE_TABLE = `
    Aatrox:Conqueror Ahri:Electrocute/FleetFootwork Akali:Conqueror Akshan:PressTheAttack/FleetFootwork
    Alistar:Aftershock Ambessa:Conqueror Amumu:Aftershock Anivia:ArcaneComet/PhaseRush Annie:Electrocute
    Aphelios:LethalTempo Ashe:LethalTempo AurelionSol:ArcaneComet Aurora:Electrocute/PhaseRush
    Azir:LethalTempo/FleetFootwork Bard:GlacialAugment/Guardian Belveth:LethalTempo Blitzcrank:Aftershock
    Brand:DarkHarvest/ArcaneComet Braum:Guardian Briar:Conqueror Caitlyn:LethalTempo/FleetFootwork
    Camille:Conqueror/GraspOfTheUndying Cassiopeia:Conqueror/PhaseRush Chogath:GraspOfTheUndying
    Corki:FleetFootwork Darius:Conqueror/PhaseRush Diana:Electrocute DrMundo:GraspOfTheUndying/Conqueror
    Draven:LethalTempo Ekko:Electrocute Elise:Electrocute Evelynn:Electrocute Ezreal:FirstStrike/FleetFootwork
    Fiddlesticks:DarkHarvest Fiora:Conqueror/GraspOfTheUndying Fizz:Electrocute Galio:Aftershock
    Gangplank:FirstStrike/GraspOfTheUndying Garen:Conqueror/PhaseRush Gnar:LethalTempo/GraspOfTheUndying
    Gragas:GraspOfTheUndying/PhaseRush Graves:FleetFootwork Gwen:Conqueror Hecarim:Conqueror/PhaseRush
    Heimerdinger:ArcaneComet Hwei:ArcaneComet Illaoi:GraspOfTheUndying/Conqueror Irelia:Conqueror
    Ivern:SummonAery Janna:SummonAery JarvanIV:Conqueror Jax:LethalTempo/GraspOfTheUndying Jayce:FirstStrike
    Jhin:FleetFootwork Jinx:LethalTempo/FleetFootwork Kaisa:LethalTempo Kalista:LethalTempo Karma:SummonAery
    Karthus:DarkHarvest Kassadin:FleetFootwork Katarina:Electrocute Kayle:LethalTempo/FleetFootwork
    Kayn:Conqueror Kennen:Electrocute/PhaseRush Khazix:Electrocute Kindred:LethalTempo Kled:Conqueror/GraspOfTheUndying
    KogMaw:LethalTempo/FleetFootwork KSante:GraspOfTheUndying Leblanc:Electrocute LeeSin:Conqueror Leona:Aftershock
    Lillia:Conqueror/PhaseRush Lissandra:Electrocute Lucian:PressTheAttack/FleetFootwork Lulu:SummonAery
    Lux:ArcaneComet/SummonAery Malphite:GraspOfTheUndying Malzahar:ArcaneComet Maokai:Aftershock
    MasterYi:LethalTempo Mel:ArcaneComet Milio:SummonAery MissFortune:PressTheAttack/FleetFootwork
    MonkeyKing:Conqueror Mordekaiser:Conqueror/GraspOfTheUndying Morgana:SummonAery Naafiri:Electrocute
    Nami:SummonAery Nasus:Conqueror/FleetFootwork Nautilus:Aftershock Neeko:Electrocute Nidalee:Electrocute
    Nilah:LethalTempo Nocturne:Conqueror Nunu:PhaseRush Olaf:Conqueror Orianna:SummonAery/PhaseRush
    Ornn:GraspOfTheUndying/PhaseRush Pantheon:Conqueror Poppy:GraspOfTheUndying Pyke:HailOfBlades
    Qiyana:Electrocute Quinn:PressTheAttack/FleetFootwork Rakan:Guardian Rammus:Aftershock RekSai:Conqueror
    Rell:Aftershock Renata:Guardian Renekton:Conqueror Rengar:Electrocute Riven:Conqueror
    Rumble:ArcaneComet/PhaseRush Ryze:PhaseRush Samira:Conqueror Sejuani:Aftershock Senna:Guardian
    Seraphine:SummonAery Sett:Conqueror/GraspOfTheUndying Shaco:DarkHarvest Shen:GraspOfTheUndying
    Shyvana:Conqueror Singed:PhaseRush Sion:GraspOfTheUndying Sivir:LethalTempo/FleetFootwork
    Skarner:Aftershock Smolder:FleetFootwork Sona:SummonAery Soraka:SummonAery Swain:Conqueror Sylas:Conqueror
    Syndra:Electrocute TahmKench:GraspOfTheUndying Taliyah:Conqueror Talon:Electrocute Taric:Guardian
    Teemo:PressTheAttack/FleetFootwork Thresh:Aftershock Tristana:LethalTempo Trundle:Conqueror
    Tryndamere:LethalTempo TwistedFate:FirstStrike Twitch:LethalTempo Udyr:Conqueror Urgot:Conqueror/PhaseRush
    Varus:LethalTempo/FleetFootwork Vayne:LethalTempo/FleetFootwork Veigar:ArcaneComet Velkoz:ArcaneComet
    Vex:Electrocute Vi:Conqueror Viego:Conqueror Viktor:FirstStrike/PhaseRush Vladimir:PhaseRush
    Volibear:Conqueror Warwick:LethalTempo Xayah:LethalTempo Xerath:ArcaneComet XinZhao:LethalTempo
    Yasuo:LethalTempo Yone:LethalTempo Yorick:Conqueror/GraspOfTheUndying Yuumi:SummonAery Zac:Aftershock
    Zed:Electrocute Zeri:LethalTempo/FleetFootwork Ziggs:ArcaneComet Zilean:SummonAery Zoe:Electrocute
    Zyra:DarkHarvest/ArcaneComet
    Pantheon@SUPPORT:HailOfBlades Poppy@SUPPORT:Aftershock Poppy@JUNGLE:Aftershock Sett@SUPPORT:Aftershock
    Swain@SUPPORT:GlacialAugment Malphite@SUPPORT:Aftershock Warwick@TOP:GraspOfTheUndying/PhaseRush
    Gragas@JUNGLE:PhaseRush Karma@TOP:PhaseRush Taliyah@MID:Electrocute Galio@MID:Electrocute/Aftershock
  `;

  const KEYSTONES = {};
  for (const tok of KEYSTONE_TABLE.trim().split(/\s+/)) {
    const [who, ks] = tok.split(':');
    const [main, safe] = ks.split('/');
    KEYSTONES[who] = { main, safe };
  }

  const HARD_CC = new Set(('Leona Nautilus Blitzcrank Thresh Pyke Rell Alistar Rakan Amumu Malphite Sejuani Maokai ' +
    'Lissandra Morgana Ashe Annie Zac Rammus Skarner Vi Warwick Galio Braum TahmKench Poppy Sion Ornn Camille Lux ' +
    'Neeko Seraphine Zyra Varus Taric Gragas Nunu Cassiopeia Syndra Kennen Nami Janna Bard Elise Jax Renekton ' +
    'Leblanc Ahri Veigar Xerath Twisted TwistedFate Ksante KSante Pantheon Sett Mordekaiser Volibear Hecarim ' +
    'JarvanIV LeeSin Shen Chogath Fiddlesticks Lillia Rell Milio Renata').split(' '));
  const POKE = new Set(('Xerath Velkoz Ziggs Lux Jayce Zoe Hwei Karma Varus Ezreal Caitlyn Jhin Teemo Heimerdinger ' +
    'Nidalee Brand Zyra Seraphine Kennen Kayle Quinn Gangplank Corki Zilean Senna Mel Smolder KogMaw Sona Lulu ' +
    'Anivia Cassiopeia Syndra Orianna Viktor Malzahar Azir AurelionSol Vayne Akshan Rumble Vladimir Swain').split(' '));
  const BURST = new Set(('Annie Syndra Veigar Lux Zoe Vex Ahri Brand Hwei Neeko Mel Pantheon Draven Samira Tristana ' +
    'Leblanc Fizz Kassadin Diana Ekko Lissandra Orianna Xerath Velkoz Pyke Rengar Khazix Zed Talon Qiyana ' +
    'Naafiri Evelynn Katarina Akali Sylas Elise Nidalee Kennen Gragas Renekton Darius Riven').split(' '));

  const TIER_ORDER = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
  const TIER_TR = {
    IRON: 'Demir', BRONZE: 'Bronz', SILVER: 'Gümüş', GOLD: 'Altın', PLATINUM: 'Platin', EMERALD: 'Zümrüt',
    DIAMOND: 'Elmas', MASTER: 'Ustalık', GRANDMASTER: 'Büyük Usta', CHALLENGER: 'Challenger',
  };

  const SHARD_URL = 'https://raw.communitydragon.org/latest/game/assets/perks/statmods/';
  const SHARDS = {
    5008: { name: 'Uyarlanır Güç', icon: 'statmodsadaptiveforceicon.png' },
    5005: { name: 'Saldırı Hızı', icon: 'statmodsattackspeedicon.png' },
    5007: { name: 'Yetenek Hızı', icon: 'statmodscdrscalingicon.png' },
    5010: { name: 'Hareket Hızı', icon: 'statmodsmovementspeedicon.png' },
    5001: { name: 'Artan Can', icon: 'statmodshealthscalingicon.png' },
    5011: { name: 'Can (+65)', icon: 'statmodshealthplusicon.png' },
    5013: { name: 'Direnç ve Yavaşlatma Direnci', icon: 'statmodstenacityicon.png' },
  };
  for (const id in SHARDS) SHARDS[id].iconUrl = SHARD_URL + SHARDS[id].icon;

  function eloBracket(rank) {
    if (!rank || !rank.tier) return { key: 'mid', idx: -1, label: 'Ranksız (orta seviye varsayıldı)' };
    const idx = TIER_ORDER.indexOf(rank.tier);
    const key = idx <= 2 ? 'low' : idx >= 6 ? 'high' : 'mid';
    const div = idx >= 7 || !rank.division ? '' : ' ' + rank.division;
    return { key, idx, label: `${TIER_TR[rank.tier] || rank.tier}${div}` };
  }

  function profile(ch) {
    const tags = ch.tags || [];
    const has = t => tags.includes(t);
    const ranged = (ch.stats && ch.stats.attackrange >= 300);
    const ap = ch.info.magic > ch.info.attack;
    const p = {
      id: ch.id, name: ch.name, tags, ranged, melee: !ranged, ap,
      mana: /mana/i.test(ch.partype || ''),
      marksman: has('Marksman'), mage: has('Mage'), assassin: has('Assassin'),
      fighter: has('Fighter'), tank: tags[0] === 'Tank', support: has('Support'),
      tanky: has('Tank') || ch.info.defense >= 7,
      cc: HARD_CC.has(ch.id) || tags[0] === 'Tank',
      poke: POKE.has(ch.id) || (ranged && tags[0] === 'Mage'),
      burst: BURST.has(ch.id) || has('Assassin'),
    };
    p.squishy = !p.tanky && (p.marksman || p.mage || (p.support && !p.tank));
    // Not: bazı yeni şampiyonların Data Dragon "info" değerleri 0; sınıflandırma etiket + menzile dayanır.
    p.enchanter = p.support && ranged && !has('Tank') && tags[0] !== 'Marksman';
    return p;
  }

  function fallbackKeystone(me, role) {
    if (role === 'SUPPORT') {
      if (me.tags.includes('Tank') || (me.melee && me.cc)) return 'Aftershock';
      if (me.enchanter) return 'SummonAery';
      if (me.mage) return 'ArcaneComet';
      return 'Guardian';
    }
    if (me.marksman) return role === 'ADC' ? 'LethalTempo' : 'PressTheAttack';
    switch (me.tags[0]) {
      case 'Fighter': return 'Conqueror';
      case 'Tank': return role === 'TOP' ? 'GraspOfTheUndying' : 'Aftershock';
      case 'Assassin': return 'Electrocute';
      case 'Mage': return me.poke ? 'ArcaneComet' : 'Electrocute';
      default: return 'Conqueror';
    }
  }

  // runesReforged.json üzerinde key ile arama
  function makeIndex(trees) {
    const byKey = {}, treeOf = {};
    for (const t of trees) {
      t.slots.forEach((slot, row) => slot.runes.forEach(r => {
        byKey[r.key.toLowerCase()] = { ...r, row, treeId: t.id };
        treeOf[r.key.toLowerCase()] = t;
      }));
    }
    return { byKey, treeOf, trees };
  }

  function pickInRow(tree, row, prefs) {
    const runes = tree.slots[row].runes;
    for (const pr of prefs) {
      const r = runes.find(x => x.key.toLowerCase() === pr.key.toLowerCase());
      if (r) return { rune: r, why: pr.why };
    }
    return { rune: runes[0], why: '' };
  }

  // Her ağaç ve her küçük rün sırası için: bağlama göre tercih listesi döner.
  const ROW_PREFS = {
    Precision: [
      null,
      c => {
        if (c.me.mana && (c.me.marksman || c.me.mage) && c.elo !== 'low') return [{ key: 'PresenceOfMind', why: 'Mana sorununu çözer, uzun takaslarda büyü atmaya devam edersin.' }];
        if (c.me.melee && c.enemyPoke) return [{ key: 'AbsorbLife', why: 'Dürtmeye karşı minyon keserek can toplar, koridorda kalırsın.' }];
        return [{ key: 'Triumph', why: c.elo === 'low' ? 'Düşük elo\'da kaotik çatışmalar çok — Triumph kaçışta hayat kurtarır.' : 'Öldürmelerde can ve altın; çatışma sonrası ayakta kalırsın.' }];
      },
      c => {
        if (c.me.marksman) {
          if (c.elo === 'high' || c.enemyPoke || c.dangerous) return [{ key: 'LegendBloodline', why: 'Rakip baskısına karşı can çalma ile koridoru sürdürülebilir kılar.' }];
          return [{ key: 'LegendAlacrity', why: 'Daha fazla saldırı hızı = daha yüksek DPS.' }];
        }
        if (c.me.mage || ['electrocute', 'arcanecomet', 'phaserush', 'summonaery', 'firststrike'].includes(c.keystoneKey)) return [{ key: 'LegendHaste', why: 'Yetenek hızı; büyülerini daha sık kullanırsın.' }];
        return [{ key: 'LegendAlacrity', why: 'Temel saldırı odaklı takaslarda saldırı hızı.' }];
      },
      c => {
        if (c.enemyTanky) return [{ key: 'CutDown', why: `${c.tankyNames} yüksek canlı; Cut Down ekstra hasar verir.` }];
        if (c.me.melee && (c.me.fighter || c.me.tank)) return [{ key: 'LastStand', why: 'Yakın dövüşte canın azaldıkça daha çok hasar.' }];
        return [{ key: 'CoupDeGrace', why: 'Düşük canlı hedefleri bitirmeyi kolaylaştırır.' }];
      },
    ],
    Domination: [
      null,
      c => {
        if (c.me.assassin || (c.me.melee && c.keystoneKey === 'electrocute')) return [{ key: 'SuddenImpact', why: 'Atılma/görünmezlik sonrası ekstra öldürücülük.' }];
        if (c.elo === 'low' || c.enemyPoke) return [{ key: 'TasteOfBlood', why: 'Takaslarda küçük ama sürekli can yenilemesi.' }];
        if (c.me.cc) return [{ key: 'CheapShot', why: 'Kitle kontrolün sonrası ek gerçek hasar.' }];
        return [{ key: 'TasteOfBlood', why: 'Takaslarda küçük ama sürekli can yenilemesi.' }];
      },
      c => (c.role === 'SUPPORT' || c.role === 'JUNGLE') && !c.aram
        ? [{ key: 'SixthSense', why: 'Görüş kontrolü; rakip totemlerini bulursun.' }]
        : [{ key: 'GrislyMementos', why: 'Skor aldıkça güçlenirsin.' }],
      c => {
        if (c.aram) return [{ key: 'UltimateHunter', why: 'ARAM\'da sürekli takım savaşı — ulti daha sık.' }];
        if ((c.role === 'SUPPORT' || c.role === 'JUNGLE') && !c.me.assassin) return [{ key: 'RelentlessHunter', why: 'Harita gezerken hareket hızı.' }];
        if (c.elo === 'low' || c.me.assassin) return [{ key: 'TreasureHunter', why: c.elo === 'low' ? 'Düşük elo\'da skorlar bol; ekstra altın kartopu yaptırır.' : 'Her skorla ekstra altın.' }];
        if (c.me.mage || c.me.marksman) return [{ key: 'UltimateHunter', why: 'Ultinin bekleme süresi azalır.' }];
        return [{ key: 'TreasureHunter', why: 'Her skorla ekstra altın.' }];
      },
    ],
    Sorcery: [
      null,
      c => {
        if (c.enemyAPBurst) return [{ key: 'NullifyingOrb', why: `${c.apBurstNames} büyü patlamasına karşı kalkan.` }];
        if (c.me.mana) return [{ key: 'ManaflowBand', why: 'Kalıcı ekstra mana ve yenilenme.' }];
        return [{ key: 'NimbusCloak', why: 'Ulti sonrası hareket hızı ile kovala/kaç.' }];
      },
      c => {
        if (c.me.ranged && !c.dangerous && (c.me.mage || c.me.marksman) && c.role !== 'SUPPORT') return [{ key: 'AbsoluteFocus', why: 'Rakip seni zorlayamıyor; yüksek candayken ekstra hasar.' }];
        if (c.keystoneKey === 'phaserush' || c.role === 'JUNGLE') return [{ key: 'Celerity', why: 'Daha fazla hareket hızı.' }];
        return [{ key: 'Transcendence', why: 'Yetenek hızı ve seviye 11\'de bekleme süresi iadesi.' }];
      },
      c => {
        if (c.role === 'JUNGLE') return [{ key: 'Waterwalking', why: 'Nehir kontrolü ve objektif mücadelesi.' }];
        if (c.elo === 'high' && (c.me.mage || c.me.marksman) && !c.dangerous) return [{ key: 'GatheringStorm', why: 'Yüksek elo\'da maçlar daha kontrollü uzar; geç oyunda ölçeklenir.' }];
        return [{ key: 'Scorch', why: c.elo === 'low' ? 'Erken koridor baskısı — düşük elo\'da en etkili seçenek.' : 'Erken takaslarda ekstra hasar.' }];
      },
    ],
    Resolve: [
      null,
      c => {
        if (c.role === 'SUPPORT' || c.aram) return [{ key: 'FontOfLife', why: 'Takım arkadaşlarına can desteği.' }];
        return [{ key: 'Demolish', why: 'Kuleleri daha hızlı yıkarsın.' }];
      },
      c => {
        if (c.enemyPoke) return [{ key: 'SecondWind', why: `${c.pokeNames} seni dürtecek; hasar aldıkça can yenilersin.` }];
        if (c.enemyBurst || c.ccCount >= 1) return [{ key: 'BonePlating', why: `${c.burstNames || c.ccNames} ile ani saldırılarda gelen hasarı azaltır.` }];
        if (c.me.tank) return [{ key: 'Conditioning', why: 'Geç oyunda ekstra zırh ve büyü direnci.' }];
        return [{ key: 'BonePlating', why: 'Takaslarda gelen hasarı azaltır.' }];
      },
      c => {
        if (c.role === 'SUPPORT' && c.me.enchanter) return [{ key: 'Revitalize', why: 'İyileştirme ve kalkanlarını güçlendirir.' }];
        if (c.ccCount >= 2 || (c.ccCount >= 1 && c.elo === 'high')) return [{ key: 'Unflinching', why: `${c.ccNames} kitle kontrolüne karşı direnç.` }];
        return [{ key: 'Overgrowth', why: 'Zamanla ekstra maksimum can.' }];
      },
    ],
    Inspiration: [
      null,
      () => [{ key: 'MagicalFootwear', why: 'Bedava ayakkabı; altın tasarrufu.' }],
      c => c.enemyBurst && c.me.squishy
        ? [{ key: 'PerfectTiming', why: `${c.burstNames} patlamasını Kronometre ile atlatırsın.` }]
        : [{ key: 'BiscuitDelivery', why: 'Koridorda can ve mana yenilemesi.' }],
      c => c.role === 'SUPPORT' && c.me.cc
        ? [{ key: 'ApproachVelocity', why: 'Kitle kontrolü uyguladığın hedeflere hızlı yaklaşırsın.' }]
        : [{ key: 'CosmicInsight', why: 'Büyü ve eşya bekleme süreleri azalır.' }],
    ],
  };

  function secondaryRows(treeKey, c) {
    switch (treeKey) {
      case 'Precision': return c.me.mage ? [1, 2] : [2, 3];
      case 'Domination': return [1, 3];
      case 'Sorcery': return c.me.mana && (c.me.mage || c.me.enchanter) ? [1, 3] : [2, 3];
      case 'Resolve': return c.role === 'TOP' && (c.me.fighter || c.me.tank) ? [1, 2] : [2, 3];
      case 'Inspiration': return c.enemyBurst && c.me.squishy ? [2, 3] : [1, 3];
      default: return [1, 2];
    }
  }

  function scoreSecondary(treeKey, c) {
    const m = c.me;
    let s = 0;
    switch (treeKey) {
      case 'Resolve':
        if (m.melee && c.enemyPoke) s += 3;
        if (c.enemyBurst && m.squishy) s += 2;
        if (c.elo === 'high') s += 1;
        if (c.role === 'TOP' && (m.tank || m.fighter)) s += 1;
        if (c.ccCount >= 2) s += 1;
        if (c.dangerous) s += 1;
        break;
      case 'Domination':
        if (c.elo === 'low') s += 2;
        if (m.assassin || (m.fighter && c.role === 'JUNGLE')) s += 1.5;
        if (!c.dangerous) s += 1;
        break;
      case 'Inspiration':
        if (m.marksman || m.mage) s += 1.5;
        if (c.elo === 'high') s += 1;
        if (c.enemyBurst && m.squishy) s += 1;
        if (c.role === 'SUPPORT') s += 1;
        break;
      case 'Sorcery':
        if (m.mage) s += 1.5;
        if (m.poke) s += 1;
        if (c.elo === 'low') s += 1;
        if (m.marksman && !c.dangerous) s += 1;
        break;
      case 'Precision':
        if (m.fighter || m.marksman) s += 2.5;
        if (m.mana && m.mage) s += 1;
        break;
    }
    return s;
  }

  function names(list) { return list.map(e => e.name).join(' ve '); }

  // ARAM'da koridor rolü yok; şampiyonun oyun tarzından eşdeğer bir rol çıkarılır.
  function aramRole(p) {
    if (p.marksman && p.tags[0] === 'Marksman') return 'ADC';
    if (p.tags[0] === 'Mage' || p.tags[0] === 'Assassin') return 'MID';
    if (p.enchanter) return 'SUPPORT';
    if (p.tags[0] === 'Tank' || p.tags[0] === 'Fighter') return 'TOP';
    if (p.mage || p.assassin) return 'MID';
    return 'TOP';
  }

  function recommend({ role, me: meChamp, enemies: enemyChamps, rank, trees, aram }) {
    const idx = makeIndex(trees);
    const me = profile(meChamp);
    const enemies = aram ? [] : enemyChamps.map(profile);
    if (aram) role = aramRole(me);
    const elo = aram ? { key: 'mid', idx: -1, label: 'ARAM' } : eloBracket(rank);
    const reasons = [];

    const pokers = enemies.filter(e => e.poke && (me.melee || e.mage));
    const bursters = enemies.filter(e => e.burst);
    const ccers = enemies.filter(e => e.cc);
    const tanks = enemies.filter(e => e.tanky);
    const apBurst = enemies.filter(e => e.burst && e.ap);

    let danger = 0;
    for (const e of enemies) {
      if (e.burst) danger += me.squishy ? 2 : 1;
      if (e.cc) danger += 1.5;
      if (e.poke) danger += me.melee ? 1.5 : 0.5;
    }
    const safety = elo.key === 'low' ? -1 : elo.key === 'high' ? 1 : 0;
    const threshold = enemies.length > 1 ? 4 : 2.5;
    const dangerous = danger + safety >= threshold;

    // 1) Anahtar taş
    const entry = KEYSTONES[`${me.id}@${role}`] || KEYSTONES[me.id];
    let ksKey = entry ? entry.main : fallbackKeystone(me, role);
    if (entry && entry.safe && dangerous) {
      ksKey = entry.safe;
      reasons.push({ t: 'Anahtar taş', d: `Eşleşme tehlikeli (${names(enemies)}) — ${me.name} için güvenli seçenek tercih edildi.` });
    } else if (entry) {
      reasons.push({ t: 'Anahtar taş', d: `${me.name} için en verimli seçenek.` });
    } else {
      reasons.push({ t: 'Anahtar taş', d: `${me.name} için oyun tarzına (${me.tags.join('/')}) göre seçildi.` });
    }
    let ks = idx.byKey[ksKey.toLowerCase()];
    if (!ks) ks = idx.byKey[fallbackKeystone(me, role).toLowerCase()] || trees[0].slots[0].runes[0];
    const primaryTree = trees.find(t => t.id === ks.treeId) || trees[0];

    const ctx = {
      role, me, enemies, elo: elo.key, dangerous, keystoneKey: ks.key.toLowerCase(),
      enemyPoke: pokers.length > 0, pokeNames: names(pokers),
      enemyBurst: bursters.length > 0, burstNames: names(bursters),
      ccCount: ccers.length, ccNames: names(ccers),
      enemyTanky: tanks.length > 0, tankyNames: names(tanks),
      enemyAPBurst: apBurst.length > 0, apBurstNames: names(apBurst),
      aram: !!aram,
    };
    // ARAM tek koridor ve sürekli dürtme demek: dürtmeye karşı ayarlar her zaman açık.
    if (aram) { ctx.enemyPoke = true; ctx.pokeNames = 'ARAM\'daki rakipler'; }

    // 2) Ana ağacın küçük rünleri
    const primary = [1, 2, 3].map(row => {
      const f = ROW_PREFS[primaryTree.key][row];
      return pickInRow(primaryTree, row, f ? f(ctx) : []);
    });

    // 3) İkincil ağaç
    const candidates = trees.filter(t => t.id !== primaryTree.id)
      .map(t => ({ t, s: scoreSecondary(t.key, ctx) }))
      .sort((a, b) => b.s - a.s);
    const secTree = candidates[0].t;
    const secondary = secondaryRows(secTree.key, ctx).map(row => {
      const f = ROW_PREFS[secTree.key][row];
      return pickInRow(secTree, row, f ? f(ctx) : []);
    });

    // 4) İstatistik parçaları
    const shards = [];
    if (me.marksman || ['lethaltempo', 'hailofblades', 'presstheattack'].includes(ctx.keystoneKey)) shards.push({ id: 5005, why: 'Temel saldırı odaklı şampiyon.' });
    else if (role === 'SUPPORT' && (me.enchanter || me.tank)) shards.push({ id: 5007, why: 'Destek olarak yeteneklerini sık kullan.' });
    else shards.push({ id: 5008, why: 'En verimli hasar parçası.' });

    if (role === 'SUPPORT') shards.push({ id: 5010, why: 'Harita gezme ve pozisyon alma.' });
    else if (me.tank) shards.push({ id: 5001, why: 'Tank olarak seviyeyle artan can.' });
    else shards.push({ id: 5008, why: 'Ekstra hasar.' });

    if (ctx.ccCount >= 2 || (ctx.ccCount >= 1 && elo.key === 'high')) shards.push({ id: 5013, why: `${ctx.ccNames} kitle kontrolüne karşı.` });
    else if (aram) shards.push({ id: 5001, why: 'ARAM\'da koridor evresi yok; seviyeyle artan can daha değerli.' });
    else if (me.tank) shards.push({ id: 5001, why: 'Geç oyunda daha fazla can.' });
    else shards.push({ id: 5011, why: 'Koridorun başında ekstra can.' });

    // Gerekçe özeti
    reasons.push({ t: 'İkincil ağaç', d: `${secTree.name}: ${secondary.map(s => s.why).filter(Boolean).join(' ')}` });
    const eloNote = {
      low: 'Düşük elo: maçlar kaotik ve skor bol — erken baskı ve kartopu rünleri ağırlıkta.',
      mid: 'Orta elo: koridor baskısı ve güvenlik dengelendi.',
      high: 'Yüksek elo: hatalar cezalandırılır — eşleşmeye karşı güvenli, ölçeklenen rünler ağırlıkta.',
    }[elo.key];
    if (aram) reasons.push({ t: 'ARAM', d: 'Tek koridor, sürekli takım savaşı ve dürtme: dayanıklılık ve yetenek sıklığı öne çıkarıldı. Rank bu modda etkisiz.' });
    else reasons.push({ t: `Rank (${elo.label})`, d: eloNote });
    if (enemies.length) {
      const threats = [];
      if (ctx.enemyPoke) threats.push(`dürtme: ${ctx.pokeNames}`);
      if (ctx.enemyBurst) threats.push(`patlama: ${ctx.burstNames}`);
      if (ctx.ccCount) threats.push(`kitle kontrolü: ${ctx.ccNames}`);
      if (ctx.enemyTanky) threats.push(`dayanıklı: ${ctx.tankyNames}`);
      reasons.push({ t: 'Rakip analizi', d: threats.length ? threats.join(' · ') : 'Belirgin bir tehdit yok, agresif oynayabilirsin.' });
    }

    return {
      elo, dangerous, role,
      primary: { tree: primaryTree, keystone: ks, runes: primary },
      secondary: { tree: secTree, runes: secondary },
      shards: shards.map(s => ({ ...s, ...SHARDS[s.id] })),
      reasons,
      perkIds: [ks.id, ...primary.map(p => p.rune.id), ...secondary.map(p => p.rune.id), ...shards.map(s => s.id)],
    };
  }

  return { recommend, eloBracket, profile, aramRole, SHARDS, TIER_ORDER, TIER_TR };
})();
