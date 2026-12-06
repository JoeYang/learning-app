import type { ReactNode } from "react";
import { TopBar } from "./TopBar";

/**
 * The frame every screen shares (Figure 1): the top bar, an optional step strip under it, the
 * body, and an optional bottom bar with the main buttons. `flush` removes the padding of the
 * body, for a screen that holds an item frame; on a desktop that screen fills the window
 * (`app--frame`, see the desktop layout in app.css).
 */
export function Screen({
  title,
  right,
  strip,
  bottom,
  flush = false,
  children,
}: {
  title: string;
  right?: ReactNode;
  strip?: ReactNode;
  bottom?: ReactNode;
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={flush ? "pp app app--frame" : "pp app"}>
      <TopBar title={title} right={right} />
      {strip}
      <main className={flush ? "body body--flush" : "body"}>{children}</main>
      {bottom}
    </div>
  );
}
