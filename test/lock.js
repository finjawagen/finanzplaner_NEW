// Aufruf: node test/lock.js: App-Sperre mit PIN und Face ID (virtueller Authenticator)
const {chromium,devices}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert'),out=process.argv[2];
const srv=http.createServer((q,r)=>{const f=q.url.split('?')[0].slice(1)||'index.html';try{const b=fs.readFileSync(path.join(__dirname,'..',f));r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.woff2':'font/woff2'}[path.extname(f)]||'application/octet-stream'});r.end(b)}catch(e){r.writeHead(404);r.end()}});
srv.listen(0,async()=>{const b=await chromium.launch();try{
 const c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,serviceWorkers:'block'}),p=await c.newPage(),errs=[];p.setDefaultTimeout(5000);p.on('pageerror',e=>errs.push(e.message));
 const cdp=await c.newCDPSession(p);await cdp.send('WebAuthn.enable');const{authenticatorId}=await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 let now=new Date('2026-12-20T12:00:00+01:00').getTime();const vor=async s=>{now+=s*1000;await p.clock.setFixedTime(now)};await p.clock.setFixedTime(now);
 const tip=async s=>{for(const x of s)await p.tap(`#lock [data-n="${x}"]`)},zu=()=>p.evaluate(()=>document.body.classList.contains('cov')),txt=()=>p.textContent('#lock'),warte=t=>p.waitForFunction(t=>document.querySelector('#lock').textContent.includes(t),t),offen=()=>p.waitForFunction(()=>!document.body.classList.contains('cov')&&document.querySelector('#app').textContent.length>50);
 const weg=async s=>{await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});assert(await zu(),'verdeckt im Hintergrund');await vor(s);await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))})};
 const shot=n=>out&&p.screenshot({path:`${out}/${n}.png`}),set=async()=>{await p.tap('nav [data-v=home]');await p.tap('#gear')},lk=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('finanzplaner.sperre')));
 await p.goto(`http://localhost:${srv.address().port}/`);assert(!await zu());
 await p.evaluate(()=>{localStorage.setItem('finanzplaner.v1',localStorage.getItem('finanzplaner.v1')||JSON.stringify({accs:{z:{id:'z',name:'Testkonto',color:'#123456',anchor:{c:777700,d:'2026-12-19'}}},txs:[],ver:3}))});await p.reload();
 await set();await shot('l-aus');await p.tap('[data-a=pinnew]');await tip('1234');await warte('zu leicht');await tip('2846');await warte('noch einmal');await tip('2840');await warte('verschieden');
 await tip('2846');await warte('noch einmal ein');await tip('2846');await offen();let l=await lk();assert(!JSON.stringify(l).includes('2846')&&l.hash&&l.after===60);assert((await p.textContent('#lockC')).includes('ist an'));await shot('l-an');
 // Neustart: gesperrt und nichts im Seiteninhalt
 await p.reload();assert(await zu());assert.equal(await p.textContent('#app'),'');assert(!(await p.content()).includes('7.777,00'));await shot('l-pin');assert(!await p.locator('#bar').isVisible());
 await p.keyboard.type('11');await p.tap('[data-a=pb]');assert.equal(await p.locator('.dots .on').count(),1);await p.tap('[data-a=pb]');await tip('1112');await warte('Falsche PIN');assert(await zu());
 await tip('2846');await offen();assert((await p.textContent('#app')).includes('7.777,00'));assert.equal((await lk()).fails,0);
 // Fünf Fehlversuche: Wartezeit, auch nach Neustart
 await p.reload();for(let i=0;i<5;i++){await tip('1112');await warte(i<4?'Falsche PIN':'Zu viele Versuche');}
 assert(await p.locator('#lock [data-n="2"]').isDisabled());await p.reload();await warte('Zu viele Versuche');await p.keyboard.type('2846');assert(await zu());await vor(31);await warte('Gib deine PIN ein');await tip('2846');await offen();
 // Verlassen: innerhalb der Frist offen, danach gesperrt, offenes Fenster zu
 await weg(20);assert(!await zu());await p.tap('nav [data-v=plan]');await p.tap('[data-a=newcat][data-g=var]');await weg(61);assert(await zu());assert.equal(await p.locator('dialog[open]').count(),0);assert.equal(await p.textContent('#app'),'');await tip('2846');await offen();
 await weg(-500);assert(await zu(),'Uhr zurückgestellt');await vor(500);await tip('2846');await offen();
 await set();await p.tap('[data-a=lockt][data-n="0"]');await weg(0);assert(await zu(),'sofort');await tip('2846');await offen();
 // Face ID
 await p.tap('[data-a=facesw]');await p.waitForSelector('[data-a=facesw][aria-checked=true]');await shot('l-face');await p.tap('[data-a=locknow]');assert(await zu());await shot('l-pin2');await p.tap('[data-a=face]');await offen();
 await p.reload();await p.tap('[data-a=face]');await offen();
 await cdp.send('WebAuthn.setUserVerified',{authenticatorId,isUserVerified:false});await p.reload();await p.tap('[data-a=face]');await p.waitForTimeout(300);assert(await zu(),'fremdes Gesicht');await cdp.send('WebAuthn.setUserVerified',{authenticatorId,isUserVerified:true});await p.reload();await tip('2846');await offen();
 // PIN ändern nur nach Bestätigung
 await set();await p.tap('[data-a=pinnew]');await warte('aktuelle PIN');await p.tap('[data-a=padx]');assert(!await zu());await p.tap('[data-a=pinnew]');await tip('2846');await warte('Neue PIN');await tip('7305');await warte('noch einmal ein');await tip('7305');await offen();assert((await lk()).cred,'Face ID bleibt');
 await p.reload();await tip('2846');await warte('Falsche');await tip('7305');await offen();
 // Ausschalten
 await set();await p.tap('[data-a=lockoff]');await tip('1112');await warte('Falsche');assert(await lk());await tip('7305');await offen();assert.equal(await lk(),null);await p.reload();assert(!await zu());
 // Vergessen: erst nach zweiter Bestätigung wird gelöscht
 await set();await p.tap('[data-a=pinnew]');await tip('2846');await warte('noch einmal ein');await tip('2846');await offen();await p.reload();await p.tap('[data-a=lost]');await shot('l-lost');await p.tap('[data-a=lostsure]');await p.tap('[data-a=lostback]');assert(await zu()&&await lk());await p.tap('[data-a=lost]');await p.tap('[data-a=lostsure]');await p.tap('[data-a=lostwipe]');await offen();assert.equal(await lk(),null);assert(!(await p.textContent('#app')).includes('7.777,00'));
 // Wiederherstellungscode per E-Mail
 await p.evaluate(()=>localStorage.setItem('finanzplaner.v1',JSON.stringify({accs:{z:{id:'z',name:'Testkonto',color:'#123456',anchor:{c:777700,d:'2026-12-19'}}},txs:[],ver:3})));await p.reload();
 await set();await p.tap('[data-a=pinnew]');await tip('2846');await warte('noch einmal ein');await tip('2846');await offen();
 const einr=async()=>{await p.tap('[data-a=recnew]');await warte('aktuelle PIN');await tip('2846');await p.waitForSelector('#rC');return(await p.textContent('#rC')).trim()};
 const c1=await einr();assert(/^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(c1));assert(!(await lk()).rec);
 await p.fill('#rM','quatsch');await p.tap('[data-a=reccopy]');await p.waitForSelector('dialog [role=alert]');assert(!(await lk()).rec);
 const mails=[];await c.grantPermissions(['clipboard-read','clipboard-write']);p.on('request',q=>mails.push(q.url()));await p.fill('#rM','max+geld@beispiel.de');await shot('l-rec');await p.tap('[data-a=reccopy]');await p.waitForSelector('[data-a=recdone]');assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),c1);
 assert.equal(mails.length,0,'nichts geht ins Netz');l=await lk();assert(l.rec.mail==='max+geld@beispiel.de'&&!JSON.stringify(l).includes(c1)&&!JSON.stringify(l).includes(c1.replace(/-/g,'')));
 await p.tap('[data-a=recdone]');assert((await p.textContent('#lockC')).includes('ma…@beispiel.de'));
 // ein neuer Code ersetzt den alten; die E-Mail öffnet sich mit Adresse und Code
 const c2=await einr();await cdp.send('Page.enable');const nav=new Promise(r=>cdp.on('Page.frameRequestedNavigation',e=>r(e.url)));await p.tap('[data-a=recmail]');const ml=decodeURIComponent(await Promise.race([nav,new Promise((_,x)=>setTimeout(()=>x(Error('keine E-Mail')),4000))]));assert(ml.startsWith('mailto:max+geld@beispiel.de?')&&ml.includes(c2),ml);
 await weg(200);assert(!await zu(),'Zeit zum Verschicken');await p.reload();
 const code=async x=>{await p.fill('#rcI',x);await p.tap('[data-a=codeok]')};
 await p.tap('[data-a=lost]');await shot('l-lost2');await p.tap('[data-a=code]');await code('abc');await warte('12 Zeichen');await code(c1);await warte('stimmt nicht');await shot('l-code');
 await code(' '+c2.toLowerCase().replace(/-/g,' '));await warte('Neue PIN');assert(await zu());
 // Abbruch: weiter gesperrt, Code noch gültig
 await p.tap('[data-a=padx]');await warte('Gib deine PIN ein');assert.equal(await p.textContent('#app'),'');assert((await lk()).rec);
 await p.tap('[data-a=lost]');await p.tap('[data-a=code]');await code(c2);await warte('Neue PIN');await tip('7305');await warte('noch einmal ein');await tip('7306');await warte('verschieden');await tip('7305');await warte('noch einmal ein');await tip('7305');await offen();
 assert((await p.textContent('#app')).includes('7.777,00'),'Daten noch da');assert(!(await lk()).rec,'Code verbraucht');await p.reload();await tip('2846');await warte('Falsche');await tip('7305');await offen();
 // Raten wird gebremst
 await p.evaluate(()=>{const k='finanzplaner.sperre',o=JSON.parse(localStorage[k]);o.rec={mail:'a@b.de',salt:o.salt,it:1000,hash:'x'};localStorage[k]=JSON.stringify(o)});await p.reload();await p.tap('[data-a=lost]');await p.tap('[data-a=code]');for(let i=0;i<5;i++){await code('ABCDABCDABCD');await warte(i<4?'stimmt nicht':'Zu viele Versuche')}assert(await p.locator('#rcI').isDisabled());await vor(31);await p.reload();await tip('7305');await offen();
 await set();await p.tap('[data-a=lockoff]');await tip('7305');await offen();
 // Alte PIN mit 6 Ziffern gilt weiter, geändert wird auf 4
 {const cr=require('crypto'),salt=cr.randomBytes(16),alt={after:60,cred:'',salt:salt.toString('base64'),it:1000,hash:cr.pbkdf2Sync('284619',salt,1000,32,'sha256').toString('base64')};await p.evaluate(o=>localStorage.setItem('finanzplaner.sperre',JSON.stringify(o)),alt)}await p.reload();assert.equal(await p.locator('.dots i').count(),6);await tip('284619');await offen();await set();assert((await p.textContent('#lockC')).includes('noch 6 Ziffern'));
 await p.tap('[data-a=pinnew]');await tip('284619');await warte('Wähle 4 Ziffern');await tip('7305');await warte('noch einmal ein');await tip('7305');await offen();assert(!(await p.textContent('#lockC')).includes('noch 6'));await p.reload();assert.equal(await p.locator('.dots i').count(),4);await tip('7305');await offen();await set();await p.tap('[data-a=lockoff]');await tip('7305');await offen();
 await p.setViewportSize({width:320,height:568});await set();await p.tap('[data-a=pinnew]');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errs,[]);console.log('Sperre-Tests bestanden')}catch(e){console.error(e);process.exitCode=1}await b.close();srv.close();srv.closeAllConnections()});
