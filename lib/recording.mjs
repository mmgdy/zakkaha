// Compare changes in the spectrum of two recordings, not a speaker identity.
// 16 kHz mono. A matching excerpt must be aligned continuously for ~2 seconds.
const size=512,hop=256,bands=24,span=120
const windowFn=Float32Array.from({length:size},(_,i)=>0.5-0.5*Math.cos(2*Math.PI*i/size))
const cos=windowFn.map((_,i)=>Math.cos(2*Math.PI*i/size))
const sin=windowFn.map((_,i)=>-Math.sin(2*Math.PI*i/size))
const edges=Array.from({length:bands+1},(_,i)=>Math.round(4*(Math.pow(38,i/bands)))+i)
const reversed=windowFn.map((_,i)=>parseInt(i.toString(2).padStart(9,'0').split('').reverse().join(''),2))
export function signature(samples){
  const re=new Float32Array(size),im=new Float32Array(size)
  const count=Math.max(0,1+Math.floor((samples.length-size)/hop))
  const result=new Int8Array(count*bands)
  const history=Array.from({length:3},()=>new Float32Array(bands))
  for(let f=0;f<count;f++){
    im.fill(0)
    for(let i=0;i<size;i++)re[reversed[i]]=samples[f*hop+i]*windowFn[i]
    for(let width=2;width<=size;width*=2){
      for(let j=0;j<size;j+=width){
        for(let p=j,k=0;p<j+width/2;p++,k+=size/width){
          const q=p+width/2
          const r=cos[k]*re[q]-sin[k]*im[q],t=sin[k]*re[q]+cos[k]*im[q]
          re[q]=re[p]-r;im[q]=im[p]-t;re[p]+=r;im[p]+=t
        }
      }
    }
    const prev=history[f%3]
    for(let b=0;b<bands;b++){
      let energy=1e-7
      for(let k=edges[b];k<edges[b+1];k++)energy+=re[k]**2+im[k]**2
      const change=Math.log(energy/Math.max(prev[b],1e-7))
      prev[b]=energy
      if(f>=3&&Math.abs(change)>.45)result[f*bands+b]=Math.sign(change)
    }
  }
  return result
}
export function recordingScore(clip,reference){
  const a=clip.length/bands,b=reference.length/bands
  let best=0
  const ring=new Int16Array(span)
  for(let offset=span-b;offset<=a-span;offset++){
    const start=Math.max(0,offset),end=Math.min(a,b+offset)
    let sum=0
    for(let i=start;i<end;i++){
      let score=0
      for(let k=i*bands,j=(i-offset)*bands;k<(i+1)*bands;k++,j++)score+=clip[k]*reference[j]
      if(i-start>=span)sum-=ring[i%span]
      ring[i%span]=score
      sum+=score
      if(i-start>=span-1&&sum>best)best=sum
    }
  }
  return best/(span*bands)
}

