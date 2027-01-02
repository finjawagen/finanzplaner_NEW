// Aufruf: node test/test.js  (Playwright)
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert'),out=process.argv[2]||'/tmp';
const H='"Buchungsdatum";"Wertstellung";"Status";"Zahlungspflichtige*r";"Zahlungsempfänger*in";"Verwendungszweck";"Umsatztyp";"IBAN";"Betrag (€)";"Gläubiger-ID";"Mandatsreferenz";"Kundenreferenz"';
const r=(d,p,u,b,m='',s='Gebucht')=>`"${d}";"${d}";"${s}";"${b[0]==='-'?'ISSUER':p}";"${b[0]==='-'?p:'Ich'}";"${u}";"x";"DE0";"${b} €";"";"${m}";""`;
const dkb=['\uFEFF"Girokonto";"DE00"','""','"Kontostand vom 20.12.2026:";"1.234,56 EUR"','""',H,
 r('29.10.26','Vermieter','Miete 11/2026','-700,00'),r('30.11.26','Vermieter','Miete 12/2026','-700,00'),r('01.12.26','Firma','Lohn','2.000,00'),
 r('02.12.26','Ich TR','Übertrag','-300,00'),r('05.12.26','LIDL SAGT DANKE/Ort//DE','2026 Debitk.1 VISA Debit','-10,22'),r('05.12.26','LIDL SAGT DANKE/Ort//DE','2026 Debitk.1 VISA Debit','-10,22'),
 r('01.11.26','Gym','Beitrag','-20,00','M1'),r('01.12.26','Gym','Beitrag','-20,00','M1'),r('19.12.26','Offen','x','-5,00','','Vorgemerkt'),r('10.12.26','AMAZON <img src=x onerror=window.bad=1>','VISA Debit','-30,00')].join('\r\n');
const TH='datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_amount,original_currency,fx_rate,description,transaction_id,counterparty_name,counterparty_iban,payment_reference,mcc_code';
const tr=[TH,'x,2026-12-03,DEFAULT,CASH,TRANSFER_IN,,,,,,300.000000,,,EUR,,,,"Incoming transfer from Ich (DE00)",a1,,,,','x,2026-12-04,DEFAULT,TRADING,BUY,FUND,"World, Acc",IE0,1,50,-50.00,-1.00,,EUR,,,,"Savings plan execution IE0",a2,,,,','x,2026-12-06,JUNIOR,CASH,TRANSFER_IN,,,,,,9.00,,,EUR,,,,x,a3,,,,','x,2026-12-06,DEFAULT,CASH,CARD_TRANSACTION,,Lidl,,,,-5.00,,,EUR,,,,,a4,,,,'].join('\n');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:390,height:844},timezoneId:'Europe/Berlin'}),errs=[];p.setDefaultTimeout(4000);p.on('pageerror',e=>errs.push(e.message));
 await p.clock.setFixedTime(new Date('2026-12-20T12:00:00'));
 await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));const st=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('finanzplaner.v1')));
 const shot=n=>p.screenshot({path:`${out}/${n}.png`});const wide=async n=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'zu breit '+n);
 await shot('home');await wide('home');
 for(const v of ['swipe','list','plan']){await p.click(`nav [data-v=${v}]`);await wide(v);await shot(v)}
 await p.click('nav [data-v=swipe]');const box=await p.locator('.sw.t').boundingBox();
 await p.mouse.move(box.x+180,box.y+150);await p.mouse.down();await p.mouse.move(box.x+60,box.y+150,{steps:5});await p.mouse.up();await p.waitForSelector('dialog[open]');await p.waitForTimeout(300);await shot('sheet');await p.keyboard.press('Escape');
 await p.click('nav [data-v=home]');await p.click('.total');await shot('accs');await wide('accs');await p.click('[data-a=over][data-id=d]');await shot('over');await wide('over');
 const imp=async()=>{await p.setInputFiles('#csvFile',[{name:'a.csv',mimeType:'text/csv',buffer:Buffer.from(dkb)},{name:'b.csv',mimeType:'text/csv',buffer:Buffer.from(tr)}]);await p.waitForTimeout(200)};
 await imp();let s=await st();
 assert.equal(s.txs.length,13);assert.equal(s.demo,false);
 const f=(x,a)=>s.txs.filter(t=>t.p.toLowerCase().includes(x)&&(!a||t.a===a));
 assert.equal(f('ich tr')[0].cat,'transfer');assert.equal(s.txs.find(t=>t.id==='tr:a1').cat,'transfer');assert.equal(f('firma')[0].cat,'income');
 assert.equal(f('world')[0].c,-5100);assert.equal(f('vermieter')[0].k,f('vermieter')[1].k);assert.equal(f('lidl').length,3);
 await imp();s=await st();assert.equal(s.txs.length,13,'Duplikate');
 // Lidl zuordnen: alle drei lernen, kontenübergreifend
 await p.click('nav [data-v=list]');assert(!(await p.evaluate(()=>window.bad)),'XSS');
 const so=await p.$$eval('.tx',l=>l.filter(x=>x.querySelector('.so')).map(x=>x.querySelector('strong').textContent).sort());assert.deepEqual(so,['Vermieter','Vermieter','World, Acc']);
 await p.click('.tx:has-text("Lidl") >> nth=0');await p.fill('#fN','Wocheneinkauf');await p.click('[data-c="fix/Miete + Unterhalt/Lebensmittel"]');s=await st();assert(s.txs.filter(t=>t.k==='lidl').every(t=>t.cat==='fix/Miete + Unterhalt/Lebensmittel'));assert.equal(s.txs.filter(t=>t.note).length,1);
 // Amazon: fragt immer, nichts gelernt
 await p.click('.tx:has-text("AMAZON")');await p.fill('#fT','Hundebett');await p.click('[data-a=grp][data-g=var]');assert.equal(await p.inputValue('#fT'),'Hundebett');await p.click('[data-c="var/Shopping"]');s=await st();assert.equal(s.rules.amazon,undefined);assert.equal(s.txs.find(t=>t.k==='amazon').title,'Hundebett');
 await p.click('[data-a=undo]');s=await st();assert.equal(s.txs.find(t=>t.k==='amazon').cat,undefined);
 // Kontostand DKB aus Datei
 await p.click('nav [data-v=home]');await p.click('.total');assert((await p.textContent('#app')).includes('1.234,56'));
 // Finanzmonat Dezember: 30.11.-Miete drin, 29.10. nicht
 await p.click('[data-a=over][data-id=all] >> nth=0');const t=await p.textContent('#app');assert(t.includes('29.11.26 bis 28.12.26'),t.slice(0,300));assert(t.includes('806,00'),'offen: 700+51+20+30+5 vorgemerkt, ohne Oktobermiete');assert(t.includes('25,44'),'Lidl-Summe');
 await p.reload();s=await st();assert.equal(s.txs.length,13);
 await p.setViewportSize({width:360,height:700});for(const v of ['home','swipe','list','dash','plan']){await p.click(`nav [data-v=${v}]`);await wide(v)}
 // ---- Gehalt um den 26., Tagesgeld, kein grünes Kästchen bei Fitnessstudio/Handy
 await p.evaluate(()=>localStorage.clear());await p.clock.setFixedTime(new Date('2026-12-24T12:00:00'));await p.reload();
 const g=(d,p2,u,b,m)=>r(d,p2,u,b,m),kopf=(n,i,k)=>['\uFEFF"'+n+'";"'+i+'"','""','"Kontostand vom 24.12.2026:";"'+k+' EUR"','""',H];
 const giro=l=>[...kopf('Girokonto','DE11','500,00'),g('26.10.26','Firma AG','Gehalt Oktober','2.000,00'),g('25.11.26','Firma AG','Gehalt November','2.000,00'),
  g('24.11.26','Kiosk/Ort','VISA Debit','-1,00'),g('25.11.26','Kino/Ort','VISA Debit','-2,00'),
  g('29.10.26','Ich','Urlaub','-100,00'),g('30.11.26','Ich','Urlaub','-100,00'),g('29.10.26','Fitness Dauer','Beitrag','-20,00'),g('30.11.26','Fitness Dauer','Beitrag','-20,00'),...l].join('\n');
 const tg=[...kopf('Tagesgeld','DE22','900,00'),g('29.10.26','Ich','Urlaub','100,00'),g('30.11.26','Ich','Urlaub','100,00'),g('30.11.26','DKB AG','Zinsen','1,50')].join('\n');
 const up=async(...x)=>{await p.setInputFiles('#csvFile',x.map((c,i)=>({name:i+'.csv',mimeType:'text/csv',buffer:Buffer.from(c)})));await p.waitForTimeout(150)};
 const uebersicht=async()=>{await p.click('nav [data-v=home]');await p.click('.btn[data-a=over]');return p.textContent('#app')};
 await up(giro([]),tg);let o=await uebersicht();
 assert(o.includes('Dezember 2026')&&o.includes('25.11.26 bis 25.12.26'),'Start mit Gehalt, Ende am üblichen Tag: '+o.slice(0,300));
 assert(o.includes('2.001,50'),'Gehalt + Zinsen, ohne Sparübertrag');assert(o.includes('122,00'),'2+100+20 offen, 24.11. gehört zum alten Monat');
 s=await st();assert(s.txs.filter(t=>t.a.includes('tagesgeld')&&t.u==='Urlaub').every(t=>t.cat==='transfer'));assert(s.txs.filter(t=>t.c===-10000).every(t=>!t.cat));
 await p.click('nav [data-v=list]');await p.click('.tx:has-text("-100,00") >> nth=0');await p.click('[data-c="fix/Sparen/Urlaub"]');
 s=await st();assert(s.txs.filter(t=>t.c===-10000).every(t=>t.cat==='fix/Sparen/Urlaub'));assert(s.txs.filter(t=>t.a.includes('tagesgeld')&&t.u==='Urlaub').every(t=>t.cat==='transfer'),'Eingang bleibt neutral');
 const grün=()=>p.$$eval('.tx',l=>l.filter(x=>x.querySelector('.so')).length);assert.equal(await grün(),4);
 await p.click('.tx:has-text("Fitness") >> nth=0');await p.click('[data-c="fix/Freizeit/Fitnessstudio"]');assert.equal(await grün(),2,'Fitness ohne Kästchen');
 // Gehalt kommt diesmal schon am 23.: der neue Monat startet sofort
 await up(giro([g('23.12.26','Firma AG','Gehalt Dezember','2.000,00')]),tg);o=await uebersicht();assert(o.includes('Januar 2027')&&o.includes('23.12.26 bis 24.01.27'),o.slice(0,300));await shot('gehalt');await wide('gehalt');
 await p.click('[data-a=mon][data-n="-1"]');assert((await p.textContent('#app')).includes('25.11.26 bis 22.12.26'));
 // Gehalt am 27.12. noch nicht da: Monat läuft bis zum 28.
 await p.evaluate(()=>localStorage.clear());await p.clock.setFixedTime(new Date('2026-12-27T12:00:00'));await p.reload();await up(giro([]),tg);assert((await uebersicht()).includes('25.11.26 bis 28.12.26'));
 // Demo am heutigen Tag
 await p.evaluate(()=>localStorage.clear());await p.clock.setFixedTime(new Date('2026-12-28T12:00:00'));await p.reload();await p.locator('.card:has-text("Vergangene Monate")').scrollIntoViewIfNeeded();assert.equal(await p.locator('.mo').count(),3);await p.screenshot({path:`${out}/home2.png`,fullPage:true});
 await p.click('[data-v=hist]');await wide('hist');await shot('hist');await p.click('.mo:has-text("Oktober 2026")');assert((await p.textContent('#app')).includes('Oktober 2026'));await wide('monat');await p.click('nav [data-v=home]');
 // PDF: verständliche Meldung, Daten bleiben; gemischt: CSV wird trotzdem gelesen
 await p.setInputFiles('#csvFile',[{name:'auszug.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4')}]);await p.waitForTimeout(150);assert((await p.textContent('#toast')).includes('PDF'));assert((await p.textContent('#app')).includes('Beispieldaten'));
 await p.setInputFiles('#csvFile',[{name:'auszug.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4')},{name:'g.csv',mimeType:'text/csv',buffer:Buffer.from(giro([]))}]);await p.waitForTimeout(150);assert((await p.textContent('#toast')).includes('Nicht lesbar: auszug.pdf'));assert.equal((await st()).txs.length,8);
 // Auswahl derselben Datei nochmal über das Upload-Feld
 await p.click('nav [data-v=home]');const[fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('.up')]);assert(fc.isMultiple());
