// Menarik data FRED (API resmi) -> data/macro.json. Key: env FRED_API_KEY, atau nilai bawaan di bawah. Node 20+.
import { writeFile, readFile, mkdir } from 'node:fs/promises';

const KEY = process.env.FRED_API_KEY || 'ff236eb17621f177d05ca7c9e745b737';
if (!KEY) { console.error('FRED_API_KEY belum diset (Settings > Secrets > Actions).'); process.exit(1); }

// lag  = jarak pembanding (jumlah observasi)
// yoy  = observasi per tahun; arah dihitung dari laju tahunan, bukan level indeks
// flat = perubahan di bawah ini dianggap datar
const SERIES = {
  DXY:      { id:'DTWEXBGS',  label:'Broad Dollar Index (proxy DXY)', lag:20, flat:0.3 },
  VIX:      { id:'VIXCLS',    label:'VIX', lag:5, flat:0.5 },
  US02Y:    { id:'DGS2',      label:'US 2Y yield (%)', lag:20, flat:0.05 },
  US10Y:    { id:'DGS10',     label:'US 10Y yield (%)', lag:20, flat:0.05 },
  WALCL:    { id:'WALCL',     label:'Fed balance sheet (juta USD)', lag:4, flat:5000 },
  RRPONTSY: { id:'RRPONTSYD', label:'Reverse repo (miliar USD)', lag:20, flat:5 },
  PCEPILFE: { id:'PCEPILFE',  label:'Core PCE YoY (%)', yoy:12, lag:3, flat:0.05 },
  CPIAUCSL: { id:'CPIAUCSL',  label:'CPI YoY (%)', yoy:12, lag:3, flat:0.05 },
  WTREGEN:  { id:'WTREGEN',   label:'Treasury General Account (juta USD)', lag:4, flat:5000 },
  UNRATE:   { id:'UNRATE',    label:'Unemployment rate (%)', lag:3, flat:0.05 },
  FEDFUNDS: { id:'FEDFUNDS',  label:'Fed funds rate (%)', lag:3, flat:0.05 },
  M2SL:     { id:'M2SL',      label:'M2 (miliar USD)', lag:3, flat:20 },
  GDPC1:    { id:'GDPC1',     label:'Real GDP YoY (%)', yoy:4, lag:1, flat:0.1 },
  RECPROUS: { id:'RECPROUSM156N', label:'Recession probability (%)', lag:3, flat:0.1 },
  T5YIE:    { id:'T5YIE',     label:'5Y breakeven (%)', lag:20, flat:0.03 },
  HG1:      { id:'PCOPPUSDM', label:'Copper global, bulanan (USD/ton)', lag:3, flat:50 },
  // hanya untuk tabel korelasi
  SP500:    { id:'SP500',      label:'S&P 500', lag:20, flat:0 },
  NASDAQ:   { id:'NASDAQ100',  label:'Nasdaq 100', lag:20, flat:0 },
  OIL:      { id:'DCOILWTICO', label:'WTI', lag:20, flat:0 },
};

// release_id FRED untuk jadwal rilis mendatang (jam New York)
const RELEASES = [
  { id:10,  name:'US CPI (Inflation)',         time:'08:30' },
  { id:50,  name:'Nonfarm Payrolls (NFP)',     time:'08:30' },
  { id:46,  name:'US PPI (Producer Prices)',   time:'08:30' },
  { id:54,  name:'US Core PCE (Fed favorite)', time:'08:30' },
  { id:9,   name:'US Retail Sales',            time:'08:30' },
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fred(path, params) {
  const url = new URL(`https://api.stlouisfed.org/fred/${path}`);
  url.search = new URLSearchParams({ ...params, api_key: KEY, file_type: 'json' });
  for (let i = 0; ; i++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (res.ok) return res.json();
    // jangan pernah log URL: berisi API key
    if (i >= 2) throw new Error(`HTTP ${res.status} ${path}`);
    await sleep(3000 * (i + 1));
  }
}

let old = {};
try { old = JSON.parse(await readFile('data/macro.json', 'utf8')); } catch {}

const out = { generatedAt: new Date().toISOString(), indicators: {}, releases: [] };
let failed = 0;

for (const [key, s] of Object.entries(SERIES)) {
  try {
    const json = await fred('series/observations', { series_id: s.id, sort_order: 'desc', limit: 300 });
    let obs = json.observations.filter(o => o.value !== '.').map(o => [o.date, Number(o.value)]).reverse();
    // RRPONTSYD dan seri lain sudah dalam satuan yang tertulis di label
    if (s.yoy) { // bandingkan tanggal yang sama setahun lalu, bukan mundur sekian baris
      const by = new Map(obs);
      obs = obs.map(([d, v]) => [d, (v / by.get((d.slice(0, 4) - 1) + d.slice(4)) - 1) * 100]).filter(o => Number.isFinite(o[1]));
    }
    const last = obs.at(-1), ref = obs.at(-1 - s.lag);
    const change = last[1] - ref[1];
    out.indicators[key] = {
      series: s.id, label: s.label, date: last[0], value: +last[1].toFixed(3),
      refDate: ref[0], change: +change.toFixed(3),
      dir: Math.abs(change) <= s.flat ? 0 : Math.sign(change),
      history: obs.slice(-200).map(([d, v]) => [d, +v.toFixed(4)]),
    };
  } catch (e) {
    failed++;
    console.error(key, e.message);
    if (old.indicators?.[key]) out.indicators[key] = old.indicators[key];
  }
  await sleep(600);
}

const today = new Date().toISOString().slice(0, 10);
for (const r of RELEASES) {
  try {
    const json = await fred('release/dates', {
      release_id: r.id, include_release_dates_with_no_data: 'true',
      realtime_start: today, realtime_end: '9999-12-31', sort_order: 'asc', limit: 24,
    });
    for (const d of json.release_dates) out.releases.push({ name: r.name, date: d.date, timeNY: r.time });
  } catch (e) {
    failed++;
    console.error(r.name, e.message);
    out.releases.push(...(old.releases || []).filter(x => x.name === r.name));
  }
  await sleep(600);
}

if (!Object.keys(out.indicators).length) { console.error('Tidak ada data sama sekali.'); process.exit(1); }
await mkdir('data', { recursive: true });
await writeFile('data/macro.json', JSON.stringify(out));
console.log(`OK: ${Object.keys(out.indicators).length} indikator, ${out.releases.length} jadwal, ${failed} gagal`);
