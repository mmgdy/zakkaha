// MP3Quran v3 ayat_timing/reads IDs are specific to each recording.
function reader(label,labelEn,path,id,folder,group='hafs'){
  return {label,labelEn,path,id,folder,group}
}
export const RECITERS={
  dosari:reader('ياسر الدوسري','Yasser Al-Dosari','yasser-dosari/r1',92,'Yasser_Ad-Dussary_128kbps'),
  mishary:reader('مشاري العفاسي','Mishary Alafasy','mishary-alafasy/r1',123,'Alafasy_128kbps'),
  sudais:reader('عبد الرحمن السديس','Al-Sudais','abdulrahman-sudais/r1',54,'Abdurrahmaan_As-Sudais_192kbps'),
  shuraim:reader('سعود الشريم','Al-Shuraim','saud-shuraim/r1',31,'Saood_ash-Shuraym_128kbps'),
  maher:reader('ماهر المعيقلي','Maher Al-Muaiqly','maher-muaiqly/r1',102,'MaherAlMuaiqly128kbps'),
  juhani:reader('عبد الله الجهني','Abdullah Al-Juhani','abdullah-juhani/r1',62,'Abdullaah_3awwaad_Al-Juhaynee_128kbps'),
  ghamdi:reader('سعد الغامدي','Saad Al-Ghamdi','saad-ghamdi/r1',30,'Ghamadi_40kbps'),
  lahuni:reader('مصطفى اللاهوني','Mustafa Al-Lahuni','mustafa-lahouni/r1',126),
  hatem:reader('حاتم فريد الواعر','Hatem Al-Waer','hatem-waer/r1',163),
  hasan:reader('حسن صالح','Hassan Saleh','hassan-saleh/r1',299),
  husary:reader('محمود خليل الحصري','Al-Husary','mahmoud-husary/r1',118,'Husary_128kbps','tajweed'),
  basit:reader('عبد الباسط عبد الصمد','Abdul Basit','abdulbasit-abdulsamad/r3',53,'Abdul_Basit_Murattal_192kbps','tajweed'),
  minshawi:reader('المنشاوي مرتل','Minshawi Murattal','muhammad-minshawi/r1',112,'Minshawy_Murattal_128kbps','tajweed'),
  minshawi_m:reader('المنشاوي مجود','Minshawi Mujawwad','muhammad-minshawi/r2',113,'Minshawy_Mujawwad_192kbps','tajweed'),
  banna:reader('محمود علي البنا','Al-Banna','mahmoud-banna/r1',121,'mahmoud_ali_al_banna_32kbps','tajweed')
}
export function surahStream(key,n){
  return 'https://cdn.mp3quran.net/audio/'+RECITERS[key].path+'/'+String(n).padStart(3,'0')+'.mp3'
}
