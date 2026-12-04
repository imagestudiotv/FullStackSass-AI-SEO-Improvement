"use client";

import { Pencil, Plus, Save, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeLikeSelect } from "@/components/ui/native-like-select";
import { Switch } from "@/components/ui/switch";
import { saveBlogProfile, setBlogTeamEngagement, type AdminBlogProfile } from "@/lib/admin/blog-profiles";

import { AdminStatus } from "../../_ui/status";

const ROLE_LABELS = { team: "RepGet team", partner: "Partner" } as const;
const FOUNDER_LABEL = "RepGet Founder";

/** The automatic engagement's on/off switch. */
export function EngagementSwitch({ enabled, activeProfiles, changed }: { enabled: boolean; activeProfiles: number; changed: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();

  function toggle(on: boolean) {
    start(async () => {
      const result = await setBlogTeamEngagement(on).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this. Try again.");
        return;
      }
      if (!result.ok) toast.error(result.error);
      else toast.success(result.data.enabled ? "Automatic engagement on" : "Automatic engagement off");
      router.refresh();
    });
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 space-y-1">
          <h2 id={`${id}-heading`} className="font-medium">
            Automatic engagement on new posts
          </h2>
          <p className="text-sm text-muted-foreground">
            When on, a post published for the first time gets an upvote from each active profile, one short comment from each (written by Claude,
            about $0.03-0.05 a post) and upvotes on each other&apos;s comments, spread over about half an hour. A translation published later adds
            nothing. Turning it off stops a run already under way at its next step.
          </p>
          {enabled && activeProfiles === 0 ? (
            <p className="text-sm font-medium text-warning">On, but no profile is active: nothing happens until one is.</p>
          ) : null}
          <p className="text-xs text-muted-foreground">{changed}</p>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch checked={enabled} onCheckedChange={toggle} disabled={pending} aria-describedby={`${id}-heading`} />
          {enabled ? "On" : "Off"}
        </label>
      </div>
    </section>
  );
}

