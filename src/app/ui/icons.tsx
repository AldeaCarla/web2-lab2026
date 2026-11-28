import type { ReactNode } from "react";

const paths = {
  building: <><path d="M3 21h18M6 21V7l6-4 6 4v14M10 21v-4h4v4"/><path d="M9 10h1m4 0h1m-6 4h1m4 0h1"/></>,
  home: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  upload: <><path d="M12 16V3m-4 4 4-4 4 4M4 15v5h16v-5"/></>,
  compare: <path d="M3 7h16m-4-4 4 4-4 4m6 6H5m4-4-4 4 4 4"/>,
  chart: <><path d="M3 3v18h18M8 16v-4m5 4V7m5 9V4"/></>,
  file: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></>,
  users: <><circle cx="10" cy="8" r="3"/><path d="M4 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m2 3a4 4 0 0 1 2 4v2"/></>,
  shield: <><path d="M12 22c5-2 8-6 8-11V5l-8-3-8 3v6c0 5 3 9 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
  key: <><circle cx="8" cy="15" r="4"/><path d="m11 12 8-8m-2 2 3 3m-6 0 2 2"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  arrow: <path d="M5 12h14m-5-5 5 5-5 5"/>,
  down: <path d="M12 4v15m-5-5 5 5 5-5"/>,
  up: <path d="M12 20V5m-5 5 5-5 5 5"/>,
  eye: <><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
  hidden: <><path d="M3 3l18 18M10 6c6-1 10 4 12 6a18 18 0 0 1-3 3M15 18c-6 2-11-3-13-6a18 18 0 0 1 5-4"/></>,
  logout: <path d="M11 4H4v16h7m3-8h8m-4-4 4 4-4 4"/>,
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof paths;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
