import { UserButton } from "@clerk/react";
import { DownloadPage, TasksPage } from "@manager/ui";
import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from "@tanstack/react-router";
import { buildInfo } from "./buildInfo";
import { PreviewPage } from "./preview";
import { PwaUpdate } from "./pwa";
import { UpdateProvider, useUpdate } from "./update";

const accountAppearance = {
  variables: {
    colorPrimary: "#3d4fbf",
    colorBackground: "#fbfaf7",
    colorForeground: "#1c2130",
    colorBorder: "#e5e7eb",
    borderRadius: "0.85rem",
    fontFamily: "inherit",
  },
  elements: {
    avatarBox: "size-10 shrink-0",
    userButtonTrigger: "gap-2 rounded-xl p-0",
    userButtonOuterIdentifier: "text-sm font-medium",
    userButtonPopoverCard: "rounded-2xl",
  },
};

function Root() {
  return (
    <UpdateProvider>
      <Outlet />
      <PwaUpdate />
    </UpdateProvider>
  );
}

const rootRoute = createRootRoute({ component: Root });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => {
    const update = useUpdate();
    return (
      <TasksPage
        buildInfo={buildInfo}
        vapidPublicKey={import.meta.env.VITE_VAPID_PUBLIC_KEY}
        accountControl={
          <UserButton afterSignOutUrl="/" showName appearance={accountAppearance} />
        }
        update={{
          status: update.status,
          available: update.available,
          onCheck: update.check,
          onApply: update.apply,
        }}
      />
    );
  },
});

const downloadRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/download",
  component: () => (
    <DownloadPage deployEnv={import.meta.env.VITE_DEPLOY_ENV} />
  ),
});

const previewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/preview",
  component: PreviewPage,
});

// Account management moved into the Clerk popover in the menu drawer.
const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/profile",
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  downloadRoute,
  previewRoute,
  profileRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
