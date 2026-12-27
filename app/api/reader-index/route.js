export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const res = await fetch('https://api.alquran.cloud/v1/quran/quran-simple-clean', {
      cache:'no-store', signal:AbortSignal.timeout(12000)
    })
    if (!res.ok) throw Error()
    const {data} = await res.json()
    const rows = data.surahs.flatMap(s => s.ayahs.map(a =>
      [s.number,a.numberInSurah,a.page,a.juz,Math.ceil(a.hizbQuarter/4),a.text]))
    if (rows.length !== 6236 || rows.some(r => !r[5] || !r.slice(0,5).every(Number.isInteger))) throw Error()
    return Response.json(rows,{headers:{'Cache-Control':'public, max-age=86400, s-maxage=604800'}})
  } catch {
    return Response.json({error:'Index unavailable'},{status:503})
  }
}
