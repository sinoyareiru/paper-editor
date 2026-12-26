// 表示用の近似色。添字が送信コード。
const palette=[[24,26,37],[247,246,239],[249,210,37],[207,49,38],null,[38,89,178],[49,149,77]]
const pattern=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
function reduce(image,saturation,brightness,contrast,dither,mono){
 const p=image.data,codes=[]
 for(let i=0;i<57600;i++){
   const j=i*4,gray=.299*p[j]+.587*p[j+1]+.114*p[j+2]
   const offset=(pattern[(i%4)+4*((i/240|0)%4)]-7.5)*dither*.1
   for(let c=0;c<3;c++){
     const v=gray+(p[j+c]-gray)*saturation/100
     p[j+c]=(v-128)*contrast/100+128+brightness+offset
   }
   let best=Infinity,id=0
   for(const k of (mono?[0,1]:[0,1,2,3,5,6])){
     const [r,g,b]=palette[k]
     const score=(r-p[j])**2+1.25*(g-p[j+1])**2+(b-p[j+2])**2
     if(score<best){best=score;id=k}
   }
   codes.push(id)
   p.set(palette[id],j)
 }
 return codes
}

// 比較室のC。65で元の拡散係数0.92、100で1.00。
// 色候補は誤差を加える前の画素で決める。低彩度は白黒に限定。
function reduceC(frame, state){
 const p=frame.data, codes=new Uint8Array(57600)
 const err=new Float64Array(57600*3)
 const strength=state.dots<=65 ? .92*(state.dots/65) : .92+.08*(state.dots-65)/35
 const gain=state.contrast/100, saturation=state.sat/100
 const gray=[0,1], blue=[0,1,5], cyan=[0,1,5,6], warm=[0,1,3,2], green=[0,1,6,2]
 const adjusted=(c,l)=>Math.max(0,Math.min(255,(l+saturation*(c-l)-128)*gain+128+state.light))
 for(let i=0;i<57600;i++){
  const q=i*4,j=i*3,x=i%240
  const l=p[q]*.299+p[q+1]*.587+p[q+2]*.114
  const r=adjusted(p[q],l),g=adjusted(p[q+1],l),b=adjusted(p[q+2],l)
  const high=Math.max(r,g,b),d=high-Math.min(r,g,b)
  const options=d<34?gray:high===b?(g-r<d*.65?blue:cyan):high===r?warm:green
  const R=r+err[j],G=g+err[j+1],B=b+err[j+2]
  let best=Infinity,k=0
  for(const c of options){
   const col=palette[c]
   const score=(R-col[0])**2+(G-col[1])**2+(B-col[2])**2
   if(score<best){best=score;k=c}
  }
  codes[i]=k
  for(let m=0;m<3;m++){
   const delta=(m===0?R:m===1?G:B)-palette[k][m]
   const e=Math.min(145,Math.max(-145,delta))*strength/16
   const t=j+m
   if(x<239)err[t+3]+=7*e
   if(i<57360){
    if(x)err[t+717]+=3*e
    err[t+720]+=5*e
    if(x<239)err[t+723]+=e
   }
   p[q+m]=palette[k][m]
  }
 }
 return codes
}
