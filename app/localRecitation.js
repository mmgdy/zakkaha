// Capture a short mono sample into memory. Never send it to a server.
export function captureClip(onReady,onFailure){
  let stopped=false,stream,node,source,timer,context
  const chunks=[]
  function cleanup(){
    stopped=true
    clearTimeout(timer)
    stream?.getTracks().forEach(t=>t.stop())
    if(node){node.onaudioprocess=null;node.disconnect()}
    source?.disconnect()
    context?.close().catch(()=>{})
  }
  function finish(){
    if(stopped)return
    const rate=context.sampleRate
    cleanup()
    const samples=new Float32Array(chunks.reduce((n,c)=>n+c.length,0))
    let i=0
    for(const c of chunks){samples.set(c,i);i+=c.length}
    chunks.length=0
    if(samples.length<rate){onFailure('short');return}
    const output=new Float32Array(Math.floor(samples.length*16000/rate))
    let power=0
    for(let j=0;j<output.length;j++){
      const from=Math.floor(j*rate/16000),to=Math.max(from+1,Math.floor((j+1)*rate/16000))
      let value=0
      for(let k=from;k<to;k++)value+=samples[k]
      output[j]=value/(to-from)
      power+=output[j]**2
    }
    if(power/output.length<1e-7)return onFailure('silent')
    const gain=Math.min(12,0.09/Math.sqrt(power/output.length))
    if(gain>1)for(let j=0;j<output.length;j++)output[j]=Math.max(-1,Math.min(1,output[j]*gain))
    onReady(output)
  }
  async function begin(){
    try{
      context=new (window.AudioContext||window.webkitAudioContext)()
      const resumed=context.resume().catch(()=>{})
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false})
      if(stopped)return cleanup()
      await resumed
      if(stopped)return cleanup()
      source=context.createMediaStreamSource(stream)
      node=context.createScriptProcessor(4096,1,1)
      node.onaudioprocess=e=>{if(!stopped)chunks.push(e.inputBuffer.getChannelData(0).slice())}
      source.connect(node)
      node.connect(context.destination)
      timer=setTimeout(finish,15000)
    }catch(e){
      if(stopped)return
      cleanup()
      onFailure(e.name==='NotAllowedError'?'denied':'mic')
    }
  }
  begin()
  return {cancel:cleanup,finish}
}
