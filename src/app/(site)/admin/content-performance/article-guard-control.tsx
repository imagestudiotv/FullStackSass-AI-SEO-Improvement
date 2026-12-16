"use client";

import { Loader2 } from "lucide-react";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addArticleGuardWebsite,
  removeArticleGuardWebsite,
  setArticleGuardMode,
  type ArticleGuardControl as Control,
  type ArticleGuardMatch,
  type ArticleGuardWebsite,
} from "@/lib/admin/article-guard";
import type { GuardMode } from "@/lib/articles/article-guard";
import { cn } from "@/lib/utils";

const OPTIONS: { mode: GuardMode; title: string; detail: string }[] = [
  { mode: "off", title: "Off", detail: "Articles are written as before, on every website." },
  { mode: "chosen", title: "Chosen websites", detail: "Only the websites in the list below. With an empty list, no website." },
  { mode: "all", title: "All websites", detail: "Every website of every customer, new ones too." },
];
const FAILED = "The server did not finish this. Reload the page to see what is saved, then try again.";

const nameOf = (site: ArticleGuardWebsite) => (site.brandName && site.brandName !== site.domain ? `${site.domain} (${site.brandName})` : site.domain);

/** The setting in force, in one sentence. */
function inForce({ mode, websites }: Control): string {
  if (mode === "off") return "Off. No website uses it.";
  if (mode === "all") return "On for all websites.";
  if (!websites.length) return "Set to chosen websites, but the list is empty: no website uses it yet. Add one below.";
  return `On for ${websites.length} chosen ${websites.length === 1 ? "website" : "websites"}.`;
}

/**
 * Admin -> Content performance: the "Safer articles" setting. An option is
 * picked first and applied by its own button: the arrow keys move through a
 * radio group one option at a time, and passing over one must not save it.
 * What is shown as in force is always the server's last answer.
 */
