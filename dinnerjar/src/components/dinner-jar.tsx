"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { topSpot, type JarPhase } from "@/components/jar-illustration";
import { FOLD_SECONDS, type FoldMotion } from "@/components/folding-note";
import { PILE } from "@/lib/pile";
import { loadNoteFont } from "@/lib/note-layout";
import { NoteName } from "@/components/note-name";
import { JarView } from "@/components/jar-view";
import { Dialog } from "@/components/dialog";
import { ShareDialog } from "@/components/share-dialog";
import { AccountButton } from "@/components/account-button";
import { DishForm, type NewDish } from "@/components/dish-form";
import { DishCollection } from "@/components/dish-collection";
import { Doodles } from "@/components/doodles";
import { JarSwitcher, type CurrentJar } from "@/components/jar-switcher";
import { ConfirmJar, NewJarForm } from "@/components/jar-dialogs";
import { jarHeaders } from "@/lib/jar-headers";
import { DEFAULT_JAR_NAME, type JarList } from "@/lib/jars";
import { Icon } from "@/components/icons";
import { MAX_DISHES, isWebUrl, type Dish } from "@/lib/dishes";

type Modal = "add" | "edit" | "collection" | "picked" | "help" | "share" | "new-jar" | "delete-jar" | "remove-jar" | null;

/* a message to show after moving to another page, e.g. once a jar is deleted */
const NOTICE_KEY = "dinnerjar-notice";

/* if the motion can't run (no WebGL, script failed to load), carry on anyway */
const MOTION_SAFETY_MS = FOLD_SECONDS * 1000 + 4000;

