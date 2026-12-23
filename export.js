function exportFile(item,type){
 const base=prompt('ファイル名（拡張子は自動）',new Date().toISOString().replace(/\D/g,'').slice(0,14))
 if(!base?.trim())return
 const name=base.trim().replace(/[\\/:*?"<>|]/g,'_').replace(/\.(png|md)$/i,'')+'.'+type
 const png=type==='png'
 const body=png?Uint8Array.from(atob(item.png.split(',')[1]),c=>c.charCodeAt(0)):item.text
 const file=new File([body],name,{type:png?'image/png':'text/markdown'})
 function download(){
   const a=document.createElement('a')
   a.download=name;a.href=URL.createObjectURL(file)
   $('transfer').append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   $('notice').textContent='ダウンロードを要求しました。保存先を確認してください。'
 }
 try{
   if(!navigator.canShare?.({files:[file]}))return download()
   navigator.share({files:[file]}).catch(err=>{
     if(err.name!=='AbortError')download()
   })
 }catch{download()}
}
function showTransfer(item,fromHistory=false){
 $('preview').src=item.png
 $('stats').textContent=item.text.length.toLocaleString()+' 文字 ／ '+item.text.split(',').length+' 命令'
 $('notice').textContent=fromHistory&&!item.photo?'旧版の履歴は再送のみ可能です':''
 $('resume').hidden=!fromHistory||!item.photo
 $('resume').onclick=()=>{$('transfer').close();loadPhoto(item.photo,item.settings)}
 $('fallback').hidden=$('openNFC').hidden=true
 for(const type of ['md','png'])$(type).onclick=()=>exportFile(item,type)
 $('copy').onclick=async()=>{
   $('copy').disabled=true
   try{await navigator.clipboard.writeText(item.text)}
   catch{
     $('fallback').hidden=false;$('fallback').value=item.text;$('fallback').select()
     $('notice').textContent='手動でコピーしてください。履歴には追加されません。'
     $('copy').disabled=false;return
   }
   $('notice').textContent='コピーしました'
   try{
     await record(item)
     $('notice').textContent='コピーして履歴に保存しました'
   }catch{
     $('notice').textContent='コピー済み。履歴の保存に失敗しました。'
   }
   $('copy').disabled=false
   if($('launch').checked&&$('transfer').open){
     $('openNFC').hidden=false;$('openNFC').click()
   }
 }
 $('transfer').showModal()
}
$('make').onclick=()=>{
 original=false;draw()
 showTransfer({photo,settings:{...state},png:canvas.toDataURL(),text:commands(pack(codes))})
}
try{$('launch').checked=localStorage.getItem('epaper.launch')==='1'}catch{}
$('launch').onchange=()=>{try{localStorage.setItem('epaper.launch',$('launch').checked?'1':'0')}catch{}}
