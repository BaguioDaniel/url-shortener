const DAY_MS = 24 * 60 * 60 * 1000;

/** Active / Expires soon / Expired, derived from the link's expiry time (null = never expires). */
function StatusBadge({ expiresAt }: { expiresAt: string | null }) {
  const msLeft = expiresAt === null ? Infinity : new Date(expiresAt).getTime() - Date.now();

  const [label, classes] =
    msLeft <= 0
      ? ["Expired", "bg-rose-950 text-rose-300 border-rose-800"]
      : msLeft < DAY_MS
        ? ["Expires soon", "bg-amber-950 text-amber-300 border-amber-800"]
        : ["Active", "bg-emerald-950 text-emerald-300 border-emerald-800"];

  return <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${classes}`}>{label}</span>;
}

export default StatusBadge;
