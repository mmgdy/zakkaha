/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/api/quran/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' },
          { key: 'Access-Control-Allow-Origin', value: '*' },
        ],
      },
      {
        source: '/api/audio/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=604800' },
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Accept-Ranges', value: 'bytes' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cube.paysky.io:6006 https://pgw.paysky.io https://dorar.net https://everyayah.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "connect-src https://huggingface.co https://*.huggingface.co https://*.hf.co 'self' https://api.openai.com https://api.groq.com https://cube.paysky.io:6006 https://pgw.paysky.io https://dorar.net https://api.alquran.cloud https://server6.mp3quran.net https://server7.mp3quran.net https://server8.mp3quran.net https://server11.mp3quran.net https://cdn.islamic.network https://download.quranicaudio.com https://everyayah.com",
              "frame-src https://cube.paysky.io:6006 https://pgw.paysky.io",
              "img-src 'self' data: https:",
              "media-src 'self' https://cdn.mp3quran.net https://cdn.aladhan.com blob: https://server6.mp3quran.net https://server7.mp3quran.net https://server8.mp3quran.net https://server11.mp3quran.net https://cdn.islamic.network https://everyayah.com https://download.quranicaudio.com",
            ].join('; ')
          }
        ]
      }
    ]
  }
}
export default nextConfig
