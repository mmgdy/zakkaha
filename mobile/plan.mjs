import {Coordinates,PrayerTimes,CalculationMethod,Qibla} from 'adhan'
export const names={fajr:'الفجر',dhuhr:'الظهر',asr:'العصر',maghrib:'المغرب',isha:'العشاء'}
export const methods={Egyptian:'الهيئة المصرية للمساحة',MuslimWorldLeague:'رابطة العالم الإسلامي',UmmAlQura:'أم القرى',Karachi:'كراتشي',NorthAmerica:'أمريكا الشمالية'}
export function dayTimes(cfg,day) {
  const location=new Coordinates(...cfg.coords)
  return {times:new PrayerTimes(location,day,CalculationMethod[cfg.method]()),bearing:Qibla(location)}
}
export function salawatTimes(date,interval){
  const at=minute=>+new Date(date.getFullYear(),date.getMonth(),date.getDate(),0,minute)
  if(![15,30,60].includes(interval))return [at(12*60)]
  const times=[]
  for(let minute=9*60;minute<21*60;minute+=interval)times.push(at(minute))
  return times
}
export function plan(cfg,now,limit){
  const out=[]
  const add=(at,title,sound)=>{
    if(Number.isFinite(at)&&at>now)out.push({at,title,sound})
  }
  const start=new Date(now)
  for(let d=0;d<366 && out.length<limit;d++){
    const day=new Date(start.getFullYear(),start.getMonth(),start.getDate()+d,12)
    const first=out.length
    if(cfg.coords){
      const {times}=dayTimes(cfg,day)
      for(const [id,label] of Object.entries(names)){
        const at=+times[id]
        if(cfg.flags[id+'-before'])add(at-cfg.minutes*60000,'باقي '+cfg.minutes+' دقيقة على '+label,cfg.spoken?4:0)
        if(cfg.flags[id+'-adhan'])add(at,'حان وقت صلاة '+label,cfg.voice)
      }
    }
    if(cfg.salawat){
      const prayers=out.slice(first)
      for(let at of salawatTimes(day,cfg.salawatInterval)){
        // Don't interrupt an adhan or play a second reminder at the same time.
        const conflict=prayers.find(p=>at>=p.at-15000&&at<p.at+(p.sound>=1&&p.sound<=3?420000:15000))
        if(conflict){
          if(cfg.salawatInterval)continue
          at=conflict.at+420000
        }
        add(at,'صلِّ على محمد ﷺ',4)
      }
    }
  }
  return out.sort((a,b)=>a.at-b.at).slice(0,limit)
}
