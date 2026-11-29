import Link from "next/link";
import { JarLogo } from "@/components/doodles";

export const metadata = { title: "Privacy · The Magic Jar", description: "What The Magic Jar stores, why, and how to have it removed." };

/* where people can ask about their data */
const CONTACT = { href: "https://github.com/nhmy05/jar/issues", label: "open a request on the project’s GitHub page" };

export default function PrivacyPage() {
  return <div className="privacy-page">
    <header><Link className="brand" href="/"><JarLogo /><span className="brand-name">the dinner jar</span><span className="brand-period">.</span></Link></header>
    <main>
      <h1>Privacy</h1>
      <p>The Magic Jar is a small personal project for picking what to cook. Last updated 29 November 2026.</p>

      <h2>What is stored</h2>
      <ul>
        <li><strong>If you sign in with Google:</strong> your name, email address, profile picture address and Google account ID. The app never sees your Google password and can’t read your email, files or contacts.</li>
        <li><strong>What you put in a jar:</strong> jar names, dish names, recipe links and photos.</li>
        <li><strong>Sharing:</strong> share links, and which shared jars you opened while signed in.</li>
        <li><strong>Spam protection:</strong> a scrambled fingerprint of your internet address, with a count of recent additions and edits. The address itself isn’t saved in the app’s database.</li>
      </ul>

      <h2>Why</h2>
      <p>Only to run the app: to sign you in, show your jars, share them and stop spam. Your data is not sold, and there are no ads or tracking tools.</p>

      <h2>Who can see it</h2>
      <ul>
        <li>The home page jar can be viewed by anyone.</li>
        <li>Other jars can be opened by their owner and by anyone who has a share link. An edit link also allows adding and changing dishes.</li>
        <li>A photo can be opened by anyone who has its exact address.</li>
        <li>The person who runs this site can access stored data to keep it working.</li>
      </ul>

      <h2>Services used</h2>
      <p>Vercel hosts the site and keeps standard server logs, Neon hosts the database, and Google handles sign-in. Each has its own privacy policy.</p>

      <h2>Cookies</h2>
      <p>Cookies are used to sign you in and keep you signed in. Your browser may also keep small app settings. There are no advertising or analytics cookies.</p>

      <h2>Removing your data</h2>
      <p>You can delete the extra jars you create, with their dishes, from the menu under the jar’s title. A jar’s owner can remove single dishes. To have your account and everything in it deleted, or to ask a question, <a href={CONTACT.href}>{CONTACT.label}</a>. Don’t include private details in a public request.</p>

      <p><Link href="/">Back to the jar</Link></p>
    </main>
  </div>;
}
