import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink } from "@/components";
import { AdminLoading, AdminShell, adminDateTime } from "@/features/admin/AdminShell";
import { getClaimRequests, getPendingSubmissions } from "@/features/account/data";
import { requireAdmin } from "@/features/admin/guard";
import { listAdminPosts, listApiKeys } from "@/features/blog/admin-data";
import { getListingStats, listingStatsQuery } from "@/features/admin/listing-stats";
import { adminBlogPath, adminConnectPath, adminListingsPath, adminNewPostPath, adminPostPath, reviewPath } from "@/lib/routes";

export const metadata: Metadata = { title: "Admin" };

function Tile({ title, children, href, cta }: { title: string; children: React.ReactNode; href: string; cta: string }) {
  return (
    <section className="flex flex-col rounded-panel border-[1.5px] border-line-mid bg-white p-6 sm:p-8">
      <h2 className="font-heading text-2xl font-extrabold tracking-[-0.03em]">{title}</h2>
      <div className="mt-3 flex-1 text-[17px] text-muted">{children}</div>
      <p className="mt-6">
        <ButtonLink href={href} variant="outline">
          {cta}
        </ButtonLink>
      </p>
    </section>
  );
}

async function Overview() {
  const account = await requireAdmin();
  const [posts, keys, submissions, claims, stats] = await Promise.all([
    listAdminPosts(),
    listApiKeys(),
    getPendingSubmissions(),
    getClaimRequests(),
    getListingStats(listingStatsQuery({})).catch(() => null),
  ]);
  const waiting = submissions ?? [];
  const claimCount = claims?.length ?? 0;
  const published = posts.filter((p) => p.status === "published").length;
  const drafts = posts.filter((p) => p.status === "draft");
  const liveKeys = keys.filter((k) => !k.revoked_at);
  const lastUsed = liveKeys.map((k) => k.last_used_at).filter(Boolean).sort().at(-1) ?? null;

  return (
    <AdminShell
      section="overview"
      title="Run RecruiterLink"
      email={account.email}
      actions={<ButtonLink href={adminNewPostPath} variant="primary-small">New blog post</ButtonLink>}
    >
      <div className="grid gap-6 md:grid-cols-2">
        <Tile title="Listings" href={adminListingsPath} cta="See every listing">
          {stats ? (
          <p>
            <strong className="text-navy">{stats.total.toLocaleString("en")}</strong> listings. In the last 30 days their
            cards were seen <strong className="text-navy">{stats.sum_views.toLocaleString("en")}</strong> times and clicked{" "}
            <strong className="text-navy">{stats.sum_clicks.toLocaleString("en")}</strong> times.
          </p>
          ) : (
            <p>Search every listing and see how often its card is seen and clicked.</p>
          )}
        </Tile>
        <Tile title="Blog" href={adminBlogPath} cta="Open the blog">
          <p>
            <strong className="text-navy">{published}</strong> published,{" "}
            <strong className="text-navy">{drafts.length}</strong> {drafts.length === 1 ? "draft" : "drafts"}.
          </p>
          {drafts.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1 text-base">
              {drafts.slice(0, 3).map((draft) => (
                <li key={draft.id} className="truncate">
                  Draft:{" "}
                  <Link href={adminPostPath(draft.id)} className="font-semibold text-indigo underline underline-offset-4">
                    {draft.title}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </Tile>
        <Tile title="Grokbot" href={adminConnectPath} cta={liveKeys.length ? "Manage the connection" : "Connect Grokbot"}>
          {liveKeys.length === 0 ? (
            <p>Not connected yet. Make a key and add RecruiterLink to Grok as a connector.</p>
          ) : (
            <p>
              {liveKeys.length} live {liveKeys.length === 1 ? "key" : "keys"}. Last used: {adminDateTime(lastUsed)}.
            </p>
          )}
        </Tile>
        <Tile title="New listings and claims" href={reviewPath} cta="Review them">
          {waiting.length === 0 ? (
            <p>No new listings are waiting. Listings that agencies send in appear here for you to publish or turn down.</p>
          ) : (
            <>
              <p>
                <strong className="text-navy">{waiting.length}</strong>{" "}
                {waiting.length === 1 ? "listing is" : "listings are"} waiting for you to publish or turn down.
              </p>
              <ul className="mt-3 flex flex-col gap-1 text-base">
                {waiting.slice(0, 3).map((submission) => (
                  <li key={submission.id} className="truncate font-semibold text-navy">
                    {submission.name}
                  </li>
                ))}
              </ul>
            </>
          )}
          {claims ? (
            <p className="mt-3">
              <strong className="text-navy">{claimCount}</strong>{" "}
              {claimCount === 1 ? "person is" : "people are"} waiting to be linked to a listing.
            </p>
          ) : null}
        </Tile>
      </div>
    </AdminShell>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Overview />
    </Suspense>
  );
}
