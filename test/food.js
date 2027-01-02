// Aufruf: node test/food.js: Wochenplan, Rezepte, Chefkoch-Import, Einkaufsliste
const {chromium,devices}=require('playwright'),fs=require('fs'),assert=require('assert'),out=process.argv[2];
(async()=>{const b=await chromium.launch();try{const c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,timezoneId:'Europe/Berlin'}),p=await c.newPage(),errs=[];p.setDefaultTimeout(4000);p.on('pageerror',e=>errs.push(e.message));
 await p.clock.setFixedTime(new Date('2026-12-16T12:00:00+01:00')); // Mittwoch
 let ck=null,ruf=[];await c.route('https://api.chefkoch.de/**',r=>{ruf.push(r.request().url());ck?r.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify(ck)}):r.abort()});
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));const T=x=>p.textContent(x),shot=async n=>out&&p.screenshot({path:`${out}/${n}.png`,fullPage:false}),F=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('finanzplaner.ernaehrung'))),nav=v=>p.tap(`nav [data-v=${v}]`),toast=()=>p.evaluate(()=>{document.querySelector('#toast').style.display='none'});
 const wide=async n=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'zu breit '+n);
 await p.tap('#bar [data-n=food]');assert((await T('#app')).includes('14.12.26 bis 20.12.26'));assert((await T('.day[aria-current]')).includes('Mittwoch'));
 // Rezept anlegen
 await nav('rec');await p.tap('[data-a=recadd]');await p.tap('[data-a=recsave]');assert((await T('#app')).includes('gib dem Rezept einen Namen'));
 await p.fill('[data-r=n]','Linsen <b>suppe');await p.tap('[data-a=dpor][data-n="1"]');await p.tap('[data-a=dpor][data-n="1"]');
 await p.fill('[data-r="ing.0.n"]','Linsen');await p.fill('[data-r="ing.0.a"]','0,5');await p.selectOption('[data-eu="0"]','kg');assert.equal(await p.inputValue('[data-r="ing.0.a"]'),'0,5');
 const zut=async(i,n,a,u)=>{await p.tap('[data-a=ingadd]');await p.fill(`[data-r="ing.${i}.n"]`,n);await p.fill(`[data-r="ing.${i}.a"]`,a);await p.selectOption(`[data-eu="${i}"]`,u)};
 await zut(1,'Zwiebeln','1 1/2','');await zut(2,'Öl','2','EL');await zut(3,'Salz','','');await zut(4,'weg','x','g');await p.tap('[data-a=recsave]');assert((await T('#app')).includes('nicht lesen'));await p.tap('[data-a=ingdel][data-n="4"]');
 await p.fill('[data-r=st]','Kochen.\nEssen.');await wide('editor');await shot('e-edit');
 await p.reload();await nav('rec');assert((await T('#app')).includes('Entwurf weiter'),'Entwurf bleibt');await p.tap('[data-v=redit]');await p.tap('[data-a=recsave]');
 assert.equal(await p.locator('h1 b').count(),0);let f=await F();assert.deepEqual(f.rec[0].ing,[{a:.5,u:'kg',n:'Linsen'},{a:1.5,u:'',n:'Zwiebeln'},{a:2,u:'EL',n:'Öl'},{a:null,u:'',n:'Salz'}]);assert.equal(f.rec[0].por,4);assert.equal(f.draft,null);
 // Portionen und Einheit in der Ansicht
 await toast();await p.tap('[data-a=por][data-n="1"]');await p.tap('[data-a=por][data-n="1"]');let z=await p.locator('.ing').allTextContents();assert(z[0].startsWith('0,75')&&z[1].startsWith('2,25')&&z[2].startsWith('3'),z.join('|'));
 await p.selectOption('[data-vu="0"]','g');z=await p.locator('.ing').allTextContents();assert(z[0].startsWith('750'),z[0]);await p.selectOption('[data-vu="2"]','ml');z=await p.locator('.ing').allTextContents();assert(z[2].startsWith('45'),z[2]);await p.selectOption('[data-vu="2"]','EL');await wide('ansicht');await shot('e-rez');
 // Einplanen: aus dem Rezept mit 6 Portionen, im Plan mit 4, dazu Text
 await p.tap('[data-a=toplan]');await p.tap('[data-a=planpick][data-d="2026-12-18"]');await toast();await nav('food');
 await p.tap('[data-a=meal][data-d="2026-12-14"]');await p.fill('#mT','Reste <i>essen');await p.tap('[data-a=mealok]');await p.tap('[data-a=meal][data-d="2026-12-15"]');await shot('e-meal');await p.tap('[data-a=mealpick]');
 let pl=await T('#app');assert(pl.includes('Reste <i>essen')&&pl.includes('6 Portionen')&&pl.includes('4 Portionen'));await wide('plan');await shot('e-plan');
 // Liste: 10 Portionen = 1250 g, 3,75 Zwiebeln, 5 EL
 await nav('shop');let l=await T('#shP');assert(l.includes('1,25 kg')&&l.includes('3,75')&&l.includes('5 EL')&&l.includes('Salz')&&!l.includes('Reste'),l);
 await p.tap('[data-a=shok][data-id=linse]');assert.equal(await p.locator('#shD [data-id=linse]').count(),1);assert.equal(await p.locator('#shP [data-id=linse]').count(),0);
 // eigene Einträge
 await p.fill('#itN','2 l Milch');await p.keyboard.press('Enter');await p.fill('#itN','Klopapier');await p.tap('[data-a=itadd]');l=await T('#shO');assert(l.includes('Milch 2 l')&&l.includes('Klopapier'),l);await p.tap('#shO [data-a=itok] >> nth=0');assert((await T('#shD')).includes('Milch'));await wide('liste');await shot('e-shop');
 assert.equal(await T('nav [data-v=shop] .badge'),'4');await p.reload();assert((await T('nav [data-v=shop] .badge'))==='4','bleibt');await nav('shop');assert.equal(await p.locator('#shD [data-id=linse]').count(),1);assert((await T('#shD')).includes('Milch'));
 // mehr Portionen: wieder offen; weniger: bleibt abgehakt
 await nav('food');await p.tap('[data-a=meal][data-d="2026-12-15"][data-n="0"]');await p.tap('[data-a=mpor][data-n="1"]');await p.tap('[data-a=close]');await nav('shop');assert((await T('#shP')).includes('Linsen 1,38 kg'),await T('#shP'));
 await p.tap('[data-a=shok][data-id=linse]');await nav('food');await p.tap('[data-a=meal][data-d="2026-12-15"][data-n="0"]');await p.tap('[data-a=mealdel]');await nav('shop');assert((await T('#shD')).includes('Linsen 750 g'));
 // andere Woche leer, Abgehaktes entfernen, Rückgängig
 await p.tap('[data-a=wk][data-n="1"]');assert((await T('#shP')).includes('noch keine Rezepte'));await p.tap('[data-a=wk][data-n="-1"]');await p.tap('[data-a=itclear]');assert(!(await F()).items.some(x=>x.n==='Milch'));await p.tap('[data-a=undo]');assert((await F()).items.some(x=>x.n==='Milch'));await toast();
 // Chefkoch mit Link
 await nav('rec');await p.tap('[data-v=rimp]');await p.fill('#ckU','https://example.com/1234567');await p.tap('[data-a=ckget]');assert((await T('#app')).includes('kein Link'));assert.equal(ruf.length,0);
 const url='https://www.chefkoch.de/rezepte/1234561234567/Testauflauf.html';await p.fill('#ckU',url);await p.tap('[data-a=ckget]');await p.waitForFunction(()=>document.querySelector('#app').textContent.includes('nicht direkt holen'));await shot('e-imp');
 ck={title:'Testauflauf',servings:2,instructions:'Backen.\r\nFertig.',ingredientGroups:[{header:'',ingredients:[{name:'Nudeln',unit:'g',amount:250,usageInfo:''},{name:'Zwiebel(n)',unit:'',amount:1,usageInfo:', rote'},{name:'Knoblauch',unit:'Zehe/n',amount:2},{name:'Salz',unit:'',amount:0}]}]};
 await p.tap('[data-a=ckget]');await p.waitForSelector('[data-r=n]');assert(ruf.every(u=>u==='https://api.chefkoch.de/v2/recipes/1234561234567'));await p.tap('[data-a=recsave]');f=await F();let r=f.rec[1];assert.deepEqual(r.ing,[{a:250,u:'g',n:'Nudeln'},{a:1,u:'',n:'Zwiebel(n), rote'},{a:2,u:'Zehe',n:'Knoblauch'},{a:null,u:'',n:'Salz'}]);assert.equal(r.por,2);
 // gleiche Zutat aus zwei Rezepten wird zusammengezählt
 await toast();await p.tap('[data-a=toplan]');await p.tap('[data-a=planpick][data-d="2026-12-16"]');await nav('shop');l=await T('#shP');assert(l.includes('Zwiebel')&&l.includes('3,25'),l);assert((await p.locator('#shP [data-id=zwiebel]').count())===1);await toast();
 // kopierter Text
 const txt='Käsespätzle\nRezept von irgendwem\nArbeitszeit ca. 30 Minuten\nZutaten für 4 Portionen\n500 g\tMehl\n5\tEi(er)\n¼ Liter\nWasser\n1 1/2 TL\nSalz\n2 - 3 m.-große Zwiebel(n)\netwas Pfeffer\nZubereitung\nArbeitszeit ca. 30 Minuten\nTeig rühren.\nMit 200 g Käse schichten.';
 await nav('rec');await p.tap('[data-v=rimp]');await p.fill('#ckT','nur so');await p.tap('[data-a=cktext]');assert((await T('#app')).includes('keine Zutaten'));await p.fill('#ckT',txt);await p.tap('[data-a=cktext]');await p.tap('[data-a=recsave]');r=(await F()).rec[2];
 assert.equal(r.n,'Käsespätzle');assert.equal(r.por,4);assert.deepEqual(r.ing.map(x=>[x.a,x.u,x.n].join('|')),['500|g|Mehl','5||Ei(er)','0.25|l|Wasser','1.5|TL|Salz','3||m.-große Zwiebel(n)','||Pfeffer']);assert.equal(r.st,'Teig rühren.\n\nMit 200 g Käse schichten.');
 // Kurzbefehl: Skript aus der App auf einer nachgebauten Rezeptseite ausführen, Ergebnis einfügen
 {await toast();await p.evaluate(()=>{window.zw='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.zw=t},readText:async()=>{if(window.zw===null)throw 0;return window.zw}}})});
 await nav('rec');await p.tap('[data-v=rimp]');await p.tap('#ckK summary');await wide('kurzbefehl');await shot('e-kb');await p.tap('[data-a=ckscript]');const js=await p.evaluate(()=>window.zw);assert(js.includes('completion('));
 const lauf=async html=>{const q=await c.newPage();await q.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));await q.goto('https://www.chefkoch.de/rezepte/987654/Curry.html?utm=1#x');const x=await q.evaluate(js=>new Promise(r=>new Function('completion',js)(r)),js);await q.close();return x};
 const ld=o=>`<h1>x</h1><script type="application/ld+json">{kaputt</`+`script><script type="application/ld+json">${JSON.stringify(o)}</`+`script>`,rz={'@type':'Recipe',name:'Curry &amp; Reis',recipeYield:['3 Portionen'],recipeIngredient:['400 ml Kokosmilch','1 Zwiebel(n)','2 EL, gehäuft Currypaste','etwas Salz','½ Bund Koriander'],recipeInstructions:[{'@type':'HowToSection',itemListElement:[{'@type':'HowToStep',text:'Anbraten.'},{'@type':'HowToStep',text:'Köcheln <b>lassen</b>.'}]}]};
 for(const o of[rz,[{'@type':'Organization'},rz],{'@graph':[{'@type':'WebPage'},{...rz,'@type':['Recipe']}]}]){const x=await lauf(ld(o));await p.evaluate(x=>{window.zw=x},x);await nav('rec');await p.tap('[data-a=go][data-v=rimp]');await p.tap('[data-a=ckpaste]');await p.waitForSelector('[data-r=n]');const d=(await F()).draft;assert.equal(d.n,'Curry & Reis');assert.equal(d.por,3);assert.equal(d.st,'Anbraten.\n\nKöcheln lassen.');assert.equal(d.url,'https://www.chefkoch.de/rezepte/987654/Curry.html');assert.deepEqual(d.ing.map(x=>[x.a,x.u,x.n].join('|')),['400|ml|Kokosmilch','1||Zwiebel(n)','2|EL|gehäuft Currypaste','||Salz','0,5|Bund|Koriander'])}
 // Seite ohne Rezeptdaten: der sichtbare Text wird genommen
 const x=await lauf('<h1>Brei</h1><p>Zutaten für 2 Portionen</p><p>100 g Hafer</p><p>Zubereitung</p><p>Kochen.</p>');await p.evaluate(x=>{window.zw=x},x);await nav('rec');await p.tap('[data-a=go][data-v=rimp]');await p.tap('[data-a=ckpaste]');await p.waitForFunction(()=>document.querySelector('[data-r=n]')?.value==='Brei');assert.equal((await F()).draft.ing[0].n,'Hafer');
 await p.evaluate(()=>{window.zw=null});await nav('rec');await p.tap('[data-a=go][data-v=rimp]');await p.tap('[data-a=ckpaste]');assert((await T('#toast')).includes('ging nicht'));await toast();await nav('rec');await p.tap('[data-v=redit]');await p.tap('[data-a=recdrop]');await toast()}
 // Rezept löschen: Plan behält den Namen
 await toast();await nav('rec');await p.tap('[data-a=recopen]:has-text("Testauflauf")');await p.tap('[data-a=recdel]');f=await F();assert.deepEqual(f.plan['2026-12-16'],[{t:'Testauflauf'}]);await p.tap('[data-a=undo]');assert.equal((await F()).rec.length,3);await toast();
 // Sicherung enthält Rezepte, Wiederherstellen und Rückgängig
 await p.tap('#bar [data-n=fin]');await p.evaluate(()=>{navigator.canShare=()=>false});await p.tap('#gear');const[d]=await Promise.all([p.waitForEvent('download'),p.tap('[data-a=backup]')]),file=await d.path();assert.equal(JSON.parse(fs.readFileSync(file)).food.rec.length,3);
 await p.evaluate(()=>localStorage.removeItem('finanzplaner.ernaehrung'));await p.reload();await p.setInputFiles('#bakFile',{name:'s.json',mimeType:'application/json',buffer:fs.readFileSync(file)});await p.waitForFunction(()=>JSON.parse(localStorage.getItem('finanzplaner.ernaehrung')||'{}').rec?.length===3);assert(!(await p.evaluate(()=>localStorage.getItem('finanzplaner.v1'))).includes('"food"'));
 await p.tap('[data-a=undo]');assert.equal((await F()).rec.length,0);
 // alte Sicherung ohne Rezepte lässt sie in Ruhe; kleiner Bildschirm
 await p.evaluate(x=>localStorage.setItem('finanzplaner.ernaehrung',x),JSON.stringify(f));await p.reload();await p.setInputFiles('#bakFile',{name:'s.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({accs:{},txs:[],ver:3}))});await p.waitForTimeout(200);assert.equal((await F()).rec.length,2);
 await p.setViewportSize({width:320,height:568});await p.tap('#bar [data-n=food]');for(const v of['food','rec','shop']){await nav(v);await wide('320 '+v)}await nav('rec');await p.tap('[data-a=recopen]');await wide('320 rez');await toast();await p.tap('[data-a=recedit]');await wide('320 edit');
 assert.deepEqual(errs,[]);console.log('Ernährung-Tests bestanden')}catch(e){console.error(e);process.exitCode=1}await b.close()})();
