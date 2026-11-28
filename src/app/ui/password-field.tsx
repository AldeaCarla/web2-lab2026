"use client";

import { useId, useState, type ComponentProps } from "react";
import { Icon } from "./icons";

export function PasswordField({ label, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return <div className="p25-password">
    <label htmlFor={props.id ?? id}>{label}</label>
    <span className="p25-password-control">
      <input {...props} id={props.id ?? id} className="p25-field" type={visible ? "text" : "password"} />
      <button type="button" className="p25-password-toggle" aria-label={visible ? `Ascunde: ${label}` : `Afișează: ${label}`}
        aria-pressed={visible} onClick={() => setVisible(value => !value)}><Icon name={visible ? "hidden" : "eye"} size={19} /></button>
    </span>
  </div>;
}
