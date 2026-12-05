import type { ReactNode } from "react";

/** The main buttons of a screen, at the bottom, in reach of a thumb. Each is at least 44 px high. */
export function BottomBar({
  children,
  label = "Session controls",
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <nav className="bottombar" aria-label={label}>
      {children}
    </nav>
  );
}
