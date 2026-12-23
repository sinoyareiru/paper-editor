'use strict'
const $=id=>document.getElementById(id)
const canvas=$('screen'),ctx=canvas.getContext('2d',{willReadFrequently:true})
const initial={zoom:100,sat:110,light:0,contrast:105,dots:65,x:0,y:0,turn:0,mode:0}
const fields={zoom:['拡大',1,500],sat:['彩度',0,220],light:['明度',-120,120],contrast:['対比',0,200],dots:['網点',0,100]}
let state={...initial},source,photo,codes,original=false
const stack=[]
function remember(){
 stack.push({...state})
 if(stack.length>30)stack.shift()
}
function change(patch){
 remember()
 Object.assign(state,patch)
 draw()
}
function clamp(id,n){
 const [,min,max]=fields[id]
 return Math.max(min,Math.min(max,Math.round(n)))
}
function next(id,dir){
 const n=state[id]/10
 return clamp(id,10*(dir>0?Math.floor(n)+1:Math.ceil(n)-1))
}
function draw(){
 if(!source)return
 const {mode,x,y,turn,zoom,sat,light,contrast,dots}=state
 $('mode').selectedIndex=mode
 $('undo').disabled=!stack.length
 for(const id in fields){
   const paused=mode===2&&(id==='sat'||id==='dots')
   const input=$(id)
   if(document.activeElement!==input)input.value=state[id]
   input.disabled=paused
   input.parentNode.classList.toggle('paused',paused)
   for(const d of [-1,1])$(id+d).disabled=paused
 }
 const scale=2.4*zoom/Math.min(source.width,source.height)
 const w=source.width*scale,h=source.height*scale
 ctx.fillStyle='white';ctx.fillRect(0,0,240,240)
 ctx.save();ctx.translate(120+x,120+y);ctx.rotate(turn*Math.PI/2)
 ctx.imageSmoothingEnabled=mode===0
 ctx.drawImage(source,-w/2,-h/2,w,h);ctx.restore()
 if(original)return
 const data=ctx.getImageData(0,0,240,240)
 codes=reduce(data,sat,light,contrast,mode===2?0:dots,mode===2)
 ctx.putImageData(data,0,0)
}
function hold(button,start,stop){
 button.oncontextmenu=e=>e.preventDefault()
 button.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return
   button.setPointerCapture(e.pointerId)
   start()
 }
 button.onlostpointercapture=button.onpointercancel=button.onpointerup=stop
 window.addEventListener('blur',stop)
 document.addEventListener('visibilitychange',stop)
}
function arrow(id,d){
 const b=$(id+d)
 let timer
 function step(){
   state[id]=next(id,d);draw()
 }
 function stop(){clearTimeout(timer)}
 hold(b,()=>{
   document.activeElement?.blur()
   stop();remember();step()
   timer=setTimeout(function repeat(){step();timer=setTimeout(repeat,120)},440)
 },stop)
 b.onclick=e=>{if(e.detail===0){remember();step()}}
}
for(const id in fields){
 const name=fields[id][0]
 const sign=id==="light"?'<button id="sign" aria-label="明度の符号を反転">±</button>':" %"
 $('controls').insertAdjacentHTML('beforeend','<div class="row"><span><label for="'+id+'">'+name+'</label>'+sign+'</span><button aria-label="'+name+'を下げる" id="'+id+'-1">◀</button><input type="text" inputmode="numeric" id="'+id+'"><button aria-label="'+name+'を上げる" id="'+id+'1">▶</button></div>')
 arrow(id,1);arrow(id,-1)
 const input=$(id)
 input.onfocus=()=>setTimeout(()=>input.select(),30)
 input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
 input.onblur=()=>{
   const v=input.value.trim().normalize('NFKC')
   const n=/^[+-]?\d+$/.test(v)?clamp(id,Number(v)):state[id]
   input.value=n
   if(n!==state[id])change({[id]:n})
 }
}
$('sign').onclick=e=>{e.preventDefault();change({light:-state.light})}
$('mode').onchange=e=>change({mode:e.target.selectedIndex})
$('preset').onchange=e=>{
 const i=e.target.selectedIndex
 if(i)change({sat:i<3?110:100,light:0,contrast:105,dots:[0,65,20,0,0,0][i]})
 e.target.selectedIndex=0
}
$('undo').onclick=()=>{if(stack.length){state=stack.pop();draw()}}
$('reset').onclick=()=>change(initial)
$('turn').onclick=()=>change({turn:(state.turn+1)%4,x:-state.y,y:state.x})
$('fit').onclick=()=>change({x:0,y:0,zoom:Math.max(1,Math.floor(100*Math.min(source.width,source.height)/Math.max(source.width,source.height)))})
hold($('compare'),()=>{original=true;draw()},()=>{if(original){original=false;draw()}})
async function loadPhoto(file,settings=initial){
 const url=URL.createObjectURL(file),img=new Image()
 try{
   img.src=url;await img.decode()
   source=img;photo=file;state={...settings};stack.length=0
   $('intro').hidden=$('pick').hidden=true
   canvas.hidden=$('edit').hidden=false
   document.body.classList.add('active')
   $('error').textContent='';draw()
 }catch{$('error').textContent='読み込みに失敗しました。JPEGかPNGでお試しください。'}
 finally{URL.revokeObjectURL(url)}
}
$('pick').onclick=$('load').onclick=()=>$('file').click()
$('file').onchange=e=>{
 const f=e.target.files[0];if(f)loadPhoto(f);e.target.value=''
}
// ピンチの中心にある点を指に追従させる
const pointers=new Map()
let base
function position(e){
 const r=canvas.getBoundingClientRect()
 return [(e.clientX-r.left)*240/r.width-120,(e.clientY-r.top)*240/r.height-120]
}
function gesture(){
 const [a,b=a]=pointers.values()
 return {cx:(a[0]+b[0])/2,cy:(a[1]+b[1])/2,len:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))}
}
canvas.onpointerdown=e=>{
 if(pointers.size>=2)return
 if(!pointers.size)remember()
 canvas.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,position(e));base={...state,...gesture()}
}
canvas.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 pointers.set(e.pointerId,position(e))
 const g=gesture()
 state.zoom=clamp('zoom',base.zoom*g.len/base.len)
 state.x=g.cx+(base.x-base.cx)*state.zoom/base.zoom
 state.y=g.cy+(base.y-base.cy)*state.zoom/base.zoom
 draw()
}
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{
 if(pointers.delete(e.pointerId)&&pointers.size)base={...state,...gesture()}
}
for(const b of document.querySelectorAll('dialog header button:last-child'))b.onclick=()=>b.closest('dialog').close()
