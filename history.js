// 旧版の履歴は移行時にも消さず、以後はIndexedDBで管理する。
const oldKey='epaper.history.v1'
const dbReady=new Promise((resolve,reject)=>{
 const request=indexedDB.open('paper-editor',1)
 request.onupgradeneeded=()=>request.result.createObjectStore('items')
 request.onerror=()=>reject(request.error)
 request.onsuccess=()=>resolve(request.result)
})
async function transaction(change){
 const db=await dbReady
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('items','readwrite'),store=tx.objectStore('items')
  const req=store.get('history')
  let list
  req.onsuccess=()=>{
   try{
    list=req.result??JSON.parse(localStorage.getItem(oldKey)||'[]')
    if(change)list=change(list)
    if(change||!req.result)store.put(list,'history')
   }catch{tx.abort()}
  }
  tx.oncomplete=()=>resolve(list)
  tx.onabort=()=>reject(tx.error)
 })
}
function saveCopy(item){
 return transaction(list=>{
  const others=list.filter(r=>r.text!==item.text)
  return [{...item,time:Date.now()},...others].slice(0,20)
 })
}
async function gallery(){
 let items
 try{items=await transaction()}catch{$('error').textContent='履歴を開けません。端末の保存設定を確認してください。';return}
 const selected=new Set()
 let selecting=false
 function render(){
  $('count').textContent=items.length+' / 20 件'
  $('historyTitle').textContent=selecting?selected.size+'件選択中':'コピー履歴'
  $('choose').hidden=!items.length
  if(!items.length)selecting=false
  $('gallery').textContent=items.length?'':'履歴はまだありません'
  $('choose').textContent=selecting?'キャンセル':'選択'
  $('remove').hidden=!selecting
  lock($('remove'),!selected.size)
  $('remove').textContent=selected.size+'件を削除'
  for(const item of items){
   const b=document.createElement('button'),img=new Image()
   img.src=item.png
   b.setAttribute('aria-pressed',String(selected.has(item.time)))
   b.append(img,(selected.has(item.time)?'✓ ':'')+new Date(item.time).toLocaleString('ja-JP',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}))
   b.onclick=()=>{
    if(!selecting){$('historyBox').close();show(item);return}
    if(selected.has(item.time))selected.delete(item.time)
    else selected.add(item.time)
    render()
   }
   $('gallery').append(b)
  }
 }
 $('choose').onclick=()=>{selecting=!selecting;selected.clear();render()}
 $('remove').onclick=async()=>{
  if(!selected.size)return
  if(!confirm(selected.size+'件の画像と編集情報を削除しますか？'))return
  try{
   items=await transaction(list=>list.filter(r=>!selected.has(r.time)))
   selecting=false;selected.clear();render()
  }catch{alert('削除できませんでした')}
 }
 render();$('historyBox').showModal();$('gallery').scrollTop=0
}
$('historyBtn').onclick=gallery
