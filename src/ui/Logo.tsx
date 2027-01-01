/** The same picture as on the loading screen in index.html. */
export const Logo = ({ className = '' }: { className?: string }) => (
  <img className={`logo ${className}`} src="/logo.svg" alt="Buang!" width={704} height={268} draggable={false} />
)
