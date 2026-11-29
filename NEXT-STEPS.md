# Next steps for the magic jar

The app is live at https://magicjar.vercel.app. Read CLAUDE.md first. This file lists what to build next, in order.

## Where things stand (2026-11-28)

Live and checked:
- Photos load only when needed (step 1).
- Google sign-in, jar ownership, view and edit links, Share jar dialog (steps A to D in PLAN-LOGIN.md).
- Home page is view only when signed out. The old `/owner/<key>` link is removed.
- Fonts are stored in the project; builds use webpack.
- I confirmed that signing in on the live site shows Share jar.

Not checked yet:
- A friend adding a note through the edit link on the live site.
- Resetting a link on the live site.

Live since 2026-11-28: spam limit (step 2). Its table is in Neon.

Built, not live: own jar for each signed-in person (step E1), on branch `step-e1-own-jar`, and the jar switcher with new and delete (step E2), on branch `step-e2-jar-switcher` (includes E1).

Not built: My jars and draft jars (step E3), landing sound, fewer repeat picks, tests.

Known problems:
- `npm run lint` shows 1 old error: `dinner-jar.tsx` line 110 (state set inside an effect). Typecheck and build pass.
- `dinnerjar/.env` has a database address that appears to be the live one (local dev showed the same dishes as the live site). Test with `DATABASE_URL=""`.
- The handwritten "sign in to start your own jar" note exists in code (`GuestStrip`) but is switched off until step E.
- Google sign-in setup was in "testing" mode when last discussed: only listed accounts can sign in until it is published.

Leftover chores for me:
- Delete `OWNER_KEY` from Vercel and from `dinnerjar/.env`. Nothing uses it now.

## How to work through this
- Ask me whether step E (own jars) or the steps below come first.
- Do one step at a time. Show me it working before moving on.
- Work in `dinnerjar/`. Small commits, on a branch per step (e.g. `step-2-spam-limit`).
- Every push to `main` goes live on Vercel. Don't merge or push to `main` until I say so.
- Test locally with `DATABASE_URL="" npm run dev -- --port 3457`.
- Run `npm run typecheck`, `npm run lint` and `npm run build` before saying a step is done.
- Ask me before adding a new paid or outside service, or changing the Neon database shape.
- Explain in plain words. I'm a PM, not an engineer.
- When a step is done, tick it here: change `[ ]` to `[x]`.

---

## [x] Step 1. Load photos only when needed

Why: `GET /api/dishes` sends every dish with its whole photo (base64, about 250KB each). The jar only shows folded notes, so on every page load people download every photo for nothing. A jar with 40 photos is about 10MB per visit. That's slow on phones and uses up Neon's free monthly data fast once the link is shared.

Keep: photos stay in the database (decided in CLAUDE.md). Only how they're sent changes.

What to do:
- Add a route `GET /api/dishes/[id]/photo` that returns the photo as a real image (decode the base64, send it with the right image type). Add cache headers so the browser keeps it.
- The list and pick routes stop sending the photo data. Each dish sends a short photo address instead, e.g. `photoUrl: "/api/dishes/<id>/photo?v=<version>"`, or `null` if no photo. Most of the front end uses `photoUrl` as an image source already, so most of it keeps working.
- The `?v=` part has to change when the photo changes, so an edited photo isn't stuck in the browser's cache. Suggest how (e.g. an `updated_at` column) and ask me before changing the database.
- Edit flow: when someone edits a note but keeps the same photo, PATCH must not wipe or re-upload it. Only a new photo, or removing it, changes it. Today `validateDishInput` only accepts a `data:image/...` string, so it needs a "keep the current photo" case.
- My dishes shows photo thumbnails. Make them load lazily (only when they scroll into view).
- Picked note: start loading the photo as soon as the pick comes back, so it's ready by the time the note unfolds. Check that the fold motion (`folding-note.tsx`, `makeNote`) still draws the photo onto the note.
- Do the same in the local file store, so dev without a database still works.

Done when:
- Opening the home page downloads no photos. Check it in the browser's Network tab, and tell me the size of the `/api/dishes` response before and after.
- Picking a note with a photo shows the photo on the unfolding note and on the picked card, with no blank flash.
- My dishes shows thumbnails, loading as you scroll.
- Editing a name without touching the photo keeps the photo. Changing the photo shows the new one straight away.

---

## [x] Step 2. Spam protection on adding and editing

Why: anyone with the edit link can add and edit with no speed limit. The hidden 500 cap stops the database filling up, but one person or a script could fill the jar with junk or rename every note in a minute. Edit-link holders can still edit all notes. This only limits how fast. (Step F in PLAN-LOGIN.md.)

What to do:
- Limit `POST /api/dishes` and `PATCH /api/dishes/[id]` per visitor (by IP). Starting point: 10 adds and 20 edits per 10 minutes. Picking stays unlimited.
- Vercel runs many copies of the server, so a counter kept in memory won't work. Tell me the options and their cost. My default: a small table in the Neon database I already have, so no new service. Ask before adding anything like Upstash.
- When someone hits the limit, show a friendly message in the app's voice, e.g. "Slow down a little. Try again in a few minutes."
- The signed-in owner skips the limit.

