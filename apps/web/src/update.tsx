import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { buildInfo } from "./buildInfo";
import { isNewerBuild } from "./versionCheck";

type UpdateStatus = "idle" | "checking" | "available" | "up-to-date" | "unavailable";

type RemoteBuild = { version?: string; sha?: string };

type UpdateValue = {
  status: UpdateStatus;
  available: boolean;
  check: () => Promise<void>;
  apply: () => void;
};

const UpdateContext = createContext<UpdateValue | null>(null);

/** Owns the one service-worker registration shared by the update toast and About. */
export function UpdateProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<UpdateStatus>("idle");
  const [available, setAvailable] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadOnControl = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      setStatus("unavailable");
      return;
    }

    let cancelled = false;
    void navigator.serviceWorker.register("/sw.js").then(
      (registration) => {
        if (cancelled) return;
        registrationRef.current = registration;
        const waiting = Boolean(registration.waiting);
        setAvailable(waiting);
        if (waiting) setStatus("available");
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              setAvailable(true);
              setStatus("available");
            }
          });
        });
      },
      () => {
        if (!cancelled) setStatus("unavailable");
      },
    );

    const onController = () => {
      if (reloadOnControl.current) window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onController);
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onController);
    };
  }, []);

  const check = useCallback(async () => {
    setStatus("checking");

    let remote: RemoteBuild | null = null;
    try {
      const response = await fetch(`/version.json?check=${Date.now()}`, {
        cache: "no-store",
      });
      if (response.ok) remote = (await response.json()) as RemoteBuild;
    } catch {
      remote = null;
    }

    let serviceWorkerAvailable = "serviceWorker" in navigator;
    let waiting = false;
    if (serviceWorkerAvailable) {
      try {
        const registration =
          registrationRef.current ??
          (await navigator.serviceWorker.getRegistration()) ??
          (await navigator.serviceWorker.register("/sw.js"));
        registrationRef.current = registration;
        await registration.update();
        waiting = Boolean(registration.waiting);
      } catch {
        serviceWorkerAvailable = false;
      }
    }

    const newer = isNewerBuild(buildInfo, remote) || waiting;
    setAvailable(newer);
    setStatus(
      newer ? "available" : remote || serviceWorkerAvailable ? "up-to-date" : "unavailable",
    );
  }, []);

  const apply = useCallback(() => {
    const worker = registrationRef.current?.waiting;
    if (!worker) {
      // A version.json mismatch without a waiting worker still means new assets
      // are on the server. A network-first navigation picks them up.
      window.location.reload();
      return;
    }
    reloadOnControl.current = true;
    worker.postMessage("SKIP_WAITING");
  }, []);

  const value = useMemo(() => ({ status, available, check, apply }), [status, available, check, apply]);
  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export function useUpdate(): UpdateValue {
  const value = useContext(UpdateContext);
  if (!value) throw new Error("useUpdate must be used inside UpdateProvider");
  return value;
}
