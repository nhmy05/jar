# What's for Dinner? (project name: dinnerjar)

Cozy web app. I write dishes I've cooked on paper slips, drop them in a glass jar, and pull one out at random when I need a cooking idea. Portfolio piece to share. Laptop and phone. Web app first, native app later. Free hosting only.

I'm a product manager, not an engineer. Explain things in plain words, keep it short.

## Starting point
The app is in `dinnerjar/` and is live at https://magicjar.vercel.app. Keep iterating on it. Don't start over. Design files are in `design-refs/`, next to it. What to build next, and known problems, are in `NEXT-STEPS.md`. The sign-in and sharing plan is in `PLAN-LOGIN.md`.

Where this file says "prototype", it means an older version called interactive-recipe-bowl-app, which is no longer in this folder.

Databases (since 2026-12-17): the live site uses Neon's main branch. `dinnerjar/.env` and Vercel preview links use a separate Neon branch called `dev`, a copy made for testing, so test notes never reach the live jar. `DATABASE_URL=""` still works for a quick test with a local file. Never point `.env` or Preview at the main branch.

## How it works
- Add: write dish name, optional photo from gallery, optional link. Slip folds twice, drops in jar
- Pull: random slip comes out and unfolds. Buttons: Put back, Pick another
- A pulled slip always goes back in the jar
- No cap on dishes. The jar art looks full at 50; past that it stays looking full and people can keep adding. Only the owner can remove dishes
- V1 is random pull only. Filters come in V2

## Look
- Jar: realistic round clear glass, like a fish tank or fishbowl. Wide opening, no lid. Use the shape in `design-refs/jar-and-paper.html`
- Paper: thin, no lines, folded twice. Written name ends up folded inside
- All paper is white everywhere: in the jar, the picked note, and My dishes cards. No "Pick your paper" step, even though the prototype has one
- Remove the prototype's pastel note floating above the jar and the pastel pile beside it
- Handwriting font for dish names
- No real-world background like a kitchen or home
- Everything else matches the prototype: layout, sage green, fonts, grain, footer
- Main goal is that the jar is the star: big and centered
- Keep the gentle floating motion on the small background doodles and sparkles (off when the device asks for less motion)

Home page wording, exact:
- Headline: Can't decide? Ask the jar ("Ask the jar" in green italic)
- Line under it, on 2 lines: Write down dishes you've cooked and loved, fold them in, / and pull one out whenever you need an idea.

Mockup gaps: the latest screens have no delete, since it isn't in the prototype. It's still needed in V1 (owner only).

## Motion
Copy timing and bend from `design-refs/slip-fold-motion.html` (open it in a browser, it has a timeline):
- About 3.3s: hold, fold 1, fold 2, drop, land, settle
- Paper bows and rolls over, like soft paper, not a stiff hinge
- Folding presses the crease on its own. No separate press step
- Fold 2 is one smooth roll, with no shake or side-turn
- Each fold lands exactly on the far edge. Folded slip is a clean rectangle
- Plain outside, no sticky strip
- No lift before the drop. It falls straight down from the hand: no tumble, spin or sideways drift, it just tips flat on the way down. No V shape in the air
- One small bounce
- The fold relaxes open a little, like real paper (about 17 degrees on the top fold). This starts the moment it's let go (1.75s), opens fast at first, then eases out through the landing, bounce and settle (ends 2.9s). Keep the thin shadow in the gap, so the opening shows
- The study uses a yellow note. The real slip is white
- Pulling out (changed 2026-11-04): the note rises out of the jar, folding shut as it's picked up, then unfolds while it grows toward you, ending the size and place of the picked note (about 2.65s). The unfold is the fold played backwards at its real timing
- Put back: the open note shrinks from the picked card to just above the jar, then folds and drops like adding a dish

## Accounts and data
Live now (since 2026-11-26):
- One jar, saved in the cloud. The home page is view only for everyone: they can pick
- I send an edit link to friends. They can add, and edit any note, with no login. They can't remove
- Only I can remove dishes and copy or reset the view and edit links, after signing in with Google (the account in OWNER_EMAIL). The old private owner link is gone
- Put a jar id on every dish from day one
- Photos stay in the database for now, shrunk before upload so storage stays free
- The jar starts empty. No starter dishes

Not built yet (see PLAN-LOGIN.md):
- Each person gets their own jar, a My jars page, and draft jars for guests
- Later: invite a named person by email, browse other people's jars

## Tech
Next.js 16, React, Tailwind, Drizzle, Postgres on Neon (a local file if there is no DATABASE_URL), Auth.js with Google, Three.js only for the fold motion. The jar is a flat drawing (`jar-illustration.tsx`). Fonts are stored in `public/fonts`. Builds use `next build --webpack`.

Hosting: code on GitHub (public repo nhmy05/jar), Vercel free plan, every push to `main` updates the site. Database: Neon free plan.

Hidden safety cap: 500 dishes, never shown, so spam can't fill free storage.

