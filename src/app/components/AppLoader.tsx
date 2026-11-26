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
  const loader = (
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
  // The full-screen loader floats (fixed) and takes no room, so while a page is still streaming in, the footer sat
  // right under the menu and jumped a whole screen down when the page arrived (PageSpeed CLS 0.66 on the footer).
  // An invisible spacer one screen tall keeps the footer below the fold until the real page replaces this.
  if (!fullScreen) return loader;
  return (
    <>
      {loader}
      <div aria-hidden="true" className="h-screen" />
    </>
  );
}

export default AppLoader;
