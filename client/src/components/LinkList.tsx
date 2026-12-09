import { useRef } from "react";
import { Link } from "react-router";
import { LinkListModel, MAX_LINKS, PAGE_SIZE } from "../hooks/useLinkList";
import { formatDateTime } from "../lib/url-utils";
import CopyButton from "./CopyButton";
import StatusBadge from "./StatusBadge";

interface Props {
  list: LinkListModel;
  onDelete: (slug: string) => void;
}

/** "Recent links" card: heading, the list itself, and its Load more / Show less footer. */
function LinkList({ list, onDelete }: Props) {
  const topRef = useRef<HTMLDivElement>(null);

  const showLess = async () => {
    // The list just got much shorter; bring its heading back into view.
    if (await list.showLess()) topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
      <div ref={topRef} className="flex scroll-mt-4 items-center justify-between">
        <h2 className="text-lg font-semibold">Recent links</h2>
        <button onClick={() => void list.reload()} className="text-sm text-slate-400 hover:text-white">
          Refresh
        </button>
      </div>
      <LinkListBody list={list} onDelete={onDelete} onShowLess={() => void showLess()} />
    </section>
  );
}

function LinkListBody({ list, onDelete, onShowLess }: Props & { onShowLess: () => void }) {
  const { links, error, status } = list;
  if (status === "loading") return <p className="py-8 text-center text-slate-400">Loading links…</p>;

  if (error?.action === "reload") {
    return (
      <div className="py-8 text-center">
        <p className="text-rose-300">{error.message}</p>
        <button onClick={() => void list.retry()} className="mt-2 text-sm text-indigo-300 hover:text-indigo-200">
          Try again
        </button>
      </div>
    );
  }

  if (links.length === 0) {
    return <p className="py-8 text-center text-slate-500">No links yet. Shorten your first URL above.</p>;
  }

  const busy = status !== "idle";

  return (
    <>
      <ul className="divide-y divide-slate-800">
        {links.map((link) => (
          <li key={link.id} className="flex flex-col gap-3 py-4 md:flex-row md:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={link.shortUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-indigo-300 hover:text-indigo-200"
                >
                  {link.shortUrl.replace(/^https?:\/\//, "")}
                </a>
                <StatusBadge expiresAt={link.expiresAt} />
              </div>
              <p className="mt-1 truncate text-sm text-slate-400" title={link.destinationUrl}>
                {link.destinationUrl}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Created {formatDateTime(link.createdAt)}
                {link.expiresAt && <> · Expires {formatDateTime(link.expiresAt)}</>}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to={`/links/${link.slug}`}
                className="min-w-[4.5rem] text-right text-sm text-slate-300 hover:text-white"
                title="View analytics"
              >
                <span className="font-semibold">{link.clickCount}</span>{" "}
                {link.clickCount === 1 ? "click" : "clicks"}
              </Link>
              <CopyButton text={link.shortUrl} />
              <button
                type="button"
                onClick={() => onDelete(link.slug)}
                className="rounded-md px-2 py-1.5 text-sm text-slate-400 hover:bg-rose-950 hover:text-rose-300"
                aria-label={`Delete ${link.slug}`}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-2 flex flex-col items-center gap-2 border-t border-slate-800 pt-4">
        <p className="text-xs text-slate-500">
          Showing {links.length} {links.length === 1 ? "link" : "links"}
        </p>
        {(list.canLoadMore || list.canShowLess) && (
          <div className="flex items-center gap-2">
            {list.canLoadMore && (
              <button
                type="button"
                onClick={() => void list.loadMore()}
                disabled={busy}
                className="rounded-lg border border-slate-700 px-4 py-1.5 text-sm text-slate-200 hover:border-indigo-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {status === "loadingMore" ? "Loading…" : "Load more"}
              </button>
            )}
            {list.canShowLess && (
              <button
                type="button"
                onClick={onShowLess}
                disabled={busy}
                title={`Collapse back to the newest ${PAGE_SIZE} links`}
                className="rounded-lg px-4 py-1.5 text-sm text-slate-400 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {status === "collapsing" ? "Collapsing…" : "Show less"}
              </button>
            )}
          </div>
        )}
        {list.capReached && (
          <p className="text-center text-xs text-slate-500">
            Only the {MAX_LINKS} most recent links are listed. Older links still work and can be opened by their
            URL.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error.message}{" "}
            <button type="button" onClick={() => void list.retry()} className="text-indigo-300 hover:text-indigo-200">
              Try again
            </button>
          </p>
        )}
      </div>
    </>
  );
}

export default LinkList;
