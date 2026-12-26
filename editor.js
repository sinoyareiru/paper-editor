const $=id=>document.getElementById(id)
const canvas=$('screen'),ctx=canvas.getContext('2d',{willReadFrequently:true})
const ranges={zoom:['拡大',1,800],sat:['彩度',0,220],light:['明度',-120,120],contrast:['対比',0,200],dots:['網点',0,100]}
const initial={engine:"C",zoom:100,sat:110,light:0,contrast:105,dots:65,x:0,y:0,turn:0,mode:0}
let image,source,state={...initial},codes,comparing=false
const stack=[]
$('useC').onchange=()=>{
 if(!image)return
 remember()
 state.engine=$('useC').checked?'C':'legacy'
 draw()
}
const smooth=$('smooth')
let defaultSmooth=true
try{defaultSmooth=smooth.checked=localStorage.getItem('smooth')!=='off'}catch{}
smooth.onchange=()=>{
 defaultSmooth=smooth.checked
 if(image){remember();state.smooth=smooth.checked;draw()}
 try{localStorage.setItem('smooth',smooth.checked?'on':'off')}catch{}
}
function restore(settings){
 if(settings===initial)return {...initial,smooth:defaultSmooth}
 if(settings.smooth!==undefined)return {...settings}
 // 旧版ではドット絵と白黒は補間なし、白黒の網点は常に0。
 return {...settings,smooth:settings.mode===0,mode:settings.mode===2?2:0,
         dots:settings.mode===2?0:settings.dots}
}
document.addEventListener('selectstart',e=>{
 if(e.target.closest?.('button,header,canvas'))e.preventDefault()
})
// 操作対象を残したまま、限界に達した方向の変更だけを止める
function lock(button,value){
 button.blocked=value
 button.setAttribute('aria-disabled',String(value))
}
function remember(){
 comparing=false
 stack.push({...state})
 if(stack.length>40)stack.shift()
}
function draw(){
 if(!image)return
 lock($('undo'),!stack.length)
 $('stage').classList.toggle('original',comparing)
 $('compare').setAttribute('aria-pressed',String(comparing))
 $('enginePanel').hidden=false
 $('useC').checked=state.engine==='C'
 $('useC').disabled=state.mode===2
 smooth.checked=state.smooth
 $('mode').setAttribute('aria-pressed',String(state.mode===2))
 $('modeLabel').textContent=state.mode===2?'白黒':'カラー'
 for(const [id,[,min,max]] of Object.entries(ranges)){
  const locked=state.mode===2&&id==='sat'
  if(document.activeElement!==$(id))$(id).value=state[id]
  $(id).disabled=locked
  lock($(id+'less'),locked||state[id]<=min)
  lock($(id+'more'),locked||state[id]>=max)
 }
 const k=2.4*state.zoom/Math.min(image.width,image.height)
 ctx.fillStyle='white';ctx.fillRect(0,0,240,240)
 ctx.save();ctx.translate(120+state.x,120+state.y);ctx.rotate(state.turn*Math.PI/2)
 ctx.imageSmoothingEnabled=state.smooth
 if(state.engine==='C'&&state.mode!==2){
  ctx.imageSmoothingQuality='high'
  const ratio=(240/Math.min(image.width,image.height))*(state.zoom/100)
  const w=image.width*ratio,h=image.height*ratio
  ctx.drawImage(image,-w/2,-h/2,w,h)
 }else{
  ctx.scale(k,k);ctx.drawImage(image,-image.width/2,-image.height/2)
 }
 ctx.restore()
 const frame=ctx.getImageData(0,0,240,240)
 const mono=state.mode===2
 codes=state.engine==="C"&&!mono?reduceC(frame,state):reduce(frame,mono?0:state.sat,state.light,state.contrast,state.dots,mono)
 if(!comparing)ctx.putImageData(frame,0,0)
}
async function openImage(file,settings=initial){
 const url=URL.createObjectURL(file),img=new Image()
 try{
  img.src=url;await img.decode()
  comparing=false;source=file;image=img;state=restore(settings);stack.length=0
  $('pick').hidden=true;canvas.hidden=$('edit').hidden=false
  $('error').textContent='';draw()
 }catch{$('error').textContent='読み込めません。JPEGかPNGを試してください。'}
 finally{URL.revokeObjectURL(url)}
}
$('load').onclick=$('pick').onclick=()=>$('file').click()
$('file').onchange=e=>{
 if(e.target.files[0])openImage(e.target.files[0])
 e.target.value=''
}
const clamp=(id,n)=>Math.max(ranges[id][1],Math.min(ranges[id][2],Math.round(n)))
function hold(button,start,end){
 let down=false
 function release(){if(down){down=false;end()}}
 button.addEventListener('touchstart',e=>{
  if(e.cancelable)e.preventDefault()
 },{passive:false})
 button.onpointerdown=e=>{
  e.preventDefault()
  if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur()
  if(down||button.blocked)return
  button.setPointerCapture(e.pointerId);down=true;start()
 }
 button.onpointerup=button.onlostpointercapture=button.onpointercancel=release
 button.addEventListener('touchend',release)
 button.addEventListener('touchcancel',release)
 button.oncontextmenu=e=>e.preventDefault()
 window.addEventListener('blur',release)
 document.addEventListener('visibilitychange',release)
}
function repeat(id,dir,button){
 let timer
 function step(){
  const round=dir>0?Math.floor:Math.ceil
  state[id]=clamp(id,(round(state[id]/10)+dir)*10);draw()
 }
 hold(button,()=>{
  remember();step()
  const tick=()=>{if(button.blocked)return;step();if(!button.blocked)timer=setTimeout(tick,110)};if(!button.blocked)timer=setTimeout(tick,400)
 },()=>clearTimeout(timer))
 button.onclick=e=>{if(!button.blocked&&e.detail===0&&e.pointerType!=='touch'){remember();step()}}
}
for(const [id,[label]] of Object.entries(ranges)){
 const row=document.createElement('div')
 row.innerHTML='<span>'+label+(id==='light'?'':' %')+'</span>'+(id==='light'?'<button id="minus">±</button>':'<span></span>')+
 '<button id="'+id+'less" aria-label="'+label+'を下げる">‹</button><input inputmode="numeric" enterkeyhint="done" id="'+id+'" aria-label="'+label+'"><button id="'+id+'more" aria-label="'+label+'を上げる">›</button>'
 $('controls').append(row)
 repeat(id,-1,$(id+'less'));repeat(id,1,$(id+'more'))
 const field=$(id)
 field.onfocus=()=>{remember();field.select()}
 field.oninput=()=>{if(/^-?\d+$/.test(field.value)){state[id]=clamp(id,+field.value);draw()}}
 field.onblur=()=>{
  if(!/^-?\d+$/.test(field.value)&&stack.length)state[id]=stack.at(-1)[id]
  field.value=state[id];draw()
 }
 field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
}
$('minus').onclick=()=>{remember();state.light*=-1;draw()}
$('mode').onclick=()=>{remember();state.mode=state.mode===2?0:2;draw()}
$('turn').onclick=()=>{
 remember();state.turn=(state.turn+1)%4
 const {x,y}=state;state.x=-y;state.y=x;draw()
}
$('fit').onclick=()=>{
 remember();state.x=state.y=0
 state.zoom=Math.max(1,Math.floor(100*Math.min(image.width,image.height)/Math.max(image.width,image.height)));draw()
}

