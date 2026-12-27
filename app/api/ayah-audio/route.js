import { SURAHS } from '../../../lib/surahs'
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const surah = Number(searchParams.get('s'))
  const ayah = Number(searchParams.get('a'))
  if (!SURAHS[surah-1] || !Number.isInteger(ayah) || ayah < 1 || ayah > SURAHS[surah-1].ayahs)
    return new Response('Invalid params', { status: 400 })

  const recordings = {
    dosari: ['Yasser_Ad-Dussary_128kbps'],
    mishary: ['Alafasy_128kbps', 'Alafasy_64kbps'],
    minshawi: ['Minshawy_Murattal_128kbps'],
    minshawi_m: ['Minshawy_Mujawwad_192kbps', 'Minshawy_Mujawwad_64kbps'],
    banna: ['mahmoud_ali_al_banna_32kbps']
  }
  const folders = recordings[searchParams.get('reciter') || 'dosari']
  if (!Array.isArray(folders)) return new Response('Surah only', {status:404})
  const name = [surah, ayah].map(n => String(n).padStart(3,'0')).join('')
  const urls = folders.map(folder => 'https://everyayah.com/data/'+folder+'/'+name+'.mp3')

  const fetchHeaders = {
    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
    'Accept':     'audio/mpeg, audio/*, */*',
    'Referer':    'https://everyayah.com/',
    'Origin':     'https://everyayah.com',
  }

  const rangeHeader = request.headers.get('range')
  if (rangeHeader) fetchHeaders['Range'] = rangeHeader

  for (const url of urls) {
    try {
      const upstream = await fetch(url, {
        headers: fetchHeaders,
        signal:  AbortSignal.timeout(10000),
      })
      if (!upstream.ok && upstream.status !== 206) continue

      const resHeaders = new Headers({
        'Content-Type':                upstream.headers.get('Content-Type') || 'audio/mpeg',
        'Accept-Ranges':               'bytes',
        'Cache-Control':               'public, max-age=604800',
        'Access-Control-Allow-Origin': '*',
      })
      const cl = upstream.headers.get('Content-Length'); if (cl) resHeaders.set('Content-Length', cl)
      const cr = upstream.headers.get('Content-Range');  if (cr) resHeaders.set('Content-Range', cr)

      return new Response(upstream.body, { status: upstream.status, headers: resHeaders })
    } catch (e) {
      console.warn(`[AyahAudio] ${url} failed: ${e.message}`)
    }
  }

  return new Response('Ayah audio unavailable', { status: 503 })
}
