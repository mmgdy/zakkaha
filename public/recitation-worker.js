// Use a dedicated worker so recognition never blocks the reader.
import {env,pipeline} from './recitation-runtime/transformers.min.js'
env.allowLocalModels=false
env.useBrowserCache=typeof caches!=='undefined'
env.backends.onnx.wasm.numThreads=1
env.backends.onnx.wasm.wasmPaths=new URL('./recitation-runtime/',self.location.href).href
let transcribe
self.onmessage=async ({data})=>{
  try{
    if(data==='prepare'){
      const files=new Map()
      transcribe=await pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',{
        revision:'ff4177021cc41f7db950912b73ea4fdf7d01d8e7',device:'wasm',dtype:'q8',
        progress_callback:p=>{
          if(p.status!=='progress'||p.total<=500000)return
          files.set(p.file,p.loaded)
          const loaded=[...files.values()].reduce((a,b)=>a+b,0)
          self.postMessage({mb:Math.floor(loaded/1048576),total:42})
        }
      })
      self.postMessage({ready:true})
    }else{
      const result=await transcribe(data,{language:'arabic',task:'transcribe',max_new_tokens:96})
      self.postMessage({text:result.text.trim()})
    }
  }catch{self.postMessage({failed:true})}
}
