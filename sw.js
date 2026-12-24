/* Change VERSION whenever any app file changes. */
const VERSION='v1';
const APP='hifz-app-'+VERSION, RUN='hifz-run', AUDIO='hifz-audio';
const FILES=['./','index.html','quran-data.json','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(APP).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys()
  .then(ks=>Promise.all(ks.filter(k=>k.startsWith('hifz-app-')&&k!==APP).map(k=>caches.delete(k))))
  .then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(r.destination==='audio')return e.respondWith(audio(e));
  if(u.origin===location.origin)return e.respondWith(caches.match(r,{ignoreSearch:true}).then(x=>x||fetch(r)));
  if(u.hostname.startsWith('fonts.'))return e.respondWith(caches.match(r).then(x=>x||save(r)));
  if(u.hostname==='api.quran.com')e.respondWith(save(r).catch(()=>caches.match(r).then(x=>x||Response.error())));
});
async function save(r){
  const res=await fetch(r);
  if(res.ok||res.type==='opaque')(await caches.open(RUN)).put(r,res.clone());
  return res;
}
/* Audio that has been played once is kept. The player asks for byte ranges, so they are cut from the saved file. */
async function audio(e){
  const r=e.request,c=await caches.open(AUDIO),hit=await c.match(r.url);
  if(!hit){e.waitUntil(keep(c,r.url));return fetch(r);}
  const range=/bytes=(\d+)-(\d*)/.exec(r.headers.get('range')||'');
  if(!range)return hit;
  const blob=await hit.blob(),from=+range[1],to=range[2]?Math.min(+range[2],blob.size-1):blob.size-1;
  return new Response(blob.slice(from,to+1),{status:206,headers:{'Content-Type':hit.headers.get('Content-Type')||'audio/mpeg',
    'Content-Range':`bytes ${from}-${to}/${blob.size}`,'Content-Length':String(to-from+1),'Accept-Ranges':'bytes'}});
}
const busy=new Set();
async function keep(c,url){
  if(busy.has(url))return;busy.add(url);
  try{
    const res=await fetch(url,{mode:'cors'});
    if(res.status===200&&+res.headers.get('Content-Length')<20e6){
      await c.put(url,res);
      const ks=await c.keys();if(ks.length>200)await c.delete(ks[0]);
    }
  }catch(err){}finally{busy.delete(url);}
}
