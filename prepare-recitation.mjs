// Extract only the pinned browser files. The native ML runtime isn't needed.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,mkdtempSync,rmSync,copyFileSync} from 'node:fs'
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
