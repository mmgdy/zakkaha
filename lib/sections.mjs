import {SITE_ORIGIN} from './siteInfo.mjs'
export const sections={
  home:{path:'/',ar:'الرئيسية',en:'Home',description:'القرآن والأذكار والصلاة والتأمل اليومي. Quran, adhkar, prayer and daily reflection.',index:true},
  quran:{path:'/quran',ar:'القرآن الكريم',en:'Quran',description:'قراءة القرآن والاستماع والتفسير وتتبع الختمة. Quran reading, recitation, tafsir and Khatma tracking.',index:true},
  adhkar:{path:'/adhkar',ar:'الأذكار',en:'Adhkar',description:'أذكار الصباح والمساء وأذكار اليوم. Morning, evening and daily remembrances.',index:true},
  challenges:{path:'/challenges',ar:'التحديات',en:'Challenges',description:'تحديات يومية لبناء العادات. Daily challenges for building habits.',index:true},
  hadith:{path:'/hadith',ar:'حديث اليوم',en:'Hadith of the Day',description:'حديث من صحيح البخاري مع شرح وتطبيق وسؤال يومي. Explore a daily hadith with a reflection, quiz and searchable archive.',index:true},
  zakat:{path:'/zakat',ar:'حاسبة الزكاة',en:'Zakat calculator',description:'حساب تقديري للزكاة والنصاب. Zakat estimate for cash, gold, silver and trade goods.',index:true},
  videos:{path:'/learn',ar:'تفقّه',en:'Learn',description:'فيديوهات ومصادر تعليمية من الدرر السنية. Learning resources from Dorar.',index:true},
  mentor:{path:'/companion',ar:'رفيقي',en:'Companion',description:'AI companion for daily reflection. مساعد ذكي للتأمل اليومي.',index:false},
  journal:{path:'/journal',ar:'يومياتي',en:'Journal',description:'Personal reflections. تأملات شخصية.',index:false},
  profile:{path:'/profile',ar:'الملف الشخصي',en:'Profile',description:'Local profile and preferences. الملف الشخصي والإعدادات.',index:false},
}
export function sectionForPath(path){
  return Object.keys(sections).find(key=>sections[key].path===path.replace(/\/$/,'') || (key==='home'&&path==='/'))||'home'
}
export const pageMetadata=({title,description,path,index=true})=>({
  title,description,alternates:{canonical:SITE_ORIGIN+path},
  robots:{index,follow:true},
  openGraph:{type:'website',siteName:'Zakkaha — زكّاها',title,description,url:SITE_ORIGIN+path,locale:'ar_EG',alternateLocale:['en_US'],images:[{url:'/icons/zakkaha-512.png',width:512,height:512,alt:'Zakkaha — زكّاها'}]},
  twitter:{card:'summary',title,description,images:['/icons/zakkaha-512.png']}
})
