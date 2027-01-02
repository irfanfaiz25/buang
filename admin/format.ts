const numbers = new Intl.NumberFormat('id-ID')
export const formatNumber = (value: number) => numbers.format(value)

/** Of a day like 2027-01-31. */
export const formatDay = (day: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', ...options }).format(Date.parse(day))

const time = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })
export const formatTime = (ms: number) => time.format(ms)
const moment = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', hour: '2-digit', minute: '2-digit' })
export const formatMoment = (ms: number) => moment.format(ms)

export function formatAgo(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000))
  if (minutes < 1) return 'Baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.floor(minutes / 60)
  return hours < 48 ? `${hours} jam lalu` : `${Math.floor(hours / 24)} hari lalu`
}
