// Run the complete recognition pipeline in this worker, using only site assets.
const root=new URL('./recitation-runtime/',self.location.href).href
const sizes={
  'transformers.min.js':888173,'ort-wasm-simd-threaded.jsep.mjs':44484,
  'ort-wasm-simd-threaded.jsep.wasm':21596019,
  'quran-base/onnx/encoder_model_quantized.onnx':23297122,
  'quran-base/onnx/decoder_model_merged_quantized.onnx':52852969,
  'quran-base/tokenizer.json':3653235,'quran-base/tokenizer_config.json':20524
}
const total=Object.values(sizes).reduce((sum,v)=>sum+v,0)
const loaded=new Map()
let previous=-1
function progress(name,bytes){
  loaded.set(name,bytes)
  const transferred=[...loaded.values()].reduce((sum,v)=>sum+v,0)
  const percent=Math.min(99,Math.floor(100*transferred/total))
  if(percent!==previous){
    previous=percent
    self.postMessage({percent})
  }
}
const request=self.fetch.bind(self)
self.fetch=async(input,options)=>{
  const url=new URL(input.url||input,self.location.href)
  if(!url.href.startsWith(root))return request(input,options)
  const name=url.href.slice(root.length)
  const response=await request(input,options)
  if(!sizes[name]||!response.ok||!response.body)return response
  let received=0
  const stream=response.body.pipeThrough(new TransformStream({
    transform(chunk,controller){
      received+=chunk.byteLength
      progress(name,received)
      controller.enqueue(chunk)
    }
  }))
  return new Response(stream,{headers:response.headers,status:response.status})
}
let transcribe
self.onmessage=async({data})=>{
  try{
    if(data==='prepare'){
      const {env,pipeline}=await import('./recitation-runtime/transformers.min.js')
      progress('transformers.min.js',sizes['transformers.min.js'])
      env.allowLocalModels=true
      env.allowRemoteModels=false
      env.localModelPath='/recitation-runtime/'
      env.useBrowserCache=typeof caches!=='undefined'
      env.backends.onnx.wasm.numThreads=1
      env.backends.onnx.wasm.wasmPaths=root
      transcribe=await pipeline('automatic-speech-recognition','quran-base',{
        device:'wasm',dtype:'q8',
        progress_callback:p=>{
          const name='quran-base/'+p.file
          if(p.status==='done'&&sizes[name])progress(name,sizes[name])
        }
      })
      self.postMessage({ready:true})
    }else{
      const result=await transcribe(data,{language:'arabic',task:'transcribe',max_new_tokens:96})
      self.postMessage({text:result.text.trim()})
    }
  }catch(err){
    if(data==='prepare')console.warn('Recognition setup failed:',err.message)
    self.postMessage({failed:true})
  }
}
