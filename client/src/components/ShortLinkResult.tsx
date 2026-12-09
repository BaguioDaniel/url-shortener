import { Link } from "react-router";
import { ShortUrl } from "../lib/api";
import { formatDateTime } from "../lib/url-utils";
import CopyButton from "./CopyButton";
import QrCode from "./QrCode";

interface Props {
  shortUrl: ShortUrl;
  onDismiss: () => void;
}

function ShortLinkResult({ shortUrl, onDismiss }: Props) {
  return (
    <section
      aria-live="polite"
      className="rounded-xl border border-emerald-700/60 bg-emerald-950/30 p-5 shadow-lg shadow-emerald-950/20"
    >
      <div className="mb-3 flex items-start justify-between gap-4">
        <h2 className="font-semibold text-emerald-300">Your short link is ready</h2>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="text-slate-400 hover:text-white"
        >
          ✕
        </button>
      </div>

      <div className="flex flex-col gap-5 md:flex-row md:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <a
              href={shortUrl.shortUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 break-all rounded-lg bg-slate-950 px-4 py-3 font-mono text-lg text-white hover:text-indigo-300"
            >
              {shortUrl.shortUrl}
            </a>
            <CopyButton text={shortUrl.shortUrl} className="px-5 py-3 text-base" />
          </div>

          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-4">
            <dt className="text-slate-400">Redirects to</dt>
            <dd className="break-all text-slate-200">{shortUrl.destinationUrl}</dd>
            <dt className="text-slate-400">Expires</dt>
            <dd className="text-slate-200">{shortUrl.expiresAt ? formatDateTime(shortUrl.expiresAt) : "Never"}</dd>
          </dl>

          <Link
            to={`/links/${shortUrl.slug}`}
            className="mt-4 inline-block text-sm text-indigo-300 hover:text-indigo-200"
          >
            View analytics →
          </Link>
        </div>

        <QrCode shortUrl={shortUrl.shortUrl} slug={shortUrl.slug} />
      </div>
    </section>
  );
}

export default ShortLinkResult;
