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
function syncControls(){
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
}

// 描画とパラメータ欄の更新を分離。旧履歴では従来の縮小処理を維持。
function draw(){
 if(!image)return
 syncControls()
 const mono=state.mode===2
 const useC=state.engine==='C' && !mono
 ctx.fillStyle='white';ctx.fillRect(0,0,240,240)
 ctx.save();ctx.translate(120+state.x,120+state.y);ctx.rotate(state.turn*Math.PI/2)
 ctx.imageSmoothingEnabled=state.smooth
 if(useC){
  ctx.imageSmoothingQuality='high'
  const ratio=(240/Math.min(image.width,image.height))*(state.zoom/100)
  const w=image.width*ratio,h=image.height*ratio
  ctx.drawImage(image,-w/2,-h/2,w,h)
 }else{
  const k=2.4*state.zoom/Math.min(image.width,image.height)
  ctx.scale(k,k);ctx.drawImage(image,-image.width/2,-image.height/2)
 }
 ctx.restore()
 const frame=ctx.getImageData(0,0,240,240)
 codes=useC
  ? reduceC(frame,state)
  : reduce(frame,mono?0:state.sat,state.light,state.contrast,state.dots,mono)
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
// 1回押すと次の10刻みへ進む。長押し全体を1操作として記録。
function repeat(id, direction, button) {
  const round = direction > 0 ? Math.floor : Math.ceil
  let timer

  function step() {
    const next = (round(state[id] / 10) + direction) * 10
    state[id] = clamp(id, next)
    draw()
  }

  function tick() {
    if (button.blocked) return
    step()
    if (!button.blocked) timer = setTimeout(tick, 110)
  }

  hold(button, () => {
    remember()
    step()
    if (!button.blocked) timer = setTimeout(tick, 400)
  }, () => clearTimeout(timer))

  // キーボードや読み上げ機能からのクリックにも対応。
  button.onclick = event => {
    if (button.blocked || event.detail !== 0 || event.pointerType === 'touch') return
    remember()
    step()
  }
}

function bindNumberField(id) {
  const field = $(id)
  let original, changed
  const valid = () => /^-?\d+$/.test(field.value)

  field.onfocus = () => {
    original = state[id]
    changed = false
    field.select()
  }
  field.oninput = () => {
    if (!valid()) return
    const next = clamp(id, Number(field.value))
    if (next === state[id]) return
    if (!changed) remember()
    changed = true
    state[id] = next
    draw()
  }
  field.onblur = () => {
    if (!valid() && changed) state[id] = original
    field.value = state[id]
    draw()
  }
  field.onkeydown = event => {
    if (event.key === 'Enter') field.blur()
  }
}

function addControl(id, label) {
  const row = document.createElement('div')
  const sign = id === 'light'
    ? '<button id="minus" aria-label="明度の符号を反転">±</button>'
    : '<span></span>'
  row.innerHTML = `
    <span>${label}</span>${sign}
    <button id="${id}less" aria-label="${label}を下げる">‹</button>
    <input id="${id}" inputmode="numeric" enterkeyhint="done" aria-label="${label}">
    <button id="${id}more" aria-label="${label}を上げる">›</button>`
  $('controls').append(row)
  repeat(id, -1, $(id+'less'))
  repeat(id, 1, $(id+'more'))
  bindNumberField(id)
}
for (const [id, [label]] of Object.entries(ranges)) addControl(id, label)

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

// 画像上のタップでは何もしない。位置・倍率が変わった時だけ履歴を1件作る。
const fingers = new Map()
let base, gestureChanged

function gesture() {
  const [first, second = first] = fingers.values()
  const rect = canvas.getBoundingClientRect()
  return {
    x: ((first.x + second.x) / 2 - rect.left) * 240 / rect.width - 120,
    y: ((first.y + second.y) / 2 - rect.top) * 240 / rect.height - 120,
    distance: Math.hypot(first.x - second.x, first.y - second.y) || 1
  }
}

function resetGestureBase() {
  base = { ...gesture(), before: { ...state } }
}

canvas.onpointerdown = event => {
  if (fingers.size >= 2) return
  if (!fingers.size) gestureChanged = false
  canvas.setPointerCapture(event.pointerId)
  fingers.set(event.pointerId, event)
  resetGestureBase()
}

canvas.onpointermove = event => {
  if (!fingers.has(event.pointerId)) return
  fingers.set(event.pointerId, event)
  const current = gesture()
  const start = base.before
  const zoom = clamp('zoom', start.zoom * current.distance / base.distance)
  // 指の中点にある画素を固定したまま拡大・縮小する。
  const scale = zoom / start.zoom
  const x = current.x + (start.x - base.x) * scale
  const y = current.y + (start.y - base.y) * scale
  if (zoom === state.zoom && x === state.x && y === state.y) return
  if (!gestureChanged) remember()
  gestureChanged = true
  Object.assign(state, { zoom, x, y })
  draw()
}

function endGesture(event) {
  if (fingers.delete(event.pointerId) && fingers.size) resetGestureBase()
}
canvas.onpointerup = endGesture
canvas.onpointercancel = endGesture
canvas.onlostpointercapture = endGesture
