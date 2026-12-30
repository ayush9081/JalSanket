/** Fixed decorative background applied behind public and app layouts. */
export default function PageBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute -top-48 right-[-14%] h-[36rem] w-[36rem] rounded-full bg-brand-700/[0.07] blur-[130px]" />
      <div className="absolute left-[-16%] top-1/3 h-[30rem] w-[30rem] rounded-full bg-amber-500/[0.06] blur-[130px]" />
      <div className="absolute bottom-[-12%] left-1/3 h-[24rem] w-[24rem] rounded-full bg-emerald-500/[0.06] blur-[120px]" />
    </div>
  )
}
