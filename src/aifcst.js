// A · ANALYSIS › AI: BIST 100 probabilistic price forecasts powered by Google TimesFM 3.0,
// Amazon Chronos-2, Amazon Chronos-3-Base and LightGBM Quantile v2 (1H/1D only; excluded on 1M).
// Data: data/ai_fcst.json (updated by scripts/aifcst.py via GitHub Actions on CPU runners)
// and data/px/<SYMBOL>.tsv for the 90-day realized price history behind the probabilistic fan chart.
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LOC = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''], minus: '−' });
  const nf = (v, d) => isN(v) ? LOC.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const sg = (v, d) => isN(v) ? (v > 0 ? '+' : '') + nf(v, d == null ? 2 : d) + '%' : '—';
  const sgp = (v, d) => isN(v) ? (v > 0 ? '+' : '') + nf(v, d == null ? 2 : d) : '—';
  const tone = (v) => !isN(v) ? '' : v > 0 ? 'up' : v < 0 ? 'dn' : '';
  const fold = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const med = (a) => { const v = a.filter(isN).sort((p, q) => p - q); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const mean = (a) => { const v = a.filter(isN); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; };

  const MC = { TFM3: '#ffa028', C2: '#3cc8f0', C3: '#ff6b9a', LGBM: '#5ad27a', ENS: '#e8e8e8' };
  const MLBL = { TFM3: 'TimesFM 3.0', C2: 'Chronos-2', C3: 'Chronos-3-Base', LGBM: 'LightGBM Q-v2' };
  const HLBL = { '1h': '1 Saat', '1d': '1 Gün', '1m': '1 Ay' };
  const TIER = {
    high: { lbl: 'Yüksek', cls: 'ai-b-hi' },
    med: { lbl: 'Orta', cls: 'ai-b-md' },
    low: { lbl: 'Düşük', cls: 'ai-b-lo' },
  };

  let WANT = null;
  try {
    const h = (location.hash.match(/[#&]ai=([^&]+)/) || [])[1];
    if (h) WANT = decodeURIComponent(h).toUpperCase();
  } catch (e) { /* ignore */ }

  const S = { d: null, hz: '1m', sec: '', cons: 'all', q: '', sym: null, sort: ['e1m', -1], pxCache: {} };
  try {
    const saved = JSON.parse(sessionStorage.getItem('ai-state') || 'null');
    if (saved) { if (saved.hz && HLBL[saved.hz]) S.hz = saved.hz; if (saved.sym && !WANT) WANT = saved.sym; }
  } catch (e) { /* ignore */ }
  const save = () => { try { sessionStorage.setItem('ai-state', JSON.stringify({ hz: S.hz, sym: S.sym })); } catch (e) { /* ignore */ } };

  const CSS = `
.ai-badge{display:inline-block;padding:1px 6px;border-radius:2px;font-size:9.5px;font-weight:700;letter-spacing:.3px;vertical-align:middle}
.ai-b-hi{background:#12301b;color:#5ad27a;border:1px solid #28663b}
.ai-b-md{background:#2d2108;color:#ffa028;border:1px solid #664a12}
.ai-b-lo{background:#301318;color:#ff6b9a;border:1px solid #662432}
.ai-b-ov{background:#302006;color:#ffcc55;border:1px solid #8a5b10}
.ai-b-up{background:#12301b;color:#5ad27a;border:1px solid #28663b}
.ai-b-dn{background:#301318;color:#ff6b9a;border:1px solid #662432}
.ai-b-mx{background:#1b1b1b;color:var(--mu);border:1px solid #333}
.ai-k3{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:4px}
@media(max-width:960px){.ai-k3{grid-template-columns:1fr}}
.ai-hc{background:#0b0b0b;border:1px solid var(--ln);padding:8px 10px}
.ai-hc .hl{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:var(--mu);text-transform:uppercase;letter-spacing:.4px;margin-bottom:3px}
.ai-hc .hp{font-size:20px;font-weight:700;line-height:1.2}
.ai-hc .hs{font-size:11px;color:var(--mu);margin-top:3px;line-height:1.45}
.ai-leg{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:10.5px;color:var(--mu);margin-bottom:4px;align-items:center}
.ai-leg i{display:inline-block;width:9px;height:9px;margin-right:4px;border-radius:1px;vertical-align:middle}
.ai-pills{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.ai-pill{background:#111;border:1px solid #262626;padding:3px 7px;font-size:10.5px;color:var(--mu)}
.ai-pill b{color:var(--yl);margin-left:4px;font-weight:600}
.ai-tb td.r,.ai-tb th.r{text-align:right}
.ai-tb th,.ai-tb td{padding:3px 5px;font-size:10.5px;white-space:nowrap}
.ai-tb tr[data-s]{cursor:pointer}
.ai-tb tr[data-s]:hover td{background:#1d1505}
#ai-main{min-width:0;overflow:hidden}
#ai-main .tw{overflow-x:auto;max-width:100%}
#ai-main .vc-hd a{color:var(--am);text-decoration:none}
#ai-main .vc-hd a:hover{text-decoration:underline}
#ai-main .kv{grid-template-columns:repeat(6,minmax(0,1fr))}
@media(max-width:1180px){#ai-main .kv{grid-template-columns:repeat(3,minmax(0,1fr))}}
.ai-svg{width:100%;display:block;background:#070707;border:1px solid #1e1e1e}
.ai-grid-line{stroke:#1c1c1c;stroke-width:1}
.ai-axis-txt{fill:#8a8a8a;font-size:10px;font-family:inherit}
.ai-warn{background:#231806;border:1px solid #664a12;color:#f5c56b;padding:5px 8px;font-size:10.5px;margin-top:4px;line-height:1.45}
`;

  function secTier(sec) {
    const r = S.d && S.d.sector_reliability && S.d.sector_reliability[sec];
    return r ? r.tier : 'med';
  }
  function tierBadge(sec) {
    const t = TIER[secTier(sec)] || TIER.med;
    return `<span class="ai-badge ${t.cls}">${t.lbl}</span>`;
  }
  function consBadge(o) {
    if (!o) return '<span class="mu">—</span>';
    const full = o.cons_up === o.cons_n || o.cons_dn === o.cons_n || (o.cons_dir && o.cons_dir !== 'mix');
    const cls = o.cons_dir === 'up' ? 'ai-b-up' : o.cons_dir === 'dn' ? 'ai-b-dn' : 'ai-b-mx';
    return `<span class="ai-badge ${cls}">${esc(o.cons || '—')}${full ? ' Tam' : ''}</span>`;
  }
  function isFullCons(o) {
    if (!o) return false;
    return o.cons_dir === 'up' || o.cons_dir === 'dn';
  }
  function setHash(sym) {
    try { history.replaceState(null, '', '#analiz/AI' + (sym ? '&ai=' + encodeURIComponent(sym) : '')); } catch (e) { /* file:// */ }
  }

  window.TTai = (sym) => {
    const u = String(sym || '').toUpperCase();
    WANT = u || null;
    if (window.TTshow) window.TTshow('analiz', 'AI');
    if (S.d && u && S.d.stocks && S.d.stocks[u]) openStock(u);
  };

  // ---------------------------------------------------------------- shell & load
  let ROOT = null;
  dash.draw('ai-root', (el) => {
    if (ROOT === el && el.firstChild && S.d) {
      if (WANT && S.d.stocks && S.d.stocks[WANT] && S.sym !== WANT) { const w = WANT; WANT = null; openStock(w); }
      return;
    }
    ROOT = el;
    if (window.TTvcCSS && !document.getElementById('vc-css')) {
      const st = document.createElement('style'); st.id = 'vc-css'; st.textContent = window.TTvcCSS; document.head.appendChild(st);
    }
    if (!document.getElementById('ai-css')) {
      const st = document.createElement('style'); st.id = 'ai-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    el.innerHTML = '<div class="vc-grid"><div class="pn vc-pick"><h2><span class="n">AI</span>BIST 100 · Tahmin</h2><div class="bd" id="ai-pick">yükleniyor…</div></div><div id="ai-main"><div class="pn"><div class="bd"><p class="note">Olasılıksal fiyat tahmin verisi (data/ai_fcst.json) yükleniyor…</p></div></div></div></div>';
    const v = new Date().toISOString().slice(0, 13);
    fetch('data/ai_fcst.json?v=' + v, { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error('ai_fcst.json · HTTP ' + r.status); return r.json(); })
      .then((d) => {
        S.d = d;
        const w = WANT; WANT = null;
        if (w && d.stocks && d.stocks[w]) openStock(w);
        else openOverview();
      })
      .catch((e) => {
        const p = $('#ai-pick'), m = $('#ai-main');
        if (p) p.innerHTML = `<p class="note">Veri henüz yok (${esc(e.message)}).</p>`;
        if (m) m.innerHTML = `<div class="pn"><div class="bd"><p class="note">GitHub Actions <code>aifcst.yml</code> çalıştığında <code>data/ai_fcst.json</code> otomatik olarak üretilir. Yerelde test için: <code>python scripts/aifcst.py --horizons all --device cpu</code>.</p></div></div>`;
      });
  });

  // ---------------------------------------------------------------- sidebar
  function renderPick() {
    const P = $('#ai-pick');
    if (!P || !S.d) return;
    const entries = Object.entries(S.d.stocks || {});
    const secs = [...new Set(entries.map(([, c]) => c.sec).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
    const q = fold(S.q);
    const list = entries
      .filter(([s, c]) => (!S.sec || c.sec === S.sec) && (S.cons === 'all' || isFullCons(c[S.hz])) && (!q || fold(s).includes(q) || fold(c.n).includes(q)))
      .sort((a, b) => {
        const av = a[1][S.hz] && isN(a[1][S.hz].exp_pct) ? a[1][S.hz].exp_pct : -999;
        const bv = b[1][S.hz] && isN(b[1][S.hz].exp_pct) ? b[1][S.hz].exp_pct : -999;
        return bv - av;
      });
    P.innerHTML = `
      <div class="vc-seg">${['1h', '1d', '1m'].map((h) => `<button data-hz="${h}" aria-pressed="${S.hz === h}">${HLBL[h]}</button>`).join('')}</div>
      <select id="ai-sec"><option value="">Tüm sektörler</option>${secs.map((s) => `<option value="${esc(s)}"${s === S.sec ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>
      <div class="vc-seg">
        <button data-cons="all" aria-pressed="${S.cons === 'all'}">Tümü</button>
        <button data-cons="full" aria-pressed="${S.cons === 'full'}">Tam Uzlaşma</button>
      </div>
      <button class="vc-btn" id="ai-ov-btn">▸ BIST 100 Genel Görünüm (${entries.length})</button>
      <input id="ai-q" placeholder="hisse / kod ara" value="${esc(S.q)}">
      <div class="vc-list">${list.map(([s, c]) => {
        const o = c[S.hz];
        const ep = o ? o.exp_pct : null;
        return `<div data-s="${esc(s)}"${s === S.sym ? ' class="on"' : ''} title="${esc(c.n)} · ${esc(c.sec)}"><b>${esc(s)}</b><span>${esc(c.n)}</span><i class="${tone(ep)}">${o ? sg(ep, 1) : '—'}</i></div>`;
      }).join('') || '<p class="note" style="padding:6px">Filtreye uyan hisse yok.</p>'}</div>
      <p class="note" style="margin-top:4px">Sağ sütun: <b>${HLBL[S.hz]}</b> P50 beklenen getiri (%). En yüksekten sıralı. ${S.hz === '1h' ? '1S tahminleri likit ilk ' + (S.d.n_stocks_hourly || 25) + ' hissede üretilir.' : ''}</p>`;

    P.querySelectorAll('[data-hz]').forEach((b) => {
      b.onclick = () => { S.hz = b.dataset.hz; save(); if (S.sym) openStock(S.sym); else openOverview(); };
    });
    P.querySelectorAll('[data-cons]').forEach((b) => {
      b.onclick = () => { S.cons = b.dataset.cons; if (S.sym) renderPick(); else openOverview(); };
    });
    $('#ai-sec').onchange = (e) => { S.sec = e.target.value; if (S.sym) renderPick(); else openOverview(); };
    $('#ai-ov-btn').onclick = () => openOverview();
    const qi = $('#ai-q');
    qi.oninput = () => { S.q = qi.value; const pos = qi.selectionStart; renderPick(); const n = $('#ai-q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
    P.querySelectorAll('.vc-list [data-s]').forEach((r) => { r.onclick = () => openStock(r.dataset.s); });
  }

  // ---------------------------------------------------------------- overview
  function openOverview() {
    S.sym = null; save(); setHash(null); renderPick();
    const D = S.d;
    const M = $('#ai-main');
    if (!M || !D) return;
    const rows = Object.entries(D.stocks || {}).filter(([, c]) => (!S.sec || c.sec === S.sec) && (S.cons === 'all' || isFullCons(c[S.hz])));
    const activeObjs = rows.map(([, c]) => c[S.hz]).filter(Boolean);
    const medExp = med(activeObjs.map((o) => o.exp_pct));
    const nUp = activeObjs.filter((o) => o.exp_pct > 0).length;
    const nTot = activeObjs.length || 1;
    const nFull = activeObjs.filter(isFullCons).length;
    const avgW = mean(activeObjs.map((o) => o.width_pct));
    const b2 = D.benchmark_v2 || {};
    const pbSum = ['1h', '1d', '1m'].map((h) => b2[h] ? `${HLBL[h]} ${sgp(b2[h].pb_skill_pct, 1)}%` : '').filter(Boolean).join(' · ');
    const warns = D.warnings && D.warnings.length ? `<div class="ai-warn">Uyarılar: ${esc(D.warnings.join(' | '))}</div>` : '';

    M.innerHTML = `
      <div class="vc-hd">
        <span class="t">BIST 100 · Yapay Zekâ Fiyat Tahmini</span>
        <span class="s">TimesFM 3.0 · Chronos-2 · Chronos-3-Base · LightGBM Q-v2 (1S/1G)</span>
        <span class="s" style="margin-left:auto">Günlük: <b>${esc(D.asof_daily || '—')}</b> · Saatlik: <b>${esc(D.asof_hourly || '—')}</b></span>
      </div>
      <div class="kv">${[
        ['MEDYAN BEKLENTİ (' + HLBL[S.hz] + ')', sg(medExp, 2), rows.length + ' hisse medyan P50', tone(medExp)],
        ['YÜKSELİŞ / DÜŞÜŞ', `%${nf((nUp / nTot) * 100, 0)}`, `${nUp} pozitif · ${activeObjs.length - nUp} negatif`, nUp >= activeObjs.length / 2 ? 'up' : 'dn'],
        ['TAM UZLAŞMA', `${nFull} / ${activeObjs.length}`, 'tüm modeller aynı yönde', ''],
        ['ORT. BANT GENİŞLİĞİ', isN(avgW) ? '%' + nf(avgW, 1) : '—', 'P10–P90 kalibreli aralık', ''],
        ['V2 DOĞRULAMA (PB)', b2[S.hz] ? sg(b2[S.hz].pb_skill_pct, 2) : '—', pbSum, b2[S.hz] && b2[S.hz].pb_skill_pct > 0 ? 'up' : ''],
        ['ÇALIŞMA &amp; MODELLER', esc((D.models_active || []).join('+') || '—'), `${esc(String(D.device || 'cpu').toUpperCase())} · ${esc(D.runtime_sec || '—')}s · ${esc((D.generated_utc || '').slice(0, 16).replace('T', ' '))} UTC`, ''],
      ].map(([l, v, c, t]) => `<div><div class="l">${l}</div><div class="v ${t || ''}">${v}</div><div class="c">${c}</div></div>`).join('')}</div>
      ${warns}
      <div class="pn" style="margin-top:4px"><h2><span class="n">AI 1</span>Sektör Medyan Beklentisi (${HLBL[S.hz]})<span class="s">medyan P50 % · sağda 1A v2 sektör güvenilirlik sınıfı</span></h2><div class="bd"><div id="ai-sec-chart"></div></div></div>
      <div class="pn" style="margin-top:4px"><h2><span class="n">AI 2</span>Hisse Tarama Tablosu<span class="s">sıralamak için sütun başlığına, fan grafiği için satıra tıklayın</span></h2><div class="bd"><div class="tw" style="max-height:460px;overflow:auto"><table class="tb ai-tb sticky" id="ai-scr-tb"></table></div></div></div>
      <div class="pn" style="margin-top:4px"><h2><span class="n">AI 3</span>Doğrulama Karnesi, Canlı Skor &amp; Makro Rejim<span class="s">v2 walk-forward (4.250 OOS) + GitHub Actions canlı takip</span></h2><div class="bd" id="ai-val-box"></div></div>`;

    drawSectorChart(rows);
    renderScreenerTable(rows);
    renderValidationBox();
  }

  function drawSectorChart(rows) {
    const box = $('#ai-sec-chart');
    if (!box) return;
    const bySec = {};
    rows.forEach(([, c]) => {
      const o = c[S.hz];
      if (!o || !isN(o.exp_pct)) return;
      (bySec[c.sec] = bySec[c.sec] || []).push(o.exp_pct);
    });
    const data = Object.entries(bySec)
      .map(([sec, vals]) => ({ sec, med: med(vals), n: vals.length, tier: secTier(sec) }))
      .sort((a, b) => b.med - a.med);
    if (!data.length) { box.innerHTML = '<p class="note">Gösterilecek sektör verisi yok.</p>'; return; }

    const W = 760, rowH = 26, padT = 14, padB = 26, padL = 195, padR = 128;
    const H = padT + padB + data.length * rowH;
    const maxA = Math.max(1, ...data.map((d) => Math.abs(d.med))) * 1.18;
    const x = d3.scaleLinear().domain([-maxA, maxA]).range([padL, W - padR]);
    const x0 = x(0);
    const ticks = x.ticks(6);

    let svg = `<svg class="ai-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">`;
    ticks.forEach((t) => {
      svg += `<line class="ai-grid-line" x1="${x(t).toFixed(1)}" x2="${x(t).toFixed(1)}" y1="${padT}" y2="${H - padB}"/>`;
      svg += `<text class="ai-axis-txt" x="${x(t).toFixed(1)}" y="${H - 8}" text-anchor="middle">${sgp(t, 1)}%</text>`;
    });
    svg += `<line stroke="#555" stroke-width="1.2" x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="${padT}" y2="${H - padB}"/>`;

    data.forEach((d, i) => {
      const y = padT + i * rowH;
      const bw = Math.abs(x(d.med) - x0);
      const bx = d.med >= 0 ? x0 : x(d.med);
      const col = d.med >= 0 ? '#5ad27a' : '#ff6b9a';
      const tl = (TIER[d.tier] || TIER.med).lbl;
      const tc = d.tier === 'high' ? '#5ad27a' : d.tier === 'low' ? '#ff6b9a' : '#ffa028';
      const lbl = d.sec.length > 26 ? d.sec.slice(0, 25) + '…' : d.sec;
      svg += `<text class="ai-axis-txt" x="${padL - 8}" y="${y + 16}" text-anchor="end" fill="#d8d8d8">${esc(lbl)} (${d.n})</text>`;
      svg += `<rect x="${bx.toFixed(1)}" y="${y + 5}" width="${Math.max(1.5, bw).toFixed(1)}" height="${rowH - 10}" fill="${col}" fill-opacity="0.82" rx="1"/>`;
      const tx = d.med >= 0 ? x(d.med) + 5 : x(d.med) - 5;
      svg += `<text class="ai-axis-txt" x="${tx.toFixed(1)}" y="${y + 16}" text-anchor="${d.med >= 0 ? 'start' : 'end'}" fill="${col}" font-weight="700">${sg(d.med, 2)}</text>`;
      svg += `<text class="ai-axis-txt" x="${W - 8}" y="${y + 16}" text-anchor="end" fill="${tc}">1A: ${tl}</text>`;
    });
    svg += '</svg>';
    box.innerHTML = svg;
  }

  function renderScreenerTable(rows) {
    const tb = $('#ai-scr-tb');
    if (!tb) return;
    const cols = [
      ['sym', 'Hisse', ''],
      ['n', 'Şirket', ''],
      ['sec', 'Sektör', ''],
      ['tier', 'Güven', ''],
      ['px', 'Fiyat', 'r'],
      ['e1h', '1S %', 'r'],
      ['e1d', '1G %', 'r'],
      ['e1m', '1A %', 'r'],
      ['band1m', '1A P10–P90', 'r'],
      ['w1m', 'Bant %', 'r'],
      ['cons', 'Uzlaşma (' + HLBL[S.hz] + ')', 'r'],
    ];
    const items = rows.map(([sym, c]) => {
      const t = secTier(c.sec);
      return {
        sym, n: c.n, sec: c.sec, tier: t, tierOrd: t === 'high' ? 3 : t === 'med' ? 2 : 1,
        px: c.px,
        e1h: c['1h'] ? c['1h'].exp_pct : null,
        e1d: c['1d'] ? c['1d'].exp_pct : null,
        e1m: c['1m'] ? c['1m'].exp_pct : null,
        q10_1m: c['1m'] ? c['1m'].q10 : null,
        q90_1m: c['1m'] ? c['1m'].q90 : null,
        w1m: c['1m'] ? c['1m'].width_pct : null,
        co: c[S.hz],
        consOrd: c[S.hz] ? (c[S.hz].cons_dir === 'up' ? 3 : c[S.hz].cons_dir === 'dn' ? 2 : 1) : 0,
      };
    });
    const [sk, sd] = S.sort;
    const keyFn = (it) => sk === 'tier' ? it.tierOrd : sk === 'cons' ? it.consOrd : sk === 'band1m' ? it.w1m : it[sk];
    items.sort((a, b) => {
      const av = keyFn(a), bv = keyFn(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'string') return av.localeCompare(bv, 'tr') * sd;
      return (av - bv) * sd;
    });
    tb.innerHTML = `<thead><tr>${cols.map(([k, l, cls]) => `<th data-k="${k}" class="${cls}">${l}${sk === k ? (sd > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
      <tbody>${items.map((it) => `<tr data-s="${esc(it.sym)}">
        <td><b style="color:var(--am)">${esc(it.sym)}</b></td>
        <td style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.n)}</td>
        <td class="mu">${esc(it.sec)}</td>
        <td>${tierBadge(it.sec)}</td>
        <td class="r">${nf(it.px, 2)}</td>
        <td class="r ${tone(it.e1h)}">${sg(it.e1h, 2)}</td>
        <td class="r ${tone(it.e1d)}">${sg(it.e1d, 2)}</td>
        <td class="r ${tone(it.e1m)}"><b>${sg(it.e1m, 2)}</b></td>
        <td class="r mu">${isN(it.q10_1m) ? nf(it.q10_1m, 2) + ' – ' + nf(it.q90_1m, 2) : '—'}</td>
        <td class="r">${isN(it.w1m) ? '%' + nf(it.w1m, 1) : '—'}</td>
        <td class="r">${consBadge(it.co)}</td>
      </tr>`).join('')}</tbody>`;
    tb.querySelectorAll('th[data-k]').forEach((th) => {
      th.onclick = () => { const k = th.dataset.k; S.sort = [k, S.sort[0] === k ? -S.sort[1] : (k === 'sym' || k === 'n' || k === 'sec' ? 1 : -1)]; renderScreenerTable(rows); };
    });
    tb.querySelectorAll('tr[data-s]').forEach((tr) => { tr.onclick = () => openStock(tr.dataset.s); });
  }

  function renderValidationBox() {
    const box = $('#ai-val-box');
    if (!box || !S.d) return;
    const b2 = S.d.benchmark_v2 || {};
    const ls = S.d.live_score || {};
    const rg = S.d.regime || {};

    const v2Rows = ['1h', '1d', '1m'].map((h) => {
      const r = b2[h]; if (!r) return '';
      const lv = ls[h] || { n: 0 };
      const ci = r.pb_ci95 ? `[${sgp(r.pb_ci95[0], 2)}, ${sgp(r.pb_ci95[1], 2)}]` : '—';
      const liveTxt = lv.n > 0 ? `${lv.n} ölçüm · PB ${sg(lv.pb_skill_pct, 1)} · Hit %${nf(lv.hit_pct, 1)} · Cov %${nf(lv.cov80_pct, 1)}` : 'Isınma (0 vade doldu)';
      return `<tr>
        <td><b>${HLBL[h]}</b> <span class="mu">(${esc(r.model)})</span></td>
        <td class="r">${r.n_obs}</td>
        <td class="r ${tone(r.pb_skill_pct)}"><b>${sg(r.pb_skill_pct, 2)}</b></td>
        <td class="r mu">${ci} (p=${nf(r.pb_p, 3)})</td>
        <td class="r">${isN(r.hit_pct) ? '%' + nf(r.hit_pct, 1) : '—'} <span class="mu">(HC %${nf(r.hc_hit_pct, 1)})</span></td>
        <td class="r">${sgp(r.rank_ic, 3)}</td>
        <td class="r">%${nf(r.cov80_raw, 1)} → %${nf(r.cov80_cal, 1)}</td>
        <td class="r ${tone(r.ls_net_bps)}">${sgp(r.ls_net_bps, 1)} bps</td>
        <td class="mu">${liveTxt}</td>
      </tr>`;
    }).join('');

    const no = b2['1m'] && b2['1m'].non_overlap_500;
    const regPills = [
      ['USD/TRY', nf(rg.usdtry, 2)],
      ['XU100', nf(rg.xu100, 1)],
      ['TLREF', isN(rg.tlref) ? '%' + nf(rg.tlref, 2) : '—'],
      ['TÜFE (Yıllık)', isN(rg.cpi_yoy) ? '%' + nf(rg.cpi_yoy, 1) : '—'],
      ['Reel Faiz', isN(rg.real_rate) ? sgp(rg.real_rate, 1) + ' pp' : '—'],
      ['Ex-Ante Reel', isN(rg.ex_ante_real_rate) ? sgp(rg.ex_ante_real_rate, 1) + ' pp' : '—'],
      ['VIX (t−1)', nf(rg.vix, 1)],
      ['4H Yabancı Akımı', isN(rg.foreign_flow_4w) ? sgp(rg.foreign_flow_4w, 1) + ' mn$' : '—'],
      ['Brent', isN(rg.brent) ? nf(rg.brent, 1) + '$' : '—'],
    ].map(([l, v]) => `<span class="ai-pill">${l}<b>${v}</b></span>`).join('');

    box.innerHTML = `<div class="tw"><table class="tb ai-tb" style="font-size:10.5px">
      <thead><tr><th>Ufuk (v2 Walk-Forward)</th><th class="r">OOS</th><th class="r">PB Skill</th><th class="r">%95 CI · p</th><th class="r">Hit (HC)</th><th class="r">Rank IC</th><th class="r">Cov80</th><th class="r">Net L/S</th><th>Canlı OOS</th></tr></thead>
      <tbody>${v2Rows}</tbody>
    </table></div>
    ${no ? `<p class="note" style="margin-top:5px"><b>1A Çakışmasız (Non-Overlapping) Audit (${no.n_obs} OOS):</b> PB Skill <b class="up">${sg(no.pb_skill_pct, 2)}</b> · MAE Skill ${sg(no.mae_skill_pct, 2)} · Hit %${nf(no.hit_pct, 1)} (HC %${nf(no.hc_hit_pct, 1)}) · Rank IC ${sgp(no.rank_ic, 3)} · Net L/S <b class="up">${sgp(no.ls_net_bps, 1)} bps/ay</b> (Sharpe ${nf(no.ls_sharpe, 2)}).</p>` : ''}
    <p class="note" style="margin-top:3px"><b>Önemli Sınırlamalar:</b> ${esc(b2['1h'] && b2['1h'].cost_note || '')} · ${esc(b2['1m'] && b2['1m'].lgbm_note || '')} · ${esc(b2.lora_note || '')}</p>
    <div class="ai-pills">${regPills}</div>`;
  }

  // ---------------------------------------------------------------- single stock
  function loadPx(sym) {
    if (S.pxCache[sym]) return Promise.resolve(S.pxCache[sym]);
    return fetch('data/px/' + encodeURIComponent(sym) + '.tsv?v=' + new Date().toISOString().slice(0, 13))
      .then((r) => r.ok ? r.text() : '')
      .then((txt) => {
        const lines = txt.trim().split(/\r?\n/);
        if (lines.length < 2) return [];
        const out = [];
        for (let i = 1; i < lines.length; i++) {
          const p = lines[i].split('\t');
          const c = parseFloat(p[4]);
          if (p[0] && isFinite(c) && c > 0) out.push({ date: p[0], close: c });
        }
        S.pxCache[sym] = out;
        return out;
      }).catch(() => []);
  }

  function openStock(sym) {
    const c = S.d && S.d.stocks && S.d.stocks[sym];
    if (!c) { openOverview(); return; }
    S.sym = sym; save(); setHash(sym); renderPick();
    const M = $('#ai-main');
    if (!M) return;

    const kcard = (h) => {
      const o = c[h];
      if (!o) {
        return `<div class="ai-hc"><div class="hl"><span>${HLBL[h]}</span><span class="mu">—</span></div><div class="hp mu">—</div><div class="hs">${h === '1h' ? 'Bu hisse saatlik ilk ' + (S.d.n_stocks_hourly || 25) + ' likit evren dışında.' : 'Tahmin verisi yok.'}</div></div>`;
      }
      const ovBadge = (h === '1h' && o.is_overnight === 1) ? ' <span class="ai-badge ai-b-ov">Gece / Açılış Boşluğu</span>' : '';
      const tgt = o.target_ts || o.target_date || '';
      return `<div class="ai-hc">
        <div class="hl"><span>${HLBL[h]} · ${esc(tgt)}</span>${consBadge(o)}</div>
        <div class="hp ${tone(o.exp_pct)}">${nf(o.q50, 2)} <span style="font-size:13px">${sg(o.exp_pct, 2)}</span></div>
        <div class="hs">P10–P90: <b>${nf(o.q10, 2)} – ${nf(o.q90, 2)}</b> (Bant %${nf(o.width_pct, 1)})${ovBadge}</div>
      </div>`;
    };

    const wMap = S.d.weights || {};
    const allM = ['TFM3', 'C2', 'C3', 'LGBM', 'ENS'];
    const mRows = allM.map((mk) => {
      const isEns = mk === 'ENS';
      const lbl = isEns ? 'Ensemble (Kalibreli)' : (MLBL[mk] || mk);
      const col = MC[mk] || '#ccc';
      const cell = (h) => {
        const o = c[h];
        if (!o) return '<td class="r mu">—</td>';
        if (isEns) {
          return `<td class="r"><b>${nf(o.q50, 2)}</b> <span class="${tone(o.exp_pct)}">(${sg(o.exp_pct, 2)})</span><br><span class="mu" style="font-size:9.5px">${nf(o.q10, 2)}–${nf(o.q90, 2)}</span></td>`;
        }
        const mv = o.m && o.m[mk];
        if (!mv) return `<td class="r mu">${h === '1m' && mk === 'LGBM' ? 'Hariç (v2)' : '—'}</td>`;
        const anchorPx = (isN(o.q50) && isN(o.exp_pct) && o.exp_pct > -99) ? (o.q50 / (1 + o.exp_pct / 100)) : c.px;
        const ep = anchorPx > 0 ? (mv[1] / anchorPx - 1) * 100 : null;
        const w = wMap[h] && isN(wMap[h][mk]) ? ` · w=%${nf(wMap[h][mk] * 100, 0)}` : '';
        return `<td class="r">${nf(mv[1], 2)} <span class="${tone(ep)}">(${sg(ep, 2)})</span><br><span class="mu" style="font-size:9.5px">${nf(mv[0], 2)}–${nf(mv[2], 2)}${w}</span></td>`;
      };
      return `<tr${isEns ? ' style="background:#141414;border-top:1px solid #444"' : ''}><td><span style="display:inline-block;width:8px;height:8px;background:${col};margin-right:6px;border-radius:1px"></span><b>${esc(lbl)}</b></td>${cell('1h')}${cell('1d')}${cell('1m')}</tr>`;
    }).join('');

    M.innerHTML = `
      <div class="vc-hd">
        <span class="t">${esc(sym)}</span>
        <span>${esc(c.n)}</span>
        <span class="s">${esc(c.sec)} ${tierBadge(c.sec)} · Son: <b>${nf(c.px, 2)} TL</b> (${esc(c.asof || '')})</span>
        <span class="s" style="margin-left:auto"><a href="#analiz/DCF&dcf=${esc(sym)}">DCF →</a> · <a href="#analiz/VCR&vcr=${esc(sym)}">VCR →</a> · <a href="#analiz/FCST">FCST →</a></span>
      </div>
      <div class="ai-k3">${kcard('1h')}${kcard('1d')}${kcard('1m')}</div>
      <div class="pn"><h2><span class="n">AI 1</span>90 Günlük Fiyat Geçmişi &amp; 21 İş Günü Olasılıksal Yelpaze<span class="s">P10–P90 kalibreli koni · bireysel model P50 noktaları</span></h2><div class="bd">
        <div class="ai-leg">
          <span><i style="background:#d8d8d8"></i>Gerçekleşen Kapanış</span>
          <span><i style="background:rgba(255,160,40,0.28);border:1px solid #ffa028"></i>Ensemble P10–P90 Konisi</span>
          <span><i style="background:#e8e8e8"></i>Ensemble P50</span>
          <span><i style="background:${MC.TFM3}"></i>TimesFM 3.0</span>
          <span><i style="background:${MC.C2}"></i>Chronos-2</span>
          <span><i style="background:${MC.C3}"></i>Chronos-3-Base</span>
        </div>
        <div id="ai-fan-box"><p class="note">fiyat geçmişi yükleniyor…</p></div>
      </div></div>
      <div class="pn" style="margin-top:4px"><h2><span class="n">AI 2</span>Model Kırılımı &amp; Nedensel Ağırlıklar<span class="s">P50 (beklenen %) · altında P10–P90 ve aktif ensemble ağırlığı</span></h2><div class="bd">
        <div class="tw"><table class="tb ai-tb"><thead><tr><th>Model</th><th class="r">1 Saat (1S)</th><th class="r">1 Gün (1G)</th><th class="r">1 Ay (1A)</th></tr></thead><tbody>${mRows}</tbody></table></div>
      </div></div>
      <details class="nt" style="margin-top:4px"><summary>Yöntem, Doğrulama &amp; Sınırlamalar</summary><p class="note">
        <b>Sıkı Nedensellik:</b> ABD kapanışlı seriler (<code>TUR</code>, <code>SPY</code>, <code>EEM</code>, <code>VIX</code>, <code>TNX</code>, <code>HYG</code>, <code>EMB</code>) BIST 18:00 kapanışı sonrası kesinleştiği için +1 BIST iş günü kaydırılır. Repo makro verilerine yayın gecikmesi uygulanır (<code>eq_flow</code>/<code>cr_loans</code> +7g, <code>drv_card</code> +14g, EVDS aylık +35g). <code>fa_bist.txt</code> yalnızca evren seçimi (<code>in100</code>, sektör, piyasa değeri) için kullanılır; statik rasyolar özellik olarak girmez.<br>
        <b>Kalibrasyon &amp; Modeller:</b> Google TimesFM 3.0, Amazon Chronos-2 ve Amazon Chronos-3-Base (<code>clip_nonnegative=False</code> getiri modlarında) sıralı ve düşük RAM ile çalışır. <code>LightGBM Quantile v2</code> yalnızca 1S ve 1G'ye dahildir; 1A ufkunda aşırı öğrenme (-13% ila -22% PB) nedeniyle çıkarılmıştır. Belirsizlik bantları <b>Damped Asymmetric ACI</b> (1S'de gün içi/gece ayrı <b>Regime Damped ACI</b>) ile kalibre edilir.<br>
        <b>İşlem Maliyeti &amp; LoRA Bulgusu:</b> 10 bps gidiş-dönüş maliyet dahil edildiğinde 1S tahminleri tek başına gün içi trade için maliyet üstü değildir. TimesFM 3.0 için hisse başı sıfırdan LoRA çalışmamıştır (val Δ=0); kovaryatlı Zero-Shot (+4,33% PB), tek değişkenli LoRA'nın (+1,86%) 2,3 katıdır. Yatırım tavsiyesi değildir.
      </p></details>`;

    loadPx(sym).then((hist) => {
      if (S.sym !== sym) return;
      drawFanChart(sym, c, hist);
    });
  }

  function drawFanChart(sym, c, hist) {
    const box = $('#ai-fan-box');
    if (!box) return;
    const h90 = (hist || []).slice(-90);
    const o1m = c['1m'];
    const o1d = c['1d'];
    const path = (o1m && Array.isArray(o1m.path) && o1m.path.length) ? o1m.path : [];
    if (!h90.length && !path.length) { box.innerHTML = '<p class="note">Fan grafiği için fiyat verisi bulunamadı.</p>'; return; }

    const parseD = (s) => new Date(s + 'T00:00:00Z');
    const histPts = h90.map((p) => ({ d: parseD(p.date), y: p.close }));
    const anchor = histPts.length ? histPts[histPts.length - 1] : { d: parseD(c.asof || new Date().toISOString().slice(0, 10)), y: c.px };
    const fanPts = [{ d: anchor.d, q10: anchor.y, q50: anchor.y, q90: anchor.y }]
      .concat(path.map(([dt, q10, q50, q90]) => ({ d: parseD(dt), q10, q50, q90 })));

    const allDates = histPts.map((p) => p.d).concat(fanPts.map((p) => p.d));
    const allY = histPts.map((p) => p.y).concat(fanPts.flatMap((p) => [p.q10, p.q90]));
    if (o1m && o1m.m) Object.values(o1m.m).forEach((arr) => { if (isN(arr[1])) allY.push(arr[1]); });
    const yMin = d3.min(allY) * 0.97;
    const yMax = d3.max(allY) * 1.03;

    const W = 800, H = 290, padL = 62, padR = 72, padT = 18, padB = 30;
    const x = d3.scaleUtc().domain([d3.min(allDates), d3.max(allDates)]).range([padL, W - padR]);
    const y = d3.scaleLinear().domain([yMin, yMax]).nice(5).range([H - padB, padT]);

    const lineGen = d3.line().x((p) => x(p.d)).y((p) => y(p.y));
    const p50Gen = d3.line().x((p) => x(p.d)).y((p) => y(p.q50));
    const areaGen = d3.area().x((p) => x(p.d)).y0((p) => y(p.q10)).y1((p) => y(p.q90));

    let svg = `<svg class="ai-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">`;
    y.ticks(5).forEach((t) => {
      svg += `<line class="ai-grid-line" x1="${padL}" x2="${W - padR}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/>`;
      svg += `<text class="ai-axis-txt" x="${padL - 7}" y="${(y(t) + 3).toFixed(1)}" text-anchor="end">${nf(t, t >= 100 ? 0 : 1)}</text>`;
    });
    x.ticks(6).forEach((t) => {
      const lbl = `${String(t.getUTCDate()).padStart(2, '0')}.${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
      svg += `<text class="ai-axis-txt" x="${x(t).toFixed(1)}" y="${H - 10}" text-anchor="middle">${lbl}</text>`;
    });

    // Today divider
    const xNow = x(anchor.d);
    svg += `<line stroke="#444" stroke-dasharray="3,3" stroke-width="1" x1="${xNow.toFixed(1)}" x2="${xNow.toFixed(1)}" y1="${padT}" y2="${H - padB}"/>`;
    svg += `<text class="ai-axis-txt" x="${(xNow - 4).toFixed(1)}" y="${padT + 10}" text-anchor="end" fill="#999">Bugün</text>`;

    // History line
    if (histPts.length > 1) {
      svg += `<path d="${lineGen(histPts)}" fill="none" stroke="#d8d8d8" stroke-width="1.6"/>`;
    }
    // Fan cone & P50 line
    if (fanPts.length > 1) {
      svg += `<path d="${areaGen(fanPts)}" fill="#ffa028" fill-opacity="0.22" stroke="#ffa028" stroke-opacity="0.45" stroke-width="0.9"/>`;
      svg += `<path d="${p50Gen(fanPts)}" fill="none" stroke="#e8e8e8" stroke-width="1.9" stroke-dasharray="4,2"/>`;
      const endPt = fanPts[fanPts.length - 1];
      const xe = x(endPt.d);
      svg += `<circle cx="${xe.toFixed(1)}" cy="${y(endPt.q50).toFixed(1)}" r="3.2" fill="#e8e8e8"/>`;
      svg += `<text class="ai-axis-txt" x="${(xe + 6).toFixed(1)}" y="${(y(endPt.q90) + 3).toFixed(1)}" fill="#ffa028">P90 ${nf(endPt.q90, 1)}</text>`;
      svg += `<text class="ai-axis-txt" x="${(xe + 6).toFixed(1)}" y="${(y(endPt.q50) + 3).toFixed(1)}" fill="#e8e8e8" font-weight="700">P50 ${nf(endPt.q50, 1)}</text>`;
      svg += `<text class="ai-axis-txt" x="${(xe + 6).toFixed(1)}" y="${(y(endPt.q10) + 3).toFixed(1)}" fill="#ffa028">P10 ${nf(endPt.q10, 1)}</text>`;
      // Individual model P50 markers at +21 trading days
      if (o1m && o1m.m) {
        Object.entries(o1m.m).forEach(([mk, mv], idx) => {
          if (!mv || !isN(mv[1]) || !MC[mk]) return;
          const ox = xe - 10 + idx * 5;
          svg += `<circle cx="${ox.toFixed(1)}" cy="${y(mv[1]).toFixed(1)}" r="3.8" fill="${MC[mk]}" stroke="#070707" stroke-width="1"><title>${esc(MLBL[mk] || mk)}: ${nf(mv[1], 2)}</title></circle>`;
        });
      }
    }
    // 1D marker
    if (o1d && isN(o1d.q50) && o1d.target_date) {
      const x1 = x(parseD(o1d.target_date));
      svg += `<circle cx="${x1.toFixed(1)}" cy="${y(o1d.q50).toFixed(1)}" r="2.8" fill="#5ad27a"><title>1G P50: ${nf(o1d.q50, 2)}</title></circle>`;
    }
    svg += '</svg>';
    box.innerHTML = svg;
  }
})();
