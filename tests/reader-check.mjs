import {execFileSync} from 'node:child_process'
const url='https://www.mp3quran.net/api/v3/reciters?language=ar'
const catalog=await fetch(url).then(r=>r.json())
for(const r of catalog.reciters) if(/حاتم|اللاهوني|صالح|رمضان|سباع|عطية|بربر|عامر|سيوف|عمران|الدوسري|العفاسي|المنشاوي|البنا/.test(r.name))console.log(r.id,r.name,r.moshaf.map(m=>[m.name,m.server,m.surah_total]))
