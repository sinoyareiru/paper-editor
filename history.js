// 画像は端末内のIndexedDBに保存。旧版のデータは移行完了まで残す。
const legacy='epaper.history.v1'
const database=new Promise((resolve,reject)=>{
 const req=indexedDB.open('paper-editor-v2',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('copies',{keyPath:'time'})
 req.onsuccess=()=>resolve(req.result)
 req.onerror=()=>reject(req.error)
})
async function transaction(work){
 const db=await database
 return new Promise((resolve,reject)=>{
   const tx=db.transaction('copies','readwrite')
   const store=tx.objectStore('copies'),req=store.getAll()
   let result
   req.onsuccess=()=>{
     try{result=work(store,req.result.reverse())}
     catch(err){tx.abort();reject(err)}
   }
   tx.oncomplete=()=>resolve(result)
   tx.onabort=()=>reject(tx.error)
 })
}
function updated(rows,item){
 return [item,...rows.filter(r=>r.text!==item.text)].slice(0,20)
}
async function migrate(){
 const old=JSON.parse(localStorage.getItem(legacy)||'[]')
 if(!old.length)return
 await transaction((store,rows)=>{
   const items=[...rows,...old].sort((a,b)=>a.time-b.time).reduce(updated,[])
   store.clear()
   for(const item of items)store.put(item)
 })
 localStorage.removeItem(legacy)
}
const ready=migrate().catch(()=>{$('error').textContent='履歴の準備に失敗しました。端末の保存設定を確認してください。'})
async function record(item){
 await ready
 return transaction((store,rows)=>{
   const fresh={...item,time:Math.max(Date.now(),(rows[0]?.time||0)+1)}
   const keep=updated(rows,fresh)
   for(const r of rows)if(!keep.includes(r))store.delete(r.time)
   store.put(fresh)
 })
}
let choosing=false
const selected=new Set()
function selection(){
 $('selectBtn').textContent=choosing?'完了':'選択'
 $('remove').hidden=!choosing
 $('remove').disabled=!selected.size
 $('remove').textContent=selected.size+'件を削除'
}
async function gallery(){
 await ready
 const box=$('historyBox')
 choosing=false;selected.clear();selection()
 try{
   const rows=await transaction((_,rows)=>rows)
   $('gallery').textContent=rows.length?'':'履歴は空です'
   for(const item of rows){
     const b=document.createElement('button'),img=new Image()
     img.src=item.png
     b.append(img,new Date(item.time).toLocaleString('ja-JP'))
     b.onclick=()=>{
       if(!choosing){box.close();showTransfer(item,true);return}
       if(selected.has(item.time))selected.delete(item.time)
       else selected.add(item.time)
       b.setAttribute('aria-pressed',selected.has(item.time));selection()
     }
     $('gallery').append(b)
   }
   if(!box.open)box.showModal()
 }catch{alert('履歴を開けませんでした')}
}
$('historyBtn').onclick=gallery
$('selectBtn').onclick=()=>{
 choosing=!choosing;selected.clear();selection()
 for(const b of $('gallery').children)b.removeAttribute('aria-pressed')
}
$('remove').onclick=async()=>{
 if(!selected.size||!confirm(selected.size+'件の画像と編集データを削除しますか？'))return
 const ids=[...selected]
 try{await transaction(store=>ids.forEach(id=>store.delete(id)));gallery()}
 catch{alert('削除できませんでした')}
}
