"use client";

import { useRef, type ReactNode } from "react";
import { Icon } from "./icons";

export function MobileMenu({ children }: { children: ReactNode }) {
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  function close() {
    if (details.current) details.current.open = false;
    summary.current?.focus();
  }
  return <details ref={details} className="p25-mobile-menu"
    onKeyDown={event => { if (event.key === "Escape" && details.current?.open) { event.preventDefault(); close(); } }}
    onClick={event => { if (event.target instanceof Element && event.target.closest("a")) close(); }}>
    <summary ref={summary} aria-label="Meniu"><Icon name="menu" /></summary>
    {children}
  </details>;
}
