import type { Outcome } from '../game/challenge'
import type { Standing } from '../game/board'
import { TRIES } from '../game/daily'
import type { ListKind } from '../game/lists'
import { MAX_NAME, MIN_NAME, type NameProblem } from '../game/names'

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
  stuck: 'Kok lama ya. Tunggu sebentar lagi, atau coba muat ulang.',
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
  inBin: 'masuk',
  inARow: 'beruntun',
  replay: 'Lemparan terbaik',
  again: 'Main lagi',

  makeVideo: 'Jadikan video',
  videoShort: 'Video',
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
    rank: (rank: number) => `Posisi #${formatNumber(rank)} hari ini`,
    better: (share: number) => `Lebih jago dari ${share}% pemain`,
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
    name: 'Tantangan Hari Ini',
    short: 'Harian',
    open: (number: number) => `Tantangan Hari Ini #${number}`,
    left: (left: number) => (left === TRIES ? `${left} kesempatan` : `Sisa ${left} kali`),
    seeResult: 'Lihat hasilmu',
    /** On the snack pouch, like the small print of a real one. */
    ingredients: ['Komposisi:', 'kertas, kaleng, kresek, dan 1 ibu kos.'],
    contents: (left: number) => [
      left === TRIES ? `Isi ${left} kesempatan,` : `Sisa ${left} kesempatan,`,
      'skor terbaik yang dipakai. Rondenya sama untuk semua orang.',
    ],
    tear: 'Sobek untuk mulai',
    result: 'Hasilmu',
    /** In the corner, next to the sound button. */
    attemptShort: (number: number, attempt: number) => `#${number} · ${attempt}/${TRIES}`,
    again: (left: number) => `Sobek lagi, sisa ${left}`,
    best: 'Terbaik hari ini',
    improved: 'Lebih baik dari tadi!',
    days: 'hari beruntun',
    next: 'Rasa baru dalam',
    clock: (ms: number) => [ms / 3_600_000, (ms / 60_000) % 60, (ms / 1000) % 60].map(twoDigits).join(':'),
    share: 'Bagikan hasil',
    shareShort: 'Bagikan',
    copied: 'Hasil disalin. Tempel di chat temanmu.',
    savePicture: 'Simpan gambar',
    copyManually: 'Salin teks ini, lalu kirim ke temanmu:',
    message: (number: number, score: number, marks: string, days: number, url: string, better?: number) =>
      [
        `Buang! #${number} – ${formatNumber(score)}`,
        marksGrid(marks),
        ...(days > 1 ? [`🔥 ${days} hari beruntun`] : []),
        better ? `Lebih jago dari ${better}% pemain. Bisa ngalahin?` : 'Bisa ngalahin?',
        url,
      ].join('\n'),
  },

  board: {
    title: 'Papan Skor',
    tabs: { day: 'Hari ini', week: 'Minggu ini' } satisfies Record<ListKind, string>,
    about: {
      day: (number: number) => `Tantangan #${number}, ronde sama untuk semua`,
      week: 'Main biasa, mulai lagi tiap Senin',
    },
    joinWeek: 'Masuk papan minggu ini',
    placeWeek: (place: string) => `Posisimu ${place} minggu ini`,
    open: 'Papan skor',
    openShort: 'Papan',
    joinAs: 'Nama di papan skor',
    join: 'Masuk',
    save: 'Simpan',
    privacy: 'Dilihat semua orang, pakai julukan ya.',
    problem: {
      short: `Namanya ${MIN_NAME} sampai ${MAX_NAME} karakter ya.`,
      rude: 'Nama itu tidak bisa dipakai. Coba yang lain ya.',
      private: 'Jangan pakai nomor HP, email, atau alamat situs ya.',
    } satisfies Record<NameProblem, string>,
    rank: ({ rank, exact }: Standing) => `${exact ? '#' : '±'}${formatNumber(rank)}`,
    of: (players: number) => `dari ${formatNumber(players)}`,
    place: ({ rank, exact }: Standing, players: number) =>
      `${exact ? 'Posisi' : 'Sekitar posisi'} #${formatNumber(rank)} dari ${formatNumber(players)} pemain`,
    better: (share: number) => `Lebih jago dari ${share}% pemain!`,
    players: (players: number, kind: ListKind) => `${formatNumber(players)} pemain ${kind === 'week' ? 'minggu' : 'hari'} ini`,
    empty: 'Belum ada skor. Jadi yang pertama!',
    you: 'kamu',
    checked: 'Skor sudah dicek',
    champion: { day: 'Juara kemarin', week: 'Juara minggu lalu' } satisfies Record<ListKind, string>,
    watch: 'Tonton',
    watchChampion: (name: string) => `Tonton lemparan terbaik ${name}`,
    watchLeader: 'Tonton lemparan terbaik #1',
    notWatchable: 'Lemparan ini tidak bisa diputar di sini.',
    total: (score: string) => `Skor totalnya ${score}`,
    rename: 'Ganti nama',
    remove: 'Hapus skorku',
    removed: 'Skormu sudah dihapus dari papan.',
    notRemoved: 'Belum terhapus. Cek internetmu lalu coba lagi.',
    sending: 'Mengirim skor…',
    unsent: 'Skor belum terkirim',
    loading: 'Mengambil papan skor…',
    /** Not "Coba lagi": that button starts another try. */
    retry: { waiting: 'Kirim sekarang', offline: 'Muat lagi' },
    /** Why the list or the own score is not there. */
    trouble: {
      offline: 'Papan skor belum bisa dibuka. Cek internetmu ya.',
      waiting: 'Skormu aman, tapi belum terkirim. Dikirim lagi saat internet kembali.',
      closed: 'Papan skor itu sudah ditutup.',
      full: 'Papan skor hari ini sudah penuh. Coba lagi besok ya.',
      off: 'Papan skor sedang istirahat. Skormu tetap aman di sini.',
      outdated: 'Ada versi baru. Muat ulang halaman ini dulu ya.',
      refused: 'Skor ini tidak bisa masuk papan.',
    },
  },
  dailyWaiting: {
    loading: 'Mengambil ronde hari ini…',
    failed: 'Ronde hari ini belum bisa diambil. Cek internetmu lalu coba lagi.',
    outdated: 'Ada versi baru. Muat ulang halaman ini dulu ya.',
  },
  reload: 'Muat ulang',

  nameLabel: 'Nama kamu (boleh kosong)',
  namePlaceholder: 'Nama kamu',
  challenge: 'Tantang teman',
  challengeShort: 'Tantang',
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
