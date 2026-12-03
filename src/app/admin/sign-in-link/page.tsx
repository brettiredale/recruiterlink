import type { Metadata } from "next";
import { Suspense } from "react";
import { Panel } from "@/features/account/AccountShell";
import { AdminLoading, AdminShell } from "@/features/admin/AdminShell";
import { SignInLinkForm } from "@/features/admin/SignInLinkForm";
import { requireAdmin } from "@/features/admin/guard";

export const metadata: Metadata = { title: "Sign-in links" };

async function SignInLinks() {
  const account = await requireAdmin();
  return (
    <AdminShell
      section="sign-in-link"
      title="Sign-in links"
      email={account.email}
      intro="For agencies whose company email holds back our sign-in codes (Microsoft 365 quarantine is the usual cause). Make a one-time link here and send it from your own mailbox."
    >
      <Panel
        title="Make a link"
        description="Only send a link to the address it was made for, and only when they asked for it. Anyone who opens the link signs in as that address."
      >
        <SignInLinkForm />
      </Panel>
    </AdminShell>
  );
}

export default function AdminSignInLinkPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <SignInLinks />
    </Suspense>
  );
}
