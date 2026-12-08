interface DetentLogoProps {
  className?: string;
}

export function DetentLogo({ className = 'w-8 h-8' }: DetentLogoProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded bg-surface-container-lowest border border-outline-variant shrink-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full p-1.5" fill="none">
        {/* Stylized D with right-side detent latch matching logoD.jpg */}
        <path
          d="M14 12H30C41.5 12 49.5 18.8 51.5 27.5H41.5C39.8 23.2 35.6 20.5 29.8 20.5H23V43.5H29.8C35.6 43.5 39.8 40.8 41.5 36.5H51.5C49.5 45.2 41.5 52 30 52H14V12Z"
          fill="#111315"
        />
        <rect x="38" y="26.5" width="16" height="11" fill="#111315" />
      </svg>
    </span>
  );
}
