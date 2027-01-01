/**
 * Math for the rules of the game. Browsers may give slightly different results for Math.sin and its
 * family, and do; one different digit can change where trash lands, and then a score that is played
 * again elsewhere. These only use + - * / and sqrt, which are exactly the same everywhere.
 *
 * The polynomials are those of fdlibm (Sun Microsystems, free to use), which is right to the last digits.
 */

// Half pi in two parts, so that taking away many of them stays precise.
const HALF_PI_HIGH = 1.57079632673412561417
const HALF_PI_LOW = 6.07710050650619224932e-11

/** Sine of a small angle, up to a quarter of pi. */
function smallSin(x: number): number {
  const z = x * x
  return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 +
    z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)))))
}

function smallCos(x: number): number {
  const z = x * x
  return 1 - 0.5 * z + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 +
    z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))))
}

/** quarter: how many quarter turns to add. */
function wave(x: number, quarter: number): number {
  const turns = Math.round(x / (Math.PI / 2))
  const rest = x - turns * HALF_PI_HIGH - turns * HALF_PI_LOW
  const part = (((turns + quarter) % 4) + 4) % 4
  const size = part % 2 === 0 ? smallSin(rest) : smallCos(rest)
  return part < 2 ? size : -size
}

/** For angles of a few thousand radians at most. */
export const sin = (x: number) => wave(x, 0)
export const cos = (x: number) => wave(x, 1)
export const tan = (x: number) => sin(x) / cos(x)

const ATAN = [
  3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1,
  9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2,
  4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2,
]

function atan(x: number): number {
  if (x < 0) return -atan(-x)
  if (x > 1) return Math.PI / 2 - atan(1 / x)
  // The polynomial needs a small number: turn back by an eighth of a circle.
  if (x > 0.4375) return Math.PI / 4 + atan((x - 1) / (x + 1))
  const z = x * x
  let sum = 0
  for (let i = ATAN.length - 1; i >= 0; i--) sum = ATAN[i] + z * sum
  return x - x * z * sum
}

export function atan2(y: number, x: number): number {
  if (x > 0) return atan(y / x)
  if (x < 0) return atan(y / x) + (y < 0 ? -Math.PI : Math.PI)
  return y === 0 ? 0 : y > 0 ? Math.PI / 2 : -Math.PI / 2
}

/** For -1 to 1. */
export const acos = (x: number) => atan2(Math.sqrt((1 - x) * (1 + x)), x)

const LN2_HIGH = 6.93147180369123816490e-1
const LN2_LOW = 1.90821492927058770002e-10

/** For numbers from -700 to 700. */
export function exp(x: number): number {
  const twos = Math.round(x / Math.LN2)
  const high = x - twos * LN2_HIGH
  const low = twos * LN2_LOW
  const r = high - low
  const z = r * r
  const c = r - z * (1.66666666666666019037e-1 + z * (-2.77777777770155933842e-3 + z * (6.61375632143793436117e-5 +
    z * (-1.65339022054652515390e-6 + z * 4.13813679705723846039e-8))))
  let result = 1 - (low - (r * c) / (2 - c) - high)
  for (let i = Math.abs(twos); i > 0; i--) result *= twos < 0 ? 0.5 : 2
  return result
}

/** Length of an arrow. */
export const length = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z)
