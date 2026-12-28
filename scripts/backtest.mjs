// Backtest skor makro: bobot lama vs bobot + kekuatan. Jalankan: node scripts/backtest.mjs
import { readFile } from 'node:fs/promises';
const read = f => readFile(f, 'utf8');
const [html, live, upd] = await Promise.all(['index.html', 'live.js', 'scripts/update-macro.mjs'].map(read));
const lit = (src, name, end) => Function('return ' + src.split(`const ${name}`)[1].split(end)[0].replace(/^\s*=\s*/, '') + end.replace(';', ''))();
const C = lit(html, 'C', '\n};'), SERIES = lit(upd, 'SERIES', '\n};'), KUAT = lit(live, 'KUAT', '};');
const KEY = process.env.FRED_API_KEY || upd.match(/\|\| '(\w+)'/)?.[1];
const DAY = 864e5, H = 28 * DAY; // horizon 4 minggu

async function fred(id) {
  const u = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&observation_start=2014-01-01&file_type=json&api_key=${KEY}`;
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`);
  await new Promise(s => setTimeout(s, 600));
  return (await r.json()).observations.filter(o => o.value !== '.').map(o => [Date.parse(o.date), +o.value]);
}
const at = (a, t) => { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; a[m][0] <= t ? l = m + 1 : h = m; } return l - 1; };

const ind = {};
for (const [k, s] of Object.entries(SERIES)) {
  if (!C[k]) continue;
  let o = await fred(s.id);
  if (s.yoy) { const by = new Map(o); o = o.map(([t, v]) => { const d = new Date(t); d.setUTCFullYear(d.getUTCFullYear() - 1); return [t, (v / by.get(+d) - 1) * 100]; }).filter(x => Number.isFinite(x[1])); }
  const gap = (o.at(-1)[0] - o.at(-11)[0]) / 10 / DAY;
  // jeda terbit, supaya backtest tidak "mengintip" data yang belum keluar
  ind[k] = { o, s, delay: (gap > 60 ? 120 : gap > 20 ? 45 : gap > 5 ? 8 : 2) * DAY };
}
const dirAt = (k, t) => {
  const { o, s, delay } = ind[k], i = at(o, t - delay);
  if (i < s.lag) return 0;
  const ch = o[i][1] - o[i - s.lag][1];
  return Math.abs(ch) <= s.flat ? 0 : Math.sign(ch);
};

const px = {};
for (const [a, id] of Object.entries({ BTC: 'CBBTCUSD', ETH: 'CBETHUSD', SPY: 'SP500', QQQ: 'NASDAQ100', OIL: 'DCOILWTICO' })) px[a] = await fred(id);
// nilai 1 unit mata uang dalam USD
const usd = { USD: null };
for (const [c, id, inv] of [['EUR', 'DEXUSEU'], ['GBP', 'DEXUSUK'], ['AUD', 'DEXUSAL'], ['NZD', 'DEXUSNZ'], ['JPY', 'DEXJPUS', 1], ['CAD', 'DEXCAUS', 1], ['CHF', 'DEXSZUS', 1]])
  usd[c] = (await fred(id)).map(([t, v]) => [t, inv ? 1 / v : v]);
const assets = new Set(Object.values(C).flatMap(Object.keys));
for (const a of assets) {
  const b = a.slice(0, 3), q = a.slice(3);
  if (a.length !== 6 || !(b in usd) || !(q in usd)) continue;
  const days = (usd[b] || usd[q]).map(x => x[0]);
  const val = (c, t) => (c === 'USD' ? 1 : usd[c][at(usd[c], t)]?.[1]);
  px[a] = days.map(t => [t, val(b, t) / val(q, t)]).filter(x => x[1] > 0);
}

function run(a, strong) {
  const p = px[a];
  let n = 0, hit = 0, ret = 0, all = 0, up = 0;
  for (let t = Date.parse('2016-01-01'); t + H <= p.at(-1)[0]; t += H) {
    const i = at(p, t), j = at(p, t + H);
    if (i < 0 || j <= i || p[i][1] <= 0 || t - p[i][0] > 10 * DAY) continue;
    const move = p[j][1] / p[i][1] - 1;
    all++; if (move > 0) up++;
    let sum = 0, max = 0, count = 0;
    for (const k in ind) {
      const v = (C[k][a] || 0) * dirAt(k, t) * (strong ? KUAT[k] || 1 : 1);
      if (v) { sum += v; max += Math.abs(v); count++; }
    }
    const r = max ? sum / max : 0;
    if (count < 3 || Math.abs(r) < 0.3) continue;
    n++; if (Math.sign(r) === Math.sign(move)) hit++; ret += Math.sign(r) * move;
  }
  return { n, hit: n ? (100 * hit / n).toFixed(0) + '%' : '-', ret: n ? (100 * ret / n).toFixed(2) + '%' : '-', base: all ? (100 * up / all).toFixed(0) + '%' : '-' };
}

console.log('## Backtest skor makro (horizon 4 minggu, tanpa overlap, sejak 2016)\n');
console.log('| Aset | Sinyal lama | Tepat | Rata2 hasil | Sinyal baru | Tepat | Rata2 hasil | Frekuensi naik |\n|---|---|---|---|---|---|---|---|');
for (const a of Object.keys(px)) {
  const o = run(a, false), w = run(a, true);
  console.log(`| ${a} | ${o.n} | ${o.hit} | ${o.ret} | ${w.n} | ${w.hit} | ${w.ret} | ${o.base} |`);
}
console.log('\nBandingkan "Tepat" dengan "Frekuensi naik" (atau 100% dikurangi itu). Di bawah 30 sinyal jangan dipercaya. Data FRED sudah direvisi, belum termasuk biaya transaksi. Emas, perak, tembaga, dan altcoin tidak diuji.');
