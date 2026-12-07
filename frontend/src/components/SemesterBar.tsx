/** The 12 weeks of a semester as segments: taught (ink), this week (marker), still to come (light).
 *  `week` 0 = not started, 13 = over, null = no date. */
export default function SemesterBar({ week, titles, onDark = false, className = '' }:
  { week: number | null | undefined; titles?: string[]; onDark?: boolean; className?: string }) {
  if (week == null) return null
  return (
    <div className={`flex gap-[3px] ${className}`} role="img" aria-label={`${Math.min(Math.max(week, 0), 12)} / 12`}>
      {Array.from({ length: 12 }, (_, i) => {
        const n = i + 1
        const state = n < week || week > 12 ? 'done' : n === week ? 'now' : 'later'
        return (
          <span key={n} title={titles?.[i] ? `${n}. ${titles[i]}` : String(n)}
            className={`h-1.5 flex-1 rounded-full ${
              state === 'now' ? 'bg-marker ring-1 ring-ink/60 h-2 -mt-[1px]'
                : state === 'done' ? (onDark ? 'bg-white' : 'bg-ink') : (onDark ? 'bg-white/25' : 'bg-line')}`} />
        )
      })}
    </div>
  )
}
