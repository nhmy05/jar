# Plan: log in, and share links with view or edit permission

Status (2026-11-28):

| Step | What | State |
|---|---|---|
| A | Sign in with Google | Live |
| B | Jar ownership | Live (database changes applied 2026-11-25, see `dinnerjar/db-changes-login.sql`) |
| C | View and edit links, roles | Live. Edit link not yet tried by a friend on the live site |
| D | Share jar dialog | Live |
| E1 | Own jar and limits | Built on branch `step-e1-own-jar`, not live |
| E2 | Title dropdown to switch jars, New jar, delete | Built on branch `step-e2-jar-switcher`, not live |
| E3 | Draft jars for guests | Not built |
| F | Spam limit and tests | Spam limit live. Tests not built |
| G | Cleanup | Owner cookie removed. `getJarId()` still finds the home jar and goes when E replaces it |

The sections below are the original plan and decisions, kept for the reasons. Where they differ from the table, the table is right. All questions have been answered.

## Limits for jars other than the home jar (agreed 2026-11-28)

Hidden, never shown. 3 jars per person (applies from E2), 100 dishes per jar, 30 photos per person, 1,000 photos across all other jars. The spam limit applies to everyone except the home jar's owner. The home jar keeps the 500 cap.

## Jar switcher (agreed 2026-11-29, replaces the My jars page)

- The header title is the open jar's name (default "the dinner jar", up to 24 characters). Signed-in people get a dropdown: Yours, Shared with you, New jar. Jar names in the dropdown use the serif font.
- Own jars have "Delete this jar" (with a confirm popup). The home jar can't be deleted. Shared jars have "Remove from my list".
- Resetting a share link also removes that jar from the lists of people who used it.
- The site owner has no jar, dish, photo or speed limits in any of their own jars.

## What changes for people

| Who | How they get in | What they can do |
|---|---|---|
| Owner | Signs in with Google | Everything: pick, add, edit, remove, see and reset the share links, rename the jar |
| Editor | Opens the **edit link** (no login) | Pick, add, edit. Cannot remove |
| Viewer | Opens the **view link** (no login) | Pick only |

- Each signed-in person gets their own jar(s). One jar can have one view link and one edit link, each with its own secret key.
- Link holders don't need an account. Fewer steps for friends. (Question 1.)
- Removing a note is owner only, as today. The owner is the signed-in user who owns the jar. The private `/owner/<key>` link and its cookie go away.

## Google vs email + password

Google is the simpler one.

- **Google:** no passwords to store, no reset flow, no "verify your email" emails, no email service. Cost: one-time setup in Google Cloud (free, about 15 minutes of clicking, done by you), then two secret values we put into Vercel.
- **Email + password:** we'd store password hashes, build reset-password and verify-email, and need an outside email service (e.g. Resend, free tier but a new service), plus login rate limiting. More code, more to go wrong, and password safety becomes our job.

Recommendation: Google only. Others (Apple, email) can be added later.

## Tools (all free)

- **Auth.js** for sign-in, with Google as the provider, using signed cookie sessions (no sessions table). We check it works with Next.js 16 before starting.
- Neon (already in use), Vercel (already in use).
- No new paid or outside service except Google sign-in itself.

## Database changes (needs your OK before step B)

New or changed, all additive, nothing deleted:

- `dinner_users`: id, google id, email, name, picture, created_at.
- `dinner_jars`: add `owner_id` (user), `name`.
- `dinner_jar_links`: id, jar_id, role (`view` or `edit`), key (random, long), created_at, revoked_at.
- `dinner_dishes` already has `jar_id`. No change.
- Before touching the live database: make a free Neon branch as a backup.

Your current live jar becomes yours the first time you sign in. Its dishes stay.

## How the app changes

- The jar is found by the link key, not by `getJarId()` (which gives everyone the oldest jar and is what breaks with a second jar).
- Addresses: `/j/<key>` opens a jar. API: `/api/j/<key>/dishes`, `/pick`, photos, etc. The server looks up the key, learns the role, and refuses anything the role doesn't allow.
- A signed-in owner opening their own jar doesn't need a link.
- Rate limiting (old step 2) then works per jar and per visitor, and the owner skips it.
- The old shared link (`magicjar.vercel.app`) needs a decision (Question 2).

