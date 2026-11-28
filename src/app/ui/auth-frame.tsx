import type { ReactNode } from "react";
import { Icon } from "./icons";

export function AuthFrame({ children }: { children: ReactNode }) {
  return <main className="p25-auth">
    <div className="p25-auth-intro">
      <div className="p25-auth-brand"><span className="p25-brand-mark"><Icon name="building" size={25} /></span>P25</div>
      <h2>Administrare<br className="hidden sm:block" /> cu încredere.</h2>
    </div>
    <div className="p25-auth-panel">{children}</div>
  </main>;
}
