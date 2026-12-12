import { El_Messiri, Fraunces, IBM_Plex_Sans_Arabic, Instrument_Sans } from 'next/font/google'

export const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap', axes: ['SOFT', 'opsz'], style: ['normal', 'italic'] })
export const instrument = Instrument_Sans({ subsets: ['latin'], variable: '--font-instrument', display: 'swap' })
export const messiri = El_Messiri({ subsets: ['arabic', 'latin'], variable: '--font-messiri', display: 'swap', weight: ['400', '500', '600', '700'] })
export const plexArabic = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], variable: '--font-plex-ar', display: 'swap', weight: ['300', '400', '500', '600', '700'] })

export const fontVariables = [fraunces.variable, instrument.variable, messiri.variable, plexArabic.variable].join(' ')
