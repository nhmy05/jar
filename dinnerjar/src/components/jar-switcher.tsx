"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { JarLogo } from "@/components/doodles";
import type { JarList } from "@/lib/jars";

export type CurrentJar = { id: string; name: string; isHome: boolean };

/**
 * The header title. It names the open jar; signed-in people with something to choose or delete
 * get a dropdown to switch jars. Everyone else sees a plain link home.
 */
export function JarSwitcher({ name, current, list, isOwner, disabled, onNew, onDelete, onRemove }: {
  name: string; current: CurrentJar | null; list: JarList | null; isOwner: boolean; disabled?: boolean;
  onNew: () => void; onDelete: () => void; onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const esc = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const canDelete = !!current && isOwner && !current.isHome;
  const isShared = !!current && !!list?.shared.some((jar) => jar.id === current.id);
  const show = !!list && !!current && (list.own.length + list.shared.length > 1 || canDelete || isShared);
  const title = <span className="brand-name">{name}</span>;

  if (!show) {
    return <Link className="brand" href="/" aria-label={`${name}, home`}><JarLogo />{title}<span className="brand-period">.</span></Link>;
  }

  const row = (id: string, label: string, detail: string) => {
    const here = id === current.id;
    return <li key={id}><Link href={id === list.homeId ? "/" : `/jar/${id}`} className={`jar-row${here ? " here" : ""}`} aria-current={here ? "page" : undefined} onClick={() => setOpen(false)}>
      <span>{label}</span><small>{detail}{here && <Icon name="check" size={13} />}</small>
    </Link></li>;
  };

  return <div className="jar-switcher" ref={box}>
    <Link className="brand-home" href="/" aria-label="Home"><JarLogo /></Link>
    <button className="brand brand-button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={`${name}. Switch jars`} disabled={disabled}>
      {title}<span className="brand-period">.</span><span className="brand-chevron" aria-hidden="true" />
    </button>
    {open && <div className="jar-menu">
      {list.own.length > 0 && <><h3>Yours</h3><ul>{list.own.map((jar) => row(jar.id, jar.name, `${jar.count} ${jar.count === 1 ? "dish" : "dishes"}`))}</ul></>}
      {list.shared.length > 0 && <><h3>Shared with you</h3><ul>{list.shared.map((jar) => row(jar.id, jar.name, jar.role === "edit" ? "Can edit" : "Can view"))}</ul></>}
      {list.canCreate && <button className="jar-menu-action new" onClick={() => { setOpen(false); onNew(); }}><Icon name="plus" size={15} />New jar</button>}
      {canDelete && <button className="jar-menu-action delete" onClick={() => { setOpen(false); onDelete(); }}>Delete this jar</button>}
      {isShared && <button className="jar-menu-action" onClick={() => { setOpen(false); onRemove(); }}>Remove from my list</button>}
    </div>}
  </div>;
}
