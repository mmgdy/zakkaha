export async function GET() {
  try {
    const res = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=UCqXp_x-nvIYN-QW8_UxzgyA', {
      next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000)
    })
    if (!res.ok) throw Error()
    const entries = (await res.text()).match(/<entry>[\s\S]*?<\/entry>/g) || []
    const videos = entries.map(entry => ({
      id: entry.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1],
      title: entry.match(/<title>([^<]+)<\/title>/)?.[1].replaceAll('&amp;', '&').replaceAll('&quot;', '"')
    })).filter(v => v.id && v.title)
    return Response.json(videos)
  } catch {
    return Response.json([], { status: 502 })
  }
}
export const dynamic = 'force-dynamic'
