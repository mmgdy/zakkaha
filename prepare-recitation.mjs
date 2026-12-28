// Extract only the pinned browser files. The native ML runtime isn't needed.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync,readFileSync,mkdtempSync,rmSync,copyFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const target='public/recitation-runtime/'
const temp=mkdtempSync(join(tmpdir(),'zk-browser-'))
try{
  const archive=execFileSync(process.execPath,[process.env.npm_execpath,'pack','@huggingface/transformers@3.8.1','--silent','--ignore-scripts','--prefer-offline'],{cwd:temp,encoding:'utf8'}).trim()
  if(archive!=='huggingface-transformers-3.8.1.tgz')throw Error('Unexpected browser package')
  const hash=createHash('sha512').update(readFileSync(join(temp,archive))).digest('base64')
  if(hash!=='tsTk4zVjImqdqjS8/AOZg2yNLd1z9S5v+7oUPpXaasDRwEDhB+xnglK1k5cad26lL5/ZIaeREgWWy0bs9y9pPA==')throw Error('Browser package checksum mismatch')
  const names=['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm']
  execFileSync('tar',['-xzf',archive,'package/LICENSE',...names.map(n=>'package/dist/'+n)],{cwd:temp})
  mkdirSync(target,{recursive:true})
  for(const name of names)copyFileSync(join(temp,'package/dist',name),target+name)
  copyFileSync(join(temp,'package/LICENSE'),target+'LICENSE.txt')
}finally{rmSync(temp,{recursive:true,force:true})}
const revision='05cf8f9453239feecbe4fa1682a33a9626a06794'
const modelDir='public/recitation-runtime/quran-base/'
mkdirSync(modelDir+'onnx',{recursive:true})
const files={
 'config.json':1219,'generation_config.json':3807,'preprocessor_config.json':356,
 'tokenizer.json':3653235,'tokenizer_config.json':20524,
 'onnx/encoder_model_quantized.onnx':'7fd7e4bad28d216bebcb78cca9b39448a4bc5f43a614be09396c07429779dfa7',
 'onnx/decoder_model_merged_quantized.onnx':'0775e2f7d0c6d148a8b87b065a6ccfefc169f10ab1bf9148515309e652dd3368'
}
function valid(bytes,expected){
  if(typeof expected==='string')return createHash('sha256').update(bytes).digest('hex')===expected
  return bytes.length===expected && !!JSON.parse(bytes)
}
await Promise.all(Object.entries(files).map(async([file,expected])=>{
  const path=modelDir+file
  try{if(valid(readFileSync(path),expected))return}catch{}
  for(let attempt=0;attempt<3;attempt++){
    try{
      const response=await fetch('https://huggingface.co/yaltaieh/whisper-base-ar-quran-onnx/resolve/'+revision+'/'+file,{signal:AbortSignal.timeout(100000)})
      if(!response.ok)throw Error('HTTP '+response.status)
      const bytes=Buffer.from(await response.arrayBuffer())
      if(!valid(bytes,expected))throw Error('Unexpected model contents')
      writeFileSync(path,bytes)
      console.log('Prepared',file)
      return
    }catch(err){
      if(attempt===2)throw Error('Could not prepare '+file+': '+err.message)
    }
  }
}))

copyFileSync('lib/recording.mjs',target+'recording.mjs')
