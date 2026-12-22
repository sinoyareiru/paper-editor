const $=id=>document.getElementById(id)
const canvas=$('screen'),ctx=canvas.getContext('2d',{willReadFrequently:true})
let source,angle=0,x=0,y=0,drag,original=false,codes
const defaults={zoom:100,sat:110,light:0,contrast:105,dots:65}
for(const [id,name,min,max] of [['zoom','拡大',10,500],['sat','彩度',0,220],['light','明度',-120,120],['contrast','対比',0,200],['dots','網点',0,100]]){
 $('controls').insertAdjacentHTML('beforeend','<label>'+name+'<input id="'+id+'" type="range" min="'+min+'" max="'+max+'"><output id="'+id+'Out"></output></label>')
 $(id).oninput=draw
}
const value=id=>Number($(id).value)
const mode=()=>$('mode').selectedIndex
function draw(){
 if(!source)return
 for(const id in defaults)$(id+'Out').value=value(id)+(id==='light'?'':'%')
 const scale=2.4*value('zoom')/Math.min(source.width,source.height)
 const w=source.width*scale,h=source.height*scale
 ctx.fillStyle='white';ctx.fillRect(0,0,240,240)
 ctx.save();ctx.translate(120+x,120+y);ctx.rotate(angle*Math.PI/2)
 ctx.imageSmoothingEnabled=mode()!==2&&mode()!==4
 ctx.drawImage(source,-w/2,-h/2,w,h);ctx.restore()
 const image=ctx.getImageData(0,0,240,240)
 codes=reduce(image,value('sat'),value('light'),value('contrast'),mode()===4?0:value('dots'),mode()===4)
 if(!original)ctx.putImageData(image,0,0)
 $('compare').textContent=original?'変換後を見る':'元画像と比較'
 $('caption').textContent=(original?'元画像':mode()===4?'白黒':'6色')+'　·　ドラッグで位置調整'
}
function fit(){
 x=y=0
 const fitZoom=Math.max(1,Math.floor(100*Math.min(source.width,source.height)/Math.max(source.width,source.height)))
 $('zoom').value=fitZoom;draw()
}
function preset(){
 original=false
 for(const id in defaults)if(id!=='zoom')$(id).value=defaults[id]
 $('dots').value=[65,20,0,0,0][mode()]
 $('dots').disabled=$('sat').disabled=mode()===4
 if(mode()>=2)$('sat').value=100
 if(mode()===4)fit()
 else draw()
}
function reset(){
 x=y=angle=0;$('zoom').min=1;$('zoom').value=100;preset()
}
$('file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 const url=URL.createObjectURL(file),img=new Image()
 try{
   img.src=url;await img.decode();source=img
   $('pick').hidden=true;$('edit').hidden=canvas.hidden=false;$('intro').open=false
   $('error').textContent='';reset()
 }catch{$('error').textContent='読み込めません。JPEGかPNGをお試しください。'}
 finally{URL.revokeObjectURL(url);e.target.value=''}
}
$('pick').onclick=$('load').onclick=()=>$('file').click()
$('compare').onclick=()=>{original=!original;draw()}
$('turn').onclick=()=>{angle=(angle+1)%4;[x,y]=[-y,x];draw()}
$('mode').onchange=preset;$('reset').onclick=reset;$('fit').onclick=fit
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId)
 drag=[e.clientX,e.clientY,x,y]
}
canvas.onpointermove=e=>{
 if(!drag)return
 const unit=240/canvas.clientWidth
 x=drag[2]+(e.clientX-drag[0])*unit
 y=drag[3]+(e.clientY-drag[1])*unit
 draw()
}
canvas.onlostpointercapture=canvas.onpointercancel=()=>drag=null
