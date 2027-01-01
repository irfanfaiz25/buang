import type { Outcome } from '../game/challenge'
import { TRIES } from '../game/daily'

const number = new Intl.NumberFormat('id-ID')
export const formatNumber = (value: number) => number.format(value)

const MARKS: Record<string, string> = { o: '🗑️', x: '❌', s: '👀' }
const PER_ROW = 10

/** How every throw went, in rows that fit a chat. */
export const marksGrid = (marks: string) =>
  [...marks].map((mark, i) => (i > 0 && i % PER_ROW === 0 ? '\n' : '') + MARKS[mark]).join('')

const twoDigits = (value: number) => String(Math.floor(value)).padStart(2, '0')

/** All player-facing text. */
export const strings = {
  hint: 'Tahan untuk meremas, sentil ke atas untuk melempar',
  preparing: 'Menata kamar…',
  slow: 'Internetmu sedang lambat. Sebentar ya, unduhannya tetap jalan.',
  failed: 'Game gagal dibuka. Cek internetmu lalu coba lagi, atau buka di Chrome atau Safari.',
  score: 'Skor',
  seconds: 'Detik',
  combo: 'Combo',
  visit: {
    knock: 'Ibu kos! Jangan lempar!',
    watching: 'Diam… dia lihat kamu',
    caught: 'Ketahuan! Combo hangus',
    reward: 'Aman! Skor ×2',
  },
  rewardBonus: 'Aman ×2',
  timeUp: 'Waktu habis!',
  bounce: 'Pantulan',
  clean: 'Masuk bersih',
  newBest: 'Rekor baru!',
  best: 'Rekor',
  hits: 'Masuk',
  streak: 'Beruntun',
  replay: 'Lemparan terbaik',
  again: 'Main lagi',

  makeVideo: 'Jadikan video',
  makingVideo: 'Merekam video…',
  videoReady: 'Video lemparan terbaik',
  videoFailed: 'Videonya gagal dibuat. Coba lagi ya.',
  videoLeft: 'Rekaman berhenti karena game ditinggal. Coba lagi ya.',
  shareVideo: 'Bagikan',
  saveVideo: 'Simpan',
  back: 'Kembali',
  /** Inside the video. */
  film: {
    question: 'Masuk nggak?',
    answer: 'MASUK!',
    slow: 'Gerak lambat',
    score: 'Skorku',
    newBest: 'Rekor baruku',
    dare: 'Bisa ngalahin?',
  },

  friend: 'Temanmu',
  you: 'Kamu',
  target: 'Target',
  beat: (name: string) => `Kalahkan ${name}`,
  rivalReplay: (name: string) => `Lemparan terbaik ${name}`,
  sameRound: 'Urutan sampah dan posisi tongnya sama persis.',
  accept: 'Terima tantangan',
  freePlay: 'Main biasa',
  retry: 'Coba lagi',
  mute: 'Matikan suara',
  unmute: 'Nyalakan suara',
  invalidLink: 'Link tantangan ini tidak lengkap atau sudah tidak berlaku. Kamu tetap bisa main biasa.',
  outcome: (outcome: Outcome, name: string) =>
    ({ win: 'Kamu menang!', lose: `${name} masih unggul`, tie: 'Seri!' })[outcome],

  daily: {
    open: (number: number) => `Tantangan Hari Ini #${number}`,
    left: (left: number) => `${left} kesempatan lagi`,
    seeResult: 'Lihat hasilmu',
    rules: `Semua orang dapat ronde yang sama. Kamu punya ${TRIES} kesempatan, skor terbaik yang dipakai.`,
    start: (attempt: number) => `Mulai kesempatan ${attempt}/${TRIES}`,
    attempt: (number: number, attempt: number) => `#${number} · Kesempatan ${attempt}/${TRIES}`,
    /** In the corner, next to the sound button. */
    attemptShort: (number: number, attempt: number) => `#${number} · ${attempt}/${TRIES}`,
    again: (attempt: number) => `Coba lagi ${attempt}/${TRIES}`,
    best: 'Terbaik hari ini',
    bestShort: 'Terbaik',
    improved: 'Lebih baik dari tadi!',
    days: 'Hari beruntun',
    streak: (days: number) => `🔥 ${days} hari beruntun`,
    next: 'Ronde berikutnya dalam',
    clock: (ms: number) => [ms / 3_600_000, (ms / 60_000) % 60, (ms / 1000) % 60].map(twoDigits).join(':'),
    share: 'Bagikan hasil',
    copied: 'Hasil disalin. Tempel di chat temanmu.',
    copyManually: 'Salin teks ini, lalu kirim ke temanmu:',
    message: (number: number, score: number, marks: string, days: number, url: string) =>
      [
        `Buang! #${number} – ${formatNumber(score)}`,
        marksGrid(marks),
        ...(days > 1 ? [`🔥 ${days} hari beruntun`] : []),
        'Bisa ngalahin?',
        url,
      ].join('\n'),
  },

  nameLabel: 'Nama kamu (boleh kosong)',
  namePlaceholder: 'Nama kamu',
  challenge: 'Tantang teman',
  sendBack: 'Kirim balik',
  message: (score: number) => `Skorku ${formatNumber(score)} di Buang! Bisa ngalahin?`,
  replyMessage: (score: number, outcome: Outcome) =>
    ({
      win: `Skormu lewat! Aku dapat ${formatNumber(score)} di Buang! Berani balas?`,
      lose: `Aku dapat ${formatNumber(score)} di Buang! Coba main lagi?`,
      tie: `Seri! Kita sama-sama dapat ${formatNumber(score)} di Buang! Tanding ulang?`,
    })[outcome],
  copied: 'Link disalin. Tempel di chat temanmu.',
  copyManually: 'Salin link ini, lalu kirim ke temanmu:',
}
