/* Data live: FRED (data/macro.json), CEX (Binance, cadangan OKX), DEX (Hyperliquid), CoinGecko */
(function(){
const $ = id => document.getElementById(id);
const COINS = ['BTC','ETH','SOL','PAXG'];
let MACRO = null;
const CG = {};   // arah TOTAL/TOTAL2/... dari CoinGecko

async function getJSON(url, opt){
  const res = await fetch(url, {...opt, signal: AbortSignal.timeout(8000)});
  if(!res.ok) throw new Error(res.status);
  return res.json();
}
const num = (v,d=2) => Number.isFinite(v) ? v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}) : '—';
const sign = (v,d=2) => Number.isFinite(v) ? (v>0?'+':'')+num(v,d) : '—';
const clr = v => v>0 ? 'var(--signal)' : v<0 ? 'var(--loss)' : 'var(--ink-dim)';

/* ── arah otomatis di Signal Board ── */
const dataDir = id => CG[id] ? CG[id].dir : (MACRO?.indicators[id]?.dir);

function info(){
  const el = $('live-info'), id = ST.ind, m = MACRO?.indicators[id], c = CG[id];
  let txt;
  if(c) txt = `CoinGecko · ${c.text}`;
  else if(m) txt = `FRED ${m.series} · ${m.label}: ${num(m.value)} (${m.date}) · ${sign(m.change)} sejak ${m.refDate}`;
  else txt = `${id}: belum ada data otomatis, pilih arah manual`;
  const d = dataDir(id);
  if(d === 0) txt += ' · DATAR, arah di bawah hanya skenario';
  else if(d && d !== ST.dir) txt += ' · mode skenario manual (berlawanan dengan data)';
  else if(d) txt += ' · arah mengikuti data';
  el.textContent = txt;
}
function pick(id){ ST.ind = id; ST.dir = dataDir(id) || 1; renderBoard(); info(); }
window.setInd = pick;
window.setGroup = g => { ST.group = g; pick(IND_GROUPS.find(x=>x.id===g).inds[0].id); };
window.setDir = d => { ST.dir = d; renderBoard(); info(); };

/* ── KESIMPULAN: gabungan semua arah FRED x skor di tabel C ── */
const BATAS = 0.3;   // |nilai| di bawah ini = TUNGGU
function summary(){
  let box = $('sum-box');
  if(!box){
    box = document.createElement('div'); box.id='sum-box'; box.className='reminder-panel';
    $('tab-signals').before(box);
  }
  const used = Object.keys(C).filter(k=>!CG[k] && MACRO.indicators[k]?.dir);
  const assets = [...new Set(SECTIONS.flatMap(sec=>sec.assets.map(a=>a.id)))];
  const rows = assets.map(a=>{
    let sum=0, max=0; const pro=[], con=[];
    for(const k of used){
      const v = (C[k][a]||0)*MACRO.indicators[k].dir;
      if(!v) continue;
      sum+=v; max+=Math.abs(v);
      (v>0?pro:con).push(k+(MACRO.indicators[k].dir>0?'↑':'↓'));
    }
    return {a, r: max?sum/max:0, n:pro.length+con.length, pro, con};
  });
  const group = (title,color,list)=>`<div style="margin-top:8px"><b style="color:${color}">${title} (${list.length})</b>${list.map(x=>
    `<details style="padding:3px 0;border-bottom:1px solid var(--line)"><summary style="cursor:pointer"><b>${x.a}</b> · ${sign(x.r*100,0)} · ${x.pro.length} mendukung naik, ${x.con.length} turun</summary>
     <div style="color:var(--ink-dim);padding:3px 0 3px 14px">Naik: ${x.pro.join(', ')||'—'}<br>Turun: ${x.con.join(', ')||'—'}</div></details>`).join('')||'<div style="color:var(--ink-faint)">tidak ada</div>'}</div>`;
  const long = rows.filter(x=>x.n>=3 && x.r>=BATAS).sort((a,b)=>b.r-a.r);
  const short = rows.filter(x=>x.n>=3 && x.r<=-BATAS).sort((a,b)=>a.r-b.r);
  const wait = rows.filter(x=>!long.includes(x) && !short.includes(x));
  box.innerHTML = `<div class="live-box" style="font-family:var(--mono);font-size:11px">
    <div class="live-head"><span>KESIMPULAN MAKRO (BIAS, BUKAN SINYAL ENTRY)</span><span>${used.length} indikator FRED · skala -100 s/d +100</span></div>
    ${group('LONG','var(--signal)',long)}${group('SHORT','var(--loss)',short)}${group('TUNGGU','var(--ink-dim)',wait)}
    <div style="margin-top:8px;color:var(--ink-faint);font-size:9px">Dihitung dari skor korelasi buatan sendiri, belum di-backtest. Semua indikator berbobot sama. Klik aset untuk rinciannya.</div></div>`;
}