$('undo').onclick=()=>{if(stack.length){comparing=false;state=stack.pop();draw()}}
const method=$('compareMethod'),compare=$('compare')
try{method.value=localStorage.getItem('paper.compare')==='tap'?'tap':'hold'}catch{}
function describeComparison(){
 compare.setAttribute('aria-label',method.value==='tap'?'タップで元画像と比較':'押している間だけ元画像と比較')
}
describeComparison()
method.onchange=()=>{
 comparing=false;describeComparison();draw()
 try{localStorage.setItem('paper.compare',method.value)}catch{}
}
function switchPreview(){
 comparing=method.value==='tap'?!comparing:true
 draw()
}
function finishPreview(){
 if(method.value!=='tap'){comparing=false;draw()}
}
hold(compare,switchPreview,finishPreview)
compare.onkeydown=e=>{
 if(['Enter',' '].includes(e.key)){e.preventDefault();if(!e.repeat)switchPreview()}
}
compare.onkeyup=e=>{if(['Enter',' '].includes(e.key))finishPreview()}
compare.onblur=finishPreview
compare.onclick=e=>{if(e.detail===0&&!e.pointerType){comparing=!comparing;draw()}}

// 2本の指の中点にある画素を固定して倍率を変える
const fingers=new Map()
let base
function gesture(){
 const [a,b=a]=fingers.values(),r=canvas.getBoundingClientRect()
 return {x:((a.x+b.x)/2-r.left)*240/r.width-120,y:((a.y+b.y)/2-r.top)*240/r.height-120,
 distance:Math.hypot(a.x-b.x,a.y-b.y)||1,before:{...state}}
}
canvas.onpointerdown=e=>{
 if(fingers.size>=2)return
 if(!fingers.size)remember()
 canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e);base=gesture()
}
canvas.onpointermove=e=>{
 if(!fingers.has(e.pointerId))return
 fingers.set(e.pointerId,e)
 const g=gesture(),s=base.before
 state.zoom=clamp('zoom',s.zoom*g.distance/base.distance)
 for(const axis of ['x','y'])state[axis]=g[axis]+(s[axis]-base[axis])*state.zoom/s.zoom
 draw()
}
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
 fingers.delete(e.pointerId);if(fingers.size)base=gesture()
}
