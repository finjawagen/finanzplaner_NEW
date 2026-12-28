// Aufruf: node test/pwa.js: Offline-Start, Update ohne Datenverlust, Symbole
const {chromium,devices}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert'),root=path.join(__dirname,'..');
const T={'.html':'text/html','.js':'text/javascript','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};let extra='',down=false;
const srv=http.createServer((q,r)=>{if(down)return q.socket.destroy();let f=q.url.replace('/app/','').split('?')[0]||'index.html';try{let b=fs.readFileSync(path.join(root,f));if(f==='index.html')b=Buffer.from(b+extra);r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});r.end(b)}catch(e){r.writeHead(404);r.end()}});
srv.listen(0,async()=>{const u=`http://localhost:${srv.address().port}/app/`,b=await chromium.launch();try{
 const c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(u);await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForTimeout(500);
 const m=await p.evaluate(async()=>{const m=await(await fetch('manifest.webmanifest')).json();return Promise.all([...m.icons.map(i=>i.src),'icon-180.png','figtree.woff2'].map(async s=>(await fetch(s)).ok))});assert(m.every(Boolean));
 await p.evaluate(()=>document.fonts.load('16px Figtree'));assert(await p.evaluate(()=>[...document.fonts].some(f=>f.status==='loaded')));
 await p.tap('nav [data-v=plan]');await p.tap('[data-a=newcat][data-g=var]');await p.fill('#fC','Reisen');await p.tap('[data-a=okcat]');
 down=true;await p.reload();await p.tap('nav [data-v=plan]');assert((await p.textContent('#app')).includes('Reisen'),'offline');
 down=false;await p.reload();await p.waitForTimeout(400);extra='<!--v2--><i id="v2"></i>';
 await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForSelector('#v2',{state:'attached',timeout:8000});
 await p.tap('nav [data-v=plan]');assert((await p.textContent('#app')).includes('Reisen'),'Daten nach Update');assert.deepEqual(errs,[]);console.log('PWA-Tests bestanden')}catch(e){console.error(e);process.exitCode=1}await b.close();srv.close();srv.closeAllConnections()});