Done when: going over the limit locally shows the message, and normal use never hits it.

---

## [ ] Step 3. Soft sound when a note lands

Why: it's in CLAUDE.md ("Soft sound when a slip lands") but not built. No audio exists in the app yet.

What to do:
- Play a soft paper tap when a note lands in the jar (after adding, and on Put back). Time it to the landing in the fold motion (about 2.9s in, see CLAUDE.md Motion).
- Prefer making the sound in code with the Web Audio API, so there's no sound file to license. If that sounds fake, suggest a free sound file and tell me its license.
- Quiet by default. No sound if the fold motion is skipped (no WebGL or reduced motion).
- Ask me if a mute button is needed, and where it would go.

Done when: I hear it land on laptop and phone, and it isn't annoying after 5 adds in a row.

---

## [ ] Step 4. Fewer repeat picks

Why: `pick()` in `src/lib/store.ts` saves `lastPickedAt` but never uses it. Picks are pure random, so the same dish can come up again and again.

What to do:
- Still random, but favour notes that haven't been picked lately. Never-picked notes count as the oldest. Suggestion: pick at random from the half of the jar that was picked longest ago. Keep the `exceptId` rule for "Pick another".
- Do the same in the local file store (it doesn't save `lastPickedAt` yet).
- With 1 or 2 notes in the jar, it must still work.

Done when: with 10 notes, picking 10 times in a row shows mostly different dishes.

---

## [ ] Step 5. Automatic checks on GitHub (CI) and a few tests

Why: no tests and no checks today. A green check on each push is cheap, catches breakage before it goes live, and looks good on a portfolio repo.

What to do:
- Add a GitHub Action (`.github/workflows/ci.yml`) that runs typecheck, lint and build on every push and pull request. The app lives in `dinnerjar/`, so set the working folder.
- Add a small test setup (e.g. Vitest, dev-only) and a few tests: `validateDishInput` (good input, too-long name, bad link, bad photo), the pick rule from step 4, and the rate limit from step 2 if it's easy to test.
- Add `npm test` to package.json and to the Action.

Done when: the Action runs green on GitHub, and breaking a test on purpose makes it go red.

---

## [ ] Step 6. Clean up branches

What's there now:
- `try/tall-photo-note`: 2 commits not in main. Main already has a tall photo card from later commits, so this branch may be old. It is also checked out in a temporary folder (see `git worktree list`).
- Every other local branch has nothing main doesn't have: `trial`, `keep/photo-beside-note`, `claude/sleepy-lovelace-7hofpo` (also on GitHub), `pre-deploy`, `step-1-photos`, `step-a-signin`, `step-b-ownership`, `step-c-links`, `step-d-share`, `fix-vercel-font-build`, `remove-owner-link`, `self-host-fonts`.

What to do:
- Compare `try/tall-photo-note` with main and tell me in plain words if anything in it is missing from main. I decide: merge it or delete it.
- Delete the others, locally and on GitHub, after I say OK.

---

## [ ] Step 7. Make the GitHub page presentable

Why: the repo is called "jar" with no description. People from my portfolio will land there.

What to do:
- The website link on GitHub points to an old address that no longer works (jar-blond.vercel.app).
- Set the description ("Can't decide? Ask the jar. A cozy web app for picking what to cook."), the website link (https://magicjar.vercel.app) and topics (nextjs, react, threejs, postgres, vercel, portfolio). Use `gh` if it's set up, otherwise give me the clicks.
- Ask me which license I want. Don't pick one for me.
- Ask me if the repo should be renamed (e.g. `dinner-jar`). Renaming may affect the Vercel connection, so check that first.

---

## [ ] Step 8. Case study in the README

Why: this is the part hiring people actually read. The code shows I shipped. The case study shows how I think as a PM.

What to do:
- Draft a short case study section in the root README.md. Draw on CLAUDE.md and the git history: the problem, who it's for, key decisions and what was dropped and why (3D jar tried and dropped for a flat SVG plus Three.js only for the fold; one jar with view and edit links now, per-person jars later; photos in the database to stay free; edit-link holders can edit but only the owner removes; never showing the limit).
- Mark anything you're guessing about my reasons with [CHECK], so I can fix it. Don't invent reasons.
- Record a short GIF of adding a note and picking one, and put it at the top. Tell me how you made it so I can redo it later.
- Keep the "Run it locally" section.

Done when: I've read it and filled in every [CHECK].

---

## [ ] Step 9. Simple usage numbers

Why: I want to know if people actually pick a dish or just look.

What to do:
- Suggest a free option with no cookie banner needed (e.g. Vercel Web Analytics on the free plan) and ask me before adding it.
- Track page views plus 3 events: dish added, dish picked, Pick another.

Done when: I can see the numbers in a dashboard after a few test visits on the live site.

---

## Step E and later (see PLAN-LOGIN.md)

Step E: each person gets their own jar, a My jars page ("Yours" and "Shared with you"), and draft jars without photos for guests. Plan it first and show me. Known issue: `getJarId()` in `src/lib/bowl.ts` treats the oldest jar as the home jar for everyone, so a signed-in non-owner still sees my jar there.

Further out: invite by email, browse other jars, filters (V2), native app (e.g. Capacitor).
