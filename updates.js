const registration='serviceWorker' in navigator&&location.protocol!=='file:'?
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>null):null
$('update').onclick=async()=>{
 const status=$('status')
 status.textContent='確認中…'
 try{
   const reg=await registration
   if(!reg)throw Error()
   await reg.update()
   const worker=reg.installing
   if(worker)await new Promise(resolve=>{
     worker.onstatechange=()=>{if(worker.state!=='installing')resolve()}
   })
   if(worker?.state==='redundant')throw Error()
   if(!reg.waiting){status.textContent='新しい更新は見つかりませんでした';return}
   status.textContent='更新があります'
   if(!confirm('更新して再読み込みしますか？未保存の編集は失われます。'))return
   navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true})
   reg.waiting.postMessage('apply')
 }catch{status.textContent='更新を確認できません。オンラインで再度お試しください。'}
}
