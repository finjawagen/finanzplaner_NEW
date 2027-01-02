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
 await set();await shot('l-aus');await p.tap('[data-a=pinnew]');await tip('123456');await warte('zu leicht');await tip('284619');await warte('noch einmal');await tip('284610');await warte('verschieden');
 await tip('284619');await warte('noch einmal ein');await tip('284619');await offen();let l=await lk();assert(!JSON.stringify(l).includes('284619')&&l.hash&&l.after===60);assert((await p.textContent('#lockC')).includes('ist an'));await shot('l-an');
 // Neustart: gesperrt und nichts im Seiteninhalt
 await p.reload();assert(await zu());assert.equal(await p.textContent('#app'),'');assert(!(await p.content()).includes('7.777,00'));await shot('l-pin');
 await p.keyboard.type('11');await p.tap('[data-a=pb]');assert.equal(await p.locator('.dots .on').count(),1);await p.tap('[data-a=pb]');await tip('111112');await warte('Falsche PIN');assert(await zu());
 await tip('284619');await offen();assert((await p.textContent('#app')).includes('7.777,00'));assert.equal((await lk()).fails,0);
 // Fünf Fehlversuche: Wartezeit, auch nach Neustart
 await p.reload();for(let i=0;i<5;i++){await tip('111112');await warte(i<4?'Falsche PIN':'Zu viele Versuche');}
 assert(await p.locator('#lock [data-n="2"]').isDisabled());await p.reload();await warte('Zu viele Versuche');await p.keyboard.type('284619');assert(await zu());await vor(31);await warte('Gib deine PIN ein');await tip('284619');await offen();
 // Verlassen: innerhalb der Frist offen, danach gesperrt, offenes Fenster zu
 await weg(20);assert(!await zu());await p.tap('nav [data-v=plan]');await p.tap('[data-a=newcat][data-g=var]');await weg(61);assert(await zu());assert.equal(await p.locator('dialog[open]').count(),0);assert.equal(await p.textContent('#app'),'');await tip('284619');await offen();
 await weg(-500);assert(await zu(),'Uhr zurückgestellt');await vor(500);await tip('284619');await offen();
 await set();await p.tap('[data-a=lockt][data-n="0"]');await weg(0);assert(await zu(),'sofort');await tip('284619');await offen();
 // Face ID
 await p.tap('[data-a=facesw]');await p.waitForSelector('[data-a=facesw][aria-checked=true]');await shot('l-face');await p.tap('[data-a=locknow]');assert(await zu());await shot('l-pin2');await p.tap('[data-a=face]');await offen();
 await p.reload();await p.tap('[data-a=face]');await offen();
 await cdp.send('WebAuthn.setUserVerified',{authenticatorId,isUserVerified:false});await p.reload();await p.tap('[data-a=face]');await p.waitForTimeout(300);assert(await zu(),'fremdes Gesicht');await cdp.send('WebAuthn.setUserVerified',{authenticatorId,isUserVerified:true});await p.reload();await tip('284619');await offen();
 // PIN ändern nur nach Bestätigung
 await set();await p.tap('[data-a=pinnew]');await warte('aktuelle PIN');await p.tap('[data-a=padx]');assert(!await zu());await p.tap('[data-a=pinnew]');await tip('284619');await warte('Neue PIN');await tip('730518');await warte('noch einmal ein');await tip('730518');await offen();assert((await lk()).cred,'Face ID bleibt');
 await p.reload();await tip('284619');await warte('Falsche');await tip('730518');await offen();
 // Ausschalten
 await set();await p.tap('[data-a=lockoff]');await tip('111112');await warte('Falsche');assert(await lk());await tip('730518');await offen();assert.equal(await lk(),null);await p.reload();assert(!await zu());
 // Vergessen: erst nach zweiter Bestätigung wird gelöscht
 await set();await p.tap('[data-a=pinnew]');await tip('284619');await warte('noch einmal ein');await tip('284619');await offen();await p.reload();await p.tap('[data-a=lost]');await shot('l-lost');await p.tap('[data-a=lostsure]');await p.tap('[data-a=lostback]');assert(await zu()&&await lk());await p.tap('[data-a=lost]');await p.tap('[data-a=lostsure]');await p.tap('[data-a=lostwipe]');await offen();assert.equal(await lk(),null);assert(!(await p.textContent('#app')).includes('7.777,00'));
 await p.setViewportSize({width:320,height:568});await set();await p.tap('[data-a=pinnew]');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errs,[]);console.log('Sperre-Tests bestanden')}catch(e){console.error(e);process.exitCode=1}await b.close();srv.close();srv.closeAllConnections()});
