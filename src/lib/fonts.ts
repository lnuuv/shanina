import { El_Messiri, Fraunces, IBM_Plex_Sans_Arabic, Instrument_Sans } from 'next/font/google'

// Arabic is the default language, so only the Arabic fonts are preloaded. The English fonts are fetched by the
// browser only on pages that use them (English pages), instead of being downloaded up front on every page.
export const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap', axes: ['SOFT', 'opsz'], style: ['normal', 'italic'], preload: false })
export const instrument = Instrument_Sans({ subsets: ['latin'], variable: '--font-instrument', display: 'swap', preload: false })
export const messiri = El_Messiri({ subsets: ['arabic', 'latin'], variable: '--font-messiri', display: 'swap', weight: ['400', '500', '600'] })
// Only the weights the site uses (400, 500, 600); 300 and 700 are never used, so they are not downloaded.
export const plexArabic = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], variable: '--font-plex-ar', display: 'swap', weight: ['400', '500', '600'] })

export const fontVariables = [fraunces.variable, instrument.variable, messiri.variable, plexArabic.variable].join(' ')
