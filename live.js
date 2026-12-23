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
const UTAMA = ['BTC','ETH','GOLD','OIL','SPY','QQQ'];
const openSet = new Set();

document.head.insertAdjacentHTML('beforeend', `<style>
#sum-box{font-family:var(--sans);padding-bottom:12px}
.sm-h{font-size:15px;font-weight:700;margin:4px 0 2px}
.sm-s{font-size:11px;color:var(--ink-dim);margin-bottom:10px;line-height:1.5}
.sm-kpi{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:12px}
.sm-k{background:var(--panel);border:1px solid var(--line);border-radius:var(--r-md);padding:8px 10px}
.sm-k span{display:block;font-size:10px;color:var(--ink-dim)}
.sm-k b{font-family:var(--mono);font-size:18px}
.sm-k i{display:block;font-style:normal;font-family:var(--mono);font-size:10px;color:var(--ink-dim)}
.sm-main{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.sm-cols{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:start}
.sm-col{background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--c);border-radius:var(--r-md);padding:8px}
.sm-col h4{font-size:12px;color:var(--c);margin:0 0 6px}
.sm-a{--c:var(--ink-dim);background:var(--panel2);border:1px solid var(--line);border-radius:var(--r-sm);margin-bottom:5px}
.sm-a.L{--c:var(--signal)} .sm-a.S{--c:var(--loss)}
.sm-main .sm-a{border-left:4px solid var(--c);margin:0}
.sm-a summary{list-style:none;cursor:pointer;padding:8px 10px}
.sm-a summary::-webkit-details-marker{display:none}
.sm-top{display:flex;justify-content:space-between;align-items:center;font-family:var(--mono);font-weight:700;font-size:13px}
.sm-tag{font-size:11px;color:var(--c);border:1px solid var(--c);border-radius:var(--r-full);padding:1px 9px}
.sm-bar{position:relative;height:6px;background:var(--line);border-radius:3px;margin:7px 0 4px}
.sm-bar:after{content:'';position:absolute;left:50%;top:-2px;width:1px;height:10px;background:var(--ink-dim)}
.sm-bar em{position:absolute;top:0;height:6px;border-radius:3px;background:var(--c)}
.sm-meta{display:flex;justify-content:space-between;font-size:10px;color:var(--ink-dim)}
.sm-why{padding:0 10px 9px;font-size:10px;color:var(--ink-dim)}
.sm-chip{display:inline-block;font-family:var(--mono);border:1px solid var(--line2);border-radius:var(--r-sm);padding:1px 6px;margin:2px}
@media(max-width:900px){.sm-kpi{grid-template-columns:repeat(3,1fr)}.sm-main,.sm-cols{grid-template-columns:1fr}}
</style>`);

function assetCard(x){
  const t = x.side, v = Math.round(x.r*100);
  const few = x.pro.length+x.con.length<3;
  const label = few?'DATA KURANG':t==='L'?'▲ LONG':t==='S'?'▼ SHORT':'● TUNGGU';
  const w = few?0:v;
  const chips = (l,c) => l.map(k=>`<span class="sm-chip" style="color:${c}">${k}</span>`).join('') || '—';
  return `<details class="sm-a ${t}" data-a="${x.a}"${openSet.has(x.a)?' open':''}><summary>
    <div class="sm-top"><span>${x.a}</span><span class="sm-tag">${label}</span></div>
    <div class="sm-bar"><em style="left:${w<0?50+w/2:50}%;width:${Math.abs(w)/2}%"></em></div>
    <div class="sm-meta"><span>Skor ${few?'—':sign(v,0)}</span><span>${x.pro.length} naik · ${x.con.length} turun · klik ▾</span></div>
  </summary><div class="sm-why">Mendorong naik: ${chips(x.pro,'var(--signal)')}<br>Mendorong turun: ${chips(x.con,'var(--loss)')}</div></details>`;
}

function summary(){
  let box = $('sum-box');
  if(!box){
    box = document.createElement('div'); box.id='sum-box'; box.className='reminder-panel';
    $('tab-signals').prepend(box);
    box.addEventListener('toggle', e=>{ const a=e.target.dataset.a; if(a) e.target.open?openSet.add(a):openSet.delete(a); }, true);
  }
  const used = Object.keys(C).filter(k=>!CG[k] && MACRO.indicators[k]?.dir);
  const assets = [...new Set(SECTIONS.flatMap(sec=>sec.assets.map(a=>a.id)))];
  const rows = assets.map(a=>{
    let sum=0, max=0; const pro=[], con=[];
    for(const k of used){
      const v = (C[k][a]||0)*MACRO.indicators[k].dir;
      if(!v) continue;
      sum+=v; max+=Math.abs(v);
      (v>0?pro:con).push(k+(MACRO.indicators[k].dir>0?' ↑':' ↓'));
    }
    const r = max?sum/max:0, enough = pro.length+con.length>=3;
    return {a, r, pro, con, side: enough&&r>=BATAS?'L':enough&&r<=-BATAS?'S':'W'};
  });
  const kpi = [['DXY','Dollar (broad)',''],['VIX','VIX (rasa takut)',''],['US10Y','Yield US 10Y','%'],['FEDFUNDS','Suku bunga Fed','%'],['CPIAUCSL','Inflasi CPI (YoY)','%'],['UNRATE','Pengangguran','%']]
    .map(([k,n,u])=>{ const m=MACRO.indicators[k]; if(!m) return '';
      return `<div class="sm-k"><span>${n}</span><b>${num(m.value)}${u}</b><i>${m.dir>0?'▲ naik':m.dir<0?'▼ turun':'● datar'} ${sign(m.change)}</i><i>per ${m.date}</i></div>`; }).join('');
  const rest = rows.filter(x=>!UTAMA.includes(x.a));
  const col = (title,side,color) => { const l = rest.filter(x=>x.side===side).sort((a,b)=>Math.abs(b.r)-Math.abs(a.r));
    return `<div class="sm-col" style="--c:${color}"><h4>${title} (${l.length})</h4>${l.map(assetCard).join('')||'<div class="sm-meta">tidak ada</div>'}</div>`; };
  box.innerHTML = `
    <div class="sm-h">Kesimpulan Makro Hari Ini</div>
    <div class="sm-s">Arah besar dari ${used.length} indikator FRED. Skor -100 (kuat turun) sampai +100 (kuat naik). Ini bias, <b>bukan sinyal entry</b>, dan tabel skornya belum di-backtest.</div>
    <div class="sm-kpi">${kpi}</div>
    <div class="sm-main">${UTAMA.map(a=>assetCard(rows.find(x=>x.a===a))).join('')}</div>
    <div class="sm-cols">${col('▲ FX LONG','L','var(--signal)')}${col('▼ FX SHORT','S','var(--loss)')}${col('● TUNGGU','W','var(--ink-dim)')}</div>`;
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
