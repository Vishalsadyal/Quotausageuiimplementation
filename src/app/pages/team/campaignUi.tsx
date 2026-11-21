// Small shared pieces for the Campaign pages.

export const PLATFORM_NAME: Record<string, string> = { linkedin: 'LinkedIn', naukri: 'Naukri', indeed: 'Indeed' };

const STATUS: Record<string, { label: string; cls: string; dot: string }> = {
  draft: { label: 'Draft', cls: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
  ready: { label: 'Ready', cls: 'bg-sky-50 text-sky-800', dot: 'bg-sky-500' },
  running: { label: 'Running', cls: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500 animate-pulse' },
  pausing: { label: 'Pausing', cls: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  paused: { label: 'Paused', cls: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  stopping: { label: 'Stopping', cls: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
  completed: { label: 'Completed', cls: 'bg-emerald-100 text-emerald-900', dot: 'bg-emerald-600' },
  completed_with_errors: { label: 'Completed with errors', cls: 'bg-orange-50 text-orange-800', dot: 'bg-orange-500' },
  failed: { label: 'Failed', cls: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
  cancelled: { label: 'Stopped', cls: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400' },
  // tasks
  pending: { label: 'Waiting', cls: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
  stopped: { label: 'Stopped', cls: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400' },
};

export function CampaignStatusBadge({ status }: { status: string }) {
  const s = STATUS[status] || STATUS.draft;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function PlatformLogo({ platform, size = 20 }: { platform: string; size?: number }) {
  return <img src={`/brand/${platform}.png`} alt={PLATFORM_NAME[platform] || platform} title={PLATFORM_NAME[platform] || platform} width={size} height={size} className="rounded object-contain" style={{ width: size, height: size }} />;
}

export function PlatformLogos({ platforms }: { platforms: string[] }) {
  return (
    <span className="flex items-center gap-1">
      {platforms.map((p) => (
        <PlatformLogo key={p} platform={p} />
      ))}
    </span>
  );
}
