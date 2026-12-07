import { CopyEmail } from "@/components/copy-email";
import { PictureHover } from "@/components/picture-hover";
import { DATA } from "@/data/resume";
import Link from "next/link";

const social = Object.fromEntries(
  DATA.socials.map((s) => [s.label, s.href]),
);

// Evaluated once per build, so this is effectively the deploy date.
const lastUpdated = new Date().toLocaleDateString("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
});

export default function Page() {
  return (
    <main className="space-y-4">
      <section id="intro" className="space-y-6">
        <div className="space-y-2">
          <h1 className="font-pixel text-3xl font-bold tracking-tight sm:text-4xl">
            Hej, I’m Er<span className="inline-block ml-[0.04em]">ik</span>
          </h1>
          <p className="text-foreground">{DATA.description}</p>
        </div>

        <PictureHover className="space-y-4 text-base leading-relaxed text-muted-foreground text-pretty">
          <p>
            Money is the most surveilled thing in your life. Every transaction
            watched, scored, and stored, often forever. It doesn’t have to be
            this way, and a small group of people are working to change it.
            I’m one of them.
          </p>
          <p>
            I’m a{" "}
            <a
              href="https://hrf.org/latest/hrf-grants-800-million-satoshis-to-22-freedom-tech-projects-worldwide/"
              data-picture="/pictures/hrf-grant.webp"
              target="_blank"
              rel="noopener noreferrer"
            >
              Human Rights Foundation grantee
            </a>{" "}
            working on{" "}
            <a
              href="https://cashu.space"
              data-picture="/pictures/cashu.webp"
              target="_blank"
              rel="noopener noreferrer"
            >
              Cashu
            </a>
            , an open ecash protocol for bitcoin, descended from David Chaum’s
            1983 work on untraceable digital cash.
          </p>
          <p>
            Right now I’m designing{" "}
            <a
              href="https://cashu.me"
              data-picture="/pictures/cashu-me.webp"
              target="_blank"
              rel="noopener noreferrer"
            >
              Cashu.me
            </a>
            ’s native Apple and Android apps, and lead product design on{" "}
            <a
              href="https://numopay.org/"
              data-picture="/pictures/numo.webp"
              target="_blank"
              rel="noopener noreferrer"
            >
              Numo
            </a>
            , a point-of-sale app for accepting Bitcoin with a tap. My latest
            project is{" "}
            <a
              href="https://www.feltwallet.com/"
              data-picture="/pictures/felt.webp"
              target="_blank"
              rel="noopener noreferrer"
            >
              felt
            </a>
            , the first mobile Bitcoin wallet with an on-chain quantum vault,
            live on mainnet without a soft fork. I’m also building{" "}
            <a
              href="https://www.zeileapp.com/"
              data-picture="/pictures/zeile.webp"
              target="_blank"
              rel="noopener noreferrer"
            >
              Zeile
            </a>
            ,{" "}
            <a
              href="https://sltracker.app/"
              data-picture="/pictures/sl-tracker.webp"
              target="_blank"
              rel="noopener noreferrer"
            >
              SL Tracker
            </a>
            , and{" "}
            <a
              href="https://www.cypherpunklibrary.com"
              data-picture="/pictures/cypherpunk-library.webp"
              target="_blank"
              rel="noopener noreferrer"
            >
              The Cypherpunk Library
            </a>
            , <Link href="/projects">among others</Link>.
          </p>
          <p>
            Previously, I was the Founding Designer at{" "}
            <a
              href="https://hoseki.app"
              data-picture="/pictures/hoseki.webp"
              target="_blank"
              rel="noopener noreferrer"
            >
              Hoseki
            </a>
            , building proof of ownership infrastructure for bitcoin. Before
            Bitcoin, I was a Senior UX Designer at Ericsson and a UX / UI
            Designer at Accenture.
          </p>
        </PictureHover>
      </section>

      <section id="rotation" className="space-y-4 pt-4">
        <h2 className="font-pixel text-xl font-bold tracking-tight">
          Recent rotation
        </h2>
        <ul className="space-y-1.5 text-base leading-relaxed text-muted-foreground">
          {DATA.rotation.map((item) => (
            <li key={item.title}>
              {"href" in item ? (
                <a href={item.href} target="_blank" rel="noopener noreferrer">
                  {item.title}
                </a>
              ) : (
                <>
                  {item.title}{" "}
                  <span className="opacity-70">- {item.by}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section id="contact" className="pt-4">
        <p className="text-base leading-relaxed text-muted-foreground text-pretty">
          Email me at <CopyEmail email={DATA.email} />, or find me on{" "}
          <a href={social.X} target="_blank" rel="noopener noreferrer">
            X
          </a>
          ,{" "}
          <a href={social.Nostr} target="_blank" rel="noopener noreferrer">
            Nostr
          </a>
          ,{" "}
          <a href={social.GitHub} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          , and{" "}
          <a href={social.Substack} target="_blank" rel="noopener noreferrer">
            Substack
          </a>
          . I read everything that lands.
        </p>
      </section>

      <p className="pt-8 text-sm text-muted-foreground">
        Last updated <time>{lastUpdated}</time>
      </p>
    </main>
  );
}