/** The profiles, each with its edit form, and the form for a new one. */
export function ProfilesManager({ profiles, adminEmail }: { profiles: AdminBlogProfile[]; adminEmail: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  const nextOrder = profiles.reduce((max, profile) => Math.max(max, profile.sortOrder), 0) + 10;

  return (
    <section className="space-y-3" aria-label="Profiles">
      {profiles.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-6 text-sm text-muted-foreground sm:px-5">
          No profiles yet. Add one below, or run scripts/ops/blog-profiles-2026-12-02.mjs to create RepGet, Dumitru Culiuc and Image Studio.
        </p>
      ) : (
        <ul className="space-y-3">
          {profiles.map((profile) => (
            <li key={profile.id} className="rounded-xl border bg-card">
              {editing === profile.id ? (
                <ProfileForm profile={profile} adminEmail={adminEmail} onDone={() => setEditing(null)} />
              ) : (
                <div className="flex flex-wrap items-center gap-4 px-4 py-4 sm:px-5">
                  <Avatar url={profile.pictureUrl} />
                  <div className="min-w-0 flex-1 space-y-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {profile.name}
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{profile.founder ? FOUNDER_LABEL : ROLE_LABELS[profile.role]}</span>
                      <AdminStatus tone={profile.active ? "success" : "neutral"} label={profile.active ? "Active" : "Off"} />
                    </p>
                    <p className="text-muted-foreground wrap-anywhere">
                      /{profile.slug} · order {profile.sortOrder} · owner {profile.ownerEmail} · {profile.comments} comment{profile.comments === 1 ? "" : "s"}
                    </p>
                    {profile.linkUrl ? <p className="text-muted-foreground wrap-anywhere">Links to {profile.linkUrl}</p> : null}
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => setEditing(profile.id)}>
                    <Pencil aria-hidden="true" />
                    Edit
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-xl border bg-card">
        {editing === "new" ? (
          <ProfileForm adminEmail={adminEmail} nextOrder={nextOrder} onDone={() => setEditing(null)} />
        ) : (
          <div className="px-4 py-3 sm:px-5">
            <Button type="button" variant="outline" onClick={() => setEditing("new")}>
              <Plus aria-hidden="true" />
              Add a profile
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function Avatar({ url }: { url: string | null }) {
  if (!url) {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden="true">
        <UserRound className="size-5" />
      </span>
    );
  }
  // A preview of the address typed: any site path or https picture.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" width={40} height={40} className="size-10 shrink-0 rounded-full border object-cover" />;
}

function ProfileForm({
  profile,
  adminEmail,
  nextOrder = 0,
  onDone,
}: {
  profile?: AdminBlogProfile;
  adminEmail: string;
  nextOrder?: number;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();
  const [name, setName] = useState(profile?.name ?? "");
  const [slug, setSlug] = useState(profile?.slug ?? "");
  const [role, setRole] = useState<"team" | "partner">(profile?.role ?? "team");
  const [pictureUrl, setPictureUrl] = useState(profile?.pictureUrl ?? "");
  const [linkUrl, setLinkUrl] = useState(profile?.linkUrl ?? "");
  const [sortOrder, setSortOrder] = useState(String(profile?.sortOrder ?? nextOrder));
  const [active, setActive] = useState(profile?.active ?? true);
  const [founder, setFounder] = useState(profile?.founder ?? false);
  const [ownerEmail, setOwnerEmail] = useState(profile?.ownerEmail ?? adminEmail);
  const picturePreview = /^(\/[^/]|https:\/\/)/.test(pictureUrl.trim()) ? pictureUrl.trim() : null;

  function save() {
    start(async () => {
      const result = await saveBlogProfile({
        id: profile?.id,
        name,
        slug,
        role,
        founder,
        pictureUrl,
        linkUrl,
        sortOrder: Number(sortOrder),
        active,
        ownerEmail,
      }).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this. Try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(profile ? "Profile saved" : "Profile added");
      onDone();
      router.refresh();
    });
  }

  const field = "space-y-1.5";
  const label = "text-sm font-medium";
  const help = "text-xs text-muted-foreground";
  return (
    <form
      className="space-y-4 px-4 py-4 sm:px-5"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <h2 className="font-medium">{profile ? `Edit ${profile.name}` : "New profile"}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className={field}>
          <label htmlFor={`${id}-name`} className={label}>
            Name
          </label>
          <Input id={`${id}-name`} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
        </div>
        <div className={field}>
          <label htmlFor={`${id}-slug`} className={label}>
            Address name
          </label>
          <Input id={`${id}-slug`} value={slug} onChange={(event) => setSlug(event.target.value)} maxLength={60} required aria-describedby={`${id}-slug-help`} />
          <p id={`${id}-slug-help`} className={help}>
            Lower-case letters, digits and hyphens. Reserved for the profile&apos;s own page later (Growth Club).
          </p>
        </div>
        <div className={field}>
          <label htmlFor={`${id}-role`} className={label}>
            Label on its comments
          </label>
          <NativeLikeSelect
            id={`${id}-role`}
            value={role}
            onChange={(event) => setRole(event.target.value === "partner" ? "partner" : "team")}
            className="data-[size=default]:h-9"
          >
            <option value="team">RepGet team</option>
            <option value="partner">Partner</option>
          </NativeLikeSelect>
          <label className="flex items-center gap-3 pt-1 text-sm">
            <Switch checked={founder} onCheckedChange={setFounder} aria-describedby={`${id}-founder-help`} />
            Founder
          </label>
          <p id={`${id}-founder-help`} className={help}>
            On: its comments say &ldquo;{FOUNDER_LABEL}&rdquo; (in each language) instead of the label above. It still takes part as RepGet team.
          </p>
        </div>
        <div className={field}>
          <label htmlFor={`${id}-order`} className={label}>
            Order
          </label>
          <Input
            id={`${id}-order`}
            type="number"
            min={0}
            max={9999}
            step={1}
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            aria-describedby={`${id}-order-help`}
          />
          <p id={`${id}-order-help`} className={help}>
            Lowest first: the order they upvote and comment in.
          </p>
        </div>
        <div className={field}>
          <label htmlFor={`${id}-picture`} className={label}>
            Picture
          </label>
          <div className="flex items-center gap-3">
            <Avatar url={picturePreview} />
            <Input
              id={`${id}-picture`}
              value={pictureUrl}
              onChange={(event) => setPictureUrl(event.target.value)}
              placeholder="/images/blog-profiles/name.webp"
              aria-describedby={`${id}-picture-help`}
            />
          </div>
          <p id={`${id}-picture-help`} className={help}>
            A path on this site or an https address. Shown round, small, next to the name.
          </p>
        </div>
        <div className={field}>
          <label htmlFor={`${id}-link`} className={label}>
            Link
          </label>
          <Input
            id={`${id}-link`}
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            placeholder="https://www.example.com"
            aria-describedby={`${id}-link-help`}
          />
          <p id={`${id}-link-help`} className={help}>
            Where the name leads (its website for now). Another site opens in a new tab.
          </p>
        </div>
        <div className={field}>
          <label htmlFor={`${id}-owner`} className={label}>
            Owner account (email)
          </label>
          <Input
            id={`${id}-owner`}
            type="email"
            value={ownerEmail}
            onChange={(event) => setOwnerEmail(event.target.value)}
            aria-describedby={`${id}-owner-help`}
          />
          <p id={`${id}-owner-help`} className={help}>
            An existing account the profile acts as; yours by default. That account&apos;s own upvotes and comments stay separate.
          </p>
        </div>
        <div className={field}>
          <span className={label}>Status</span>
          <label className="flex items-center gap-3 pt-1 text-sm">
            <Switch checked={active} onCheckedChange={setActive} />
            {active ? "Active: takes part in new posts" : "Off: its comments stay, it does nothing new"}
          </label>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          <Save aria-hidden="true" />
          {pending ? "Saving…" : profile ? "Save" : "Add profile"}
        </Button>
      </div>
    </form>
  );
}
