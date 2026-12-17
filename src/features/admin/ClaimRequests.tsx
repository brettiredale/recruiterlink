import Link from "next/link";
import { buttonClasses } from "@/components";
import { settleClaimRequest } from "@/features/account/actions";
import type { ClaimRequest } from "@/features/account/data";
import { Field, SubmitButton, inputClass } from "@/features/account/ui";
import { agencyPath } from "@/lib/routes";
import { adminDateTime } from "./AdminShell";

const linkClass = "font-semibold break-all text-indigo underline underline-offset-4";

/** Only web addresses become links: the sender typed this. */
function websiteHref(website: string): string | null {
  try {
    const url = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function Claim({ request }: { request: ClaimRequest }) {
  const id = `claim-${request.id}`;
  const href = request.website ? websiteHref(request.website) : null;
  // Picked in advance only when there is exactly one listing on their website.
  const onWebsite = request.matches.filter((m) => m.same_website);
  const picked = onWebsite.length === 1 ? onWebsite[0].slug : undefined;

  return (
    <li className="rounded-panel border-[1.5px] border-line-mid bg-white p-5 sm:p-9">
      <h3 className="mb-6 font-heading text-[clamp(1.5rem,2.6vw,2rem)] leading-tight font-extrabold tracking-[-0.03em] break-words">
        {request.agency_name ?? request.name}
      </h3>
      <dl className="mb-6 grid gap-x-10 gap-y-4 text-[17px] sm:grid-cols-2">
        <div>
          <dt className="text-[15px] text-muted">Sent by</dt>
          <dd className="font-semibold break-words">{request.name}</dd>
          <dd className="break-all">{request.email}</dd>
        </div>
        <div>
          <dt className="text-[15px] text-muted">Website they gave</dt>
          <dd>
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={linkClass}>
                {request.website}
              </a>
            ) : (
              (request.website ?? "None")
            )}
          </dd>
        </div>
        <div>
          <dt className="text-[15px] text-muted">Sent</dt>
          <dd className="font-semibold">{adminDateTime(request.created_at)}</dd>
        </div>
        <div>
          <dt className="text-[15px] text-muted">Account</dt>
          <dd className="font-semibold">
            {request.signed_in ? "Has signed in, so can be linked" : "Has not signed in yet, so cannot be linked"}
          </dd>
        </div>
      </dl>
      <form action={settleClaimRequest} className="flex flex-col gap-6">
        <input type="hidden" name="request_id" value={request.id} />
        {request.matches.length > 0 ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-base font-bold">Which listing is theirs?</legend>
            {request.matches.map((match) => (
              <div
                key={match.slug}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-btn border-[1.5px] border-line-control bg-white px-3.5 py-2.5 has-[:checked]:border-navy has-[:checked]:bg-lavender"
              >
                <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 text-base">
                  <input
                    type="radio"
                    name="slug"
                    value={match.slug}
                    defaultChecked={match.slug === picked}
                    className="size-5 shrink-0 accent-[#21174B]"
                  />
                  <span>
                    <span className="font-semibold">
                      {match.name}, {[match.city, match.country].filter(Boolean).join(", ")}
                    </span>
                    <span className="block text-[15px] text-muted">
                      {match.same_website ? "Same website" : `Same name, different website${match.website ? `: ${match.website}` : ""}`}
                      {match.managed ? ". Someone already manages it; this person would join them." : ""}
                    </span>
                  </span>
                </label>
                <Link href={agencyPath(match.slug)} target="_blank" className={linkClass}>
                  See listing
                </Link>
              </div>
            ))}
          </fieldset>
        ) : (
          <p className="text-[17px] text-muted">No published listing has this website or name.</p>
        )}
        <Field
          id={`${id}-other`}
          label={request.matches.length > 0 ? "Or a different listing" : "The listing"}
          hint={
            request.matches.length > 0
              ? "Paste the web address of the agency's page. Leave empty to use the choice above."
              : "Paste the web address of the agency's page. If it has none, the agency is not on the site yet."
          }
        >
          <input id={`${id}-other`} name="other_slug" type="text" autoCapitalize="none" spellCheck={false} maxLength={300} className={inputClass} />
        </Field>
        <Field
          id={`${id}-note`}
          label="Reason, if you turn it down"
          hint="Emailed to the person. Leave empty to turn it down without an email."
        >
          <textarea id={`${id}-note`} name="note" rows={2} maxLength={500} className={inputClass} />
        </Field>
        <div className="flex flex-wrap gap-3">
          <SubmitButton pendingLabel="Working…" name="decision" value="approve">
            Approve and link
          </SubmitButton>
          <button type="submit" name="decision" value="reject" className={buttonClasses("outline", "cursor-pointer")}>
            Turn it down
          </button>
        </div>
      </form>
    </li>
  );
}

/** Requests from people with a personal address to manage a listing. */
export function ClaimRequests({ requests }: { requests: ClaimRequest[] }) {
  return (
    <section id="claims" className="flex flex-col gap-6">
      <div>
        <h2 className="mb-2 font-heading text-[clamp(1.5rem,2.6vw,2rem)] leading-tight font-extrabold tracking-[-0.03em]">
          Claim requests ({requests.length})
        </h2>
        <p className="max-w-[720px] text-[17px] text-muted">
          These people signed in with a personal address such as Gmail, which does not prove where they work. Check with
          the agency before you approve: the person can then change the listing.
        </p>
      </div>
      {requests.length === 0 ? (
        <p className="rounded-panel bg-pale p-5 text-[17px] text-muted sm:p-9">No claim requests are waiting.</p>
      ) : (
        <ul className="flex flex-col gap-8">
          {requests.map((request) => (
            <Claim key={request.id} request={request} />
          ))}
        </ul>
      )}
    </section>
  );
}
