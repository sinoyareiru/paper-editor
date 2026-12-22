// LZO1X のリテラルと M3 参照のみ使用。各ブロックは独立。
function compress(a){
 const z=[],seen=new Map()
 let start=0
 function extension(n){
   while(n>255){z.push(0);n-=255}
   z.push(n)
 }
 function literal(end){
   const n=end-start
   if(!n)return
   if(!start&&n<=238)z.push(n+17)
   else if(n<=3)z[z.length-2]|=n
   else if(n<=18)z.push(n-3)
   else {z.push(0);extension(n-18)}
   z.push(...a.slice(start,end))
 }
 for(let i=0;i+4<a.length;){
   const key=a.slice(i,i+5).join(',')
   const hits=seen.get(key)||[]
   let best=4,d
   if(i>=4)for(let j=hits.length-1;j>=0;j--){
     let k=5
     while(i+k<a.length&&a[i+k]===a[hits[j]+k])k++
     if(k>best){best=k;d=i-hits[j]-1;if(i+k===a.length)break}
   }
   hits.push(i);seen.set(key,hits)
   if(d===undefined){i++;continue}
   literal(i)
   if(best>33){z.push(32);extension(best-33)}
   else z.push(30+best)
   z.push((d&63)*4,d>>6)
   // 参照で飛ばした位置も、次の一致候補に登録する。
   for(let pos=i+1;pos<i+best;pos++){
     const sub=a.slice(pos,pos+5).join(",")
     const pool=seen.get(sub)||[]
     pool.push(pos);seen.set(sub,pool)
   }
   i+=best;start=i
 }
 literal(a.length)
 return z.concat(17,0,0)
}
// 実機の各行は右端から2画素ずつ。
function pack(pixels){
 if(pixels.length!==57600)throw Error('サイズ不一致')
 const raw=[]
 for(let y=0;y<240;y++)for(let x=239;x>0;x-=2){
   const i=240*y+x
   raw.push(pixels[i]*16+pixels[i-1])
 }
 return raw
}
function commands(raw){
 const list=[]
 for(let r=0;r<4;r++)for(let j=0;j<4;j++){
   const a=7200*r+2000*j
   const b=compress(raw.slice(a,Math.min(a+2000,7200*(r+1))))
   for(let i=0;i<b.length;i+=250){
     const p=b.slice(i,i+250)
     list.push([240,211,r,+(i+250>=b.length),p.length+2,j,i/250,...p])
   }
 }
 list.push([240,212,133,0,0])
 return list.map(a=>a.map(n=>n.toString(16).padStart(2,'0')).join(':')).join(',').toUpperCase()
}
