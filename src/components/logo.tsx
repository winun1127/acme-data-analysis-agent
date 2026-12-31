export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#07463f" />
      <path d="M16 6c4.2 5 6.3 8.5 6.3 11.500a6.3 6.3 0 0 1-12.6 0C9.7 14.5 11.8 11 16 6Z" fill="#7fe0cd" />
      <path d="M8 26h16" stroke="#7fe0cd" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
