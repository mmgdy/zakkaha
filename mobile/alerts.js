import {names,methods,dayTimes,plan} from './plan.mjs'
const el=id=>document.getElementById(id)
const ios=!!window.webkit?.messageHandlers?.zk
const send=(type,extra={})=>{
  const data={type,...extra}
  if(ios) window.webkit.messageHandlers.zk.postMessage(data)
  else window.Zakkaha.send(JSON.stringify(data))
}
const cfg={method:'Egyptian',voice:1,minutes:10,spoken:true,flags:{},...JSON.parse(localStorage.getItem('cfg')||'{}')}
const say=text=>el('state').textContent=text
window.nativeStatus=say
el('note').textContent=ios?'صوت الأذان قصير. افتح التطبيق لتجديد أقرب ٦٠ تنبيهًا. تأكد من السماح بالصوت وإشعارات شاشة القفل.':'اسمح بالإشعارات والمنبّهات الدقيقة وارفع صوت المنبّه. أعد فتح التطبيق لتجديد الجدول خلال سنة.'
for(const [id,label] of Object.entries(methods))el('method').add(new Option(label,id))
for(const n of [5,10,15,20,30])el('minutes').add(new Option(n,n))
function draw(){
  const data=cfg.coords?dayTimes(cfg,new Date()):null
  el('place').textContent=data?'القبلة '+Math.round(data.bearing)+'° من الشمال':''
  el('rows').replaceChildren()
  for(const [id,label] of Object.entries(names)){
    const row=el('rows').insertRow()
    row.insertCell().textContent=label
    row.insertCell().textContent=data && Number.isFinite(+data.times[id])?data.times[id].toLocaleTimeString('ar-EG',{hour:'numeric',minute:'2-digit'}):'—'
    for(const suffix of ['before','adhan']){
      const key=id+'-'+suffix
      const box=document.createElement('input')
      box.type='checkbox';box.checked=!!cfg.flags[key]
      box.setAttribute('aria-label',label+(suffix==='before'?' قبل الصلاة':' الأذان'))
      box.onchange=()=>{cfg.flags[key]=box.checked}
      row.insertCell().append(box)
    }
  }
}
for(const id of ['method','minutes','voice','spoken','salawat']){
  const input=el(id),prop=input.type==='checkbox'?'checked':'value'
  input[prop]=cfg[id]??false
  input.onchange=()=>{cfg[id]=typeof cfg[id]==='number'?Number(input[prop]):input[prop];draw()}
}
let dirty=false
function changed(){dirty=true;say('اضغط حفظ لتطبيق التغييرات')}
document.addEventListener('change',changed)
window.nativeLocation=(lat,lon)=>{cfg.coords=[lat,lon].map(n=>Number(n.toFixed(3)));draw();changed()}
el('locate').onclick=()=>{say('جارٍ تحديد الموقع…');send('location')}
el('site').onclick=()=>send('site')
el('test').onclick=()=>send('test',{voice:cfg.voice})
function save(){
  if(!cfg.coords && Object.values(cfg.flags).some(Boolean))return say('حدّد موقعك أولًا')
  const events=plan(cfg,Date.now(),ios?60:4100)
  localStorage.setItem('cfg',JSON.stringify(cfg))
  dirty=false
  say('جارٍ ضبط التنبيهات…')
  send('schedule',{events})
}
el('save').onclick=save
draw()
window.refreshPlan=()=>{draw();if(!dirty && localStorage.getItem('cfg'))save()}
window.refreshPlan()
