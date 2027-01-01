/** The player asked their device for less movement. */
export const prefersCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
