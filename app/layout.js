import '@fontsource-variable/manrope'
import '@fontsource-variable/noto-sans-arabic'
import '@fontsource/amiri-quran/400.css'
import './globals.css'
import './companion.css'
import {SITE_ORIGIN} from '../lib/siteInfo.mjs'
import {pageMetadata,sections} from '../lib/sections.mjs'

export const metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  ...pageMetadata({title:'زكّاها — Zakkaha | القرآن والأذكار والصلاة',description:sections.home.description,path:'/'}),
  icons: {icon:'/icons/zakkaha-192.png'},
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'زكّاها' },
  formatDetection: { telephone: false },
  other: {
    'mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-status-bar-style': 'black-translucent',
  }
}

export const viewport = {
  themeColor: '#060e09',
  width: 'device-width',
  initialScale: 1,

  viewportFit: 'cover',
}

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        {/* Amiri — Quran-grade Arabic font */}
        <link rel="preconnect" href="https://fonts.googleapis.com"/>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/>
        <link href="https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet"/>
        {/* PWA */}
        <link rel="manifest" href="/manifest.json"/>
        <link rel="apple-touch-icon" href="/icons/zakkaha-192.png"/>
        <meta name="theme-color" content="#060e09"/>
        <meta name="apple-mobile-web-app-capable" content="yes"/>
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
        <meta name="apple-mobile-web-app-title" content="زكّاها"/>
      </head>
      <body>{children}</body>
    </html>
  )
}
