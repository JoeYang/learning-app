/**
 * Says that what the screen shows is the last copy saved on this phone (the catalog hook's
 * `fromCopy`: no signal, a timeout or signed out), so that stale progress is never taken for
 * fresh. Progress, the Library and the topic page all show this one note. Nothing when it is
 * fresh.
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
