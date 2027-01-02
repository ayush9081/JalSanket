/**
 * Monsoon river backdrop for the landing hero.
 *
 * `/river-bg.png` (in `public/`) is rendered edge-to-edge at full opacity with
 * `object-cover object-center` behind the hero content. A dark slate/teal
 * gradient overlay keeps the white hero copy and translucent pills crisp at
 * every breakpoint, while the photograph still reads through. If the image is
 * missing or fails to load, the teal gradient behind it acts as a graceful
 * fallback. No grid, dot or wave pattern is layered over the photograph.
 */
export default function HeroBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[linear-gradient(135deg,#0b2226_0%,#123c3e_48%,#1e293b_100%)]"
    >
      <img
        src="/river-bg.png"
        alt=""
        aria-hidden="true"
        onError={(event) => {
          event.currentTarget.style.opacity = '0'
        }}
        className="absolute inset-0 h-full w-full object-cover object-center opacity-100"
        loading="eager"
        decoding="async"
      />

      {/* Dark slate → teal overlay: keeps white copy high-contrast while the
          river and hills remain visible underneath. */}
      <div className="absolute inset-0 bg-[linear-gradient(115deg,rgba(6,24,30,0.9)_0%,rgba(10,40,44,0.76)_42%,rgba(15,68,66,0.52)_72%,rgba(30,41,59,0.6)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#071a1f]/55 via-transparent to-[#071a1f]/70" />
    </div>
  )
}
