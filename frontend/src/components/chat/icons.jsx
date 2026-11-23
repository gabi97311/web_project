// Небольшой набор иконок для виджета. Свои, чтобы не зависеть от components/Icon.jsx.
const base = {
  viewBox: '0 0 24 24',
  width: 20,
  height: 20,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: 'false',
};

const PATHS = {
  chat: <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.6-.8L3 21l1.9-5A8.4 8.4 0 1 1 21 11.5Z" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  down: <path d="m6 9 6 6 6-6" />,
  send: <path d="M12 19V5M5 12l7-7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 4v7h-7" />
    </>
  ),
};

export default function Icon({ name, size = 20 }) {
  return (
    <svg {...base} width={size} height={size}>
      {PATHS[name]}
    </svg>
  );
}

/** Пять «пальцев» — flex-датчики перчатки; сгибаются, пока ассистент отвечает. */
export function Fingers({ busy = false, size = 'sm' }) {
  return (
    <span className={`qc-fingers qc-fingers--${size} ${busy ? 'is-busy' : ''}`} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} style={{ '--i': i }} />
      ))}
    </span>
  );
}
