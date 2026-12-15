"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";

export default function ProfileMenu({ name, email }: { name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const displayName = name.trim() || email.split("@")[0];
  const initial = displayName.charAt(0).toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="profile" ref={ref}>
      <button
        className="profile-button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="profile-avatar" aria-hidden>
          {initial}
        </span>
        <span className="profile-name">{displayName}</span>
        <span className="profile-caret" aria-hidden>
          ▾
        </span>
      </button>
      {open && (
        <div className="profile-menu" role="menu">
          <div className="profile-menu-head">
            <div className="profile-menu-name">{displayName}</div>
            <div className="profile-menu-email">{email}</div>
          </div>
          <button className="profile-menu-item" role="menuitem" onClick={() => signOut({ redirectTo: "/login" })}>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
