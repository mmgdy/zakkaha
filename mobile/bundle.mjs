import {build} from 'esbuild'
import {mkdirSync,copyFileSync,writeFileSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
mkdirSync('mobile/android/src/main/res/drawable',{recursive:true})
copyFileSync('public/icons/zakkaha-512.png','mobile/android/src/main/res/drawable/zakkaha.png')
const result=await build({
  entryPoints:['mobile/alerts.js'],outfile:'app.js',bundle:true,write:false,
  minify:true,target:['chrome91','safari16'],define:{'process.env.NEXT_PUBLIC_SITE_URL':JSON.stringify('https://zakkaha.baytzaki.com'),'process.env.NODE_ENV':'"production"'},
  loader:{'.js':'jsx','.woff2':'dataurl','.woff':'dataurl','.svg':'dataurl'},
  plugins:[{name:'local-artwork',setup(build){
    build.onResolve({filter:/^\/twilight\.svg$/},()=>({path:resolve('public/twilight.svg')}))
  }}]
})
for(const dir of ['mobile/android/src/main/assets','mobile/ios/App/Resources']){
  mkdirSync(dir,{recursive:true})
  copyFileSync('public/icons/zakkaha-192.png',dir+'/zakkaha.png')
  if(dir.includes('/android/'))for(const voice of ['masri','fahad','abdullah','noura'])
    copyFileSync('public/mentor-voices/'+voice+'.mp3',dir+'/'+voice+'.mp3')
  copyFileSync('mobile/index.html',dir+'/index.html')
  for(const file of result.outputFiles)writeFileSync(dir+'/'+file.path.split(/[\\/]/).pop(),file.contents)
  const script=readFileSync(dir+'/app.js','utf8')
  if(script.includes('process.env.'))throw Error('Unresolved build variable')
  if(!script.includes('day-heading'))throw Error('Missing Zakkaha home screen')
}