Watch for: glass can run slow on old phones, so lower quality automatically on weak ones. Slips can jitter in a pile, so let them rest once settled.

## Decided (2026-11-04)
1. Names (2026-11-29): the app is "The Magic Jar", to match magicjar.vercel.app (browser tab, link preview, phone home screen). My jar's title in the header stays "the dinner jar". Folder and code names stay `dinnerjar`. The title is in the mockup's serif brand style (DM Serif Display, gold end mark). Swap the bowl logo for a jar. "Bowl" becomes "jar" everywhere
2. Yellow: #FDFAE9 (replaces #FFF9E3)
3. Background: mix. The mockup's handwritten side notes and gold sparkles, plus a few of the app's food doodles, used sparingly so the jar stays the star
4. Wording, exact (paper is called "note" everywhere):
   - Above headline: nothing
   - Headline: Can't decide? Ask the jar (no period)
   - Header link: How it works
   - Main button: Pick a dish
   - Counter under jar: "{n} dishes to choose from" (e.g. "20 dishes to choose from")
   - Line under buttons: nothing
   - Side notes: "every dish you've loved" (left), "dishes to try" (right)
   - Footer: Made to answer the question: What's for dinner?
   - Add popup title: One more good idea.
   - Add popup button: Fold it into the jar
   - Picked note: no small text above the dish name
   - My dishes popup title: My dishes
   - About popup title: How the jar works
   - Keep the app's messages for a full jar and removing a dish. Reword the guest-saving messages to fit one shared jar
   - Add a dish popup: no small label, no line under the title, field labels "Dish name" and "Photo", no line under the button
   - Picked note: straight, not tilted. Nothing under the name (no plate drawing, no "You know the way"). Keep the mockup's heart icon and the small line at the bottom. No fold lines on the note
   - My dishes popup: small label "YOUR GOOD-FOOD COLLECTION" above the title. 3 columns with a trash button on each card. Search placeholder "Find a favorite…". No line at the bottom
   - How it works popup: steps "Write a note", "Drop it in", "Pull one out". Info box about saving. Button "Got it"
5. Jar: the flat mockup drawing (SVG), not 3D. A 3D jar was tried and dropped. Three.js is used only for the fold motion: the note folds in front of the jar, drops in behind the front glass, lands on its pile spot, then fades into the flat note. Pulling: it rises out, then unfolds while it grows into the picked note. Each note lands in one of 16 natural poses (tipped, angled, folds sprung open, some turned round, like the reference photo of slips in a jar); the pile shows a picture of that same pose (public/notes/), so nothing changes when it lands. Three.js loads after the page shows. No WebGL or reduced motion: skips the motion
6. Starter dishes: none. The jar starts empty
7. Picked note: no tape strip, even though the mockup has one
8. Never show the limit ("of 50", "room for 38 more"). Only show how many dishes are in the jar, e.g. "12 dishes to choose from" or "12 in the jar". 50 is the size the jar art is drawn for: how full it looks. Past 50, adding still works and the jar stays drawn full
9. Text: make the mockup's tiny text (7-10px) bigger so it reads on a phone
10. Logo: option C, the simple jar outline with a gold heart inside (also the browser tab icon)

## Design files in `design-refs/`
These are for looking at and copying from, not app code. Some need the design tool's runtime, so read their code if they don't open properly.
- `slip-fold-motion.html`: fold and drop motion study (Three.js)
- `app-screens/`: latest mockup of every screen as PNGs (home, add, picked, my dishes, about, empty, full, motion key frames, phone), plus a README with the handoff notes
- `app-screens/source/Jar.dc.html`: latest jar and note drawing (jar outline, 4 fold shapes, pile layout)
- `app-screens/source/Screen.dc.html`: source for the screens
- Not in the folder (listed earlier): `jar-and-paper.html`, `all-screens-template.html`, `first-3d-jar.html`

Live mockups: https://claude.ai/artifact/8PYEgrBjdnhsnekwyvKspX
Live motion study: https://claude.ai/artifact/VaR1oG2YwNvX5Uz893DCXu
(These need my login. I may paste screenshots.)

## Build order
Steps 1 to 6 (app, jar, add, pull, cloud save, sharing) and hosting are live. Remaining work, including speed fixes and portfolio polish, is in `NEXT-STEPS.md`.

Show me each step working before moving on. Use git, with small commits.

## Rules for working on this repo
Take one story or step at a time, not the whole PRD.

Always:
- Work on its own branch per story or step.
- Check the work against that story's acceptance criteria before saying it's done.
- Tick off the step in NEXT-STEPS.md.

Ask me first:
- Database schema changes.
- Adding a package or any new service, paid or free.
- Changing the look, motion or wording away from the Look and Motion sections above.
- Choosing a license or renaming the repo.

Never:
- Merge to main before I've checked it locally.
- Commit secrets or .env files.
- Build anything that's still a non-goal: filters or tags, a native iOS or Android app, meal plans, shopping lists, nutrition, recipe import, "cooked on" history, sharing to social media, or anything that needs a paid service.
