function BrowserWindow({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        width="150"
        height="176"
        rx="14"
        className="fill-card stroke-foreground"
        strokeWidth="2.5"
      />
      <path d="M0 32H150" className="stroke-foreground" strokeWidth="2.5" />
      <circle cx="17" cy="16" r="4" className="fill-foreground" />
      <circle cx="31" cy="16" r="4" className="fill-border" />
    </g>
  );
}

/** Decorative: two browser windows with a file passing directly between them. */
export function Crossing() {
  return (
    <svg viewBox="0 0 400 270" fill="none" aria-hidden="true" className="mx-auto w-full max-w-lg">
      <BrowserWindow x={12} y={16} />
      <BrowserWindow x={238} y={78} />
      <g transform="translate(94 128) rotate(16)">
        <path
          d="M0 0H212"
          className="stroke-foreground"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="1 9"
        />
        <g className="crossing-drop">
          <path
            d="M0 -34C0 -34 -21 -11 -21 3a21 21 0 0 0 42 0C21 -11 0 -34 0 -34Z"
            transform="rotate(-16)"
            className="fill-primary stroke-foreground"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </g>
      </g>
    </svg>
  );
}
