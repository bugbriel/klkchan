"use client";
// Menú de tres puntos con las acciones secundarias de una publicación o un comentario.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useI18n } from "@/lib/i18n-client";
import Icon, { type IconName } from "./Icon";

export type MenuAction = { label: string; icon: IconName; run: () => void; danger?: boolean };

export default function ActionMenu({ label, actions }: { label: string; actions: (MenuAction | false | null | undefined | "")[] }) {
  const { t } = useI18n();
  const items = actions.filter((a): a is MenuAction => !!a);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  const entries = () => Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
  useEffect(() => {
    if (!open) return;
    entries()[0]?.focus();
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function close() { setOpen(false); trigger.current?.focus(); }

  function keys(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key === "Tab") { setOpen(false); return; }
    const list = entries(), at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowDown" ? at + 1 : event.key === "ArrowUp" ? at - 1 : event.key === "Home" ? 0 : event.key === "End" ? list.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    list[(next + list.length) % list.length]?.focus();
  }

  if (!items.length) return null;
  return (
    <div className="action-menu" ref={root} onKeyDown={keys}>
      <button ref={trigger} type="button" className="action-menu-trigger" aria-label={label} title={t("Más opciones")}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(o => !o)}>
        <Icon name="more" width={20} height={20} />
      </button>
      {open && (
        <div id={id} role="menu" aria-label={label} className="action-menu-list">
          {items.map(a => (
            <button key={a.label} type="button" role="menuitem" tabIndex={-1} className={a.danger ? "is-danger" : undefined}
              onClick={() => { close(); a.run(); }}>
              <Icon name={a.icon} width={18} height={18} />{a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
