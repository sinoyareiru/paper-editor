for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
$('prefs').onclick=()=>$('settings').showModal()
try{$('auto').checked=localStorage.getItem('autoLaunch')==='1'}catch{}
$('auto').onchange=()=>{
 try{localStorage.setItem('autoLaunch',$('auto').checked?'1':'0')}
 catch{$('status').textContent='設定は今回のみ有効です'}
}
let fileURL
async function share(file){
 const data={files:[file]}
 try{
  if(navigator.canShare?.(data)){
   await navigator.share(data);return
  }
 }catch(e){if(e.name==='AbortError')return}
 if(fileURL)URL.revokeObjectURL(fileURL)
 fileURL=URL.createObjectURL(file)
 $('download').href=fileURL;$('download').download=file.name;$('download').hidden=false
 $('notice').textContent='共有できません。下のリンクから保存できます。'
}
async function copyItem(item){
 $('copy').disabled=true
 try{
  await navigator.clipboard.writeText(item.text)
 }catch{
  $('notice').textContent='下の欄を長押ししてコピーしてください。手動コピーは履歴に残りません。'
  $('fallback').value=item.text;$('fallback').hidden=false;$('fallback').select()
  $('copy').disabled=false;return
 }
 $('notice').textContent='コピーしました'
 try{await saveCopy(item);$('notice').textContent+='。履歴に保存しました'}
 catch{$('notice').textContent+='。履歴の保存はできませんでした'}
 $('copy').disabled=false
 if($('auto').checked)location.href='shortcuts://run-shortcut?name='+encodeURIComponent('NFC Toolsを開く')
}
function show(item){
 $('preview').src=item.png
 $('stats').textContent=item.text.length.toLocaleString()+'文字　／　'+item.text.split(',').length+'命令'
 $('notice').textContent=''
 $('fallback').hidden=$('download').hidden=true
 $('copy').onclick=()=>copyItem(item)
 $('again').hidden=!item.source
 $('again').onclick=()=>{$('transfer').close();openImage(item.source,item.state)}
 const name='paper-'+Date.now()
 $('md').onclick=()=>share(new File([item.text],name+'.md',{type:'text/markdown'}))
 $('png').onclick=()=>share(new File([Uint8Array.from(atob(item.png.split(',')[1]),c=>c.charCodeAt(0))],name+'.png',{type:'image/png'}))
 $('transfer').showModal()
}
$('make').onclick=()=>{
 comparing=false;draw()
 show({source,state:{...state},png:canvas.toDataURL(),text:commands(pack(codes))})
}
const registration=navigator.serviceWorker?.register('./sw.js').catch(()=>null)
$('check').onclick=async()=>{
 const status=$('status')
 try{
  const reg=await registration
  if(!reg)throw Error()
  status.textContent='確認中…'
  await reg.update()
  const report=()=>{
   $('apply').hidden=!reg.waiting
   status.textContent=reg.waiting?'更新があります。作業中の編集は消えます。':reg.installing?'更新を取得中…':'新しい更新はありません'
  }
  reg.installing?.addEventListener('statechange',report)
  report()
  $('apply').onclick=()=>{
   if(!reg.waiting||!confirm('編集中の内容を破棄して更新しますか？'))return
   navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true})
   reg.waiting.postMessage('activate')
  }
 }catch{status.textContent='確認できません。オンラインで再度お試しください。'}
}
