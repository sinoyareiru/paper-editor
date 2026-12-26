const prefix='epaper-'+self.registration.scope
const version=prefix+'-0.4.1-icon'
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['./','index.html','codec.js','colors.js','editor.js','history.js','output.js','manifest.webmanifest','icon.png','icon192.png','photo-select.png'])))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==version).map(k=>caches.delete(k)))))
self.onfetch=e=>{
 if(e.request.method==='GET')e.respondWith(caches.open(version).then(c=>c.match(e.request)).then(hit=>hit||fetch(e.request)))
}
self.onmessage=e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting())}
