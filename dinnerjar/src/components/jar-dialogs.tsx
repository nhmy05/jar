"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { JAR_NAME_MAX } from "@/lib/jars";

const message = (problem: unknown) => (problem instanceof Error ? problem.message : "Something slipped. Let’s try that again.");

export function NewJarForm({ onCreate }: { onCreate: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) { setError("A jar needs a name. What will you call it?"); return; }
    setSaving(true);
    setError("");
    try { await onCreate(name.trim()); }
    catch (problem) { setError(message(problem)); setSaving(false); }
  }

  return <>
    <h2 id="new-jar-title" className="add-title">Start a new jar</h2>
    <form className="dish-form" onSubmit={submit} noValidate aria-busy={saving}>
      <div className="field-group">
        <label htmlFor="jar-name">Jar name</label>
        <input id="jar-name" data-autofocus type="text" maxLength={JAR_NAME_MAX} placeholder="e.g. weekend baking" value={name} onChange={(event) => setName(event.target.value)} disabled={saving} autoComplete="off" required />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="button button-primary submit-dish" disabled={saving}><Icon name={saving ? "refresh" : "plus"} className={saving ? "spin" : ""} size={18} />Start this jar</button>
    </form>
  </>;
}

/** "Are you sure?" for deleting your jar, or taking a shared one off your list. */
export function ConfirmJar({ title, text, action, onConfirm, onCancel }: { title: string; text: string; action: string; onConfirm: () => Promise<void>; onCancel: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <>
    <h2 id="confirm-jar-title">{title}</h2>
    <p className="dialog-description">{text}</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="confirm-actions">
      <button className="button button-secondary" data-autofocus onClick={onCancel} disabled={busy}>Keep it</button>
      <button className="button button-danger" disabled={busy} onClick={() => { setBusy(true); setError(""); onConfirm().catch((problem) => { setError(message(problem)); setBusy(false); }); }}>{action}</button>
    </div>
  </>;
}
