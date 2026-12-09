import { ReactNode } from "react";
import { Link } from "react-router";

function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold">
            <span className="rounded-md bg-indigo-600 px-1.5 py-0.5 text-sm">↗</span>
            Snip
            <span className="text-sm font-normal text-slate-500">URL Shortener</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-8">{children}</main>
    </div>
  );
}

export default Layout;
