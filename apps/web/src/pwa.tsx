import { useEffect, useState } from "react";
import { useUpdate } from "./update";

/** Timed, top-anchored notice for a waiting service worker. About owns the durable status. */
export function PwaUpdate() {
  const update = useUpdate();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!update.available) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 12000);
    return () => window.clearTimeout(timer);
  }, [update.available]);

  if (!visible) return null;

  return (
    <div className="update-toast" role="status">
      <span className="update-toast-copy">
        <span className="update-toast-kicker">Update ready</span>
        <span className="update-toast-title">A new version of Manager is waiting.</span>
      </span>
      <button
        type="button"
        className="update-toast-action"
        onClick={() => {
          update.apply();
          setVisible(false);
        }}
      >
        Update
      </button>
      <button
        type="button"
        className="update-toast-dismiss"
        aria-label="Dismiss update"
        onClick={() => setVisible(false)}
      >
        ×
      </button>
    </div>
  );
}
