# The Magic Jar

*Can't decide? Ask the jar.* Write dishes you've cooked and loved on paper slips, fold them into a glass jar, and pull one out at random whenever you need a cooking idea.

Live: https://magicjar.vercel.app

## How it works
- **Add:** write a dish name, optionally add a photo and a recipe link. The note folds twice and drops into the jar.
- **Pick:** a random note rises out of the jar and unfolds. Put it back or pick another.
- **One jar, three roles:**

| Who | How they get in | What they can do |
|---|---|---|
| Visitor | The home page or the view link | Pick |
| Editor | The edit link, no sign-in | Pick, add, edit notes |
| Owner | Signs in with Google | All of that, plus remove notes and copy or reset the share links |

## Built with
Next.js 16, React, Tailwind, Drizzle ORM, Postgres on Neon, Three.js (only for the fold motion), Auth.js for Google sign-in, hosted on Vercel. The glass jar is a hand-drawn SVG. The 3D layer loads after the page shows and is skipped for reduced motion or no WebGL.

## Run it locally
```bash
cd dinnerjar
npm install
DATABASE_URL="" npm run dev -- --port 3457
```
`DATABASE_URL=""` saves dishes to `.data/jars.json`, so you can't touch real data by accident.

To use Postgres, copy `.env.example` to `.env`, fill in `DATABASE_URL`, run `npm run db:push`, then start without the `DATABASE_URL=""` prefix. `db:push` changes whichever database that address points to.

The live site uses Neon's main branch. Local `.env` and Vercel preview deployments use a separate `dev` branch, so testing never touches real data.

To try the owner features, fill in the `AUTH_*` values (a Google OAuth client with the redirect address `http://localhost:3457/api/auth/callback/google`) and `OWNER_EMAIL`, then sign in with that email. The first sign-in with it claims the jar.

Checks: `npm run typecheck`, `npm run lint`, `npm run build`.

## Deploy
Every push to `main` deploys to Vercel. Each pull request gets a preview link. Vercel needs `DATABASE_URL` (Production: Neon main branch; Preview and Development: Neon `dev` branch), `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` and `OWNER_EMAIL`.

The build uses webpack (`next build --webpack`) and the fonts are stored in `dinnerjar/public/fonts`, because the default build failed while fetching them from Google.

## Design files
Mockups and motion studies are in `design-refs/`.
