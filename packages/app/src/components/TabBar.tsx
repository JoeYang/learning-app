import { BottomBar } from "./BottomBar";
import { homeHash, libraryHash, progressHash } from "../route";

export type Tab = "today" | "library" | "progress";

const TABS: readonly { tab: Tab; label: string; href: () => string }[] = [
  { tab: "today", label: "Today", href: homeHash },
  { tab: "library", label: "Library", href: libraryHash },
  { tab: "progress", label: "Progress", href: progressHash },
];

/** The bottom bar of the three screens that are not a session: Today, Library and Progress. */
export function TabBar({ current }: { current: Tab }) {
  return (
    <BottomBar label="Tabs">
      {TABS.map(({ tab, label, href }) => (
        <a
          key={tab}
          className="tab"
          href={href()}
          aria-current={tab === current ? "page" : undefined}
        >
          {label}
        </a>
      ))}
    </BottomBar>
  );
}
