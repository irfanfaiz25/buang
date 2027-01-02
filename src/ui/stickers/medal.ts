const WAVES = 14

/** The edge of a medal in a box of 100 by 100. */
export const MEDAL = `M${Array.from({ length: 144 }, (_, i) => {
  const angle = (i * Math.PI) / 72
  const r = 47 + 3 * Math.cos(WAVES * angle)
  return `${(50 + r * Math.cos(angle)).toFixed(1)} ${(50 + r * Math.sin(angle)).toFixed(1)}`
}).join('L')}Z`
