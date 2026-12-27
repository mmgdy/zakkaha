import {Coordinates,PrayerTimes,CalculationMethod,Qibla} from 'adhan'
export const names={fajr:'الفجر',dhuhr:'الظهر',asr:'العصر',maghrib:'المغرب',isha:'العشاء'}
export const methods={Egyptian:'الهيئة المصرية للمساحة',MuslimWorldLeague:'رابطة العالم الإسلامي',UmmAlQura:'أم القرى',Karachi:'كراتشي',NorthAmerica:'أمريكا الشمالية'}
export function dayTimes(cfg,day) {
  const location=new Coordinates(...cfg.coords)
  return {times:new PrayerTimes(location,day,CalculationMethod[cfg.method]()),bearing:Qibla(location)}
}
export function plan(cfg,now,limit){
  const out=[]
  const add=(at,title,sound)=>{
    if(Number.isFinite(at)&&at>now)out.push({at,title,sound})
  }
  const start=new Date(now)
  for(let d=0;d<366 && out.length<limit;d++){
    const day=new Date(start.getFullYear(),start.getMonth(),start.getDate()+d,12)
    if(cfg.salawat) add(day.getTime(),'صلِّ على محمد ﷺ',4)
    if(!cfg.coords)continue
    const {times}=dayTimes(cfg,day)
    for(const [id,label] of Object.entries(names)){
      const at=+times[id]
      if(cfg.flags[id+'-before'])add(at-cfg.minutes*60000,'باقي '+cfg.minutes+' دقيقة على '+label,cfg.spoken?4:0)
      if(cfg.flags[id+'-adhan'])add(at,'حان وقت صلاة '+label,cfg.voice)
    }
  }
  return out.sort((a,b)=>a.at-b.at).slice(0,limit)
}
