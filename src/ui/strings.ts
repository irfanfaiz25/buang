import type { Outcome } from '../game/challenge'

const number = new Intl.NumberFormat('id-ID')
export const formatNumber = (value: number) => number.format(value)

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
