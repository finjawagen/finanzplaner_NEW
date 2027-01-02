// Holt einmal am Tag die Angebote von Aldi Nord und Aldi Süd und schreibt Name, Preis und Gültigkeit in angebote.json.
// Läuft als GitHub Action, nicht in der App. Keine Bilder, keine persönlichen Daten. Rewe und Edeka sperren automatische Abrufe, deshalb fehlen sie hier.
const fs=require('fs'),OUT=require('path').join(__dirname,'angebote.json');
const iso=d=>d.toISOString().slice(0,10),day=s=>new Date(s+'T00:00:00Z'),plus=(s,n)=>iso(new Date(+day(s)+n*864e5));
const saturday=s=>{const w=(day(s).getUTCDay()+6)%7;return plus(s,w===6?0:5-w)};
const ENT={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',auml:'ä',ouml:'ö',uuml:'ü',Auml:'Ä',Ouml:'Ö',Uuml:'Ü',szlig:'ß',eacute:'é'};
const dec=s=>s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi,(m,d,h,n)=>d?String.fromCodePoint(+d):h?String.fromCodePoint(parseInt(h,16)):ENT[n]??m);
const text=s=>dec(String(s||'').replace(/<!--.*?-->/gs,'').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
const cents=s=>Math.round(parseFloat(String(s).replace(',','.'))*100);
const item=(n,brand,pack,p,ab,til)=>({n:[n+(brand?` (${brand})`:''),pack&&!n.includes(pack)?pack:''].filter(Boolean).join(', ').slice(0,110),p,ab,til});
const ok=(x,T)=>x.n.length>2&&x.p>=5&&x.p<=100000&&/^\d{4}-\d\d-\d\d$/.test(x.til)&&x.til>=T;

function nord(h,T){const out=[];let ab='';
  for(const m of h.matchAll(/data-testid="offers-tabs-heading">[^<]*?(\d{1,2})\.(\d{1,2})\.|data-testid="product-name">([\s\S]*?)<\/h2>/g)){
    if(m[1]){const y=+T.slice(0,4);ab=[y-1,y,y+1].map(k=>`${k}-${m[2].padStart(2,0)}-${m[1].padStart(2,0)}`).sort((a,b)=>Math.abs(day(a)-day(T))-Math.abs(day(b)-day(T)))[0];continue}
    const s=h.slice(m.index,m.index+4000).split('product-tile__action')[0],p=s.match(/tag-current-price-amount">\s*(\d+[.,]\d\d)/),b=h.slice(Math.max(0,m.index-400),m.index).match(/data-testid="brand-name">([^<]*)<\/p>\s*<h2[^>]*$/);
    if(p&&ab)out.push(item(text(m[3]),text(b?.[1]),text(s.match(/tag-sales-unit">([\s\S]*?)<\/span>/)?.[1]),cents(p[1]),ab,saturday(ab)))}
  return out.filter(x=>ok(x,T))}
function sued(h,T){const f=(s,k)=>text(s.match(new RegExp(`data-test="product-tile__${k}"[^>]*>([\\s\\S]*?)</(?:p|div)>`))?.[1]);
  return h.split('data-test="product-tile"').slice(1).map(s=>{const a=s.match(/Verfügbar (?:seit|ab)\D*(\d\d)\.(\d\d)\.(\d{4})/),p=text(s.match(/data-test="product-tile__price"[^>]*>([\s\S]*?)<button/)?.[1]??'').match(/(\d+,\d\d) ?€/);
    if(!a||!p)return null;const ab=`${a[3]}-${a[2]}-${a[1]}`;return item(f(s,'name'),f(s,'brandname'),f(s,'unit-of-measurement'),cents(p[1]),ab,saturday(ab))}).filter(x=>x&&ok(x,T))}

const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function get(u){const r=await fetch(u,{signal:AbortSignal.timeout(30000),headers:{'accept-language':'de-DE'}});if(!r.ok)throw Error(`${r.status} ${u}`);await wait(1000);return r.text()}
const SHOPS={
  'Aldi Nord':async T=>[...nord(await get('https://www.aldi-nord.de/angebote.html'),T),...nord(await get('https://www.aldi-nord.de/angebote-vorschau.html'),T)],
  'Aldi Süd':async T=>{const B='https://www.aldi-sued.de/angebote',h=await get(B),out=sued(h,T),days=[...new Set([...h.matchAll(/href="\/angebote\/(\d{4}-\d\d-\d\d)"/g)].map(m=>m[1]))].filter(d=>saturday(d)>=T&&d<=plus(T,8));
    for(const d of days)for(let i=1,max=1;i<=Math.min(max,8);i++){const p=await get(`${B}/${d}${i>1?`?page=${i}`:''}`);out.push(...sued(p,T));max=Math.max(max,...[...p.matchAll(/[?&;]page=(\d+)/g)].map(m=>+m[1]))}
    return out}};
async function run(){const T=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());let old={};try{old=JSON.parse(fs.readFileSync(OUT,'utf8'))}catch{}
  const res={};let bad=0;
  await Promise.all(Object.entries(SHOPS).map(async([m,f])=>{let l=[];try{l=await f(T);if(!l.length)throw Error('keine Angebote erkannt')}catch(e){bad++;console.error(m+':',e.message);l=(old[m]||[]).filter(x=>x.til>=T)}
    const seen=new Set();res[m]=l.filter(x=>{const k=x.n+x.p+x.til;return!seen.has(k)&&seen.add(k)});console.log(m,res[m].length)}));
  fs.writeFileSync(OUT,'{\n'+Object.keys(SHOPS).map(m=>JSON.stringify(m)+':[\n'+res[m].map(x=>JSON.stringify(x)).join(',\n')+']').join(',\n')+'}\n');
  if(bad)process.exitCode=1}
module.exports={nord,sued,saturday};if(require.main===module)run();
