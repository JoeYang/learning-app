/**
 * Says that what the screen shows is the last copy saved on this phone (the catalog hook's
 * `fromCopy`: no signal, a timeout or signed out), so that stale progress is never taken for
 * fresh. The words are those of the Progress screen. Nothing when it is fresh.
 */
export function CopyNote({ fromCopy }: { fromCopy: boolean }) {
  if (!fromCopy) return null;
  return (
    <p className="notice notice--warn" role="status">
      Showing the last copy saved on this phone. The done counts may be out of
      date.
    </p>
  );
}