/* ── harga CEX vs DEX ── */
async function cex(){
  try{
    const syms = encodeURIComponent(JSON.stringify(COINS.map(c=>c+'USDT')));
    const d = await getJSON(`https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${syms}`);
    return {src:'Binance', px:Object.fromEntries(d.map(t=>[t.symbol.replace('USDT',''),{p:+t.lastPrice,ch:+t.priceChangePercent}]))};
  }catch(e){
    const d = await getJSON('https://www.okx.com/api/v5/market/tickers?instType=SPOT');
    const px = {};
    for(const t of d.data){
      const [c,q] = t.instId.split('-');
      if(q==='USDT' && COINS.includes(c)) px[c] = {p:+t.last, ch:(t.last/t.open24h-1)*100};
    }
    return {src:'OKX', px};
  }
}
async function dex(){
  const [meta,ctx] = await getJSON('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'metaAndAssetCtxs'})});
  const px = {};
  meta.universe.forEach((u,i)=>{ if(COINS.includes(u.name)) px[u.name] = {p:+ctx[i].markPx, funding:+ctx[i].funding*100}; });
  return px;
}
async function prices(){
  const [c,d] = await Promise.allSettled([cex(), dex()]);
  const C_ = c.status==='fulfilled' ? c.value : {src:'CEX gagal', px:{}};
  const D = d.status==='fulfilled' ? d.value : {};
  $('px-cex').textContent = C_.src;
  $('px-body').innerHTML = COINS.map(k=>{
    const a = C_.px[k], b = D[k];
    const spread = a && b ? (b.p/a.p-1)*100 : NaN;
    return `<tr><td>${k==='PAXG'?'PAXG (emas)':k}</td><td>${num(a?.p)}</td><td style="color:${clr(a?.ch)}">${sign(a?.ch)}%</td><td>${num(b?.p)}</td><td style="color:${clr(spread)}">${sign(spread,3)}%</td><td style="color:${clr(b?.funding)}">${sign(b?.funding,4)}%</td></tr>`;
  }).join('');
  $('px-status').textContent = (c.status==='fulfilled'||d.status==='fulfilled') ? 'diperbarui '+new Date().toLocaleTimeString('id-ID') : 'gagal memuat harga';
}

/* ── TOTAL / TOTAL2 / TOTAL3 / OTHERS (perubahan 24 jam) ── */
async function totals(){
  try{
    const [g,top] = await Promise.all([
      getJSON('https://api.coingecko.com/api/v3/global'),
      getJSON('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=10&page=1'),
    ]);
    const total = g.data.total_market_cap.usd;
    const prev = total/(1+g.data.market_cap_change_percentage_24h_usd/100);
    const minus = list => {
      const now = total - list.reduce((s,x)=>s+x.market_cap,0);
      const was = prev - list.reduce((s,x)=>s+x.market_cap-x.market_cap_change_24h,0);
      return {now, was};
    };
    const by = s => top.filter(x=>s.includes(x.symbol));
    const sets = {TOTAL:{now:total,was:prev}, TOTAL2:minus(by(['btc'])), TOTAL3:minus(by(['btc','eth'])), OTHERS:minus(top)};
    for(const [k,v] of Object.entries(sets)){
      const ch = (v.now/v.was-1)*100;
      CG[k] = {dir: Math.abs(ch)<0.3?0:Math.sign(ch), text:`${k}: $${num(v.now/1e9,0)} miliar · ${sign(ch)}% 24 jam`};
    }
    const dom = sets.OTHERS.now/total*100, ch = dom - sets.OTHERS.was/prev*100;
    CG['OTHERS.D'] = {dir: Math.abs(ch)<0.1?0:Math.sign(ch), text:`OTHERS.D: ${num(dom)}% · ${sign(ch)} poin 24 jam`};
    info();
  }catch(e){ console.warn('CoinGecko', e.message); }
}

/* ── korelasi BTC vs makro, dihitung dari data ── */
function pearson(x,y){
  const n=x.length, mx=x.reduce((a,b)=>a+b,0)/n, my=y.reduce((a,b)=>a+b,0)/n;
  let xy=0,xx=0,yy=0;
  for(let i=0;i<n;i++){ xy+=(x[i]-mx)*(y[i]-my); xx+=(x[i]-mx)**2; yy+=(y[i]-my)**2; }
  return xy/Math.sqrt(xx*yy);
}
async function correlations(){
  if(!MACRO) return;
  try{
    const k = await getJSON('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=400');
    const btc = new Map(k.filter(r=>r[6]<Date.now()).map(r=>[new Date(r[0]).toISOString().slice(0,10), +r[4]]));
    // [kunci, nama, pakai selisih (bukan return %)]
    const list = [['DXY','Dollar (broad)'],['VIX','VIX',true],['US02Y','US 2Y',true],['US10Y','US 10Y',true],['T5YIE','Breakeven 5Y',true],['SP500','S&P 500'],['NASDAQ','Nasdaq 100'],['OIL','Minyak WTI']];
    $('corr-body').innerHTML = list.map(([key,name,diff])=>{
      const h = MACRO.indicators[key]?.history.filter(([d])=>btc.has(d)) || [];
      const x=[], y=[];
      for(let i=1;i<h.length;i++){
        x.push(diff ? h[i][1]-h[i-1][1] : h[i][1]/h[i-1][1]-1);
        y.push(btc.get(h[i][0])/btc.get(h[i-1][0])-1);
      }
      const cell = n => { if(x.length<n) return '<td>—</td>'; const r=pearson(x.slice(-n),y.slice(-n)); return `<td style="color:${clr(Math.abs(r)<0.2?0:r)}">${sign(r)}</td>`; };
      return `<tr><td>${name}</td>${cell(30)}${cell(90)}<td>${h.length?h.at(-1)[0]:'—'}</td></tr>`;
    }).join('');
  }catch(e){ $('corr-body').innerHTML='<tr><td colspan="4">Gagal memuat harga BTC harian</td></tr>'; }
}

/* ── FRED + jadwal rilis ── */
function nyToUTC(date,time){
  const guess = new Date(`${date}T${time}:00Z`);
  const ny = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'}).format(guess);
  const offset = (guess.getUTCHours()-Number(ny)+24)%24;
  return new Date(guess.getTime()+offset*3600000);
}
function applyReleases(){
  const names = new Set(MACRO.releases.map(r=>r.name));
  const keep = ALL_SCHEDULED.filter(e=>!names.has(e.name));
  const fresh = MACRO.releases.map(r=>{
    const d = nyToUTC(r.date,r.timeNY);
    return {date:r.date, time:d.toISOString().slice(11,16), name:r.name, flag:'🇺🇸'};
  });
  ALL_SCHEDULED.splice(0, ALL_SCHEDULED.length, ...keep, ...fresh);
  renderReminder();
}
async function macro(){
  try{
    // baca dari repo dulu: commit bot tidak selalu memicu GitHub Pages terbit ulang
    MACRO = await getJSON('https://raw.githubusercontent.com/otosakaayuu/Macro-Correlation/main/data/macro.json')
      .catch(()=>getJSON('data/macro.json?t='+Date.now()));
    const age = (Date.now()-new Date(MACRO.generatedAt))/3600000;
    $('fred-status').textContent = `FRED diperbarui ${new Date(MACRO.generatedAt).toLocaleString('id-ID')}${age>24?' ⚠ lebih dari 24 jam, cek GitHub Actions':''}`;
    applyReleases();
    pick(ST.ind);
    summary();
    correlations();
  }catch(e){
    $('fred-status').textContent = 'data/macro.json belum ada. Jalankan workflow "Sync FRED".';
    info();
  }
}

// renderReminder menimpa teks verifikasi tiap menit; koreksi labelnya
const baseReminder = window.renderReminder;
const note = () => { const el=document.querySelector('.rem-verified'); if(el && MACRO) el.textContent='CPI, NFP, PPI, PCE, Retail: jadwal FRED · bank sentral: manual'; };
window.renderReminder = () => { baseReminder(); note(); };
setInterval(note, 1000);

macro(); prices(); totals();
const every = (fn,ms) => setInterval(()=>{ if(!document.hidden) fn(); }, ms);
every(prices, 5000);
every(totals, 180000);
every(macro, 1800000);
})();
