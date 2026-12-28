// OP.GG verisi: herkese açık OP.GG MCP servisi (yerel sunucu üzerinden, önbellekli) ile
// gerçek maç istatistiklerinden rün sayfası ve eşya dizilimi.
//  - Rünler, başlangıç, çekirdek 3 eşya ve bot: seçilen rakibe karşı yeterli maç varsa eşleşme verisinden,
//    yoksa oyuncunun rankına (ve kuyruğuna) göre filtrelenmiş şampiyon verisinden.
//  - 4./5./6. eşyalar: OP.GG'nin o slottaki gerçek seçenekleri; rakiplere karşı mantıklı bir karşı eşya
//    seçenekler arasındaysa o tercih edilir.
'use strict';

const OPGG = (() => {
  const ROLE_POS = { TOP: 'top', JUNGLE: 'jungle', MID: 'mid', ADC: 'adc', SUPPORT: 'support' };
  const MIN_MATCHUP_PLAY = 60; // eşleşme verisinin kullanılması için gereken asgari maç sayısı
  // Çekirdek dizilimler çok parçalı: az oynanıp şansla yüksek oran tutturanlar öne geçmesin diye daha sıkı.
  const MIN_CORE_PLAY = 100;
  const MIN_CORE_SHARE = 0.4;
  const MIN_CORE_GOLD = 1600;  // bundan ucuzu (Kara Mühür, Gözyaşı, Çalı Yelek…) çekirdek değil, ara eşyadır
  const MIN_TIER_PLAY = 50;    // rank filtresi bundan az maç verirse filtresiz veriye geçilir
  const ANALYSIS_FIELDS = [
    'data.runes.{primary_page_id,primary_rune_ids[],secondary_page_id,secondary_rune_ids[],stat_mod_ids[],play,win}',
    'data.starter_items.{ids[],play,win}', 'data.core_items.{ids[],play,win}', 'data.boots.{ids[],play,win}',
    'data.fourth_items[].{ids[],play,win}', 'data.fifth_items[].{ids[],play,win}', 'data.sixth_items[].{ids[],play,win}',
    'data.summoner_spells.{ids[],play,win}',
  ];

  // OP.GG MCP yanıtlarının bir kısmı JSON, bir kısmı "class X: alanlar" başlıklı yapıcı-çağrı metni.
  function parse(text) {
    text = text.trim();
    if (text[0] === '{' || text[0] === '[') return JSON.parse(text);
    const lines = text.split('\n');
    const classes = {};
    let i = 0;
    for (; i < lines.length; i++) {
      const m = lines[i].match(/^class (\w+): (.*)$/);
      if (m) classes[m[1]] = m[2].split(',').map(s => s.trim());
      else if (lines[i].trim()) break;
    }
    const src = lines.slice(i).join('\n');
    let p = 0;
    const ws = () => { while (p < src.length && /\s/.test(src[p])) p++; };
    const sticky = re => { re.lastIndex = p; const m = re.exec(src); if (m) p = re.lastIndex; return m; };
    const NUM = /-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/y, ID = /\w+/y;
    function list(close) {
      const out = [];
      ws();
      if (src[p] === close) { p++; return out; }
      for (;;) {
        out.push(val()); ws();
        if (src[p] === ',') { p++; continue; }
        if (src[p] === close) { p++; return out; }
        throw new Error(`OP.GG ayrıştırma hatası (${p})`);
      }
    }
    function val() {
      ws();
      const c = src[p];
      if (c === '[') { p++; return list(']'); }
      if (c === '"') {
        let j = p + 1;
        while (src[j] !== '"') { if (src[j] === '\\') j++; j++; }
        const s = JSON.parse(src.slice(p, j + 1)); p = j + 1; return s;
      }
      const n = sticky(NUM); if (n) return +n[0];
      const id = sticky(ID); if (!id) throw new Error(`OP.GG ayrıştırma hatası (${p})`);
      const name = id[0];
      if (name === 'null' || name === 'None') return null;
      if (name === 'true' || name === 'True') return true;
      if (name === 'false' || name === 'False') return false;
      ws();
      if (src[p] !== '(') return name;
      p++;
      const args = list(')');
      const fields = classes[name] || [];
      const o = {};
      args.forEach((a, k) => { o[fields[k] || `_${k}`] = a; });
      return o;
    }
    return val();
  }

  // Çağrılar tek istekte gönderilir; sunucu bunları OP.GG'ye paralel yollar ve 6 saat önbellekler.
  // Her eleman için ayrıştırılmış sonuç ya da Error döner.
  async function callMany(calls, nocache) {
    const res = await fetch('/api/opgg', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-RA': '1' },
      body: JSON.stringify({ calls: calls.map(c => ({ tool: c.tool, args: JSON.stringify(c.args) })), nocache: !!nocache }),
    }).then(r => r.json());
    if (!res.ok) throw new Error(res.error);
    return res.results.map(rpc => {
      try {
        if (!rpc) throw new Error("OP.GG'ye ulaşılamadı");
        if (rpc.error) throw new Error(rpc.error.message);
        const text = rpc.result.content[0].text;
        if (rpc.result.isError) throw new Error(text);
        return parse(text);
      } catch (e) { return e; }
    });
  }

  const asList = x => (Array.isArray(x) ? x : x ? [x] : []);
  const wr = o => (o && o.play ? o.win / o.play : 0);
  const pct = o => `%${(wr(o) * 100).toFixed(1)}`;
  // Wilson alt sınırı: az maçlı seçeneklerin şans eseri yüksek görünen oranlarını törpüler.
  function wilson(o) {
    if (!o || !o.play) return 0;
    const z = 1.28, n = o.play, ph = o.win / n;
    return (ph + z * z / (2 * n) - z * Math.sqrt((ph * (1 - ph) + z * z / (4 * n)) / n)) / (1 + z * z / n);
  }
  // Yeterli maçı olan seçenekler arasından en güvenilir kazanan; yoksa null.
  // Ayrıca en popüler seçeneğin belli bir oranı (varsayılan %20) kadar oynanmış olmalı (nadir varyasyonlar elenir).
  function best(options, minPlay, minShare = 0.2) {
    const all = asList(options).filter(Boolean);
    const top = Math.max(0, ...all.map(o => o.play || 0));
    const ok = all.filter(o => o.play >= minPlay && o.play >= top * minShare);
    return ok.sort((a, b) => wilson(b) - wilson(a))[0] || null;
  }

  function opggTier(rank) {
    if (!rank || !rank.tier) return null;
    return ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(rank.tier) ? 'master_plus' : rank.tier.toLowerCase();
  }

  // İstenecek çağrılar: rank filtreli + filtresiz şampiyon analizi, varsa rakiple eşleşme rehberi.
  function plan({ mode, role, me, enemies, rank }) {
    const aram = mode === 'aram';
    const base = {
      game_mode: aram ? 'aram' : mode === 'flex' ? 'flex' : 'ranked',
      champion: me.id.toUpperCase(),
      position: aram ? 'mid' : ROLE_POS[role],
      desired_output_fields: ANALYSIS_FIELDS,
    };
    const tier = aram ? null : opggTier(rank);
    const opp = (!aram && enemies && enemies[0]) || null;
    const calls = [{ tool: 'lol_get_champion_analysis', args: base }];
    if (tier) calls.push({ tool: 'lol_get_champion_analysis', args: { ...base, tier } });
    if (opp) {
      calls.push({ tool: 'lol_get_lane_matchup_guide', args: {
        position: ROLE_POS[role], my_champion: me.id.toUpperCase(), opponent_champion: opp.id.toUpperCase(),
      } });
    }
    return { calls, tier, opp };
  }

  async function fetchData(params, nocache) {
    const { calls, tier, opp } = plan(params);
    const res = await callMany(calls, nocache);
    const get = i => (res[i] instanceof Error || !res[i] ? null : res[i].data || null);
    let an = get(0), tierUsed = null;
    if (tier) {
      const tiered = get(1);
      if (tiered && tiered.core_items && tiered.core_items.play >= MIN_TIER_PLAY) { an = tiered; tierUsed = tier; }
    }
    if (!an) throw (res[0] instanceof Error ? res[0] : new Error('OP.GG şampiyon verisi yok'));
    const mu = opp ? get(calls.length - 1) : null;
    return { an, mu, tierUsed, opp };
  }

  // Kendi şampiyonun seçilince (rakipler seçilirken) şampiyon verisini arka planda önbelleğe al.
  function prefetch(params) {
    const { calls } = plan({ ...params, enemies: [] });
    callMany(calls).catch(() => {});
  }

  // Ham veriyi uygulamanın rün/build ekranının beklediği biçime çevirir.
  function toResult(raw, params, ctx) {
    const { an, mu, tierUsed, opp } = raw;
    const { mode, role, me, enemies, rank } = params;
    const aram = mode === 'aram';
    const elo = aram ? { key: 'mid', label: 'ARAM' } : RuneEngine.eloBracket(rank);
    const tierLabel = tierUsed ? (tierUsed === 'master_plus' ? 'Ustalık+' : RuneEngine.TIER_TR[tierUsed.toUpperCase()]) : 'tüm ranklar';
    const queueLabel = aram ? 'ARAM' : mode === 'flex' ? 'Esnek' : 'Tek/Çift';
    const pick = (field, prepare = asList, minPlay = MIN_MATCHUP_PLAY, minShare) => {
      const m = mu && best(prepare(mu[field]), minPlay, minShare);
      if (m) return { opt: m, src: `${opp.name}'e karşı ${m.play} maç, ${pct(m)} kazanma` };
      const a = prepare(an[field])[0];
      return a ? { opt: a, src: `${tierLabel} ${queueLabel}: ${a.play} maç, ${pct(a)} kazanma` } : null;
    };

    // ---- Rünler ----
    const rp = pick('runes');
    if (!rp) throw new Error('OP.GG rün verisi yok');
    const ro = rp.opt;
    const treeById = id => ctx.trees.find(t => t.id === id);
    const runeById = id => { for (const t of ctx.trees) for (const s of t.slots) for (const r of s.runes) if (r.id === id) return r; return null; };
    const primaryRunes = ro.primary_rune_ids.map(runeById);
    const secondaryRunes = ro.secondary_rune_ids.map(runeById);
    const pTree = treeById(ro.primary_page_id) || ctx.trees.find(t => t.slots[0].runes.some(r => r.id === ro.primary_rune_ids[0]));
    const sTree = treeById(ro.secondary_page_id) || ctx.trees.find(t => t.slots.some(s => s.runes.some(r => r.id === ro.secondary_rune_ids[0])));
    if (!pTree || !sTree || primaryRunes.some(x => !x) || secondaryRunes.some(x => !x)) throw new Error('OP.GG rünleri bu yamayla eşleşmedi');
    const shards = ro.stat_mod_ids.map(id => ({ id, why: '', ...(RuneEngine.SHARDS[id] || { name: String(id), iconUrl: '' }) }));

    const r = {
      elo, dangerous: false, role: aram ? RuneEngine.aramRole(RuneEngine.profile(me)) : role,
      primary: { tree: pTree, keystone: primaryRunes[0], runes: primaryRunes.slice(1).map(rune => ({ rune, why: '' })) },
      secondary: { tree: sTree, runes: secondaryRunes.map(rune => ({ rune, why: '' })) },
      shards,
      perkIds: [...ro.primary_rune_ids, ...ro.secondary_rune_ids, ...ro.stat_mod_ids],
      reasons: [{ t: 'Rün kaynağı (OP.GG)', d: `${me.name}: ${rp.src}.` }],
    };
    if (ro.play < 50) {
      r.reasons.push({ t: 'Uyarı', d: `Bu seçim için az veri var (${ro.play} maç); sonuçlar şansa daha açık.` });
    }
    if (opp && !rp.src.startsWith(opp.name)) {
      r.reasons.push({ t: 'Eşleşme', d: `${opp.name}'e karşı yeterli maç yok (en az ${MIN_MATCHUP_PLAY}); ${tierLabel} verisi kullanıldı.` });
    }
    if (aram) r.reasons.push({ t: 'ARAM', d: 'ARAM maçlarının istatistikleri kullanıldı; rank bu modda etkisiz.' });
    else r.reasons.push({ t: `Rank (${elo.label})`, d: tierUsed ? `${tierLabel} oyuncularının ${queueLabel} maçları baz alındı.` : 'Senin rankında yeterli veri olmadığı için tüm rankların verisi kullanıldı.' });

    // ---- Eşyalar ----
    const info = id => {
      const it = ctx.itemsTr[id] || ctx.itemsEn[id];
      return it ? { id: +id, name: it.name, gold: it.gold.total, desc: it.plaintext || '', image: it.image.full } : null;
    };
    // Yükselerek oluşan eşyalar (Muramana gibi) satın alınamaz; mağazadaki halini öner.
    const buyable = id => {
      const it = ctx.itemsEn[id];
      return it && it.specialRecipe && it.gold && !it.gold.purchasable && ctx.itemsEn[it.specialRecipe] ? it.specialRecipe : id;
    };
    const used = new Set();
    const seq = [];
    const push = (id, tag, why) => {
      const it = info(id);
      if (!it || used.has(it.id)) return false;
      used.add(it.id); seq.push({ ...it, tag, why }); return true;
    };
    const st = pick('starter_items');
    // OP.GG dizilimin başına ucuz ara eşyayı da yazabiliyor; ayıklanınca aynı kalan dizilimler birleştirilir.
    const isCheap = id => { const it = info(id); return !!it && it.gold < MIN_CORE_GOLD && !(ctx.itemsEn[id].tags || []).includes('Boots'); };
    const coreOptions = list => {
      const byCore = new Map();
      for (const o of asList(list)) {
        const ids = o.ids.map(buyable).filter(id => !isCheap(id));
        const key = ids.join();
        const m = byCore.get(key) || { ids, cheap: [], play: 0, win: 0 };
        m.cheap.push(...o.ids.filter(isCheap));
        m.play += o.play; m.win += o.win;
        if (ids.length) byCore.set(key, m);
      }
      return [...byCore.values()];
    };
    const core = pick('core_items', coreOptions, MIN_CORE_PLAY, MIN_CORE_SHARE);
    const bt = pick('boots');
    const coreIds = core ? core.opt.ids : [];
    push(coreIds[0], 'Çekirdek', core && core.src);
    if (bt) push(bt.opt.ids[0], 'Bot', bt.src);
    push(coreIds[1], 'Çekirdek', core && core.src);
    push(coreIds[2], 'Çekirdek', core && core.src);

    // Rakiplere karşı mantıklı karşı eşyalar; OP.GG'nin slot seçenekleri arasındaysa öncelik alır.
    const counters = aram ? [] : BuildEngine.counterItems({
      role: r.role, me: RuneEngine.profile(me), enemies: enemies.map(RuneEngine.profile), elo: elo.key, aram,
      itemsEn: ctx.itemsEn, itemsTr: ctx.itemsTr,
    });
    const counterById = new Map(counters.map(c => [c.id, c]));
    const leftovers = [];
    // Envanter 6 slot: bot + 5 eşya. Sığmayan slot seçenekleri "Gerekirse" satırına gider.
    ['fourth_items', 'fifth_items', 'sixth_items'].forEach((field, k) => {
      const opts = asList(an[field]).filter(o => o.ids && o.ids.length)
        .map(o => ({ ...o, ids: o.ids.map(buyable) })).filter(o => !used.has(+o.ids[0]) && !isCheap(o.ids[0]));
      if (!opts.length) return;
      if (seq.length >= 6) { leftovers.push(...opts); return; }
      const threat = opts.find(o => counterById.has(o.ids[0]) && o.play >= 3);
      const chosen = threat || opts.slice().sort((a, b) => b.play - a.play)[0];
      const c = threat && counterById.get(threat.ids[0]);
      push(chosen.ids[0], threat ? 'Rakibe göre' : `${k + 4}. eşya`,
        threat ? `${c.why} OP.GG'de bu slotta ${chosen.play} maç, ${pct(chosen)} kazanma.`
          : `Bu slotta en çok alınan: ${chosen.play} maç, ${pct(chosen)} kazanma.`);
      leftovers.push(...opts.filter(o => o !== chosen));
    });
    // Slot verisi eksikse rakibe göre karşı eşyalarla, o da yetmezse yerel öneriyle tamamla.
    for (const c of counters) { if (seq.length >= 6) break; push(c.id, 'Rakibe göre', c.why); }
    if (seq.length < 6 && ctx.localBuild) {
      for (const it of ctx.localBuild.sequence) { if (seq.length >= 6) break; push(it.id, 'Ek', it.why); }
    }

    const alternatives = [
      ...(core ? core.opt.cheap.map(info) : []),
      ...counters.filter(c => !used.has(c.id)).map(c => info(c.id)),
      ...leftovers.sort((a, b) => b.play - a.play).map(o => info(o.ids[0])),
    ].filter(Boolean).filter((it, i, a) => !used.has(it.id) && a.findIndex(x => x.id === it.id) === i).slice(0, 5);

    const b = {
      starter: { items: st ? st.opt.ids.map(info).filter(Boolean) : [], why: st ? st.src : '' },
      sequence: seq,
      alternatives,
      note: `OP.GG gerçek maç verisi · ${aram ? 'ARAM' : `${queueLabel}, ${tierLabel}`}${opp ? ` · ${opp.name} eşleşmesi` : ''}.`,
    };
    return { r, b };
  }

  async function recommend(params, ctx, nocache) {
    const raw = await fetchData(params, nocache);
    return toResult(raw, params, ctx);
  }

  return { recommend, prefetch, parse };
})();
