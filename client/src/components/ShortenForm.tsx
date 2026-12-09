import { FormEvent, useMemo, useState } from "react";
import { api, ApiError, CreateShortUrlPayload, ShortUrl } from "../lib/api";
import {
  isValidHttpUrl,
  previewDestination,
  SLUG_PATTERN,
  toLocalInputValue,
  UTM_KEYS,
  UtmField,
  withDefaultScheme,
} from "../lib/url-utils";

type FieldErrors = Partial<Record<"url" | "customSlug" | "expiresAt" | UtmField, string>>;

const EMPTY_UTM: Record<UtmField, string> = {
  utmSource: "",
  utmMedium: "",
  utmCampaign: "",
  utmTerm: "",
  utmContent: "",
};

const EXPIRY_PRESETS = [
  { label: "1 hour", ms: 60 * 60 * 1000 },
  { label: "1 day", ms: 24 * 60 * 60 * 1000 },
  { label: "7 days", ms: 7 * 24 * 60 * 60 * 1000 },
  { label: "30 days", ms: 30 * 24 * 60 * 60 * 1000 },
];

function validate(url: string, customSlug: string, expiresAt: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!url.trim()) errors.url = "Please enter a URL.";
  else if (!isValidHttpUrl(url)) errors.url = "Enter a valid URL, e.g. https://example.com/page";

  if (customSlug && !SLUG_PATTERN.test(customSlug)) {
    errors.customSlug = "4-32 characters: letters, numbers, '-' or '_'.";
  }
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
    errors.expiresAt = "Expiration must be in the future.";
  }
  return errors;
}

const inputClass = (hasError: boolean) =>
  `w-full rounded-lg border bg-slate-900 px-3 py-2 text-slate-100 placeholder-slate-500 outline-none focus:ring-2 ${
    hasError ? "border-rose-500 focus:ring-rose-500/40" : "border-slate-700 focus:ring-indigo-500/40"
  }`;

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-sm text-rose-400">{message}</p>;
}

interface Props {
  onCreated: (shortUrl: ShortUrl) => void;
}

