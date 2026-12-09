import { BottomBar } from "./BottomBar";
import { TABS, type Tab } from "../route";

/** The bottom bar of the three screens that are not a session: Home, Library and Progress. */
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
