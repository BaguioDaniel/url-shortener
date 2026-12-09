import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import CopyButton from "../components/CopyButton";
import Layout from "../components/Layout";
import QrCode from "../components/QrCode";
import StatusBadge from "../components/StatusBadge";
import { api, ApiError, ShortUrlDetails } from "../lib/api";
import { formatDateTime } from "../lib/url-utils";

function LinkDetailsPage() {
  const { slug = "" } = useParams();
  const [details, setDetails] = useState<ShortUrlDetails | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    setError(null);
    api
      .getShortUrl(slug)
      .then((data) => !cancelled && setDetails(data))
      .catch((err) => !cancelled && setError(err instanceof ApiError ? err.message : "Could not load link."));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <Layout>
      <Link to="/" className="text-sm text-slate-400 hover:text-white">
        ← Back
      </Link>

      {error && <p className="mt-6 text-rose-300">{error}</p>}
      {!details && !error && <p className="mt-6 text-slate-400">Loading…</p>}

      {details && (
        <div className="mt-4 space-y-6">
          <section className="flex flex-col gap-6 rounded-2xl border border-slate-800 bg-slate-900/40 p-6 md:flex-row md:items-start">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="break-all font-mono text-xl text-white">{details.shortUrl}</h1>
                <StatusBadge expiresAt={details.expiresAt} />
                <CopyButton text={details.shortUrl} />
              </div>
              <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-6">
                <dt className="text-slate-400">Destination</dt>
                <dd className="break-all">{details.destinationUrl}</dd>
                <dt className="text-slate-400">Original URL</dt>
                <dd className="break-all">{details.originalUrl}</dd>
                <dt className="text-slate-400">Created</dt>
                <dd>{formatDateTime(details.createdAt)}</dd>
                <dt className="text-slate-400">Expires</dt>
                <dd>{details.expiresAt ? formatDateTime(details.expiresAt) : "Never"}</dd>
                <dt className="text-slate-400">Total clicks</dt>
                <dd className="font-semibold">{details.clickCount}</dd>
                <dt className="text-slate-400">How visitors arrived</dt>
                <dd>
                  {details.stats.bySource.link} via link · {details.stats.bySource.qr} via QR scan
                </dd>
                <dt className="text-slate-400">Last clicked</dt>
                <dd>{formatDateTime(details.lastAccessedAt)}</dd>
                {Object.entries(details.utm)
                  .filter(([, value]) => value)
                  .map(([key, value]) => (
                    <div key={key} className="contents">
                      <dt className="text-slate-400">utm_{key}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
              </dl>
              {details.stats.pendingClicks > 0 && (
                <p className="mt-3 text-xs text-slate-500">
                  Click counts update every few seconds; refresh to see the latest.
                </p>
              )}
            </div>

            <QrCode shortUrl={details.shortUrl} slug={details.slug} />
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
              <h2 className="mb-3 font-semibold">Clicks per day (last 30 days, UTC)</h2>
              {details.stats.dailyClicks.length === 0 ? (
                <p className="text-sm text-slate-500">No clicks yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {details.stats.dailyClicks.map((d) => (
                      <tr key={d.day} className="border-b border-slate-800 last:border-0">
                        <td className="py-1.5 text-slate-300">{d.day}</td>
                        <td className="py-1.5 text-right font-medium tabular-nums">{d.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
              <h2 className="mb-3 font-semibold">Top referrers</h2>
              {details.stats.topReferrers.length === 0 ? (
                <p className="text-sm text-slate-500">No clicks yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {details.stats.topReferrers.map((r) => (
                      <tr key={r.referrer} className="border-b border-slate-800 last:border-0">
                        <td className="max-w-0 truncate py-1.5 text-slate-300" title={r.referrer}>
                          {r.referrer}
                        </td>
                        <td className="py-1.5 text-right font-medium tabular-nums">{r.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
            <h2 className="mb-3 font-semibold">Recent clicks</h2>
            {details.stats.recentClicks.length === 0 ? (
              <p className="text-sm text-slate-500">No clicks yet.</p>
            ) : (
              <ul className="divide-y divide-slate-800 text-sm">
                {details.stats.recentClicks.map((c, i) => (
                  <li key={i} className="py-2">
                    <span className="text-slate-300">{formatDateTime(c.clickedAt)}</span>
                    <span className="text-slate-500"> · {c.referrer || "Direct"}</span>
                    {c.source === "qr" && (
                      <span className="ml-2 rounded bg-indigo-950 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                        QR
                      </span>
                    )}
                    <p className="truncate text-xs text-slate-500" title={c.userAgent ?? ""}>
                      {c.userAgent}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Layout>
  );
}

export default LinkDetailsPage;
