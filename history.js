const key='epaper.history.v1'
function records(){
 try{return JSON.parse(localStorage.getItem(key)||'[]')}
 catch{return []}
}
let url
function show(item,message){
 if(url)URL.revokeObjectURL(url)
 url=URL.createObjectURL(new Blob([item.text],{type:'text/plain'}))
 $('txt').href=url;$('png').href=$('preview').src=item.png
 $('stats').textContent=item.text.length.toLocaleString()+' 文字 ／ '+item.text.split(',').length+' 命令'
 $('saved').textContent=message;$('notice').textContent=''
 $('fallback').hidden=true
 $('copy').onclick=async()=>{
   try{await navigator.clipboard.writeText(item.text);$('notice').textContent='コピーしました'}
   catch{
     $('fallback').hidden=false;$('fallback').value=item.text;$('fallback').select()
     $('notice').textContent='下の欄をすべて選択し、コピーしてください。'
   }
 }
 $('clear').hidden=!records().some(r=>r.time===item.time)
 $('clear').onclick=()=>{
   if(!confirm('この1件を履歴から削除しますか？'))return
   try{
     localStorage.setItem(key,JSON.stringify(records().filter(r=>r.time!==item.time)))
     $('transfer').close();gallery()
   }catch{$('notice').textContent='削除できませんでした'}
 }
 $('transfer').showModal()
}
$('make').onclick=()=>{
 original=false;draw()
 const item={time:Date.now(),png:canvas.toDataURL(),text:commands(pack(codes))}
 let msg='この端末の履歴に保存しました'
 try{localStorage.setItem(key,JSON.stringify([item,...records()].slice(0,20)))}
 catch{msg='履歴に保存できません。TXTを保存してください。'}
 show(item,msg)
}
function gallery(){
 const list=records()
 $('gallery').textContent=list.length?'':'まだ履歴がありません'
 for(const r of list){
   const b=document.createElement('button'),img=new Image()
   img.src=r.png;b.append(img,new Date(r.time).toLocaleString('ja-JP'))
   b.onclick=()=>{$('historyBox').close();show(r,'履歴から開きました')}
   $('gallery').append(b)
 }
 $('historyBox').showModal()
}
$('historyBtn').onclick=gallery
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 navigator.serviceWorker.register('./sw.js').catch(()=>{$('error').textContent='オフライン設定に失敗しました'})
}