export function ArticleGuardControl({ initial }: { initial: Control }) {
  const id = useId();
  const [control, setControl] = useState(initial);
  const [picked, setPicked] = useState<GuardMode>(initial.mode);
  const [confirming, setConfirming] = useState(false);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<ArticleGuardMatch[]>([]);
  const [modeError, setModeError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  /** What is being saved: "mode", "add" or a website's id. */
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const stateRef = useRef<HTMLParagraphElement>(null);
  const applyRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLHeadingElement>(null);

  function apply(mode: GuardMode) {
    setModeError(null);
    setBusy("mode");
    start(async () => {
      const result = await setArticleGuardMode(mode).catch(() => null);
      if (!result?.ok) {
        setModeError(result && !result.ok ? result.error : FAILED);
        return;
      }
      setControl(result.data);
      setPicked(result.data.mode);
      setConfirming(false);
      toast.success("Safer articles: saved");
      // The button that was pressed is gone or disabled now; the keyboard continues from the new state.
      stateRef.current?.focus();
    });
  }

  function add(value: string) {
    setListError(null);
    setBusy("add");
    start(async () => {
      const result = await addArticleGuardWebsite(value).catch(() => null);
      if (!result?.ok) {
        setListError(result && !result.ok ? result.error : FAILED);
        return;
      }
      if (result.data.status === "choose") {
        setMatches(result.data.matches);
        return;
      }
      setControl(result.data.control);
      setMatches([]);
      setQuery("");
      toast.success(result.data.status === "added" ? `${result.data.domain} added` : `${result.data.domain} is already on the list`);
      listRef.current?.focus();
    });
  }

  function remove(site: ArticleGuardWebsite) {
    setListError(null);
    setBusy(site.id);
    start(async () => {
      const result = await removeArticleGuardWebsite(site.id).catch(() => null);
      if (!result?.ok) {
        setListError(result && !result.ok ? result.error : FAILED);
        return;
      }
      setControl(result.data);
      toast.success(`${site.domain} removed`);
      listRef.current?.focus();
    });
  }

  function submitWebsite(event: FormEvent) {
    event.preventDefault();
    add(query);
  }

  const working = (what: string) => pending && busy === what;
  const changed = control.updatedAt
    ? `Last changed ${control.updatedAt.toISOString().slice(0, 16).replace("T", " ")} UTC${control.updatedBy ? ` by ${control.updatedBy}` : ""}`
    : "Never changed: off by default";

  return (
    <div className="space-y-6 text-sm" aria-busy={pending}>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="font-medium">What it does for new articles</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Keeps other sellers&apos; names and prices out.</li>
            <li>Looks up the customer&apos;s own offers and uses them.</li>
            <li>Checks the finished article and shows every open point to the reviewer.</li>
          </ul>
        </div>
        <div>
          <h3 className="font-medium">What it does not do</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>It changes no existing article and no planned topic.</li>
            <li>It approves nothing automatically.</li>
            <li>It leaves the limits on AI spending as they are.</li>
          </ul>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <p ref={stateRef} tabIndex={-1} className="rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="font-medium">Now: </span>
            {inForce(control)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]">{changed}</p>
        </div>

        <fieldset disabled={pending} className="min-w-0">
          <legend className="mb-2 font-medium">Use safer articles on</legend>
          <div className="grid gap-2 md:grid-cols-3">
            {OPTIONS.map((option) => (
              <label
                key={option.mode}
                className={cn(
                  "flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors motion-reduce:transition-none",
                  "hover:bg-muted/40 has-focus-visible:ring-2 has-focus-visible:ring-ring has-disabled:cursor-not-allowed has-disabled:opacity-60",
                  picked === option.mode && "border-primary/50 bg-primary/5",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-mode`}
                  value={option.mode}
                  checked={picked === option.mode}
                  onChange={() => {
                    setPicked(option.mode);
                    setConfirming(false);
                    setModeError(null);
                  }}
                  aria-labelledby={`${id}-${option.mode}`}
                  aria-describedby={`${id}-${option.mode}-detail`}
                  className="mt-0.5 size-4 shrink-0 accent-primary outline-none"
                />
                <span className="min-w-0">
                  <span id={`${id}-${option.mode}`} className="block font-medium">
                    {option.title}
                  </span>
                  <span id={`${id}-${option.mode}-detail`} className="block text-xs text-muted-foreground">
                    {option.detail}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {confirming ? (
          <div role="group" aria-labelledby={`${id}-confirm`} className="space-y-3 rounded-lg border border-primary/50 bg-primary/5 p-4">
            <div className="space-y-1">
              <p id={`${id}-confirm`} className="font-medium">
                Turn on safer articles for all websites?
              </p>
              <p id={`${id}-confirm-detail`} className="text-muted-foreground">
                Every article that starts from now on, for every customer, is written and checked this way. Articles already being written are not
                affected.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={pending} onClick={() => apply("all")} aria-describedby={`${id}-confirm-detail`}>
                {working("mode") ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
                {working("mode") ? "Saving" : "Turn on for all websites"}
              </Button>
              <Button
                type="button"
                variant="outline"
                autoFocus
                disabled={pending}
                aria-describedby={`${id}-confirm ${id}-confirm-detail`}
                onClick={() => {
                  setConfirming(false);
                  setModeError(null);
                  applyRef.current?.focus();
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
        {/* Stays in the page during the confirmation, so Cancel can return the keyboard to it. */}
        <Button
          ref={applyRef}
          type="button"
          className={cn(confirming && "sr-only")}
          tabIndex={confirming ? -1 : undefined}
          aria-hidden={confirming || undefined}
          disabled={pending || picked === control.mode}
          onClick={() => (picked === "all" ? setConfirming(true) : apply(picked))}
        >
          {working("mode") ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
          {working("mode") ? "Saving" : "Save"}
        </Button>
        {modeError ? (
          <p role="alert" className="text-destructive">
            {modeError}
          </p>
        ) : null}
      </div>

      <div className="space-y-3 border-t pt-5">
        <div>
          <h3 ref={listRef} tabIndex={-1} className="rounded font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Chosen websites ({control.websites.length})
          </h3>
          <p className="text-xs text-muted-foreground">
            {control.mode === "chosen"
              ? "Changes to this list are saved at once."
              : control.mode === "all"
                ? "Not needed while all websites use it. The list is kept for later."
                : "Not used while the setting is off. The list is kept for later."}
          </p>
        </div>

        {control.websites.length ? (
          <ul className="divide-y rounded-lg border">
            {control.websites.map((site) => (
              <li key={site.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-medium">{site.domain}</span>
                  {site.brandName && site.brandName !== site.domain ? <span className="block text-xs text-muted-foreground">{site.brandName}</span> : null}
                </span>
                <Button type="button" variant="outline" disabled={pending} onClick={() => remove(site)} aria-label={`Remove ${nameOf(site)}`}>
                  {working(site.id) ? "Removing" : "Remove"}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No website chosen yet.</p>
        )}

        <form onSubmit={submitWebsite} className="max-w-xl space-y-1.5">
          <Label htmlFor={`${id}-website`}>Add a website</Label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={`${id}-website`}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setMatches([]);
                setListError(null);
              }}
              placeholder="shop.example"
              maxLength={2000}
              required
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={pending}
              aria-invalid={listError ? true : undefined}
              aria-describedby={`${id}-website-hint`}
              className="min-w-0 flex-1 basis-48"
            />
            <Button type="submit" variant="outline" disabled={pending || !query.trim()}>
              {working("add") ? "Adding" : "Add"}
            </Button>
          </div>
          <p id={`${id}-website-hint`} className="text-xs text-muted-foreground">
            The domain, any address on the website, or the website&apos;s id.
          </p>
        </form>

        <div role="status">
          {matches.length ? (
            <div className="max-w-xl space-y-2 rounded-lg border p-3">
              <p className="font-medium">More than one website has this address. Choose which one to add:</p>
              <ul className="space-y-2">
                {matches.map((match) => (
                  <li key={match.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {nameOf(match)}
                      <span className="block text-xs text-muted-foreground">
                        Workspace: {match.workspace ?? "unknown"} · id {match.id}
                      </span>
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pending}
                      onClick={() => add(match.id)}
                      aria-label={`Add ${nameOf(match)}, workspace ${match.workspace ?? "unknown"}`}
                    >
                      Add
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        {listError ? (
          <p role="alert" className="text-destructive">
            {listError}
          </p>
        ) : null}
      </div>
    </div>
  );
}
