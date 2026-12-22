import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/editor/BrandMark";

export const metadata: Metadata = {
  title: "Privacy · BolSite",
  description: "What BolSite and the websites it publishes store, why, and for how long.",
};

/** /privacy: plain-language summary of what BolSite and published sites store (Prompt 12.3). */
export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-3xl items-center px-5">
          <Link href="/" aria-label="BolSite home">
            <BrandMark />
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-12 leading-relaxed [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:mt-1.5 [&_p]:mt-3 [&_p]:text-muted-foreground [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:ps-5 [&_ul]:text-muted-foreground">
        <h1 className="text-3xl font-semibold tracking-tight">Privacy</h1>
        <p>
          This page explains, in plain words, what BolSite stores and what the websites made with BolSite store about their visitors. BolSite is a
          student project and is run on free tiers of the services named below.
        </p>

        <h2>If you use the editor without an account</h2>
        <ul>
          <li>Your websites are saved only in your own browser (IndexedDB). They never leave your device unless you export or publish them.</li>
          <li>Your editor settings (voice engine, language, light/dark) are kept in your browser&apos;s local storage.</li>
          <li>
            When you give a command, its text and a compact copy of your site are sent to our server and on to Groq, the AI provider, to work out the
            edit. When you use the Whisper voice engine, the recording is sent to Groq for transcription. BolSite does not keep the text or the audio
            after answering.
          </li>
          <li>To protect the free AI quota, the server counts commands per connection for a short time, using a one-way hash of the IP address.</li>
        </ul>

        <h2>If you sign in</h2>
        <ul>
          <li>Your email address (for the sign-in link) and a display name, stored by Supabase, our database and login provider.</li>
          <li>Your websites, their published versions and their addresses, so you can edit them from any device and publish them.</li>
          <li>A sign-in cookie that keeps you logged in. It is not used for tracking or advertising.</li>
          <li>Whether you want an email for each new message, per website.</li>
        </ul>

        <h2>Visitors of a published website</h2>
        <ul>
          <li>
            <strong className="text-foreground">Messages, orders and bookings</strong> that a visitor sends (name, email or phone, the message, order
            items, booking time) are stored for the website&apos;s owner, who sees them in their Inbox. The owner can mark them done, mark them as
            spam or delete them. A copy may be emailed to the owner through Resend.
          </li>
          <li>
            With each message we keep a salted one-way hash of the sender&apos;s IP address, only to stop spam (for example, more than five messages in
            ten minutes). The IP address itself is never stored.
          </li>
          <li>
            <strong className="text-foreground">Visitor statistics</strong> are daily totals only: number of page views, number of different visitors,
            and the website a visit came from (just the domain, such as google.com). No cookies are set and nothing is stored on the visitor&apos;s
            device. To count different visitors, the IP address and browser name are turned into a one-way hash with a secret that changes every day;
            those hashes are deleted once the day is over, so a visitor cannot be followed from one day to the next. Automated visitors (search
            bots, link previews) are not counted.
          </li>
          <li>Booking forms only learn which times are already taken, never who booked them.</li>
        </ul>

        <h2>Who processes the data</h2>
        <ul>
          <li>Supabase: database and login.</li>
          <li>Groq: the AI that turns commands into edits, and speech-to-text.</li>
          <li>Resend: notification emails to website owners.</li>
          <li>Vercel: hosting of BolSite and the published websites.</li>
        </ul>

        <h2>How long it is kept</h2>
        <ul>
          <li>Websites and messages: until the owner deletes them, or deletes their account.</li>
          <li>Daily visitor hashes: until the end of that day. Daily visitor totals: as long as the website exists.</li>
          <li>Deleting a website deletes its messages, orders, bookings and statistics with it.</li>
        </ul>

        <h2>Your choices</h2>
        <p>
          You can use the editor without an account, export your site as a file at any time, unpublish a website, turn off email notifications, and
          delete websites and messages yourself. To have your account and everything in it deleted, contact the maker of BolSite through{" "}
          <a href="https://talharizwan.dev/" className="text-foreground underline underline-offset-4" target="_blank" rel="noopener">
            talharizwan.dev
          </a>
          .
        </p>
        <p className="mt-10 text-xs">Last updated: December 2026.</p>
      </main>
    </div>
  );
}
