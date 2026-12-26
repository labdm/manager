import { Show, SignInButton, useAuth, useClerk, useUser } from "@clerk/react";
import { useMutation } from "convex/react";
import type { ReactNode } from "react";
import { removePushSubscriptionRef } from "./homeApi";
import { localPushEndpoint, unsubscribeFromPush } from "./pushClient";
import { Shell } from "./Shell";
import type { BuildInfo } from "./MenuPages";
import type { UpdateControl } from "./shellTypes";

export function TasksPage({
  showDownloadsLink = true,
  buildInfo,
  vapidPublicKey,
  onManageAccount,
  accountControl,
  update,
}: {
  showDownloadsLink?: boolean;
  buildInfo?: BuildInfo;
  vapidPublicKey?: string;
  onManageAccount?: () => void;
  accountControl?: ReactNode;
  update?: UpdateControl;
}) {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const removePush = useMutation(removePushSubscriptionRef);

  if (isSignedIn) {
    return (
      <Shell
        profile={{
          name: user?.fullName || user?.username || null,
          email: user?.primaryEmailAddress?.emailAddress ?? null,
          imageUrl: user?.imageUrl ?? null,
        }}
        onSignOut={() => {
          void (async () => {
            try {
              const saved = await localPushEndpoint();
              const endpoint = saved ?? (await unsubscribeFromPush().catch(() => null));
              if (endpoint) {
                await removePush({ endpoint });
                if (saved) await unsubscribeFromPush().catch(() => undefined);
              }
            } catch {
              // Sign-out still proceeds. Dropping the saved endpoint is what stops delivery.
            }
            await signOut();
          })();
        }}
        onManageAccount={onManageAccount}
        accountControl={accountControl}
        buildInfo={buildInfo}
        vapidPublicKey={vapidPublicKey}
        update={update}
      />
    );
  }

  return (
    <main className="safe-page flex min-h-dvh flex-col gap-4 bg-background text-foreground">
      <div className="flex items-center justify-between">
        <p className="text-lg font-semibold">Manager</p>
        {showDownloadsLink ? <a href="/download">Downloads</a> : null}
      </div>
      <h1 className="text-2xl font-semibold">Home</h1>
      {!isLoaded ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      <Show when="signed-out">
        <section className="flex flex-col items-start gap-3 rounded-md border bg-card p-4">
          <p className="text-sm">Sign in to see your board.</p>
          <SignInButton mode="modal">
            <button
              type="button"
              className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
            >
              Sign in
            </button>
          </SignInButton>
        </section>
      </Show>
    </main>
  );
}
