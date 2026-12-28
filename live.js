/* Data live: FRED (data/macro.json), Binance, Bybit, Hyperliquid, CoinGecko, Frankfurter (FX) */
(function(){
const $ = id => document.getElementById(id);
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
let MODE = 'real';
function applyMode(){
  if(MODE==='real') ST.dir = dataDir(ST.ind) || 1;
  renderBoard(); info();
  const real = MODE==='real';
  $('dirRow').closest('.sb-row').style.display = real?'none':'';
  if($('sum-box')) $('sum-box').style.display = real?'':'none';
  $('mode-real').classList.toggle('on',real); $('mode-sim').classList.toggle('on',!real);
  $('mode-note').textContent = real ? 'Arah mengikuti data FRED terbaru.' : 'SIMULASI: "kalau indikator ini naik/turun". Ini bukan kondisi sekarang.';
  $('mode-note').style.color = real ? 'var(--signal)' : 'var(--amber)';
}
function pick(id){ ST.ind = id; ST.dir = 1; applyMode(); }
window.setInd = pick;
window.setGroup = g => { ST.group = g; pick(IND_GROUPS.find(x=>x.id===g).inds[0].id); };
window.setDir = d => { ST.dir = d; renderBoard(); info(); };

/* ── KESIMPULAN: gabungan semua arah FRED x skor di tabel C ── */
const BATAS = 0.3;   // |nilai| di bawah ini = TUNGGU
// kekuatan indikator: 3 kuat, 2 sedang, sisanya 1
const KUAT = {US02Y:3,DXY:3,CPIAUCSL:3,PCEPILFE:3,VIX:3,FEDFUNDS:2,US10Y:2,UNRATE:2,WALCL:2};
const UTAMA = ['BTC','ETH','GOLD','OIL','SPY','QQQ'];
const openSet = new Set();

document.head.insertAdjacentHTML('beforeend', `<style>
#sum-box{font-family:var(--sans);padding-bottom:12px}
.sm-h{font-size:15px;font-weight:700;margin:4px 0 2px}
.sm-s{font-size:13px;color:var(--ink-dim);margin-bottom:10px;line-height:1.5}
.sm-kpi{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:12px}
.sm-k{background:var(--panel);border:1px solid var(--line);border-radius:var(--r-md);padding:8px 10px}
.sm-k span{display:block;font-size:12px;color:var(--ink-dim)}
.sm-k b{font-family:var(--mono);font-size:18px}
.sm-k i{display:block;font-style:normal;font-family:var(--mono);font-size:12px;color:var(--ink-dim)}
.sm-main{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.sm-cols{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:start}
.sm-col{background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--c);border-radius:var(--r-md);padding:8px}
.sm-col h4{font-size:12px;color:var(--c);margin:0 0 6px}
.sm-a{--c:var(--ink-dim);background:var(--panel2);border:1px solid var(--line);border-radius:var(--r-sm);margin-bottom:5px}
.sm-a.L{--c:var(--signal)} .sm-a.S{--c:var(--loss)}
.sm-main .sm-a{border-left:4px solid var(--c);margin:0}
.sm-a summary{list-style:none;cursor:pointer;padding:8px 10px}
.sm-a summary::-webkit-details-marker{display:none}
.sm-top{display:flex;justify-content:space-between;align-items:center;font-family:var(--mono);font-weight:700;font-size:15px}
.sm-tag{font-size:11px;color:var(--c);border:1px solid var(--c);border-radius:var(--r-full);padding:1px 9px}
.sm-bar{position:relative;height:6px;background:var(--line);border-radius:3px;margin:7px 0 4px}
.sm-bar:after{content:'';position:absolute;left:50%;top:-2px;width:1px;height:10px;background:var(--ink-dim)}
.sm-bar em{position:absolute;top:0;height:6px;border-radius:3px;background:var(--c)}
.sm-meta{display:flex;justify-content:space-between;font-size:12px;color:var(--ink-dim)}
.sm-why{padding:0 10px 9px;font-size:12px;color:var(--ink-dim)}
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
      const v = (C[k][a]||0)*MACRO.indicators[k].dir*(KUAT[k]||1);
      if(!v) continue;
      sum+=v; max+=Math.abs(v);
      (v>0?pro:con).push(k+(MACRO.indicators[k].dir>0?' ↑':' ↓'));
    }
    const r = max?sum/max:0, enough = pro.length+con.length>=3;
    const side = enough&&r>=BATAS?'L':enough&&r<=-BATAS?'S':'W';
    BIAS[a] = side;
    return {a, r, pro, con, side};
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

/* ── HARGA: Binance, Bybit, Hyperliquid ── */
const MARKETS = {
  Crypto: ['BTC','ETH','SOL','XRP','BNB','DOGE'].map(c=>[c, c+'USDT', c+'USDT', c]),
  Forex: [['EUR/USD','EURUSDT','EURUSDUSDT','xyz:EUR'],['GBP/USD',null,'GBPUSDUSDT','xyz:GBP'],['USD/JPY',null,'USDJPYUSDT','xyz:JPY']],
  Komoditas: [['Emas','XAUUSDT','XAUUSDT','xyz:GOLD'],['Perak','XAGUSDT','XAGUSDT','xyz:SILVER'],['Minyak WTI','CLUSDT','CLUSDT','xyz:CL'],['Tembaga','COPPERUSDT','COPPERUSDT','xyz:COPPER']],
  Saham: [['SPY','SPYUSDT','SPYUSDT',null],['QQQ','QQQUSDT','QQQUSDT',null],['S&P 500 (indeks)',null,null,'xyz:SP500'],['Nasdaq (XYZ100)',null,null,'xyz:XYZ100']],
};
let market = 'Crypto', PX = {bn:{},bb:{},hl:{}}, pxState = {};
async function binance(){
  try{
    const [t,f] = await Promise.all([getJSON('https://fapi.binance.com/fapi/v1/ticker/24hr'), getJSON('https://fapi.binance.com/fapi/v1/premiumIndex')]);
    const fund = Object.fromEntries(f.map(x=>[x.symbol, +x.lastFundingRate*100]));
    const out = Object.fromEntries(t.map(x=>[x.symbol,{p:+x.lastPrice,ch:+x.priceChangePercent,f:fund[x.symbol]}]));
    try{ const e = await getJSON('https://data-api.binance.vision/api/v3/ticker/24hr?symbol=EURUSDT'); out.EURUSDT ||= {p:+e.lastPrice,ch:+e.priceChangePercent}; }catch(e){}
    return out;
  }catch(e){
    const syms = [...MARKETS.Crypto.map(r=>r[1]),'EURUSDT'];
    const d = await getJSON(`https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(syms))}`);
    return Object.fromEntries(d.map(x=>[x.symbol,{p:+x.lastPrice,ch:+x.priceChangePercent}]));
  }
}
async function bybit(){
  const d = await getJSON('https://api.bybit.com/v5/market/tickers?category=linear');
  return Object.fromEntries(d.result.list.map(x=>[x.symbol,{p:+x.lastPrice,ch:+x.price24hPcnt*100,f:x.fundingRate===''?NaN:+x.fundingRate*100}]));
}
async function hyper(){
  const one = async dex => {
    const [meta,ctx] = await getJSON('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'metaAndAssetCtxs',dex})});
    return meta.universe.map((u,i)=>[u.name,{p:+ctx[i].markPx, ch:(ctx[i].markPx/ctx[i].prevDayPx-1)*100, f:+ctx[i].funding*800}]);
  };
  const r = await Promise.allSettled([one(''), one('xyz')]);
  if(r.every(x=>x.status==='rejected')) throw new Error('hyperliquid');
  return Object.fromEntries(r.flatMap(x=>x.value||[]));
}
function drawMarket(){
  $('mk-tabs').innerHTML = Object.keys(MARKETS).map(k=>`<button class="lv-btn${k===market?' on':''}" data-m="${k}">${k}</button>`).join('');
  const cell = d => d && Number.isFinite(d.p) ? `<td><div class="mk-p">${num(d.p, d.p<10?4:2)}</div><div class="mk-s" style="color:${clr(d.ch)}">${sign(d.ch)}%</div>${Number.isFinite(d.f)?`<div class="mk-s">funding ${sign(d.f,4)}%</div>`:''}</td>` : '<td class="mk-s">tidak tersedia</td>';
  $('mk-body').innerHTML = MARKETS[market].map(([name,a,b,c])=>{
    const list = [PX.bn[a], PX.bb[b], PX.hl[c]];
    const v = list.filter(x=>x&&x.p>0).map(x=>x.p);
    const gap = v.length>1 ? (Math.max(...v)/Math.min(...v)-1)*100 : NaN;
    return `<tr><td><b>${name}</b></td>${list.map(cell).join('')}<td class="mk-s">${Number.isFinite(gap)?num(gap,3)+'%':'—'}</td></tr>`;
  }).join('');
}
async function prices(){
  const r = await Promise.allSettled([binance(), bybit(), hyper()]);
  ['bn','bb','hl'].forEach((k,i)=>{ pxState[k]=r[i].status==='fulfilled'; PX[k]=pxState[k]?r[i].value:{}; });
  const bad = [['bn','Binance'],['bb','Bybit'],['hl','Hyperliquid']].filter(([k])=>!pxState[k]).map(x=>x[1]);
  $('px-status').textContent = 'diperbarui '+new Date().toLocaleTimeString('id-ID') + (bad.length?` · gagal: ${bad.join(', ')} (bisa jadi diblokir jaringan)`:'');
  drawMarket();
}

/* ── kurs referensi semua pair FX (harian) ── */
let FX = null, BIAS = {};
async function fx(){
  try{
    const from = new Date(Date.now()-12*864e5).toISOString().slice(0,10);
    const d = await getJSON(`https://api.frankfurter.dev/v1/${from}..?base=USD`);
    const days = Object.keys(d.rates).sort();
    FX = {date:days.at(-1), now:{...d.rates[days.at(-1)],USD:1}, prev:{...d.rates[days.at(-2)],USD:1}};
    drawFx();
  }catch(e){ $('fx-grid').textContent = 'Kurs referensi gagal dimuat'; }
}
function drawFx(){
  if(!FX) return;
  $('fx-date').textContent = `kurs referensi per ${FX.date}, bukan harga real-time`;
  $('fx-grid').innerHTML = SECTIONS.find(x=>x.label==='FX Major Pairs').assets.map(({id})=>{
    const a=id.slice(0,3), b=id.slice(3), now=FX.now[b]/FX.now[a], ch=(now/(FX.prev[b]/FX.prev[a])-1)*100, side=BIAS[id];
    if(!Number.isFinite(now)) return '';
    return `<div class="fx-c"><div class="mk-s">${a}/${b}</div><div class="mk-p">${num(now, b==='JPY'?3:5)}</div><div class="mk-s" style="color:${clr(ch)}">${sign(ch)}% harian</div><div class="mk-s">Bias makro: <b style="color:${side==='L'?'var(--signal)':side==='S'?'var(--loss)':'var(--ink-dim)'}">${side==='L'?'LONG':side==='S'?'SHORT':'TUNGGU'}</b></div></div>`;
  }).join('');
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
let corr = [], corrN = 30;
const corrWord = r => { const a=Math.abs(r); if(a<0.2) return 'hampir tidak terkait'; return (a<0.4?'lemah':a<0.6?'sedang':'kuat') + (r>0?', searah':', berlawanan'); };
function drawCorr(){
  $('corr-tabs').innerHTML = [30,90].map(n=>`<button class="lv-btn${n===corrN?' on':''}" data-n="${n}">${n} hari</button>`).join('');
  $('corr-body').innerHTML = corr.map(c=>{
    const r = c.x.length>=corrN ? pearson(c.x.slice(-corrN), c.y.slice(-corrN)) : NaN;
    const col = !Number.isFinite(r)||Math.abs(r)<0.2 ? 'var(--ink-dim)' : clr(r);
    return `<div class="co-row"><div><b>BTC vs ${c.name}</b><div class="mk-s">data s/d ${c.date}</div></div>
      <div class="co-bar"><em style="left:${r<0?50+r*50:50}%;width:${Math.abs(r||0)*50}%;background:${col}"></em></div>
      <div style="text-align:right"><div class="mk-p" style="color:${col}">${sign(r)}</div><div class="mk-s">${Number.isFinite(r)?corrWord(r):'data kurang'}</div></div></div>`;
  }).join('');
}
async function correlations(){
  if(!MACRO) return;
  try{
    let close;
    try{
      const k = await getJSON('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=400');
      close = k.filter(r=>r[6]<Date.now()).map(r=>[r[0], +r[4]]);
    }catch(e){
      const d = await getJSON('https://api.bybit.com/v5/market/kline?category=spot&symbol=BTCUSDT&interval=D&limit=400');
      close = d.result.list.slice(1).reverse().map(r=>[+r[0], +r[4]]);
    }
    const btc = new Map(close.map(([t,v])=>[new Date(t).toISOString().slice(0,10), v]));
    const list = [['DXY','Dollar'],['VIX','VIX (rasa takut)',true],['US02Y','Yield US 2Y',true],['US10Y','Yield US 10Y',true],['T5YIE','Ekspektasi inflasi 5Y',true],['SP500','S&P 500'],['NASDAQ','Nasdaq 100'],['OIL','Minyak WTI']];
    corr = list.map(([key,name,diff])=>{
      const h = MACRO.indicators[key]?.history.filter(([d])=>btc.has(d)) || [];
      const x=[], y=[];
      for(let i=1;i<h.length;i++){
        x.push(diff ? h[i][1]-h[i-1][1] : h[i][1]/h[i-1][1]-1);
        y.push(btc.get(h[i][0])/btc.get(h[i-1][0])-1);
      }
      return {name, x, y, date: h.length?h.at(-1)[0]:'—'};
    });
    drawCorr();
  }catch(e){ $('corr-body').textContent='Gagal memuat harga BTC harian'; }
}

/* ── KALENDER: jadwal resmi (disusun 23 Des 2026; bisa berubah) ── */
function zoned(date,time,tz){
  const guess = new Date(`${date}T${time}:00Z`);
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(guess).map(p=>[p.type,p.value]));
  const seen = Date.UTC(part.year, part.month-1, part.day, part.hour, part.minute);
  return new Date(guess.getTime()*2 - seen);
}
const y27 = days => days.map((d,i)=>`2027-${String(i+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
const md = list => list.split(' ').map(x=>'2027-'+x);
const NY='America/New_York';
// [nama, bendera, grup, zona, jam lokal, tanggal, arti]
const SCHED = [
  ['FOMC Rate Decision','🇺🇸','bank',NY,'14:00',md('01-27 03-17 04-28 06-09 07-28 09-15 11-17'),'Hawkish: USD naik, emas & crypto tertekan. Dovish: sebaliknya.'],
  ['ECB Rate Decision','🇪🇺','bank','Europe/Berlin','14:15',md('02-04 03-18 04-29 06-10 07-22 09-09 10-28 12-16'),'Hawkish: EUR naik. Dovish: EUR turun.'],
  ['BOE Rate Decision','🇬🇧','bank','Europe/London','12:00',md('02-04 03-18 04-29 06-17 07-29 09-16 11-04 12-16'),'Hawkish: GBP naik. Dovish: GBP turun.'],
  ['BOJ Rate Decision','🇯🇵','bank','Asia/Tokyo','12:00',md('01-22 03-18 04-28 06-11 07-22 09-22 10-29 12-17'),'Hawkish: JPY menguat, USDJPY turun. Jam keputusan tidak pasti.'],
  ['RBA Rate Decision','🇦🇺','bank','Australia/Sydney','14:30',md('02-09 03-23 05-04 06-22 08-10 09-28 11-02 12-14'),'Hawkish: AUD naik. Dovish: AUD turun.'],
  ['BOC Rate Decision','🇨🇦','bank','America/Toronto','09:45',md('01-27 03-03 04-28 06-02 07-21 09-08 10-27 12-08'),'Hawkish: CAD naik, USDCAD turun.'],
  ['SNB Rate Decision','🇨🇭','bank','Europe/Zurich','09:30',md('03-18 06-24 09-23 12-16'),'Hawkish: CHF menguat.'],
  ['Nonfarm Payrolls (NFP)','🇺🇸','data',NY,'08:30',y27([8,5,5,2,7,4,2,6,3,8,5,3]),'Lebih kuat dari perkiraan: USD cenderung naik, emas turun.'],
  ['US CPI (Inflation)','🇺🇸','data',NY,'08:30',y27([13,11,10,13,12,10,14,11,14,14,10,10]),'Lebih tinggi: Fed lebih ketat, risk asset tertekan.'],
  ['US PPI (Producer Prices)','🇺🇸','data',NY,'08:30',y27([14,12,12,14,13,11,15,10,10,15,12,15]),'Petunjuk awal arah inflasi.'],
  ['US Retail Sales','🇺🇸','data',NY,'08:30',y27([15,17,16,16,14,16,16,16,16,15,16,15]),'Kuat: USD & saham cenderung positif.'],
  ['US Core PCE (Fed favorite)','🇺🇸','data',NY,'08:30',['2026-12-23',...y27([28,25,31,29,27,25,29,25,30,28,24,22])],'Ukuran inflasi utama Fed. Tinggi: USD naik.'],
];
const EVENTS = SCHED.flatMap(([name,flag,group,tz,time,dates,note])=>dates.map(date=>({name,flag,group,note,at:zoned(date,time,tz)}))).sort((a,b)=>a.at-b.at);
let calGroup='all', calMonth='';
const fmt = (d,o) => new Intl.DateTimeFormat('id-ID',o).format(d);
const monthKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
function drawCal(){
  const up = EVENTS.filter(e=>e.at > Date.now()-864e5 && (calGroup==='all'||e.group===calGroup));
  const months = [...new Set(up.map(e=>monthKey(e.at)))];
  if(!months.includes(calMonth)) calMonth = months[0];
  $('cal-groups').innerHTML = [['all','Semua'],['bank','Bank Sentral'],['data','Data AS']].map(([k,l])=>`<button class="lv-btn${k===calGroup?' on':''}" data-g="${k}">${l}</button>`).join('');
  $('cal-months').innerHTML = months.map(m=>`<button class="lv-btn${m===calMonth?' on':''}" data-mo="${m}">${fmt(new Date(m+'-15'),{month:'short',year:'2-digit'})}</button>`).join('');
  $('cal-list').innerHTML = up.filter(e=>monthKey(e.at)===calMonth).map(e=>{
    const days = Math.round((new Date(e.at).setHours(0,0,0,0) - new Date().setHours(0,0,0,0))/864e5);
    return `<div class="cal-ev ${e.group}"><div class="cal-d"><b>${e.at.getDate()}</b><span>${fmt(e.at,{weekday:'short'})}</span></div>
      <div><div class="cal-n">${e.flag} ${e.name}</div><div class="mk-s">${e.note}</div></div>
      <div style="text-align:right"><div class="mk-p">${fmt(e.at,{hour:'2-digit',minute:'2-digit'})}</div><div class="mk-s">${days<0?'sudah lewat':days===0?'HARI INI':days+' hari lagi'}</div></div></div>`;
  }).join('') || '<div class="mk-s">Tidak ada jadwal.</div>';
}

/* ── susun halaman ── */
function build(){
  document.head.insertAdjacentHTML('beforeend', `<style>
  @media(min-width:769px){.board-wrap,.shocks-page,#reminder-panel{zoom:1.15}}
  .lv-wrap{max-width:1200px;margin:0 auto;padding:14px 16px 40px}
  .lv-h{font-size:18px;font-weight:700;margin:6px 0 4px}
  .lv-btn{font-family:var(--sans);font-size:13px;font-weight:600;padding:8px 16px;margin:0 6px 8px 0;border-radius:var(--r-full);border:1px solid var(--line2);background:var(--panel);color:var(--ink-dim);cursor:pointer}
  .lv-btn.on{background:var(--signal);border-color:var(--signal);color:#00160F}
  .mk-p{font-family:var(--mono);font-size:16px;font-weight:700}
  .mk-s{font-size:12px;color:var(--ink-dim);line-height:1.5}
  .mk-tbl{width:100%;border-collapse:collapse;font-size:14px}
  .mk-tbl th{font-size:13px;text-align:right;padding:8px;border-bottom:2px solid var(--line2);color:var(--ink-dim)}
  .mk-tbl td{text-align:right;padding:10px 8px;border-bottom:1px solid var(--line)}
  .mk-tbl th:first-child,.mk-tbl td:first-child{text-align:left}
  .fx-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
  .fx-c{background:var(--panel);border:1px solid var(--line);border-radius:var(--r-md);padding:10px 12px}
  .co-row{display:grid;grid-template-columns:200px 1fr 150px;gap:14px;align-items:center;padding:12px 4px;border-bottom:1px solid var(--line);font-size:14px}
  .co-bar{position:relative;height:14px;background:var(--line);border-radius:7px}
  .co-bar:after{content:'';position:absolute;left:50%;top:-4px;width:2px;height:22px;background:var(--ink-dim)}
  .co-bar em{position:absolute;top:0;height:14px;border-radius:7px}
  .cal-ev{display:grid;grid-template-columns:56px 1fr auto;gap:14px;align-items:center;background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--blue);border-radius:var(--r-md);padding:12px 14px;margin-bottom:8px}
  .cal-ev.bank{border-left-color:var(--purple)}
  .cal-d{text-align:center}.cal-d b{display:block;font-family:var(--mono);font-size:22px}.cal-d span{font-size:12px;color:var(--ink-dim)}
  .cal-n{font-size:15px;font-weight:700}
  @media(max-width:600px){.co-row{grid-template-columns:1fr 100px}.co-bar{grid-column:1/-1;grid-row:2}.mk-p{font-size:13px}.mk-tbl td{padding:8px 3px}.mk-tbl th{padding:6px 3px;font-size:11px}.mk-s{font-size:11px}.nav{overflow-x:auto}}
  </style>`);

  // tab Harga
  document.querySelector('.live-box #px-body')?.closest('.reminder-panel').remove();
  document.querySelector('.nav-item').insertAdjacentHTML('afterend', `<button class="nav-item" onclick="switchTab('market',this)">💱 Harga</button>`);
  $('tab-signals').insertAdjacentHTML('beforebegin', `<div class="tab-pane" id="tab-market"><div class="lv-wrap">
    <div class="lv-h">Harga Live: Binance · Bybit · Hyperliquid</div>
    <div class="mk-s" id="px-status">memuat…</div><div id="mk-tabs" style="margin-top:10px"></div>
    <div style="overflow-x:auto"><table class="mk-tbl"><thead><tr><th>Aset</th><th>Binance</th><th>Bybit</th><th>Hyperliquid</th><th>Selisih</th></tr></thead><tbody id="mk-body"></tbody></table></div>
    <div class="mk-s" style="margin-top:6px">Harga perpetual (USDT/USDC), bukan spot interbank. Funding Hyperliquid sudah dikali 8 agar sebanding.</div>
    <div class="lv-h" style="margin-top:22px">Semua Pair FX</div><div class="mk-s" id="fx-date" style="margin-bottom:8px"></div>
    <div class="fx-g" id="fx-grid">memuat…</div></div></div>`);

  // pilihan mode di Signal Board
  $('tab-signals').insertAdjacentHTML('afterbegin', `<div class="lv-wrap" style="padding-bottom:4px">
    <button class="lv-btn on" id="mode-real">📡 Data Nyata Sekarang</button><button class="lv-btn" id="mode-sim">🧪 Simulasi "Kalau…"</button>
    <div class="mk-s" id="mode-note"></div></div>`);
  $('mode-real').onclick = ()=>{ MODE='real'; applyMode(); };
  $('mode-sim').onclick = ()=>{ MODE='sim'; applyMode(); };

  // korelasi
  const box = $('corr-body').closest('.live-box');
  box.outerHTML = `<div style="margin-bottom:20px"><div class="lv-h">Korelasi Terukur BTC</div>
    <div class="mk-s" style="margin-bottom:10px">Batang ke kanan = bergerak searah, ke kiri = berlawanan. Makin panjang makin erat. Dihitung dari return harian; korelasi bukan sebab-akibat.</div>
    <div id="corr-tabs"></div><div id="corr-body">Menunggu data…</div></div>`;

  // kalender
  $('tab-cal').innerHTML = `<div class="lv-wrap"><div class="lv-h">Kalender Ekonomi 12 Bulan</div>
    <div class="mk-s" style="margin-bottom:10px">Jam mengikuti perangkat Anda. Jadwal resmi disusun 23 Des 2026 dan bisa berubah. Jobless Claims (Kamis) ada di panel atas.</div>
    <div id="cal-groups"></div><div id="cal-months"></div><div id="cal-list"></div></div>`;

  document.addEventListener('click', e=>{
    const d = e.target.dataset || {};
    if(d.m){ market=d.m; drawMarket(); }
    if(d.n){ corrN=+d.n; drawCorr(); }
    if(d.g){ calGroup=d.g; drawCal(); }
    if(d.mo){ calMonth=d.mo; drawCal(); }
  });

  // panel event hanya di Signal Board & Kalender, supaya tab lain tidak penuh
  const baseTab = window.switchTab;
  window.switchTab = (id,btn) => { baseTab(id,btn); $('reminder-panel').style.display = id==='signals'||id==='cal' ? '' : 'none'; };

  ALL_SCHEDULED.splice(0, ALL_SCHEDULED.length, ...EVENTS.map(e=>({name:e.name, flag:e.flag, date:e.at.toISOString().slice(0,10), time:e.at.toISOString().slice(11,16)})));
  renderReminder(); drawCal();
}

async function macro(){
  try{
    // baca dari repo dulu: commit bot tidak selalu memicu GitHub Pages terbit ulang
    MACRO = await getJSON('https://raw.githubusercontent.com/otosakaayuu/Macro-Correlation/main/data/macro.json')
      .catch(()=>getJSON('data/macro.json?t='+Date.now()));
    const age = (Date.now()-new Date(MACRO.generatedAt))/3600000;
    $('fred-status').textContent = `FRED diperbarui ${new Date(MACRO.generatedAt).toLocaleString('id-ID')}${age>24?' ⚠ lebih dari 24 jam, cek GitHub Actions':''}`;
    summary();
    applyMode();
    drawFx();
    correlations();
  }catch(e){
    $('fred-status').textContent = 'data/macro.json belum ada. Jalankan workflow "Sync FRED".';
    info();
  }
}

// renderReminder menimpa teks verifikasi tiap menit; koreksi labelnya
const baseReminder = window.renderReminder;
const note = () => { const el=document.querySelector('.rem-verified'); if(el && MACRO) el.textContent='Jadwal resmi bank sentral & OMB/BLS/BEA · disusun 23 Des 2026'; };
window.renderReminder = () => { baseReminder(); note(); };
setInterval(note, 1000);

build(); macro(); prices(); totals(); fx();
const every = (fn,ms) => setInterval(()=>{ if(!document.hidden) fn(); }, ms);
every(prices, 5000);
every(totals, 180000);
every(macro, 1800000);
every(fx, 3600000);
})();
