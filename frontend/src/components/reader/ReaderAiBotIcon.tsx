export function ReaderAiBotIcon({ className = '' }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`reader-ai-bot-icon ${className}`}>
      <svg fill="none" viewBox="0 0 48 48">
        <path d="M24 7v5" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
        <circle cx="24" cy="5.5" r="2.25" fill="#ffffff" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 24H5M40 24h3" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" />
        <rect
          x="8"
          y="13"
          width="32"
          height="30"
          rx="11"
          fill="#DDF8EE"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path d="M13 16.5c2.8-1.6 6.8-2.5 11-2.5s8.2.9 11 2.5" stroke="#ffffff" strokeLinecap="round" strokeOpacity=".8" strokeWidth="1.5" />
        <circle cx="19" cy="26" r="3.5" fill="#126B57" />
        <circle cx="29" cy="26" r="3.5" fill="#126B57" />
        <circle cx="18" cy="24.8" r="1" fill="#ffffff" />
        <circle cx="28" cy="24.8" r="1" fill="#ffffff" />
        <path d="M19 34c2.7 2.5 7.3 2.5 10 0" stroke="#126B57" strokeLinecap="round" strokeWidth="2" />
      </svg>
    </span>
  )
}
