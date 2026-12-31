import { ClerkProvider, useAuth } from "@clerk/react";
import { AppErrorBoundary, GlobalErrorReporter } from "@manager/ui/errors";
import { RouterProvider } from "@tanstack/react-router";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { webConfigError } from "./config";
import { router } from "./router";
import { installSafeArea } from "./safeArea";
import { installZoomLock } from "./zoomLock";

installSafeArea();
installZoomLock();

const convexUrl = import.meta.env.VITE_CONVEX_URL;
const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const configError = webConfigError({ convexUrl, clerkPublishableKey });
const root = document.getElementById("root");
if (!root) throw new Error("Root element missing");

if (import.meta.env.DEV && window.location.pathname === "/preview") {
  void import("./preview").then(({ PreviewPage }) => {
    createRoot(root).render(<PreviewPage />);
  });
} else if (configError || !convexUrl || !clerkPublishableKey) {
  createRoot(root).render(
    <main className="shell">
      <h1>Manager</h1>
      <p>{configError ?? "Missing configuration"}</p>
    </main>,
  );
} else {
  const convex = new ConvexReactClient(convexUrl);
  createRoot(root).render(
    <StrictMode>
      <AppErrorBoundary>
        <GlobalErrorReporter>
          <ClerkProvider publishableKey={clerkPublishableKey} appearance={{ cssLayerName: "clerk" }}>
            <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
              <RouterProvider router={router} />
            </ConvexProviderWithClerk>
          </ClerkProvider>
        </GlobalErrorReporter>
      </AppErrorBoundary>
    </StrictMode>,
  );
}

requestAnimationFrame(() => document.documentElement.classList.add("boot-done"));
