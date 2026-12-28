export function localData(text,path){
  if(path==='/api/reader-index'){
    return text.flatMap((s,n)=>s.map(([verse,page,juz,hizb],i)=>
      [n+1,i+1,page,juz,hizb,verse.trim()]))
  }
  const match=path.match(/^\/api\/quran\/(\d+)(?:\?|$)/)
  if(!match)return null
  const n=Number(match[1])
  if(!text[n-1])throw new Error('Invalid surah')
  return {ok:true,surah:n,ayahs:text[n-1].map(([verse,page,juz],i)=>({n:i+1,text:verse.trim(),page,juz}))}
}
