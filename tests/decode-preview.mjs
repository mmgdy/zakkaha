import {readFile,writeFile,mkdir,mkdtemp} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
if(process.env.GITHUB_ACTIONS!=='true'&&process.env.VERCEL_ENV!=='preview'||process.env.GITHUB_ACTIONS!=='true'&&process.env.VERCEL_GIT_COMMIT_REF!=='preview/reciter-health-1223')process.exit(0)
const dir=await mkdtemp(tmpdir()+'/decode-')
execFileSync('npm',['install','--prefix',dir,'--ignore-scripts','--no-audit','--no-fund','mpg123-decoder@1.0.2'],{stdio:'inherit'})
const {MPEGDecoder}=await import(dir+'/node_modules/mpg123-decoder/index.js')
const source=await readFile('app/api/audio/[surah]/route.js','utf8')
await writeFile(dir+'/route.mjs',source+'\nexport {names,catalog,sources}')
const {names,catalog,sources}=await import(dir+'/route.mjs')
const list=await catalog()
async function probe(url){
  const decoder=new MPEGDecoder()
  await decoder.ready
  try{
    const res=await fetch(url,{headers:{Range:'bytes=0-524287'},signal:AbortSignal.timeout(15000)})
    if(!res.ok){await res.body?.cancel();return {url,status:res.status,pass:false}}
    const chunks=[]
    let size=0
    for await(const chunk of res.body){chunks.push(chunk);size+=chunk.length;if(size>=524288)break}
    const {channelData,sampleRate,samplesDecoded}=decoder.decode(Buffer.concat(chunks))
    const seconds=samplesDecoded/sampleRate
    const rms=Math.sqrt(channelData[0].reduce((a,x)=>a+x*x,0)/samplesDecoded)
    return {url,status:res.status,seconds,rms,pass:seconds>=2&&rms>0.0001}
  }catch(e){return {url,pass:false,error:e.name}}
  finally{decoder.free()}
}
for(const r of list)if(/حاتم|لاهوني|صالح|رمضان|سباع|عطي|بربر|عامر|سيوف|عمران|الدوسري|العفاسي|المنشاوي|البنا|خليف/.test(r.name)) console.log('CAT',r.name,r.moshaf.map(m=>m.server+' '+m.name+' '+m.surah_total).join(','))
const rows=[]
const tasks=Object.keys(names).map(key=>[key,1]).concat([['hatem',114],['mishary',2],['minshawi',36]])
async function worker(){
  while(tasks.length){
    const [key,n]=tasks.shift()
    const attempts=[]
    for(const url of sources(key,n,list))attempts.push(await probe(url))
    rows.push({key,n,attempts,pass:attempts.some(a=>a.pass)})
  }
}
await Promise.all(Array.from({length:4},worker))
const report={commit:process.env.VERCEL_GIT_COMMIT_SHA,catalogSize:list.length,rows}
console.log('catalog size',list.length);for(const row of rows)console.log('DECODE',JSON.stringify(row))
await mkdir('public',{recursive:true})
await writeFile('public/audio-results.json',JSON.stringify(report,null,2))

if(process.env.GITHUB_ACTIONS==='true'){
 for(const slug of ['','muhammad-fawzi-al-barbari/','abdul-khaliq-attia/','muhammad-ahmed-imran/']){
  try{
   const url='https://etilawa.com/reciters/'+slug
   const r=await fetch(url,{signal:AbortSignal.timeout(9000)})
   const html=await r.text()
   const links=[...html.matchAll(/href="([^"]+)"[^>]*>([^<]+)/g)]
   console.log('SOURCE',slug,r.status,html.length,JSON.stringify(links.filter(m=>slug?/الفاتحة|البقرة|حفص|يوسف|آل عمران/.test(m[2]):/خليف|سباعي|سيوفي|سالم عامر|رمضان/.test(m[2])).slice(0,8).map(m=>m.slice(1))))
   console.log('MP3',slug,html.match(/https:[^"'< ]+\.mp3/g)?.slice(0,2))
  }catch(e){console.log(e.message)}
 }
}
