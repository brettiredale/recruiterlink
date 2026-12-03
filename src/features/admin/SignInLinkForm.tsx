"use client";

import { useActionState, useId, useState } from "react";
import { buttonClasses } from "@/components/ButtonLink";
import { Notice, SubmitButton, inputClass } from "@/features/account/ui";
import { makeSignInLink, type SignInLinkState } from "./sign-in-link-actions";

/** Asks for an address, then shows its one-time sign-in link to copy. */
export function SignInLinkForm() {
  const [state, action] = useActionState<SignInLinkState, FormData>(makeSignInLink, { step: "form" });
  const [copied, setCopied] = useState(false);
  const id = useId();

  if (state.step === "made") {
    return (
      <div key="made" className="flex flex-col gap-5">
        <Notice tone="success">
          Sign-in link made for <strong>{state.email}</strong>. Send it now: it works once and expires about an hour
          after it was made, like the emailed code.
        </Notice>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-link`} className="text-base font-bold">
            Sign-in link
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={`${id}-link`}
              readOnly
              value={state.link}
              onFocus={(event) => event.target.select()}
              className={`${inputClass} min-w-0 flex-1 font-mono text-[15px]`}
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(state.link);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
              className={buttonClasses("navy", "shrink-0 cursor-pointer !px-6 !py-3 !text-base")}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
        <p>
          <a href="" className="font-bold text-indigo underline underline-offset-4 hover:text-indigo-deep">
            Make another link
          </a>
        </p>
      </div>
    );
  }

  return (
    <form key="form" action={action} className="flex flex-col gap-4">
      {state.error ? <Notice tone="error">{state.error}</Notice> : null}
      <div className="flex max-w-[520px] flex-col gap-1.5">
        <label htmlFor={`${id}-email`} className="text-base font-bold">
          Their email address
        </label>
        <p id={`${id}-hint`} className="text-[15px] text-muted">
          Their work address at the agency&apos;s own domain, so the listing on that domain becomes theirs.
        </p>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="off"
          defaultValue={state.email ?? ""}
          required
          aria-describedby={`${id}-hint`}
          className={inputClass}
        />
      </div>
      <div>
        <SubmitButton pendingLabel="Making the link…">Make a sign-in link</SubmitButton>
      </div>
    </form>
  );
}
