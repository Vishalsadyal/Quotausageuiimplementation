/** Full-colour browser logos for install buttons. */
export function ChromeLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label="Google Chrome">
      <circle cx="24" cy="24" r="23" fill="#ffffff" />
      <path d="M24 24 L4.95 13 A22 22 0 0 1 43.05 13 Z" fill="#ea4335" />
      <path d="M24 24 L43.05 13 A22 22 0 0 1 24 46 Z" fill="#fbbc04" />
      <path d="M24 24 L24 46 A22 22 0 0 1 4.95 13 Z" fill="#34a853" />
      <circle cx="24" cy="24" r="10" fill="#ffffff" />
      <circle cx="24" cy="24" r="8" fill="#1a73e8" />
    </svg>
  );
}

export function EdgeLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label="Microsoft Edge">
      <circle cx="24" cy="24" r="23" fill="#ffffff" />
      <path d="M24 6a18 18 0 0 0-17.6 14.3C9 13.5 16 10 22.5 11.6c6.2 1.5 9.5 6.6 8.6 11.4H17.4c.3 6.4 6.4 10.6 13.4 9.6 3.3-.5 6.2-2 8.3-4.1A18 18 0 1 0 24 6Z" fill="#0c59a4" />
      <path d="M17.4 23c.6-4.9 4.4-8.3 9-8.3 4.3 0 7.4 3.1 7.6 8.3Z" fill="#35c1f1" />
    </svg>
  );
}
