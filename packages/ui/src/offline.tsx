import { useCallback, useEffect, useRef, useState } from "react";
import { useConvex, useMutation } from "convex/react";
import type { FunctionReference } from "convex/server";
import { WifiOff } from "lucide-react";

export const OFFLINE_MESSAGE = "You are offline. Changes are disabled until you reconnect.";

/** One shared flag lets every mutation wrapper see the latest state without 28 listeners. */
let currentOffline = false;

type ConvexConnection = {
  hasEverConnected: boolean;
  isWebSocketConnected: boolean;
};

type ConvexWithConnection = {
  connectionState?: () => ConvexConnection;
  subscribeToConnectionState?: (listener: (state: ConvexConnection) => void) => () => void;
};

function browserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function readConnection(convex: ConvexWithConnection): ConvexConnection {
  try {
    const state = convex.connectionState?.();
    return {
      hasEverConnected: state?.hasEverConnected === true,
      isWebSocketConnected: state?.isWebSocketConnected === true,
    };
  } catch {
    return { hasEverConnected: false, isWebSocketConnected: false };
  }
}

/**
 * Browser offline state plus Convex connection loss after a successful first
 * connect. Convex itself already retries `online`; this only drives the UI and
 * the mutation guard.
 */
export function useOffline(): boolean {
  const convex = useConvex() as ConvexWithConnection;
  const convexRef = useRef(convex);
  const [offBrowser, setOffBrowser] = useState(browserOffline);
  const [connection, setConnection] = useState(() => readConnection(convex));

  useEffect(() => {
    const update = () => setOffBrowser(browserOffline());
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    const client = convexRef.current;
    const update = () => setConnection(readConnection(client));
    update();
    if (typeof client.subscribeToConnectionState === "function") {
      const unsubscribe = client.subscribeToConnectionState(update);
      return () => unsubscribe?.();
    }
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const offline = offBrowser || (connection.hasEverConnected && !connection.isWebSocketConnected);
  currentOffline = offline;
  return offline;
}

/** Blocks Convex's in-memory replay queue while the device is offline. */
export function useOnlineMutation<Ref extends FunctionReference<"mutation">>(ref: Ref) {
  const mutate = useMutation(ref);
  return useCallback(
    async (...args: Parameters<typeof mutate>): Promise<Awaited<ReturnType<typeof mutate>>> => {
      if (currentOffline) throw new Error(OFFLINE_MESSAGE);
      return await mutate(...args);
    },
    [mutate],
  );
}

export function OfflineBanner({ offline }: { offline: boolean }) {
  if (!offline) return null;
  return (
    <div className="offline-banner" role="status" aria-live="polite">
      <WifiOff aria-hidden="true" className="size-4 shrink-0" />
      <div className="min-w-0">
        <p className="text-sm font-semibold">You are offline</p>
        <p className="text-xs text-muted-foreground">Changes are disabled until you reconnect.</p>
      </div>
    </div>
  );
}
