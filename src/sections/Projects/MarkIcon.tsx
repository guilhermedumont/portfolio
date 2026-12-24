const SHAPES = {
  play: 'M3 5h18v14H3zM10 9v6l5-3z',
  code: 'M8 6l-6 6 6 6M16 6l6 6-6 6M13.5 4l-3 16',
  window: 'M3 4h18v16H3zM3 9h18M6 6.5h.01M8.5 6.5h.01',
}

export function MarkIcon({ name }: { name: keyof typeof SHAPES }) {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={SHAPES[name]} />
    </svg>
  )
}
