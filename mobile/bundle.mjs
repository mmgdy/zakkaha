import {build} from 'esbuild'
import {mkdirSync,copyFileSync} from 'node:fs'
for(const dir of ['mobile/android/src/main/assets','mobile/ios/App/Resources']){
  mkdirSync(dir,{recursive:true})
  copyFileSync('mobile/index.html',dir+'/index.html')
  await build({entryPoints:['mobile/alerts.js'],outfile:dir+'/alerts.js',bundle:true,minify:true,target:'es2020'})
}
