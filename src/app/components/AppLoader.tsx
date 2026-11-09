// Gmail-style loading screen: the logo in the middle with a thin bar under it that fills from start to end.
// fullScreen: whole window (route / auth loading). Otherwise it fills the page content area.
// logoSrc / label: a team's own logo and name (white label) instead of AutoApply CV.

export function AppLoader({
  fullScreen = false,
  logoSrc = '/logos/brandmark-80.webp',
  label = 'AutoApply CV',
}: {
  fullScreen?: boolean;
  logoSrc?: string | null;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${label}`}
      className={`flex w-full items-center justify-center ${fullScreen ? 'fixed inset-0 z-[70] bg-white' : 'min-h-[60vh]'}`}
    >
      <div className="flex flex-col items-center">
        {logoSrc ? (
          <img src={logoSrc} alt="" width={56} height={56} className="app-loader-logo h-14 w-14 object-contain" />
        ) : (
          <div className="app-loader-logo grid h-14 w-14 place-items-center rounded-2xl bg-emerald-700 text-lg font-bold text-white">
            {label.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="mt-6 h-1 w-40 overflow-hidden rounded-full bg-gray-200">
          <div className="app-loader-bar h-full rounded-full bg-violet-600" />
        </div>
        <span className="sr-only">Loading…</span>
      </div>
    </div>
  );
}

export default AppLoader;
