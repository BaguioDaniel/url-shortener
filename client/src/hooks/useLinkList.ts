import { useCallback, useEffect, useState } from "react";
import { api, ApiError, ShortUrl } from "../lib/api";

/** Links fetched on first load and on every "Load more" click. */
export const PAGE_SIZE = 10;
/** The list stops growing here to keep the page tidy; older links stay reachable by URL. */
export const MAX_LINKS = 50;

type Action = "reload" | "loadMore" | "showLess";
export type LinkListStatus = "idle" | "loading" | "loadingMore" | "collapsing";

const STATUS_FOR: Record<Action, LinkListStatus> = {
  reload: "loading",
  loadMore: "loadingMore",
  showLess: "collapsing",
};

const FAILURE_FOR: Record<Action, string> = {
  reload: "Could not load links.",
  loadMore: "Could not load more links.",
  showLess: "Could not collapse the list.",
};

/**
 * The home page's newest-first link list: one fetch path for every action.
 *
 * "reload" and "showLess" both re-fetch the first page. "Show less" re-fetches
 * rather than trimming locally because the next-page cursor comes from the
 * server; links created or deleted since loading would otherwise leave it
 * pointing at the wrong row. Only "reload" shows the full loading state, so
 * collapsing doesn't flash the list.
 */
export function useLinkList() {
  const [links, setLinks] = useState<ShortUrl[]>([]);
  // Cursor for the next (older) page; null when the server has no more links.
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<LinkListStatus>("loading");
  const [error, setError] = useState<{ action: Action; message: string } | null>(null);

  /** Fetches one page; `before` set means append, otherwise replace. Resolves true on success. */
  const run = useCallback(async (action: Action, before?: string, limit = PAGE_SIZE): Promise<boolean> => {
    setStatus(STATUS_FOR[action]);
    setError(null);
    try {
      const page = await api.listShortUrls({ limit, before });
      setLinks((prev) => {
        if (!before) return page.items;
        // De-duplicate defensively (e.g. a link created here is already at the top).
        const seen = new Set(prev.map((l) => l.id));
        return [...prev, ...page.items.filter((l) => !seen.has(l.id))];
      });
      setNextCursor(page.nextCursor);
      return true;
    } catch (err) {
      setError({ action, message: err instanceof ApiError ? err.message : FAILURE_FOR[action] });
      return false;
    } finally {
      setStatus("idle");
    }
  }, []);

  useEffect(() => {
    void run("reload");
  }, [run]);

  const busy = status === "loadingMore" || status === "collapsing";
  const moreOnServer = nextCursor !== null;
  const canLoadMore = moreOnServer && links.length < MAX_LINKS;

  const actions: Record<Action, () => Promise<boolean>> = {
    reload: () => run("reload"),
    loadMore: async () =>
      canLoadMore &&
      nextCursor !== null &&
      !busy &&
      run("loadMore", nextCursor, Math.min(PAGE_SIZE, MAX_LINKS - links.length)),
    showLess: async () => !busy && run("showLess"),
  };

  return {
    links,
    status,
    error,
    canLoadMore,
    canShowLess: links.length > PAGE_SIZE,
    /** The list hit MAX_LINKS while the server still has older links. */
    capReached: moreOnServer && !canLoadMore,
    ...actions,
    retry: () => (error ? actions[error.action]() : Promise.resolve(false)),
    addLink: (link: ShortUrl) => setLinks((prev) => [link, ...prev]),
    removeLink: (slug: string) => setLinks((prev) => prev.filter((l) => l.slug !== slug)),
  };
}

export type LinkListModel = ReturnType<typeof useLinkList>;
