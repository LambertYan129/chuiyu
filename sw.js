// Only cache the public reader shell. Never intercept Supabase or admin requests.
const base=self.registration.scope;
const cacheName='chuiyu-shell-v1:'+base;
const files=['./','config.js','supabase.js'].map(p=>new URL(p,base).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await cache.addAll(files.map(url=>new Request(url,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 url.search='';url.hash='';
 let key=url.href===new URL('index.html',base).href?base:url.href;
 if(!files.includes(key))return;
 e.respondWith((async()=>{
  const store=await caches.open(cacheName),saved=await store.match(key);
  const ctl=new AbortController(),timer=saved&&setTimeout(()=>ctl.abort(),3500);
  try{
   let res=await fetch(e.request,{signal:ctl.signal});
   if(!res.ok)return saved||res;
   const type=res.headers.get('content-type')||'';
   if(!res.redirected&&(key===base?type.includes('text/html'):type.includes('javascript'))&&!new URL(e.request.url).search)
    await store.put(key,res.clone()).catch(()=>{});
   return res
  }catch(err){if(saved)return saved;throw err}finally{clearTimeout(timer)}
 })())
})
