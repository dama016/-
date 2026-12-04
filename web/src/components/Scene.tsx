/** Зимний пейзаж для главной: луна, холмы, ёлки и подарок. Нарисован с нуля. */
export function Scene() {
  return (
    <svg viewBox="0 0 800 300" className="w-full" aria-hidden>
      <defs>
        <radialGradient id="moon" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff8e1" />
          <stop offset="100%" stopColor="#ffe8a3" />
        </radialGradient>
        <radialGradient id="glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffd166" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ffd166" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hill1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#dfe8ff" />
          <stop offset="100%" stopColor="#9fb3e6" />
        </linearGradient>
        <linearGradient id="hill2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f4f7ff" />
          <stop offset="100%" stopColor="#c6d4f7" />
        </linearGradient>
      </defs>
      <circle cx="660" cy="70" r="90" fill="url(#glow)" />
      <circle cx="660" cy="70" r="38" fill="url(#moon)" />
      <circle cx="648" cy="60" r="6" fill="#f3dc96" opacity="0.6" />
      <circle cx="672" cy="84" r="4" fill="#f3dc96" opacity="0.5" />
      {[[80, 40], [180, 90], [320, 30], [470, 70], [560, 20], [740, 150], [40, 140], [400, 120]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 ? 1.5 : 2.2} fill="#fff" opacity="0.8">
          <animate attributeName="opacity" values="0.3;1;0.3" dur={`${2 + (i % 4)}s`} repeatCount="indefinite" />
        </circle>
      ))}
      <path d="M0 220 Q 200 150 420 210 T 800 190 V300 H0Z" fill="url(#hill1)" opacity="0.55" />
      {[[110, 200, 1], [160, 190, 0.8], [600, 185, 1.1], [660, 195, 0.8], [720, 180, 0.95]].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <rect x="-4" y="0" width="8" height="14" fill="#3b2a4a" />
          <path d="M0 -70 L-26 -20 H-14 L-34 10 H34 L14 -20 H26Z" fill="#1f6f5c" />
          <path d="M0 -70 L-12 -46 Q0 -42 12 -46Z" fill="#fff" opacity="0.9" />
          <path d="M-20 -20 Q0 -14 20 -20 L14 -20 Q0 -17 -14 -20Z" fill="#fff" opacity="0.8" />
        </g>
      ))}
      <path d="M0 250 Q 250 200 500 245 T 800 235 V300 H0Z" fill="url(#hill2)" />
      <g transform="translate(400 222)" className="origin-center">
        <ellipse cx="0" cy="34" rx="46" ry="6" fill="#8ea3d8" opacity="0.5" />
        <rect x="-34" y="-6" width="68" height="40" rx="5" fill="#ff5a66" />
        <rect x="-40" y="-20" width="80" height="16" rx="5" fill="#ff7882" />
        <rect x="-5" y="-20" width="10" height="54" fill="#ffd166" />
        <path d="M0 -20 C -8 -40 -32 -40 -26 -28 C -22 -20 -10 -20 0 -20 Z" fill="none" stroke="#ffd166" strokeWidth="5" />
        <path d="M0 -20 C 8 -40 32 -40 26 -28 C 22 -20 10 -20 0 -20 Z" fill="none" stroke="#ffd166" strokeWidth="5" />
        <text x="0" y="22" textAnchor="middle" fontSize="18" fontWeight="800" fill="#fff" fontFamily="Unbounded">?</text>
      </g>
    </svg>
  );
}
