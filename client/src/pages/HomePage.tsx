import { useState } from "react";
import Layout from "../components/Layout";
import LinkList from "../components/LinkList";
import ShortenForm from "../components/ShortenForm";
import ShortLinkResult from "../components/ShortLinkResult";
import { useLinkList } from "../hooks/useLinkList";
import { api, ApiError, ShortUrl } from "../lib/api";

function HomePage() {
  const [created, setCreated] = useState<ShortUrl | null>(null);
  const list = useLinkList();

  const handleCreated = (shortUrl: ShortUrl) => {
    setCreated(shortUrl);
    list.addLink(shortUrl);
  };

  const handleDelete = async (slug: string) => {
    if (!window.confirm(`Delete /${slug}? The short link will stop working immediately.`)) return;
    try {
      await api.deleteShortUrl(slug);
      list.removeLink(slug);
      if (created?.slug === slug) setCreated(null);
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : "Could not delete link.");
    }
  };

  return (
    <Layout>
      <section className="mb-8 text-center">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Shorten a long link</h1>
        <p className="mt-2 text-slate-400">
          Create short, shareable links with optional expiration and campaign tracking.
        </p>
      </section>

      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
          <ShortenForm onCreated={handleCreated} />
        </div>

        {created && <ShortLinkResult shortUrl={created} onDismiss={() => setCreated(null)} />}

        <LinkList list={list} onDelete={handleDelete} />
      </div>
    </Layout>
  );
}

export default HomePage;
