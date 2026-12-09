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
        <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
          Long links, <span className="text-indigo-400">snipped.</span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-slate-400">
          Turn any messy URL into a clean link people actually click. Every link comes with a QR
          code and click stats, and you can set an expiry date or add campaign tags.
        </p>
        <p className="mt-3 text-sm text-slate-500">No sign-up. Paste a link and go.</p>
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
