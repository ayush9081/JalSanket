/**
 * Riverside photographic backdrop for the landing hero.
 *
 * `/river-bg.png` (in `public/`) is rendered edge-to-edge at full opacity with
 * `object-cover object-center` behind the hero content so the river and green
 * hills stay clearly visible behind the upper hero on desktop. A soft warm-cream
 * gradient overlay keeps the dark charcoal copy crisp and fades the bottom of
 * the photograph smoothly into the paper canvas (#f6f4ef). No grid, dot or wave
 * pattern is layered over the photograph.
 */
export default function HeroBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[220px] overflow-hidden sm:h-[340px] lg:inset-0 lg:h-full"
    >
      <img
        src="/river-bg.png"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-center opacity-100"
        loading="eager"
        decoding="async"
      />

      {/* Soft warm-cream overlay: river and hills stay visible at the top while
          the charcoal copy stays readable and the bottom melts into #f6f4ef. */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#f6f4ef]/15 via-[#f6f4ef]/45 to-[#f6f4ef]" />

      {/* Barely-there copy-side wash: gently lightens the left behind the
          headline and description while leaving the right-hand river view open. */}
      <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(246,244,239,0.56)_0%,rgba(246,244,239,0.36)_38%,rgba(246,244,239,0.08)_68%,rgba(246,244,239,0)_90%)] lg:bg-[linear-gradient(100deg,rgba(246,244,239,0.52)_0%,rgba(246,244,239,0.34)_28%,rgba(246,244,239,0.08)_54%,rgba(246,244,239,0)_72%)]" />
    </div>
  )
}
