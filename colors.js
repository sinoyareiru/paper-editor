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
