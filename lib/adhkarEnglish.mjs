// English titles and notes for the existing local adhkar catalogue.
// These are translations/summaries of the catalogue, not independent hadith authentication.
const rows = `
s1|Ayat al-Kursi|Reported protection from Satan from morning until evening.
s2|Surah al-Ikhlas ×3|Its virtue is likened to one third of the Quran.
s3|Surah al-Falaq ×3|Seeking refuge from magic and envy.
s4|Surah al-Nas ×3|Seeking refuge from the whispers of jinn and people.
s5|Morning opening supplication|Begin the day remembering Allah and asking Him for its good.
s6|Master supplication for forgiveness|The narration describes Paradise for one who says it with conviction and dies that day.
s7|Declaration of oneness ×10|The catalogue cites the virtue of freeing ten slaves and a hundred good deeds; verify the wording and count.
s8|Contentment with Allah as Lord|A supplication expressing contentment with Allah, Islam and His Prophet.
s9|Asking for well-being|Ask for well-being in body and senses.
s10|Allah is sufficient for me ×7|Place reliance on Allah in matters of concern; verify the reported virtue and count.
s11|Seeking protection in Allah's name ×3|A supplication seeking protection from harm.
s12|Pardon, well-being and protection|Ask Allah for pardon and well-being.
s13|Seeking refuge from calamities|A supplication seeking refuge from harmful things.
s14|Glorification and praise ×100|The narration describes forgiveness even of sins like the foam of the sea.
s15|Morning reliance on Allah|Entrust all affairs to Allah.
s16|Gratitude for morning blessings|Express gratitude for the blessings of the day.
m1|Ayat al-Kursi|Reported protection through the night until morning.
m2|Surah al-Ikhlas ×3|Its virtue is likened to one third of the Quran.
m3|Surah al-Falaq ×3|Seek refuge from the evil of creation.
m4|Surah al-Nas ×3|Seek refuge from the whispers of jinn and people.
m5|Evening supplication|Close the day with remembrance of Allah.
m6|Master supplication for forgiveness, evening|The narration describes Paradise for one who says it with conviction and dies that night.
m7|Seeking protection in Allah's name ×3|Seek protection for the night.
m8|Glorification and praise ×100|The narration describes forgiveness even of sins like the foam of the sea.
m9|Evening reliance on Allah|Connect the evening with remembrance of Allah.
m10|Declaration of oneness, evening ×10|The catalogue cites ten good deeds; verify the narration and count.
m11|Gratitude for evening blessings|Express gratitude for the blessings of the day.
m12|Evening pardon and well-being|Ask for well-being in all things.
p1|Seeking forgiveness ×3|Seek forgiveness after prayer.
p2|O Allah, You are Peace|End the prayer by glorifying Allah.
p3|Glorification ×33|Say Subhan Allah thirty-three times.
p4|Praise ×33|Say Alhamdulillah thirty-three times.
p5|Magnification ×33|Say Allahu Akbar thirty-three times.
p6|Closing declaration of oneness|The narration describes forgiveness even of sins like the foam of the sea.
p7|Ayat al-Kursi after prayer|A reported virtue concerning entry into Paradise; verify the narration.
p8|Asking for help in remembrance|Advice given to Muadh concerning remembrance after prayer.
p9|Comprehensive supplication for refuge|Seek refuge from four things after prayer.
p10|After Maghrib and Fajr ×10|The catalogue cites ten good deeds and ten degrees; verify the narration.
n1|Before sleep|Go to sleep remembering Allah.
n2|Seeking refuge from punishment|The catalogue notes repetition before sleep; verify the count.
n3|Glorification ×33|The narration describes this remembrance as better than a servant.
n4|Praise ×33|Part of the same remembrance before sleep.
n5|Magnification ×34|Completes one hundred remembrances in total.
n6|Protective surahs ×3|Recite the protective surahs before sleep.
n7|Lying down to sleep|Put trust in Allah at bedtime.
n8|Upon waking|Begin the day thanking Allah.
n9|Gratitude on waking|Praise Allah for well-being.
n10|Waking at night|The narration describes forgiveness and acceptance of supplication.
sal1|Sending blessings on the Prophet ×10|The narration describes the virtue of sending blessings upon the Prophet.
sal2|Complete Ibrahimic blessings|A well-known form of sending blessings upon the Prophet.
sal3|Friday blessings ×80|The catalogue lists a particular count and reward; this claim requires verification.
sal4|Virtue of blessings on the Prophet|A reminder of the virtue of salawat.
sal5|Supplication after hearing the adhan|The narration describes intercession on the Day of Resurrection.
ms1|Entering the mosque|A supplication seeking protection from Satan.
ms2|Entering the mosque supplication|The catalogue notes entering with the right foot.
ms3|Leaving the mosque supplication|The catalogue notes leaving with the left foot.
ms4|Greeting the mosque|The narration recommends two units of prayer before sitting.
ak1|Before eating|Remember Allah's name before eating.
ak2|If you forgot at the beginning|For someone who forgot to say Allah's name before eating.
ak3|After eating|Thank Allah for the blessings of food and Islam.
ak4|Full supplication after food|A supplication of praise following a meal.
ak5|When drinking milk|A supplication associated with drinking milk.
ak6|Supplication for the host|Pray for the person who provided food.
ak7|Supplication for hospitality|Pray for those offering hospitality.
sf1|Magnification when mounting ×3|Say Allahu Akbar three times, then supplicate.
sf2|Supplication when mounting|Thank Allah for making transport available.
sf3|Travel supplication|A supplication narrated from the Prophet for travelling.
sf4|Asking for companionship and protection|Ask Allah to be your companion on the journey and guardian of your family.
sf5|Returning from travel|A remembrance at the end of a journey.
sf6|Farewell to a traveller|A supplication for someone departing on a journey.
mz1|Entering the home|Remember Allah when entering the home.
mz2|Mentioning Allah's name at home|The narration describes protection from Satan at home and at meals.
mz3|Last verses of al-Baqarah at night|The narration describes their sufficiency for the night.
mz4|Surah al-Baqarah in the home|The narration describes Satan fleeing a home where al-Baqarah is recited.
sk1|Market remembrance|The catalogue lists a particular reward; verify the authenticity of the narration.
hm1|Before entering the restroom|Seek refuge from harmful unseen beings.
hm2|After leaving the restroom|Ask Allah for forgiveness.
wd1|Before wudu|Mention Allah's name before ablution; scholarly views differ on the ruling.
wd2|After wudu|The narration describes the eight gates of Paradise opening.
wd3|Additional supplication after wudu|Ask for repentance and purification.
wd4|Concluding wudu|A remembrance at the end of ablution.
sd1|Brief prayer supplication|The catalogue places this between tashahhud and salam.
sd2|Comprehensive prayer supplication|Ask for comprehensive forgiveness.
sd3|Abu Bakr's prayer supplication|The narration describes teaching this supplication to Abu Bakr.
sd4|Comprehensive supplication|A frequently recited supplication asking for good in this life and the next.
sd5|Refuge from four things|A supplication seeking refuge from four hardships.
jm1|Friday blessings ×80|The catalogue lists a particular count and reward; this claim requires verification.
jm2|Surah al-Kahf on Friday|A reported virtue of light between Fridays.
jm3|Time of answered supplication|The narration describes a time of accepted supplication on Friday.
jm4|Declaration of oneness ×1000|The catalogue recommends remembrance on Friday; verify the specific count.
qk1|Before Quran recitation|Seek refuge in Allah before reciting the Quran.
qk2|Supplication associated with recitation|The catalogue notes it before or after recitation; verify its source.
qk3|Quran as the spring of the heart|A supplication asking Allah to relieve worry and grief.
ig1|Seeking forgiveness ×100|The narration describes the Prophet seeking forgiveness one hundred times a day.
ig2|Master supplication for forgiveness|A reported virtue for one who says it with conviction and dies.
ig3|Comprehensive forgiveness|Ask forgiveness for every kind of sin.
ig4|Repentance during a gathering ×100|The catalogue notes one hundred repetitions in a gathering.
ig5|Supplication for Laylat al-Qadr|Ask Allah for pardon on the Night of Decree.
ig6|Complete forgiveness|A reported virtue of seeking forgiveness; verify the narration.
d1|Comprehensive Quranic supplication|Ask for good in this life and the next.
d2|Guidance, piety and chastity|Ask for guidance, piety, chastity and contentment.
d3|Setting one's affairs right|Ask Allah to set right religion, worldly affairs and the Hereafter.
d4|Calling on the Ever-Living, Sustainer|Ask Allah to set all your affairs right.
d5|Hawqala|Described in the narration as a treasure of Paradise.
d6|Two light phrases|Described as light on the tongue, heavy on the scale and beloved to the Merciful.
d7|Asking for Allah's love|Seek Allah's love.
d8|Asking for all good and seeking refuge from evil|A comprehensive supplication for good and protection from evil.
d9|Prophetic supplication in prostration|A supplication narrated from the Prophet during prostration.
h1|Ayat al-Kursi|A reported virtue of protection from Satan.
h2|Morning and evening protection ×3|Ask Allah for protection from harm.
h3|Refuge in Allah's words|A supplication seeking protection from harm.
h4|Refuge from eight hardships|Seek refuge from harmful matters.
h5|Reliance and protection|Place reliance on Allah; verify the reported count and virtue.
h6|The two protective surahs ×3|Seek refuge from evil.
r1|Surah al-Fatiha ×3|Recitation as ruqyah is narrated in the Sunnah; verify the count.
r2|Jibril's ruqyah|A ruqyah supplication narrated from Jibril.
r3|Supplication for recovery ×7|A supplication asking Allah for recovery, not a guarantee or substitute for medical care.
r4|Supplication when visiting the ill|The narration describes supplicating for the sick.
r5|The Quran as healing|Recitation and supplication for spiritual comfort; seek appropriate medical care when ill.
`.trim().split('\n')
const entries=Object.fromEntries(rows.map(row=>{const [id,title,note]=row.split('|');return [id,{title,note}]}))
const labels=[
 ['الترغيب — حسّنه بعض العلماء','Al-Targhib — graded hasan by some scholars'],
 ['الدارمي — أسانيد حسنة','Al-Darimi — reported hasan chains'],
 ['النسائي — صحّحه الألباني','Al-Nasai — graded sahih by Al-Albani'],
 ['أحمد — صحّحه الألباني','Ahmad — graded sahih by Al-Albani'],
 ['الحاكم — صحّحه','Al-Hakim — graded sahih'],
 ['أبو داود والترمذي','Abu Dawud and Al-Tirmidhi'],
 ['أبو داود','Abu Dawud'],['البخاري','Al-Bukhari'],['مسلم','Muslim'],['الترمذي','Al-Tirmidhi'],
 ['ابن ماجه','Ibn Majah'],['النسائي','Al-Nasai'],
 ['البقرة','Al-Baqarah'],['الإخلاص','Al-Ikhlas'],['الفلق','Al-Falaq'],['الناس','Al-Nas'],
 ['الزخرف','Az-Zukhruf'],['النحل','An-Nahl'],['التوبة','At-Tawbah'],['الإسراء','Al-Isra'],
]
export function adhkarSourceEnglish(source){
  let out=source
  for(const [ar,en] of labels)out=out.replace(ar,en)
  return out.replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
}
export const englishAdhkar=id=>entries[id]