await p.click('.total');await shot('accs2');await wide('accs2');
 // ---- Eigene variable Kategorien
 await p.evaluate(()=>localStorage.clear());await p.reload();await p.click('nav [data-v=swipe]');await p.click('[data-d=var]');
 await p.click('[data-a=addcat][data-c=""]');await p.click('[data-a=okcat]');assert((await p.textContent('dialog')).includes('Bitte einen Namen'));
 await p.fill('#fN','Test');await p.fill('#fC','Reisen <b>&');await p.waitForTimeout(300);await shot('neu');await p.click('[data-a=okcat]');s=await st();
 const R1='Reisen <b>&';assert.deepEqual(s.cx,['var/'+R1]);assert.equal(s.txs.filter(t=>t.cat==='var/'+R1&&t.note==='Test').length,1);
 await p.click('nav [data-v=plan]');await wide('plan eigen');await p.click('[data-a=newcat][data-g=var]');await p.fill('#fC','reisen <B>&');await p.keyboard.press('Enter');assert((await p.textContent('dialog')).includes('gibt es schon'));
 await p.fill('#fC','Möbel');await p.keyboard.press('Enter');s=await st();assert.deepEqual(s.cx,['var/'+R1,'var/Möbel']);
 await p.fill('[data-b="var/Möbel"]','50');await p.keyboard.press('Tab');assert.equal((await st()).budgets['var/Möbel'],5000);
 await p.locator('[data-a=newcat][data-g=var]').scrollIntoViewIfNeeded();await shot('planneu');
 await p.reload();await p.click('nav [data-v=plan]');assert((await p.textContent('#app')).includes('Möbel'),'bleibt nach Neuladen');
 await p.click(`[data-a=man][data-c="${R1}"]`);await p.click(`[data-a=delcat][data-c="var/${R1}"]`);s=await st();assert.deepEqual(s.cx,['var/Möbel']);assert(!s.txs.some(t=>t.cat==='var/'+R1));
 await p.click('[data-a=undo]');s=await st();assert.equal(s.cx.length,2);assert(s.txs.some(t=>t.cat==='var/'+R1));
 await up(giro([]),tg);assert.equal((await st()).cx.length,2,'bleibt beim ersten Import');
 // Stand der vorigen Version (custom statt cx) wird übernommen
 await p.evaluate(()=>{const k='finanzplaner.v1',o=JSON.parse(localStorage[k]);delete o.cx;o.custom=['Reisen'];localStorage[k]=JSON.stringify(o)});await p.reload();await p.click('nav [data-v=plan]');o=await p.textContent('#app');assert(o.includes('Shopping')&&o.includes('Reisen'));
 // ---- Fixe Kategorien und Unterkategorien
 await p.click('[data-a=newcat][data-g=fix]');await p.fill('#fC','Kredit');await p.click('[data-a=okcat]');
 await p.click('[data-a=man][data-c=Sparen]');await p.fill('#fC','urlaub');await p.click('[data-a=okcat]');assert((await p.textContent('dialog')).includes('gibt es schon'));
 await p.fill('#fC','Hochzeit');await p.click('[data-a=okcat]');await p.waitForTimeout(300);await shot('man');await p.click('dialog [data-a=close]');
 s=await st();assert.deepEqual(s.cx,['var/Reisen','fix/Kredit','fix/Sparen/Hochzeit']);
 await p.click('nav [data-v=list]');await p.click('.tx:has-text("-100,00") >> nth=0');await wide('dialog');await p.locator('[data-c="fix/Sparen/Hochzeit"]').scrollIntoViewIfNeeded();await p.waitForTimeout(300);await shot('fixsheet');await p.click('[data-c="fix/Sparen/Hochzeit"]');
 s=await st();assert.equal(s.txs.filter(t=>t.cat==='fix/Sparen/Hochzeit').length,2);
 // Unterkategorie zu einer flachen Kategorie: Hauptkategorie bleibt wählbar
 await p.click('.tx:has-text("Kiosk")');await p.click('[data-a=addcat][data-c=""]');await p.fill('#fC','Nebenkosten');await p.selectOption('#fP','Miete + Unterhalt');await p.click('[data-a=okcat]');
 s=await st();assert(s.txs.some(t=>t.cat==='fix/Miete + Unterhalt/Nebenkosten'));await p.click('.tx:has-text("Kiosk")');await p.click('[data-c="fix/Miete + Unterhalt"]:has-text("Zusammen")');s=await st();assert(s.txs.some(t=>t.cat==='fix/Miete + Unterhalt'));
 // Übersicht zeigt Unterkategorie; Entfernen öffnet Buchungen wieder
 o=await uebersicht();assert(o.includes('Hochzeit')&&o.includes('Sparen'));
 await p.click('nav [data-v=plan]');await p.click('[data-a=man][data-c=Sparen]');await p.click('[data-c="fix/Sparen/Hochzeit"]');s=await st();assert.equal(s.txs.filter(t=>t.c===-10000&&!t.cat).length,2);
 await p.click('[data-a=undo]');s=await st();assert.equal(s.txs.filter(t=>t.cat==='fix/Sparen/Hochzeit').length,2);await wide('plan2');
 // ---- Monat nach Kategorien und Dashboard
 await p.evaluate(()=>localStorage.clear());await p.reload();await p.click('.mo:has-text("November 2026")');
 o=await p.textContent('#app');assert(o.includes('November 2026'));
 const det=p.locator('details[data-k="fix/Miete + Unterhalt"]');await det.locator('summary').click();assert.deepEqual((await det.locator('.grp span:first-child').allTextContents()).sort(),['Internet','Lebensmittel','Strom','Zusammen']);
 // Gruppensummen ergeben die Kategorie
 const zahl=x=>Math.round(parseFloat(x.replace(/[^\d,-]/g,'').replace(',','.'))*100);
 const gs=(await det.locator('.grp .n').allTextContents()).map(zahl).reduce((a,b)=>a+b,0),bs=(await det.locator('.tx .n').allTextContents()).map(zahl).reduce((a,b)=>a+b,0);assert.equal(gs,-bs);
 await det.scrollIntoViewIfNeeded();await wide('kategorien');await shot('kategorien');
 await p.click('text=Alle aufklappen');assert.equal(await p.locator('details:not([open])').count(),0);await p.click('text=Alle zuklappen');assert.equal(await p.locator('details[open]').count(),0);
 await p.click('text=Als Diagramm');assert((await p.textContent('#app')).includes('November 2026'));await wide('dash');await p.screenshot({path:`${out}/dash.png`,fullPage:true});
 const summe=async()=>(await p.mouse.move(2,2),0)||zahl((await p.locator('#mid text').nth(1).textContent())),liste=async()=>(await p.locator('details summary .r > .n').allTextContents()).map(x=>zahl(x.split('%').pop())).reduce((a,b)=>a+b,0);
 const ges=await summe();assert.equal(ges,await liste());let teil=0;
 for(const id of ['d','dkb-tagesgeld-x','tr']){await p.click(`[data-a=only][data-id="${id}"]`);if(await p.locator('#mid').count()){assert.equal(await summe(),await liste());teil+=await summe()}else assert((await p.textContent('#app')).includes('keine Kosten'))}
 assert.equal(teil,ges,'Konten ergeben zusammen die Gesamtsumme');
 await p.click('[data-a=acc][data-id=all]');await p.locator('.donut').click({position:await p.locator('.donut').evaluate(e=>{const b=e.getBoundingClientRect();return{x:b.width*.88,y:b.height*.5}})});assert((await p.textContent('#mid')).includes('Miete'));await shot('slice');
 await p.click('[data-a=dgrp][data-g=var]');assert.equal(await p.locator('.sl[data-s^="fix/"]').count(),0);
 await p.click('nav [data-v=home]');await p.click('nav [data-v=dash]');await p.click('[data-a=dgrp][data-g=all]');assert.equal(await summe(),await liste());
 // ---- Doppelte Uploads
 await p.evaluate(()=>localStorage.clear());await p.reload();
 const T=(z,id,n,e,w='CARD_TRANSACTION')=>`${z}Z,${z.slice(0,10)},DEFAULT,CASH,${w},,${n},,,,${e},,,EUR,,,,,${id},,,,`,TR=(...l)=>[TH,...l].join('\n');
 const kosten=async()=>{s=await st();return s.txs.filter(t=>!t.dup).reduce((a,t)=>a+t.c,0)};
 const A1=['2026-12-01T08:00:01.1','A','Bäcker','-3.00'],B1=['2026-12-02T09:00:00.5','B','Kino','-12.00'],C1=['2026-12-02T18:00:00.5','C','Kino','-12.00'],D1=['2026-12-04T10:00:00.0','D','Zoo','-20.00'];
 await up(TR(T(...A1),T(...B1),T(...C1),T(...D1)));assert.equal(await kosten(),-4700,'zwei echte Kinobesuche zählen beide');
 await up(TR(T(...A1),T(...B1),T(...C1),T(...D1)));assert.equal(await kosten(),-4700,'gleiche Datei');assert.equal(s.txs.length,4);
 const neuId=x=>[x[0],'neu'+x[1],x[2],x[3]];
 await up(TR(...[A1,B1,C1,D1].map(x=>T(...neuId(x))),T('2026-12-02T20:00:00.0','E','Kino','-12.00')));assert.equal(await kosten(),-5900,'neue Kennungen zählen nicht, dritter Besuch schon');
 assert.equal(s.txs.filter(t=>t.dup===2).length,4);assert.equal(s.txs.filter(t=>t.dup===1).length,0);
 // dieselbe Datei doppelt in einem Upload
 const F=TR(T('2026-12-05T10:00:00.0','F','Markt','-7.00'));await up(F,F);assert.equal(await kosten(),-6600);
 // DKB: Text ändert sich im nächsten Export, IBAN mit Leerzeichen
 const dk=(iban,...l)=>[...kopf('Girokonto',iban,'100,00'),...l].join('\n'),z=(d,n,u,b)=>r(d,n,u,b);
 await up(dk('DE1122',z('01.12.26','Alt','VISA Debit','-1,00'),z('05.12.26','Laden Eins','VISA Debit','-30,00'),z('05.12.26','Laden Zwei','VISA Debit','-30,00'),z('09.12.26','Neu','VISA Debit','-2,00')));
 assert.equal(await kosten(),-12900,'gleicher Betrag, zwei Läden');
 await up(dk('DE11 22',z('01.12.26','Alt','VISA Debit','-1,00'),z('05.12.26','Laden Eins GmbH Berlin','VISA Debit','-30,00'),z('05.12.26','Laden Zwei','VISA Debit','-30,00'),z('09.12.26','Neu','VISA Debit','-2,00'),z('10.12.26','Neu','VISA Debit','-2,00')));
 assert.equal(await kosten(),-13100);assert.equal(Object.keys(s.accs).length,2);assert.equal(s.txs.filter(t=>t.dup===1).length,1);
 await p.click('nav [data-v=home]');await p.click('[data-v=dups]');assert((await p.textContent('#app')).includes('Laden Eins GmbH'));await wide('dups');await shot('dups');
 await p.click('[data-a=nodup] >> nth=0');assert.equal(await kosten(),-16100,'Doch zählen');await p.click('[data-a=undo]');assert.equal(await kosten(),-13100);
 await p.click('[data-a=dupok]');await p.click('nav [data-v=home]');assert.equal(await p.locator('#app [data-v=dups]').count(),0);
 await p.click('nav [data-v=list]');assert(!(await p.textContent('#res')).includes('Laden Eins GmbH'));
 // Doppelte aus einer früheren App-Version
 await p.evaluate(()=>{const k='finanzplaner.v1',o=JSON.parse(localStorage[k]);for(const t of o.txs){delete t.b;delete t.dup;delete t.ts}localStorage[k]=JSON.stringify(o)});await p.reload();await p.click('[data-v=dups]');
 const vor=await kosten();await p.locator('div:has(> .r:has-text("Zoo")) > .two [data-a=isdup]').click();assert.equal(await kosten(),vor+2000);await p.locator('div:has(> .r:has-text("Kino")) > .two [data-a=keep]').click();assert.equal(await kosten(),vor+2000);assert(!(await p.textContent('#app')).includes('Kino'));
 // ---- Einnahmen in der Übersicht
 await p.evaluate(()=>localStorage.clear());await p.reload();await up(giro([]),tg);await p.click('nav [data-v=home]');await p.click('[data-a=mopen] >> nth=0');
 await p.click('[data-a=mon][data-n="-1"]').catch(()=>{});while(!(await p.textContent('#app')).includes('Dezember 2026'))await p.click('[data-a=mon][data-n="1"]');
 await p.click('[data-a=toinc]');const inc=p.locator('#inc');assert.deepEqual((await inc.locator('details summary .r > span:first-child').allTextContents()),['Gehalt (Firma AG)','DKB AG']);
 assert((await inc.locator('.r .n').first().textContent()).includes('2.001,50'));await inc.locator('summary').first().click();assert((await inc.textContent()).includes('25.11.26'));assert(!(await inc.textContent()).includes('Urlaub'),'Umbuchung ist keine Einnahme');
 await wide('einnahmen');await shot('inc');await p.click('[data-a=only][data-id*=tagesgeld]');assert((await inc.locator('.r .n').first().textContent()).includes('1,50'));assert.equal(await inc.locator('details').count(),1);
 await p.click('text=Alle aufklappen');assert.equal(await p.locator('details:not([open])').count(),0);
 // ---- Daueraufträge am 29.
 await p.evaluate(()=>localStorage.clear());await p.reload();
 const dz=(d,n,u,b)=>r(d,n,u,b),dl2=[dz('26.10.26','Firma AG','Gehalt','2.000,00'),dz('26.11.26','Firma AG','Gehalt','2.000,00'),
  dz('29.10.26','Vermieter','Miete','-700,00'),dz('30.11.26','Vermieter','Miete','-700,00'), // 29.11. ist ein Sonntag
  dz('29.10.26','Ich','Urlaub','-100,00'),dz('30.11.26','Ich','Urlaub','-100,00'),
  dz('29.10.26','Ich TR','Übertrag','-300,00'),dz('30.11.26','Ich TR','Übertrag','-300,00'),
  dz('15.11.26','Verein','Beitrag','-9,00'),dz('15.12.26','Verein','Beitrag','-9,00'),dz('30.11.26','Kiosk/Ort','VISA Debit','-5,00')];
 const trIn=TR('x,2026-10-30,DEFAULT,CASH,TRANSFER_IN,,,,,,300.00,,,EUR,,,,"Incoming transfer from Ich",u1,,,,','x,2026-12-01,DEFAULT,CASH,TRANSFER_IN,,,,,,300.00,,,EUR,,,,"Incoming transfer from Ich",u2,,,,');
 await up([...kopf('Girokonto','DE77','100,00'),...dl2].join('\n'),trIn);await p.click('nav [data-v=home]');await p.click('[data-v=hist]');await p.click('.mo:has-text("Dezember 2026")');
 const so2=p.locator('#so');assert.equal(await so2.locator('> div .tx').count()-await so2.locator('details .tx').count(),3);
 let sx=await so2.textContent();assert(sx.includes('1.100,00')&&sx.includes('800,00')&&sx.includes('300,00')&&!sx.includes('Kiosk'));assert.equal(await so2.locator('details .tx').count(),1);
 assert((await p.textContent('#app')).includes('davon Daueraufträge am 29.'));assert((await p.locator('.two:has-text("Ausgaben") b').nth(1).textContent()).includes('814,00'),'zählt nur einmal: 700+100+9+5');
 await wide('so');await so2.scrollIntoViewIfNeeded();await p.locator('#toast').evaluate(e=>e.style.display='none');await so2.screenshot({path:`${out}/so.png`});
 // ---- Ausgabenliste, Budgets aus Daueraufträgen, Abfrage bei neuen
 await p.evaluate(()=>localStorage.clear());await p.clock.setFixedTime(new Date('2026-12-20T12:00:00'));await p.reload();
 const g1=[...dl2,dz('29.10.26','Strom AG','Abschlag','-50,00'),dz('30.11.26','Strom AG','Abschlag','-55,00'),dz('28.11.26','Lidl/Ort','VISA Debit','-40,00'),dz('10.11.26','Lidl/Ort','VISA Debit','-60,00')],k77=l=>[...kopf('Girokonto','DE77','100,00'),...l].join('\n');
 await up(k77(g1),trIn);await p.click('nav [data-v=home]');await p.click('[data-a=see][data-s=out]');
 const outC=p.locator('#out');assert(await outC.locator('details').getAttribute('open')!==null);
 const liA=(await outC.locator('.tx .n').allTextContents()).map(zahl);assert.equal(-liA.reduce((a,b)=>a+b,0),70000+10000+900+500+4000+5500);assert(!(await outC.textContent()).includes('Ich TR'));
 await p.click('[data-a=by][data-n=c]');assert.equal(zahl(await outC.locator('.tx .n').first().textContent()),-70000);await wide('out');
 await p.click('nav [data-v=home]');await p.click('[data-a=see][data-s=inc]');assert((await p.textContent('#inc')).includes('Gehalt'));
 // Neue Daueraufträge: Vermieter, Urlaub, Verein (Strom wechselt den Betrag, noch unbekannt). Umbuchung wird nicht gefragt
 await p.click('nav [data-v=plan]');await p.click('.note[data-v=sos]');let q=await p.textContent('#app');assert(q.includes('Vermieter')&&q.includes('Verein')&&!q.includes('Strom AG'));await wide('sos');
 const wahl=async(n,c)=>{await p.locator(`div:has(> .r:has-text("${n}")) > .r [data-a=sobud]`).first().click();assert((await p.textContent('dialog')).includes('Zu welchem Budget'));await p.click(`[data-c="${c}"]`)};
 await wahl('Vermieter','fix/Miete + Unterhalt/Miete');s=await st();assert(s.txs.filter(t=>t.p==='Vermieter').every(t=>t.cat==='fix/Miete + Unterhalt/Miete'));
 await wahl('Urlaub','fix/Sparen/Urlaub');
 await p.click('nav [data-v=plan]');const bud=c=>p.locator(`[data-b="${c}"]`).inputValue();assert.equal(await bud('fix/Miete + Unterhalt'),'700');assert.equal(await bud('fix/Sparen'),'100');assert.equal((await st()).budgets['fix/Miete + Unterhalt'],undefined,'automatisch, nicht fest gespeichert');
 await p.fill('[data-b="fix/Miete + Unterhalt"]','750');await p.keyboard.press('Tab');assert.equal(await bud('fix/Miete + Unterhalt'),'750');await p.fill('[data-b="fix/Miete + Unterhalt"]','');await p.keyboard.press('Tab');assert.equal(await bud('fix/Miete + Unterhalt'),'700');
 // Strom von Hand als Dauerauftrag, dazu Einkäufe in derselben Kategorie: Budget = Dauerauftrag + Schnitt der übrigen Kosten
 await p.click('nav [data-v=list]');await p.click('.tx:has-text("Strom AG") >> nth=0');await p.check('#fS');await p.click('[data-c="fix/Miete + Unterhalt/Strom"]');await p.click('.tx:has-text("Lidl") >> nth=0');await p.click('[data-c="fix/Miete + Unterhalt/Lebensmittel"]');
 await p.click('nav [data-v=plan]');assert.equal(await bud('fix/Miete + Unterhalt'),'815');assert((await p.textContent('#app')).includes('Aus Daueraufträgen: 755,00'));await p.locator('[data-b="fix/Miete + Unterhalt"]').scrollIntoViewIfNeeded();await shot('budget');
 // Nächster Monat: Mieterhöhung wird erkannt, Budget zieht nach, ohne erneute Frage; neuer Dauerauftrag wird gefragt
 await p.clock.setFixedTime(new Date('2027-01-31T12:00:00'));await p.reload();
 await up(k77([...g1,dz('29.12.26','Vermieter','Miete','-720,00'),dz('29.12.26','Bausparen','Rate','-45,00'),dz('29.01.27','Vermieter','Miete','-720,00'),dz('29.01.27','Bausparen','Rate','-45,00')]));
 await p.click('nav [data-v=plan]');assert((await p.textContent('#app')).includes('Aus Daueraufträgen: 720,00'));await p.click('.note[data-v=sos]');q=await p.locator('.card:has-text("Neu erkannt")').textContent();assert(q.includes('Bausparen')&&!q.includes('Vermieter'));
 await wahl('Bausparen','fix/Versicherungen');await p.click('nav [data-v=plan]');assert.equal(await bud('fix/Versicherungen'),'45');assert.equal(await bud('fix/Sparen'),'','beendeter Dauerauftrag füllt nicht mehr');
 // Demo: Vorschläge übernehmen
 await p.evaluate(()=>localStorage.clear());await p.clock.setFixedTime(new Date('2026-12-20T12:00:00'));await p.reload();await p.click('.note[data-v=sos]');await shot('sos');await p.click('[data-a=sook]:not([data-id])');assert.equal(await p.locator('text=Neu erkannt').count(),0);await p.click('nav [data-v=home]');assert.equal(await p.locator('.note[data-v=sos]').count(),0);
 // ---- Miete + Lebensunterhalt darf nie verschwinden
 await p.clock.setFixedTime(new Date('2026-12-29T18:00:00'));
 const ME=['Partner','Miete + Lebensunterhalt'],ds=(...l)=>[...kopf('Girokonto','DE9','500,00'),dz('26.12.26','Firma','Gehalt','2.000,00'),...l].join('\n'),oma=TR('x,2026-12-28,DEFAULT,CASH,TRANSFER_IN,,,,,,800.00,,,EUR,,,,"Incoming transfer from Oma",q1,,,,');
 const neu0=async(...x)=>{await p.evaluate(()=>localStorage.clear());await p.reload();await up(...x);s=await st();return s.txs.filter(t=>/Miete/.test(t.u))};
 let mt=await neu0(ds(dz('29.12.26',...ME,'-800,00')),oma);assert.equal(mt[0].cat,'fix/Miete + Unterhalt','gleicher Eingang auf anderem Konto');assert.equal(s.txs.find(t=>t.id==='tr:q1').cat,'income');
 mt=await neu0(ds(dz('29.12.26',...ME,'−800,00')));assert.equal(mt[0].c,-80000);mt=await neu0(ds(dz('29.12.26',...ME,'-1.800')));assert.equal(mt[0].c,-180000);
 // vorgemerkt: zählt als Ausgabe, wird beim nächsten Import durch die gebuchte ersetzt
 mt=await neu0(ds(r('29.12.26',...ME,'-800,00','','Vorgemerkt')));assert.equal(mt[0].cat,'fix/Miete + Unterhalt');assert.equal(mt[0].v,1);
 await p.click('nav [data-v=home]');await p.click('[data-a=see][data-s=out]');assert((await p.textContent('#out')).includes('800,00')&&(await p.textContent('#out')).includes('vorgemerkt'));assert.equal(await p.locator('#accSw').count(),0,'ein Konto: keine Regler');assert((await p.textContent('#out')).includes('Partner'),'auch im einzelnen Konto');
 await p.click('#out .tx:has-text("Partner")');await p.fill('#fN','Notiz');await p.click('[data-a=savetx]');
 await up(ds(r('29.12.26',...ME,'-800,00','','Vorgemerkt')));assert.equal((await st()).txs.length,2);
 await up(ds(dz('30.12.26',...ME,'-800,00')));s=await st();mt=s.txs.filter(t=>/Miete/.test(t.u)&&!t.dup);assert.equal(mt.length,1);assert(!mt[0].v&&mt[0].note==='Notiz');
 // echte Umbuchung ist sichtbar aufgeführt und lässt sich umstellen
 await neu0(ds(dz('29.12.26','Ich','Übertrag','-800,00')),oma);await p.click('nav [data-v=home]');await p.click('[data-a=see][data-s=out]');await p.click('#ex summary');assert((await p.textContent('#ex')).includes('800,00'));await wide('ex');await p.click('#ex .tx');await p.click('[data-c="fix/Miete + Unterhalt/Miete"]');assert.equal(await p.locator('#ex').count(),0);assert((await p.textContent('#out')).includes('800,00'));
 // Stand der vorigen Version: falsche Umbuchung wird beim Öffnen repariert, Kategorien und Budgets ziehen um
 await neu0(ds(dz('29.12.26',...ME,'-800,00'),dz('27.12.26','Lidl/Ort','VISA Debit','-10,00')),oma);
 await p.evaluate(()=>{const k='finanzplaner.v1',o=JSON.parse(localStorage[k]);o.ver=2;for(const t of o.txs){if(/Miete/.test(t.u)||t.id==='tr:q1'){t.cat='transfer';t.src='auto';t.pair=1}if(t.k==='lidl'){t.cat='fix/Unterhalt/Lebensmittel';t.src='user'}}o.rules={lidl:{c:'fix/Unterhalt/Lebensmittel'},alt:{c:'fix/Miete'}};o.budgets={'fix/Miete':70000,'fix/Unterhalt':30000};o.cx=['fix/Unterhalt/Wasser'];localStorage[k]=JSON.stringify(o)});
 await p.reload();await p.click('nav [data-v=plan]');assert.equal(await bud('fix/Miete + Unterhalt'),'1000');await p.fill('[data-b="fix/Miete + Unterhalt"]','900');await p.keyboard.press('Tab');s=await st();
 assert.equal(s.txs.find(t=>/Miete/.test(t.u)).cat,'fix/Miete + Unterhalt');assert.equal(s.txs.find(t=>t.id==='tr:q1').cat,'income');assert.equal(s.txs.find(t=>t.k==='lidl').cat,'fix/Miete + Unterhalt/Lebensmittel');assert.equal(s.rules.alt.c,'fix/Miete + Unterhalt/Miete');assert.deepEqual(s.cx,['fix/Miete + Unterhalt/Wasser']);assert.equal(s.ver,3);
 // ---- Einstellungen und Farben
 await p.evaluate(()=>localStorage.clear());await p.reload();await p.click('#gear');await wide('set');
 const kon=()=>p.evaluate(()=>{const v=n=>getComputedStyle(document.documentElement).getPropertyValue('--'+n).trim(),l=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]},k=(a,b)=>{const[x,y]=[l(a),l(b)].sort((a,b)=>b-a);return(x+.05)/(y+.05)};return{gedämpft:k(v('mute'),v('pink')),text:k(v('ink'),v('pink')),knopf:k('#ffffff',v('fix')),variabel:k('#2a0713',v('var')),fixvar:k(v('fix'),v('var'))}});
 for(const n of ['rosa','flieder','himmel','mint','pfirsich','vanille']){await p.click(`[data-a=farbe][data-n=${n}]`);const k=await kon();assert(k.gedämpft>=4.5&&k.text>=7&&k.knopf>=4.5&&k.variabel>=4.5&&k.fixvar>=2,n+JSON.stringify(k));await shot('f-'+n);await p.click('nav [data-v=home]');await shot('h-'+n);await p.click('#gear')}
 await p.click('[data-n=himmel]');await p.reload();assert.equal(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(191, 221, 246)','bleibt nach Neustart');
 await up(giro([]));assert.equal(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(191, 221, 246)','bleibt nach Import');
 await p.click('nav [data-v=home]');await p.click('#gear');await p.click('.go[data-v=data]');assert((await p.textContent('#app')).includes('Sicherung speichern'));
 // ---- Frei bis Gehalt, Vergleich, Sparen, Infos
 await p.evaluate(()=>localStorage.clear());await p.clock.setFixedTime(new Date('2026-12-15T12:00:00'));await p.reload();
 const L3=[],mon=(d,...x)=>L3.push(dz(d,...x)),card=(d,n,b)=>L3.push(dz(d,n+'/Ort','VISA Debit',b)),abo=(d,n,b)=>L3.push(r(d,n,'Beitrag',b,'M1'));
 for(const d of ['26.08.26','26.09.26','26.10.26','26.11.26'])mon(d,'Firma AG','Gehalt','2.000,00');
 for(const d of ['29.08.26','29.09.26','29.10.26','30.11.26']){mon(d,'Partner','Miete + Lebensunterhalt','-800,00');mon(d,'Ich','Urlaub','-100,00')}
 for(const[d,b] of [['05.09.26','-10,00'],['05.10.26','-10,00'],['05.11.26','-10,00'],['05.12.26','-12,00']])abo(d,'Netflix',b);
 for(const[d,b] of [['10.09.26','-40,00'],['10.10.26','-50,00'],['10.11.26','-60,00'],['10.12.26','-80,00'],['20.09.26','-500,00'],['20.10.26','-500,00'],['20.11.26','-500,00']])card(d,'Bistro',b);
 for(const d of ['03.09.26','18.09.26','03.10.26','07.11.26'])card(d,'Kleinkram','-1,00');
 L3.push(dz('08.09.26','Turnhalle','x','-30,00').replace('"";"";""','"";"M2";""'),dz('08.10.26','Turnhalle','x','-30,00').replace('"";"";""','"";"M2";""'),dz('08.11.26','Turnhalle','x','-30,00').replace('"";"";""','"";"M2";""'),dz('08.12.26','Turnhalle','x','-30,00').replace('"";"";""','"";"M2";""'));
 await up([...kopf('Girokonto','DE5','100,00'),...L3].join('\n'));
 const zu=async(n,g,c)=>{await p.click('nav [data-v=list]');await p.click(`.tx:has-text("${n}") >> nth=0`);await p.click(`[data-a=grp][data-g=${g}]`);await p.click(`[data-c="${c}"]`)};
 await zu('Netflix','fix','fix/Streaming');await zu('Bistro','var','var/Ausgehen');await zu('Kleinkram','var','var/Shopping');await zu('Turnhalle','var','var/Sport');await zu('-100,00','fix','fix/Sparen/Urlaub');
 await p.click('nav [data-v=home]');let fr=await p.textContent('#free');
 // 2000 - (800+100+12+80+30) = 978, Streaming-Schnitt 10 ist mit 12 schon erreicht; 11 Tage bis einschließlich 25.12.
 assert(fr.includes('978,00'),fr);assert(fr.includes('für 11 Tage')&&fr.includes('88,00')||fr.includes('88,90'),fr);await wide('frei');
 // Vergleich bis zum selben Tag: Schnitt (40+50+60)/3 = 50, die 500er kommen erst später im Monat
 assert((await p.textContent('#cmpHome')).includes('30,00\u00a0€ mehr als sonst'));await p.click('[data-a=see][data-s=cmp]');let cv=await p.textContent('#cmp');assert(cv.includes('sonst 50,00')&&!cv.includes('Netflix')&&!cv.includes('Streaming')&&!cv.includes('Sport'),cv);await wide('vergleich');
 await p.click('[data-a=mon][data-n="-1"]');cv=await p.textContent('#cmp');assert(cv.includes('560,00')&&cv.includes('sonst 545,00'),'vergangener Monat ganz: '+cv);
 // Infos
 await p.click('nav [data-v=info]');await wide('info');let qv=await p.textContent('#quote');assert(qv.includes('5 %')&&qv.includes('letzte 3 Monate'),qv);
 let av=await p.textContent('#abos');assert(av.includes('Netflix')&&av.includes('144,00')&&av.includes('2,00\u00a0€ teurer')&&av.includes('Turnhalle')&&av.includes('360,00')&&av.includes('504,00')&&!av.includes('Bistro')&&!av.includes('Partner'),av);
 await p.click('[data-a=noabo] >> nth=0');assert(!(await p.textContent('#abos')).includes('Turnhalle'));await p.click('[data-a=allabo]');assert((await p.textContent('#abos')).includes('Turnhalle'));
 assert(await p.evaluate(()=>{const s=document.querySelector('#tpS');return s.scrollWidth<=s.clientWidth}),'Zeitraumwahl abgeschnitten');let tv=await p.textContent('#top');assert(tv.includes('Bistro')&&tv.includes('1.190,00')&&tv.includes('5-mal'),tv);await p.click('[data-a=tp][data-n="12"]');tv=await p.textContent('#top');assert(tv.includes('1.730,00')&&tv.includes('7-mal')&&!tv.includes('Partner'),tv);
 // Sparziele
 await p.click('nav [data-v=save]');await wide('sparen');await p.click('[data-a=goal][data-c="fix/Sparen/Urlaub"]');assert.equal(await p.inputValue('#gC'),'400');await p.click('[data-a=okgoal]');assert((await p.textContent('dialog')).includes('Zielbetrag'));
 await p.fill('#gZ','1.000');await p.fill('#gM','2027-03');await p.click('[data-a=okgoal]');let gv=await p.textContent('.goal');assert(gv.includes('40 % geschafft')&&gv.includes('600,00')&&gv.includes('in 6 Monaten')&&gv.includes('Juni 2027')&&gv.includes('200,00')&&gv.includes('100,00\u00a0€ mehr als jetzt'),gv);
 await p.click('[data-a=goal][data-c=""]');await p.fill('#gN','Hochzeit');await p.fill('#gZ','500');await p.click('[data-a=okgoal]');s=await st();assert(s.cx.includes('fix/Sparen/Hochzeit'));assert.equal(s.goals.length,2);
 // neue Sparbuchung zählt zum Ziel
 await up([...kopf('Girokonto','DE5','100,00'),...L3,dz('29.12.26','Ich','Urlaub','-100,00')].join('\n'));await p.click('nav [data-v=save]');assert((await p.textContent('.goal')).includes('500,00'));
 await p.click('.goal >> nth=1 >> [data-a=goal]');await p.click('[data-a=delgoal]');assert.equal((await st()).goals.length,1);
 // Leiste: keine Beschriftung ragt heraus oder überlappt
 for(const w of [360,375,390]){await p.setViewportSize({width:w,height:700});assert(await p.evaluate(()=>{const r=[...document.querySelectorAll('nav button')].map(b=>{const x=document.createRange();x.selectNodeContents(b);return x.getBoundingClientRect()});return r.every((x,i)=>!i||x.left>=r[i-1].right+1)&&r[r.length-1].right<=innerWidth}),'Leiste '+w)}
 // Ohne Daten
 await p.click('nav [data-v=home]');await p.click('#gear');await p.click('.go[data-v=data]');await p.locator('#toast').evaluate(e=>e.style.display='none');await p.click('[data-a=wipe]');await p.click('[data-a=wipe2]');for(const v of ['home','info','save','plan','dash'])await p.click(`nav [data-v=${v}]`);
 await p.evaluate(()=>localStorage.clear());await p.setViewportSize({width:390,height:844});await p.clock.setFixedTime(new Date('2026-12-20T12:00:00'));await p.reload();for(const v of ['home','save','info'])  {await p.click(`nav [data-v=${v}]`);await p.screenshot({path:`${out}/n-${v}.png`,fullPage:true})}
 // ---- Regler: welche Konten zählen
 await p.click('nav [data-v=home]');await p.click('[data-a=over][data-id=all]');
 const eu=x=>Math.round(parseFloat(x.replace(/[^\d,-]/g,'').replace(',','.'))*100),aus=async()=>eu(await p.textContent('[data-a=toout] .n')),ein=async()=>eu(await p.textContent('[data-a=toinc] .n')),sw=id=>p.locator(`[data-a=accsw][data-id="${id}"]`),ids=['d','dkb-tagesgeld-x','tr'];
 const ga=await aus(),ge=await ein();let sa=0,se=0;assert(ga>0);await wide('regler');await p.screenshot({path:`${out}/r-alle.png`});
 for(const id of ids){await p.click(`[data-a=only][data-id="${id}"]`);assert.equal(await sw(id).getAttribute('aria-checked'),'true');assert.equal(await p.locator('[role=switch][aria-checked=true]').count(),1);sa+=await aus();se+=await ein()}
 assert.equal(sa,ga,'Konten ergeben zusammen die Summe');assert.equal(se,ge);
 assert((await p.textContent('h1')).includes('Trade Republic'));const trS=await aus();assert(trS>0&&trS<ga);await p.screenshot({path:`${out}/r-tr.png`});
 await sw('tr').click();assert.equal(await sw('tr').getAttribute('aria-checked'),'true','letztes bleibt an');assert((await p.textContent('#toast')).includes('Mindestens'));await p.locator('#toast').evaluate(e=>e.style.display='none');
 await p.click('[data-a=acc][data-id=all]');assert.equal(await aus(),ga);await sw('tr').click();assert.equal(await aus(),ga-trS);assert((await p.textContent('#accSw')).includes('2 von 3'));assert((await p.textContent('h1')).includes('Gesamt'));
 await p.click('[data-a=mon][data-n="-1"]');assert((await p.textContent('#accSw')).includes('2 von 3'),'bleibt beim Monatswechsel');await p.click('[data-a=openall]');await p.click('[data-a=todash]');assert((await p.textContent('#accSw')).includes('2 von 3'),'gilt auch im Diagramm');await wide('regler-dash');
 await sw('tr').click();assert((await p.textContent('#accSw')).includes('Alle Konten'));
 // ---- Einstellbare Gesamtübersicht auf der Startseite
 await p.click('nav [data-v=home]');const oa=async()=>eu(await p.textContent('#ov [data-s=out] .n')),ob=async()=>eu(await p.textContent('#ovB')),tot=async()=>eu(await p.textContent('.total .n')),frei=await p.textContent('#free b');
 const o1=await oa(),b1=await ob();assert.equal(b1,await tot());await p.screenshot({path:`${out}/o-zu.png`});await p.click('#ov summary');let so1=0,sb1=0;
 for(const id of ids){await p.click(`#ov [data-a=only][data-id="${id}"]`);so1+=await oa();sb1+=await ob()}
 assert.equal(so1,o1);assert.equal(sb1,b1);assert.equal(await tot(),b1,'Gesamtsumme oben bleibt');assert.equal(await p.textContent('#free b'),frei);
 assert.equal(await oa(),trS);await wide('ov');await p.screenshot({path:`${out}/o-tr.png`});
 await sw('tr').click();assert.equal(await sw('tr').getAttribute('aria-checked'),'true');
 await p.click('#ov [data-a=see][data-s=out]');assert((await p.textContent('h1')).includes('Trade Republic'),'Auswahl wird mitgenommen');assert.equal(await aus(),trS);await p.click('[data-a=acc][data-id=all]');await p.click('nav [data-v=home]');assert.equal(await oa(),trS,'Startseite behält ihre Einstellung');
 await p.click('[data-a=over][data-id=all]');assert.equal(await aus(),ga,'Knopf zeigt alle');await p.click('nav [data-v=home]');
 s=await st();assert.deepEqual(s.hoff,['d','dkb-tagesgeld-x']);await p.reload();assert.equal(await oa(),trS,'bleibt nach Neustart');
 await p.click('#ov summary');await sw('d').click();await sw('dkb-tagesgeld-x').click();assert.equal(await oa(),ga);assert.deepEqual((await st()).hoff,[]);
 // ---- Letzte Aktualisierung
 assert.equal(await p.locator('#upd').count(),0,'Beispieldaten ohne Datum');
 const zeit=async z=>{await p.clock.setFixedTime(new Date(z+'+01:00'));await p.reload()},upT=()=>p.textContent('#upd summary');
 await zeit('2026-12-20T09:05:00');await up(giro([]));await p.click('nav [data-v=home]');assert((await upT()).includes('heute um 09:05 Uhr'),await upT());
 await zeit('2026-12-21T08:00:00');assert((await upT()).includes('gestern um 09:05 Uhr'));
 await zeit('2026-12-30T08:00:00');assert((await upT()).includes('am 20.12.26 (vor 10 Tagen)'),await upT());
 await up(giro([]));await p.click('nav [data-v=home]');assert((await upT()).includes('heute um 08:00 Uhr'),'auch ohne neue Buchungen');
 await p.click('#upd summary');assert((await p.textContent('#upd')).includes('Letzte Buchung vom'));await wide('upd');await p.screenshot({path:`${out}/upd.png`});
 await p.evaluate(()=>{const k='finanzplaner.v1',s=JSON.parse(localStorage[k]);for(const a of Object.values(s.accs))delete a.up;localStorage[k]=JSON.stringify(s)});await p.reload();assert((await upT()).includes('noch nicht gemerkt'),'alte Daten');
 // ---- Letzte Sicherung
 const bt=()=>p.textContent('#bakC');await p.click('nav [data-v=home]');assert.equal(await p.locator('#bakC').count(),0,'nicht auf der Startseite');await p.click('#gear');assert((await bt()).includes('noch keine'));
 {const[d]=await Promise.all([p.waitForEvent('download'),p.click('#bakC [data-a=backup]')]);const o=JSON.parse(fs.readFileSync(await d.path(),'utf8'));assert(o.txs.length&&o.accs)}
 assert((await bt()).includes('heute um 08:00 Uhr')&&!(await bt()).includes('Seitdem'));await wide('sicherung');await p.screenshot({path:`${out}/bak.png`,fullPage:true});
 await zeit('2027-01-04T10:00:00');await p.click('#gear');assert((await bt()).includes('am 30.12.26 (vor 5 Tagen)'));await up(giro([]));await p.click('nav [data-v=home]');await p.click('#gear');assert((await bt()).includes('Seitdem'));
 await p.click('.go[data-v=data]');assert((await p.textContent('#app')).includes('Letzte Sicherung: am 30.12.26'));
 // Abgebrochenes Teilen zählt nicht
 await p.evaluate(()=>{window.matchMedia=()=>({matches:true});navigator.canShare=()=>true;navigator.share=()=>Promise.reject(new Error('Abbruch'))});await p.click('[data-a=backup]');await p.waitForTimeout(100);assert((await p.textContent('#app')).includes('Letzte Sicherung: am 30.12.26'),'Abbruch');
 // ---- Rubriken Finanzen und Ernährung
 await p.evaluate(()=>localStorage.clear());await p.reload();const ak=()=>p.textContent('#bar [aria-current]'),nv=()=>p.locator('nav').isVisible();
 assert.equal(await ak(),'Finanzen');assert(await nv());await p.screenshot({path:`${out}/s-fin.png`});
 await p.click('nav [data-v=swipe]');await p.screenshot({path:`${out}/s-swipe.png`});await p.click('nav [data-v=plan]');await p.click('#bar [data-n=food]');assert.equal(await ak(),'Ernährung');assert.equal(await p.locator('nav button').count(),3);assert.equal(await p.textContent('h1'),'Wochenplan');await wide('food');
 await p.click('#gear');assert.equal(await ak(),'Ernährung');await p.click('[data-n=mint]');assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#bar')).backgroundColor),'rgb(55, 89, 26)');await p.click('.top [data-a=go]');assert.equal(await p.textContent('h1'),'Wochenplan');await p.screenshot({path:`${out}/s-food.png`});
 await p.reload();assert.equal(await ak(),'Ernährung','bleibt nach Neustart');
 await p.click('#bar [data-n=fin]');assert((await p.textContent('h1')).includes('Mein Finanzplaner'));await p.click('nav [data-v=plan]');await p.click('#bar [data-n=food]');await p.click('#bar [data-n=fin]');assert((await p.textContent('h1')).includes('Planung'),'zurück zur letzten Finanzseite');await p.click('#bar [data-n=fin]');assert((await p.textContent('h1')).includes('Mein Finanzplaner'));
 await p.click('#ov [data-a=see][data-s=out]');assert(await p.evaluate(()=>document.querySelector('#out').getBoundingClientRect().top>=document.querySelector('#bar').getBoundingClientRect().bottom-1),'nicht unter dem Balken');
 await p.setViewportSize({width:320,height:568});await wide('bar320');await p.setViewportSize({width:390,height:844});
 // ---- Jede Rubrik mit eigenem Ton, beide gut lesbar
 const bg=()=>p.evaluate(()=>getComputedStyle(document.body).backgroundColor),seen=new Set();
 for(const n of ['rosa','flieder','himmel','mint','pfirsich','vanille']){await p.click('#bar [data-n=food]');await p.click('#gear');await p.click(`[data-a=farbe][data-n=${n}]`);const k=await kon();assert(k.gedämpft>=4.5&&k.text>=7&&k.knopf>=4.5&&k.variabel>=4.5&&k.fixvar>=2,'food '+n+JSON.stringify(k));const fo=await bg();await p.click('.top [data-a=go]');await p.screenshot({path:`${out}/t-${n}-food.png`});await p.click('#bar [data-n=fin]');const fi=await bg();assert.notEqual(fo,fi,n);await p.screenshot({path:`${out}/t-${n}-fin.png`});seen.add(fo).add(fi)}
 assert.equal(seen.size,12);await p.click('#bar [data-n=food]');const fb=await bg();await p.reload();assert.equal(await bg(),fb,'Ton bleibt nach Neustart');
 assert.deepEqual(errs,[]);console.log('Alle Tests bestanden');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
