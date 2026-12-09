interface DetentLogoProps {
  className?: string;
}

export function DetentLogo({ className = 'w-8 h-8' }: DetentLogoProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded bg-surface-container-lowest border border-outline-variant shrink-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full p-1" fill="none">
        {/* D arc with clean gap above and below the right-side latch matching logoD.jpg */}
        <path
          d="M15 13H29.5C39.2 13 46.8 18.2 49.4 25.2H40.2C38.4 22.1 34.4 20.2 29.5 20.2H22.8V43.8H29.5C34.4 43.8 38.4 41.9 40.2 38.8H49.4C46.8 45.8 39.2 51 29.5 51H15V13Z"
          fill="#111315"
        />
        <rect x="38" y="27.2" width="14.5" height="9.6" fill="#111315" />
      </svg>
    </span>
  );
}