function ShortenForm({ onCreated }: Props) {
  const [url, setUrl] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [utm, setUtm] = useState(EMPTY_UTM);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Client errors appear after the first submit attempt (or once a field has input),
  // so the user isn't shouted at while still typing their first character.
  const clientErrors = useMemo(() => validate(url, customSlug, expiresAt), [url, customSlug, expiresAt]);
  const visibleErrors: FieldErrors = {
    ...(submitted ? clientErrors : {}),
    ...(!submitted && customSlug ? { customSlug: clientErrors.customSlug } : {}),
    ...serverErrors,
  };

  const destinationPreview = useMemo(() => previewDestination(url, utm), [url, utm]);
  const hasUtm = Object.values(utm).some((v) => v.trim());

  const clearServerError = (field: keyof FieldErrors) =>
    setServerErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });

  const reset = () => {
    setUrl("");
    setCustomSlug("");
    setExpiresAt("");
    setUtm(EMPTY_UTM);
    setSubmitted(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setFormError(null);
    setServerErrors({});
    if (Object.keys(clientErrors).length > 0) return;

    const payload: CreateShortUrlPayload = {
      url: url.trim(),
      customSlug: customSlug.trim() || undefined,
      // datetime-local has no zone; convert local time to an ISO (UTC) instant.
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
    };
    for (const [field] of UTM_KEYS) {
      if (utm[field].trim()) payload[field] = utm[field].trim();
    }

    setSubmitting(true);
    try {
      const created = await api.createShortUrl(payload);
      onCreated(created);
      reset();
    } catch (err) {
      if (err instanceof ApiError) {
        setServerErrors(err.fieldErrors as FieldErrors);
        if (Object.keys(err.fieldErrors).length === 0) setFormError(err.message);
        // Reveal advanced section if the error is in one of its fields.
        if (Object.keys(err.fieldErrors).some((k) => k !== "url")) setShowAdvanced(true);
      } else {
        setFormError("Unexpected error. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="url" className="mb-1 block text-sm font-medium text-slate-300">
          Long URL
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="url"
            type="url"
            inputMode="url"
            autoFocus
            placeholder="https://example.com/a/very/long/link?with=params"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              clearServerError("url");
            }}
            // Friendly: "example.com" becomes "https://example.com" on blur.
            onBlur={() => setUrl((v) => withDefaultScheme(v))}
            aria-invalid={!!visibleErrors.url}
            aria-describedby="url-error"
            className={inputClass(!!visibleErrors.url)}
          />
          <button
            type="submit"
            disabled={submitting}
            className="shrink-0 rounded-lg bg-indigo-600 px-5 py-2 font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Shortening…" : "Shorten"}
          </button>
        </div>
        <div id="url-error">
          <FieldError message={visibleErrors.url} />
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowAdvanced((v) => !v)}
        aria-expanded={showAdvanced}
        className="text-sm text-indigo-300 hover:text-indigo-200"
      >
        {showAdvanced ? "▾" : "▸"} Advanced options
        <span className="ml-1 text-slate-500">(custom slug, expiration, UTM)</span>
      </button>

      {showAdvanced && (
        <div className="space-y-5 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="customSlug" className="mb-1 block text-sm font-medium text-slate-300">
                Custom slug <span className="text-slate-500">(optional)</span>
              </label>
              <input
                id="customSlug"
                placeholder="summer-sale"
                value={customSlug}
                onChange={(e) => {
                  setCustomSlug(e.target.value.trim());
                  clearServerError("customSlug");
                }}
                aria-invalid={!!visibleErrors.customSlug}
                className={inputClass(!!visibleErrors.customSlug)}
              />
              <FieldError message={visibleErrors.customSlug} />
              {!visibleErrors.customSlug && (
                <p className="mt-1 text-xs text-slate-500">Leave empty for a random 8-character slug.</p>
              )}
            </div>

            <div>
              <label htmlFor="expiresAt" className="mb-1 block text-sm font-medium text-slate-300">
                Expires at <span className="text-slate-500">(optional, your local time)</span>
              </label>
              <input
                id="expiresAt"
                type="datetime-local"
                min={toLocalInputValue(new Date())}
                value={expiresAt}
                onChange={(e) => {
                  setExpiresAt(e.target.value);
                  clearServerError("expiresAt");
                }}
                aria-invalid={!!visibleErrors.expiresAt}
                className={`${inputClass(!!visibleErrors.expiresAt)} [color-scheme:dark]`}
              />
              <FieldError message={visibleErrors.expiresAt} />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXPIRY_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setExpiresAt(toLocalInputValue(new Date(Date.now() + preset.ms)))}
                    className="rounded-full border border-slate-700 px-2.5 py-0.5 text-xs text-slate-300 hover:border-indigo-500 hover:text-white"
                  >
                    {preset.label}
                  </button>
                ))}
                {expiresAt && (
                  <button
                    type="button"
                    onClick={() => setExpiresAt("")}
                    className="rounded-full px-2.5 py-0.5 text-xs text-slate-400 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-300">
              UTM parameters <span className="text-slate-500">(optional, for campaign tracking)</span>
            </legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {UTM_KEYS.map(([field, param, label, placeholder]) => (
                <div key={field}>
                  <label htmlFor={field} className="mb-1 block text-xs text-slate-400">
                    {label} <code className="text-slate-500">{param}</code>
                  </label>
                  <input
                    id={field}
                    placeholder={placeholder}
                    value={utm[field]}
                    onChange={(e) => {
                      setUtm((prev) => ({ ...prev, [field]: e.target.value }));
                      clearServerError(field);
                    }}
                    className={inputClass(!!visibleErrors[field])}
                  />
                  <FieldError message={visibleErrors[field]} />
                </div>
              ))}
            </div>
          </fieldset>

          {hasUtm && destinationPreview && (
            <div className="rounded-lg bg-slate-950 p-3 text-xs">
              <p className="mb-1 text-slate-400">Visitors will land on:</p>
              <p className="break-all font-mono text-emerald-300">{destinationPreview}</p>
            </div>
          )}
        </div>
      )}

      {formError && (
        <p role="alert" className="rounded-lg border border-rose-800 bg-rose-950/50 p-3 text-sm text-rose-300">
          {formError}
        </p>
      )}
    </form>
  );
}

export default ShortenForm;
