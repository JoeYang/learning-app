/**
 * Says that what the screen shows is the copy saved on this phone (the catalog hook's
 * `fromCopy`: no signal, a timeout or signed out), so that stale progress is never taken for
 * fresh. Nothing when it is fresh.
 */
export function CopyNote({ fromCopy }: { fromCopy: boolean }) {
  if (!fromCopy) return null;
  return (
    <p className="notice notice--warn" role="status">
      Shown from the copy saved on this phone: it may be out of date.
    </p>
  );
}
