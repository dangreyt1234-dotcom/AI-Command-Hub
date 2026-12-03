export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  const nodes = [
    [32, 9], [52, 20.5], [52, 43.5], [32, 55], [12, 43.5], [12, 20.5],
  ];
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ach-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <polygon points="32,2 58,17 58,47 32,62 6,47 6,17" fill="#0B1224" stroke="url(#ach-g)" strokeWidth="3" strokeLinejoin="round" />
      {nodes.map(([x, y], i) => (
        <line key={`l${i}`} x1="32" y1="32" x2={x} y2={y} stroke="#3B82F6" strokeOpacity="0.55" strokeWidth="2" />
      ))}
      {nodes.map(([x, y], i) => (
        <circle key={`n${i}`} cx={x} cy={y} r="3.6" fill="#93C5FD" />
      ))}
      <circle cx="32" cy="32" r="9" fill="url(#ach-g)" />
      <circle cx="32" cy="32" r="3.4" fill="#0B1224" />
    </svg>
  );
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="font-display text-lg font-extrabold tracking-tight text-white">
        AI Command<span className="text-blue-400">Hub</span>
      </span>
    </span>
  );
}