## Build order (show you each step working before the next)

- **A. Sign in.** Google setup, sign in and out button, `dinner_users`. Nothing else changes yet.
- **B. Ownership.** Add `owner_id`, `name`. Your current jar becomes yours. Needs your OK on the database change and a Neon backup.
- **C. Link keys and roles.** `dinner_jar_links`, `/j/<key>` page, all APIs check role. Old `getJarId()` and owner cookie still work until the end, so the live site isn't broken mid-way.
- **D. Share dialog (owner).** Copy view link, copy edit link, reset a link (old one stops working).
- **E. Your jars.** A "My jars" list and "New jar", so each person has their own.
- **F. Rate limit and tests** (old steps 2 and 5, now per jar).
- **G. Cleanup.** Remove the owner cookie flow, `getJarId()`, and the old link behaviour.

Later (not in this plan): invite a named person by email to edit, browse other people's jars.

## What you have to do

- Create the Google sign-in (OAuth client) in Google Cloud. I'll give exact clicks. Two redirect addresses: `http://localhost:3457/...` and the live Vercel address.
- Add three values in Vercel's settings: the Google id, the Google secret, and a random auth secret. I'll make the random one.

## Risks

- Google keeps new sign-in setups in "testing" mode: only people you list can sign in until you press Publish. Publishing needs no review for basic name and email, but you have to do it before going public. Since only owners sign in, that's a small group.
- Resetting a link breaks it for everyone who has it. That's the point, but say so in the dialog.
- Anyone with an edit link can add up to the hidden 500 cap, and can edit any note. Rate limit (step F) is the protection.

## Expected behaviour (2026-11-24, from you)

1. **Home page** (`/`) is a view-only copy of your jar for everyone. Picking works, adding and editing don't.
2. **Edit link.** Anyone you send your edit link to can add and edit notes in your jar, no login needed. Removing stays yours only.
3. **Own jar.** Anyone can start their own jar, but it only gets saved if they sign in. Before signing in it's a draft that lives in their browser only.
4. **My jars.** Once signed in, a page lists every jar they created, and every jar shared with them (edit links they opened while signed in), each with its role.

### What this adds to the build order

- **C (link keys and roles)** also adds a `dinner_jar_members` table (jar, user, role). Opening an edit or view link while signed in adds you to it, so it shows up in My jars later.
- **E (your jars)** now means: draft jar in the browser for guests, "Sign in to save it" on that draft, and a My jars page with two lists, "Yours" and "Shared with you". Create jar saves it to your account.
- Step B (done in code, not yet on the live database) fits as is: users, owner on each jar.

### Questions on this (answered, see Decided 2026-11-24)

1. **Draft jars:** a draft lives in the browser (localStorage), which holds only a few MB. Notes in a draft could have no photos until saved, or small photos only. Recommendation: no photos in a draft, add them after sign-in.
2. **When a signed-in owner visits `/`:** show their own jar with full edit, not the view-only copy. Recommendation: yes.
3. **Edit-link holders who aren't signed in** still edit, but the jar isn't remembered anywhere except by keeping the link. Fine?

## Decided (2026-11-24)

1. Draft jars have **no photos** until saved to an account.
2. A signed-in person who opens `/` sees **their own jar** with full editing. Everyone else sees the view-only copy of your jar.
3. Edit-link holders who aren't signed in can still edit; the jar is only remembered by keeping the link.

## Decided (2026-11-13)

1. Link holders (view or edit) do **not** log in. Only owners sign in.
2. The current live link (`magicjar.vercel.app`) becomes the **view link** of your jar, so it works as a sample jar anyone can try (pick only). Friends who add today lose adding until you send them the edit link. Your existing dishes stay.
3. Editors can edit **all** notes.

Next: see NEXT-STEPS.md. Ask before starting.
