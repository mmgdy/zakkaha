// Quran.com /api/v4/quran/verses/uthmani, keyed against AlQuran Cloud page metadata.
import text from '../../../../lib/uthmani.json'
export async function GET(request,{params}){
  const n=Number(params.surah)
  if(!Number.isInteger(n)||!text[n-1])return Response.json({error:'Invalid surah'},{status:400})
  const ayahs=text[n-1].map(([verse,page,juz],i)=>({n:i+1,text:verse.trim(),page,juz}))
  return Response.json({ok:true,surah:n,ayahs},{headers:{'Cache-Control':'public, max-age=604800'}})
}