async function apiRequest<T>(url: string, init?: RequestInit, jar: Record<string, string> = {}): Promise<T> {
  const headers = new Headers(init?.headers);
  for (const [name, value] of Object.entries(jar)) headers.set(name, value);
  const response = await fetch(url, { cache: "no-store", credentials: "same-origin", ...init, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something slipped. Let’s try that again.");
  return data as T;
}

/** jarKey: opened from a share link (/j/<key>). jarId: picked from the title dropdown (/jar/<id>). Neither: the home page. */
export function DinnerJar({ jarKey, jarId }: { jarKey?: string; jarId?: string }) {
  const router = useRouter();
  const [jar, setJar] = useState<CurrentJar | null>(null);
  const [jarList, setJarList] = useState<JarList | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  /** what this visitor may do: view = look and pick, edit = also add and change, owner = also remove */
  const [role, setRole] = useState<"view" | "edit" | "owner">("view");
  const isOwner = role === "owner";
  const canEdit = role !== "view";
  const api = <T,>(url: string, init?: RequestInit) => apiRequest<T>(url, init, jarHeaders(jarKey, jarId));
  /** the most dishes this jar holds (never shown) */
  const [max, setMax] = useState(MAX_DISHES);
  /** signed in, but without a jar of their own yet */
  const [canStart, setCanStart] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingDish, setSavingDish] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [actionError, setActionError] = useState("");
  const [reload, setReload] = useState(0);
  const [phase, setPhase] = useState<JarPhase>("idle");
  const [modal, setModal] = useState<Modal>(null);
  const [selected, setSelected] = useState<Dish | null>(null);
  /** the note open for editing, from My dishes */
  const [editing, setEditing] = useState<Dish | null>(null);
  const [motion, setMotion] = useState<FoldMotion | null>(null);
  /** the top note is out of the jar: in the air, or open in the picked popup */
  const [outOfJar, setOutOfJar] = useState(false);
  /** the picked note just unfolded out of the jar, so its popup shows without its own unfold */
  const [freshPull, setFreshPull] = useState(false);
  const afterMotion = useRef<(() => void) | null>(null);
  const midMotion = useRef<(() => void) | null>(null);
  /** runs once the flying note has drawn its first frame, so nothing blinks out before it shows */
  const readyMotion = useRef<(() => void) | null>(null);
  /** the popup is open but its note card waits for the flying note to land on it */
  const [arriving, setArriving] = useState(false);
  /** the picked popup is mounted early (while the note is still rising) so the heavy first
      render (photo, custom font) is done before the reveal, instead of blocking it */
  const [prewarm, setPrewarm] = useState(false);
  const [toast, setToast] = useState("");
  const [toastTone, setToastTone] = useState<"ok" | "removed">("ok");
  const [announcement, setAnnouncement] = useState("");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const busy = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ dishes: Dish[]; role?: "view" | "edit" | "owner"; max?: number; canStart?: boolean; jar?: CurrentJar }>("/api/dishes", { signal: controller.signal }, jarHeaders(jarKey, jarId))
      .then((data) => { setDishes(data.dishes); setRole(data.role ?? "view"); setMax(data.max ?? MAX_DISHES); setCanStart(!!data.canStart); setJar(data.jar ?? null); setConnectionError(""); })
      .catch((error) => { if (error.name !== "AbortError") setConnectionError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reload, jarKey, jarId]);

  /* the title dropdown's list; fetched again when this jar or its count changes. Guests get an empty one. */
  useEffect(() => {
    const controller = new AbortController();
    apiRequest<JarList>("/api/jars", { signal: controller.signal })
      /* a request cancelled halfway can come back empty: ignore it */
      .then((data) => { if (!controller.signal.aborted && data.own && data.shared) setJarList(data); })
      .catch(() => {});
    return () => controller.abort();
  }, [reload, dishes.length]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const notice = sessionStorage.getItem(NOTICE_KEY);
        if (!notice) return;
        sessionStorage.removeItem(NOTICE_KEY);
        setToastTone("removed");
        setToast(notice);
      } catch {}
    });
    return () => cancelAnimationFrame(id);
  }, []);

  /* the pick error gives the counter its spot back after a few seconds */
  useEffect(() => {
    if (!actionError) return;
    const timeout = setTimeout(() => setActionError(""), 6000);
    return () => clearTimeout(timeout);
  }, [actionError]);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(timeout);
  }, [toast]);

  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  /* fetch the note font (and any accented letters in the jar) early, so the first pull is ready */
  useEffect(() => { if (dishes.length) void loadNoteFont(dishes.map((dish) => dish.name).join(" ")); }, [dishes]);

  function later(callback: () => void, delay: number) {
    timers.current.push(setTimeout(callback, delay));
  }

  /** Play the fold motion, then run `then` once (when it ends, or after a safety wait). */
  function playMotion(mode: FoldMotion["mode"], name: string, spotIndex: number, then: () => void, halfway?: () => void, from?: FoldMotion["from"], photoUrl?: string | null, onReady?: () => void, hasLink?: boolean) {
    let ran = false, midRan = false, readyRan = false;
    const ready = () => { if (readyRan) return; readyRan = true; readyMotion.current = null; onReady?.(); };
    const mid = () => { if (midRan) return; midRan = true; midMotion.current = null; halfway?.(); };
    const finish = () => { if (ran) return; ran = true; ready(); mid(); afterMotion.current = null; setMotion(null); then(); };
    afterMotion.current = finish;
    midMotion.current = mid;
    readyMotion.current = ready;
    setMotion({ mode, name, photoUrl, hasLink, spot: PILE[spotIndex], from });
    later(finish, MOTION_SAFETY_MS);
  }

  /* leaving My dishes (or its edit form) forgets which note was being edited; done while rendering, not in an effect */
  const [lastModal, setLastModal] = useState<Modal>(modal);
  if (modal !== lastModal) {
    setLastModal(modal);
    if (modal !== "edit" && modal !== "collection") setEditing(null);
  }

  function closeModal() {
    if (savingDish) return;
    if (modal === "picked") putBack();
    else if (modal === "edit") setModal("collection");
    else if (phase === "idle") setModal(null);
  }

  async function startJar() {
    if (starting) return;
    setStarting(true);
    setStartError("");
    try {
      await api<{ id: string }>("/api/jar", { method: "POST" });
      setSelected(null);
      setLoading(true);
      setReload((value) => value + 1);
      setToastTone("ok");
      setToast("Your jar is ready.");
    } catch (error) {
      setStartError(error instanceof Error ? error.message : "Couldn’t start your jar. Please try again.");
    } finally {
      setStarting(false);
    }
  }

  async function createJar(name: string) {
    const { id } = await apiRequest<{ id: string }>("/api/jar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    router.push(`/jar/${id}`);
  }

  /** Delete this jar, or take a shared one off your list, then start fresh on the home page. */
  async function leaveJar(url: string, notice: string) {
    /* by id, so it also works for a jar opened through its link or on the home page */
    await apiRequest<{ ok: true }>(url, { method: "DELETE" }, jarKey ? { "x-jar-key": jarKey } : { "x-jar-id": jar?.id ?? "" });
    try { sessionStorage.setItem(NOTICE_KEY, notice); } catch {}
    window.location.assign("/");
  }

  async function saveDish(input: NewDish) {
    if (busy.current) throw new Error("One note at a time. Give this one a moment.");
    busy.current = true;
    setSavingDish(true);
    let saved = false;
    try {
      const { dish } = await api<{ dish: Dish }>("/api/dishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      saved = true;
      if (dish.photoUrl) new window.Image().src = dish.photoUrl;
      setModal(null);
      setPhase("adding");
      setAnnouncement(`Folding ${dish.name} and dropping it into the jar.`);
      playMotion("drop", dish.name, topSpot(dishes.length + 1), () => {
        setDishes((previous) => [...previous, dish]);
        setPhase("idle");
        busy.current = false;
        setToastTone("ok");
        setToast(`${dish.name} is in the jar.`);
        setAnnouncement(`${dish.name} has been added to your jar.`);
      }, undefined, undefined, dish.photoUrl);
    } finally {
      setSavingDish(false);
      if (!saved) busy.current = false;
    }
  }

  async function updateDish(dish: Dish, input: NewDish) {
    const { dish: updated } = await api<{ dish: Dish }>(`/api/dishes/${dish.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    setDishes((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
    if (selected?.id === updated.id) setSelected(updated);
    setModal("collection");
    setToastTone("ok");
    setToast(`${updated.name} is saved.`);
    setAnnouncement(`Your changes to ${updated.name} are saved.`);
  }

  async function removeDish(dish: Dish) {
    await api<{ ok: true }>(`/api/dishes/${dish.id}`, { method: "DELETE" });
    setDishes((previous) => previous.filter((item) => item.id !== dish.id));
    if (selected?.id === dish.id) setSelected(null);
    setToastTone("removed");
    setToast(`${dish.name} is out of the jar.`);
    setAnnouncement(`${dish.name} was taken out of your jar.`);
  }

  async function pickDish() {
    if (loading || busy.current || connectionError || dishes.length === 0) return;
    busy.current = true;
    setActionError("");
    setModal(null);
    setPhase("pulling");
    setAnnouncement("Reaching into the jar…");
    try {
      const { dish } = await api<{ dish: Dish }>("/api/dishes/pick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exceptId: selected?.id || null }),
      });
      /* start downloading the photo now, so it's ready when the note unfolds */
      if (dish.photoUrl) new window.Image().src = dish.photoUrl;
      setSelected(dish);
      /* mount the popup now, hidden, so its first render (photo, custom font) happens while
         the note is still rising, instead of blocking the moment it's revealed */
      setPrewarm(true);
      /* buttons start hidden, so they don't flash in and fade out when the popup is revealed */
      setArriving(true);
      setModal("picked");
      playMotion("lift", dish.name, topSpot(dishes.length), () => {
        setArriving(false);
        setPhase("idle");
        setAnnouncement(`Tonight: ${dish.name}.`);
        busy.current = false;
      }, () => {
        /* reveal the popup while the note unfolds: the background blurs, the card waits */
        setFreshPull(true);
        setArriving(true);
        setPrewarm(false);
      }, undefined, dish.photoUrl, () => setOutOfJar(true), !!dish.recipeUrl && isWebUrl(dish.recipeUrl));
    } catch (error) {
      setPhase("idle");
      setOutOfJar(false);
      setArriving(false);
      setActionError("That note got away.");
      busy.current = false;
    }
  }

  function putBack() {
    if (!selected || phase !== "idle") return;
    /* the note starts from where its card is, then shrinks to above the jar */
    const card = document.querySelector(".picked-dialog .picked-slip")?.getBoundingClientRect();
    const from = card ? { left: card.left, top: card.top, width: card.width, height: card.height } : undefined;
    /* opened from My dishes: it never left the jar */
    if (!outOfJar) { setModal(null); return; }
    setPhase("returning");
    busy.current = true;
    setAnnouncement(`${selected.name} is folded back into the jar.`);
    playMotion("return", selected.name, topSpot(dishes.length), () => {
      setOutOfJar(false);
      setPhase("idle");
      busy.current = false;
    }, undefined, from, selected.photoUrl, () => setModal(null), !!selected.recipeUrl && isWebUrl(selected.recipeUrl));
  }

  const isBusy = loading || phase !== "idle" || savingDish;
  const isFull = dishes.length >= max;
  const isEmpty = !loading && dishes.length === 0;

  return <div className="dinner-app">
    <header className="site-header">
      <div className="header-title">
        <JarSwitcher name={jar?.name ?? DEFAULT_JAR_NAME} current={jar} list={jarList} isOwner={isOwner} disabled={isBusy} onNew={() => setModal("new-jar")} onDelete={() => setModal("delete-jar")} onRemove={() => setModal("remove-jar")} />
        {canStart && <button className="start-jar" onClick={() => void startJar()} disabled={isBusy || starting || !!connectionError} aria-label="Start your jar"><Icon name="plus" size={15} /><span aria-hidden="true">Start your jar</span></button>}
        {startError && <div className="start-error" role="alert"><p>{startError}</p><button className="icon-button" aria-label="Dismiss error" onClick={() => setStartError("")}><Icon name="close" size={16} /></button></div>}
      </div>
      <nav className="header-nav" aria-label="Main navigation">
        <button className="collection-button" onClick={() => setModal("collection")} disabled={isBusy}><Icon name="book" size={17} /><span>My dishes</span><span className="collection-count">{dishes.length}</span></button>
        <AccountButton disabled={isBusy} onShare={isOwner ? () => setModal("share") : undefined} onNewJar={jarList?.homeId && jarList.canCreate ? () => setModal("new-jar") : undefined} />
      </nav>
    </header>
    {/* <GuestStrip /> returns with step E: until then there is no "your own jar" to sign in for */}

    <main className="main-scene">
      <section className="hero" aria-labelledby="hero-title">
        <Doodles group="hero" />
        <h1 id="hero-title">Can’t decide? <em>Ask the jar</em></h1>
        <p>Write down dishes you’ve cooked and loved, fold them in,<br className="desktop-break" /> and pull one out whenever you need an idea.</p>
      </section>

      <section className="jar-scene" aria-label="Your dinner jar">
        <Doodles group="jar" />
        <div className="scene-note note-left" aria-hidden="true"><span>every dish<br />you’ve loved</span><svg width="110" height="70" viewBox="0 0 110 70" fill="none"><path d="M8 6c-1 40 52 56 92 30m-9 .4 9-.4-4.1 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
        <div className="scene-note note-right" aria-hidden="true"><svg width="62" height="54" viewBox="0 0 62 54" fill="none"><path d="M56 8C37-1 15 14 19 35m-4-5 4 7 6-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg><span>dishes<br />to try</span></div>
        <div className="jar-stage">
          <JarView dishes={dishes} phase={phase} hideTop={outOfJar} motion={motion} onMotionDone={() => afterMotion.current?.()} onMotionMidway={() => midMotion.current?.()} onMotionReady={() => readyMotion.current?.()} />
        </div>
        {actionError
          ? <div className="jar-count pick-error" role="alert"><Icon name="alert" size={15} /><span>{actionError}</span><button className="pick-retry" onClick={() => void pickDish()} disabled={isBusy}>Try again</button></div>
          : <div className="jar-count">{isEmpty ? "No dishes yet" : <><strong>{dishes.length}</strong> {dishes.length === 1 ? "dish" : "dishes"} to choose from</>}</div>}
      </section>

      <div className="jar-actions">
        <div className="action-buttons">
          {canEdit && <button className="button button-secondary" onClick={() => setModal("add")} disabled={isBusy || isFull || !!connectionError}><Icon name="plus" size={19} />Add a dish</button>}
          <button className="button button-primary pick-button" onClick={() => void pickDish()} disabled={isBusy || isEmpty || !!connectionError}><Icon name={phase === "pulling" ? "refresh" : "shuffle"} size={19} className={phase === "pulling" ? "spin" : ""} />{phase === "pulling" ? "Reaching in…" : "Pick a dish"}</button>
        </div>
        {(isFull || isEmpty) && <p className="action-caption">{isFull ? "The jar is full. Take a note out in My dishes to make room." : canEdit ? "The jar is empty. Add the first dish you’ve cooked." : "The jar is empty."}</p>}
      </div>
      {connectionError && <div className="connection-error" role="alert"><p>{connectionError}</p><button className="text-button" onClick={() => { setLoading(true); setReload((value) => value + 1); }}>Try again <Icon name="refresh" size={14} /></button></div>}
    </main>

    <footer className="site-footer"><span>Made to answer the question: What’s for dinner?</span>
      <button className="help-round" onClick={() => setModal("help")} disabled={isBusy} aria-label="How it works" title="How it works">?</button>
    </footer>
    <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>

    {modal === "add" && <Dialog key="add" labelId="add-title" onClose={closeModal} className="add-dialog"><DishForm onSave={saveDish} /></Dialog>}
    {modal === "edit" && editing && <Dialog key={`edit-${editing.id}`} labelId="add-title" onClose={closeModal} className="add-dialog" noScrimFade><DishForm initial={editing} onSave={(input) => updateDish(editing, input)} /></Dialog>}
    {modal === "collection" && <Dialog key="collection" labelId="collection-title" onClose={closeModal} className="collection-dialog" noScrimFade={!!editing}><DishCollection dishes={dishes} onSelect={canEdit ? (dish) => { setEditing(dish); setModal("edit"); } : undefined} onAdd={canEdit ? () => setModal("add") : undefined} onRemove={isOwner ? removeDish : undefined} isFull={isFull} /></Dialog>}
    {modal === "picked" && selected && <Dialog key={`picked-${selected.id}`} labelId="picked-title" onClose={closeModal} className={`picked-dialog tall${freshPull ? " from-pull" : ""}${arriving ? " arriving" : ""}${prewarm ? " prewarm" : ""}`}>
      <div className="picked-slip">
        <div className={`picked-content${selected.photoUrl ? " has-photo" : ""}`}>
          {selected.photoUrl && <div className="picked-photo"><Image src={selected.photoUrl} alt={selected.name} fill unoptimized sizes="340px" /></div>}
          {/* keeps the photo at the top; the name itself is drawn by NoteName */}
          <div className="picked-caption"><h2 id="picked-title" className="sr-only">{selected.name}</h2></div>
        </div>
        <NoteName name={selected.name} recipeUrl={selected.recipeUrl && isWebUrl(selected.recipeUrl) ? selected.recipeUrl : null} withPhoto={!!selected.photoUrl} />
      </div>
      <div className="picked-actions">
        <button className="button button-secondary" onClick={putBack}><Icon name="back" size={17} />Put back</button>
        {/* with one dish, Pick another would only bring the same note back */}
        {dishes.length > 1 && <button className="button button-primary" onClick={() => void pickDish()}><Icon name="shuffle" size={17} />Pick another</button>}
      </div>
    </Dialog>}
    {modal === "share" && <Dialog key="share" labelId="share-title" onClose={closeModal} className="share-dialog"><ShareDialog jarKey={jarKey} jarId={jarId} /></Dialog>}
    {modal === "new-jar" && <Dialog key="new-jar" labelId="new-jar-title" onClose={closeModal} className="add-dialog"><NewJarForm onCreate={createJar} /></Dialog>}
    {modal === "delete-jar" && jar && <Dialog key="delete-jar" labelId="confirm-jar-title" onClose={closeModal} className="confirm-dialog"><ConfirmJar title={`Delete ${jar.name}?`} text={dishes.length ? `Its ${dishes.length} ${dishes.length === 1 ? "dish" : "dishes"} and share links will be gone for good.` : "The jar and its share links will be gone for good."} action="Delete jar" onCancel={closeModal} onConfirm={() => leaveJar("/api/jar", `${jar.name} is deleted.`)} /></Dialog>}
    {modal === "remove-jar" && jar && <Dialog key="remove-jar" labelId="confirm-jar-title" onClose={closeModal} className="confirm-dialog"><ConfirmJar title={`Remove ${jar.name}?`} text="It leaves your list. Opening the share link again brings it back." action="Remove" onCancel={closeModal} onConfirm={() => leaveJar("/api/jar/membership", `${jar.name} is off your list.`)} /></Dialog>}
    {modal === "help" && <Dialog key="help" labelId="help-title" onClose={closeModal} className="help-dialog">
      <h2 id="help-title">How the jar works</h2>
      <ol className="help-steps">
        <li><span className="step-number">1</span><div><h3>Write a note</h3><p>A dish you’ve cooked before or would like to try. Add a photo or a recipe link if you like.</p></div></li>
        <li><span className="step-number">2</span><div><h3>Drop it in</h3><p>Your note is folded and dropped into the jar, so every pull is a surprise.</p></div></li>
        <li><span className="step-number">3</span><div><h3>Pull one out</h3><p>Unfold it to see tonight’s idea. Put it back or pick another. Notes always go back in the jar.</p></div></li>
      </ol>
      <div className="help-tip"><Icon name="heart" size={17} /><p>Your jar is saved online. Share the edit link and friends can add dishes too. Every dish stays until the jar’s owner takes it out.</p></div>
      <button className="button button-primary help-done" onClick={closeModal}>Got it</button>
    </Dialog>}
    {toast && <div className="toast" role="status"><span className={`toast-check${toastTone === "removed" ? " removed" : ""}`}><Icon name={toastTone === "removed" ? "trash" : "check"} size={toastTone === "removed" ? 14 : 15} /></span><span className="toast-text">{toast}</span><button className="icon-button" onClick={() => setToast("")} aria-label="Dismiss notification"><Icon name="close" size={15} /></button></div>}
  </div>;
}
