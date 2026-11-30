import { useSession } from "@agent-native/core/client/use-session";
import {
  IconArrowRight,
  IconCalendar,
  IconSparkles,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";

const LIVE_URL = "https://podium-fawn.vercel.app";
const REPO_URL = "https://github.com/Raga-vibe/podium";
const HACKATHON_URL = "https://www.builder.io/hackathon";

/**
 * True once the image at src has loaded, false when it failed. A missing
 * image (404) never renders a broken-image icon: callers show a skeleton
 * while loading and a plain note when the file is missing. There is no mock
 * fallback: the public page never shows fake board content.
 */
function useImageReady(src: string) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    const img = new Image();
    img.onload = () => setState("ready");
    img.onerror = () => setState("failed");
    img.src = src;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);
  return state;
}

/**
 * Hero preview: the real mission board screenshot, framed in a browser
 * window. The image is a binary asset, uploaded to public/ on GitHub web.
 */
function BoardPreview() {
  const state = useImageReady("/board.png");
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card text-left shadow-none">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-2 min-w-0 truncate rounded-md bg-muted px-3 py-1 text-xs text-muted-foreground">
          podium-fawn.vercel.app
        </span>
      </div>
      {state === "ready" ? (
        <img
          src="/board.png"
          alt="Podium mission board for the Builder.io Agent-Native Hackathon, showing the requirements, progress, rubric score and timeline"
          width={1280}
          height={900}
          className="block h-auto w-full"
        />
      ) : state === "failed" ? (
        <p className="p-6 text-sm text-muted-foreground">
          Board preview unavailable. Sign in to see the live board.
        </p>
      ) : (
        <div className="h-[300px] w-full animate-pulse bg-muted/60" aria-label="Loading board preview" />
      )}
    </div>
  );
}

/** Second screenshot, hidden entirely while /home.png is missing. */
function HomeShot() {
  const state = useImageReady("/home.png");
  if (state !== "ready") return null;
  return (
    <figure className="mt-8 overflow-hidden rounded-2xl border border-border bg-card shadow-none">
      <img
        src="/home.png"
        alt="Podium home page listing hackathons with progress bars, deadlines and the morning brief"
        loading="lazy"
        width={1280}
        height={900}
        className="block h-auto w-full"
      />
      <figcaption className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
        Hackathons at a glance: progress, deadlines, and the morning
        brief.
      </figcaption>
    </figure>
  );
}

const STEPS = [
  {
    n: "01",
    title: "Paste a hackathon URL",
    body: "Podium reads the page and its rules, then pulls out the deadlines, requirements, rubric and prizes. No copy-pasting the rulebook.",
  },
  {
    n: "02",
    title: "Work the board with the agent",
    body: "Tick requirements off by hand. Ask what's left, argue with a score, and let the agent rescore and suggest the single highest-impact fix.",
  },
  {
    n: "03",
    title: "Ship the submission",
    body: "Draft the submission from the board, add the deadline to your calendar with 24-hour and 2-hour alerts, and get a brief every morning until you submit.",
  },
];

const FEATURES = [
  {
    title: "Mission board",
    body: "Every requirement from the rules, grouped by build, demo, submission and eligibility, with progress, drag reorder and inline editing.",
  },
  {
    title: "Rubric coach",
    body: "Honest 0–10 scores per criterion with a rationale and one top fix. Disagree with a score and the agent rescores it.",
  },
  {
    title: "Daily brief",
    body: "A short brief every morning: time left, your top three open items, and your weakest criterion.",
  },
  {
    title: "Calendar export",
    body: "Deadlines and milestones as a standard .ics file with 24-hour and 2-hour alerts. Works in Google, Apple and Outlook calendars.",
  },
  {
    title: "You and the agent, one board",
    body: "You and the agent read and write the same data. Whatever you tick, the agent sees. Whatever the agent drafts, you see.",
  },
  {
    title: "Builder.io first, Gemini fallback",
    body: "Runs on Builder.io for the team, with a Gemini fallback so the agent keeps working.",
  },
];

export default function LandingPage() {
  const { status } = useSession();
  const [searchParams] = useSearchParams();
  // Signed-in visitors are sent to /home, so there is no way back to this
  // page from inside the app. ?preview=1 skips the redirect, letting a
  // signed-in user (or judge) view the landing page itself.
  const preview = searchParams.get("preview") === "1";
  if (status === "authenticated" && !preview) {
    return <Navigate to="/home" replace />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-2 px-6 sm:gap-4">
          <Link to="/" className="flex shrink-0 items-center gap-2 font-medium tracking-tight">
            <img src="/podium-icon.svg" alt="Podium logo" className="size-6" />
            Podium
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex" aria-label="Product">
            <a href="#how-it-works" className="hover:text-foreground">How it works</a>
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-foreground">Open source</a>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link to="/guest">Try the demo</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link to="/home">Sign in</Link>
            </Button>
            <Button size="sm" asChild className="rounded-full bg-signal-orange font-medium text-white hover:bg-ember">
              <Link to="/home">
                Get started <IconArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto w-full max-w-7xl px-6 pt-16 pb-16 sm:pt-24">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-signal-orange/30 bg-signal-orange/10 px-3 py-1 text-xs font-medium text-burnt-orange dark:text-ember">
                <IconSparkles className="size-3.5 shrink-0" aria-hidden />
                Builder.io Agent-Native Hackathon
              </p>
              <h1 className="font-display mt-5 text-5xl leading-[1.05] font-normal tracking-[-0.02em] sm:text-[56px]">
                Turn any hackathon page into a live mission board.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
                Paste a hackathon URL and Podium&apos;s agent reads the rules,
                deadlines, requirements and rubric into a board you share. Get
                coached toward a winning entry, then draft the submission.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button size="lg" asChild className="h-11 rounded-full bg-signal-orange px-5 font-medium text-white hover:bg-ember">
                  <Link to="/home">
                    Get started <IconArrowRight className="size-4" aria-hidden />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link to="/guest">Try the demo</Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <a href={REPO_URL} target="_blank" rel="noreferrer">
                    View on GitHub
                  </a>
                </Button>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                Live now at{" "}
                <a href={LIVE_URL} className="font-medium text-foreground underline underline-offset-2">
                  podium-fawn.vercel.app
                </a>
              </p>
            </div>
            <BoardPreview />
          </div>
        </section>

        <section id="how-it-works" className="mx-auto w-full max-w-7xl scroll-mt-20 px-6 py-16">
          <h2 className="text-2xl font-medium tracking-tight">How it works</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <article key={step.n} className="rounded-2xl border border-border bg-card p-6">
                <p className="font-display text-sm text-signal-orange">{step.n}</p>
                <h3 className="mt-2 font-medium">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
              </article>
            ))}
          </div>
          <HomeShot />
        </section>

        <section id="features" className="mx-auto w-full max-w-7xl scroll-mt-20 px-6 py-16">
          <h2 className="text-2xl font-medium tracking-tight">Everything you need to ship</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="rounded-2xl border border-border bg-card p-6">
                <h3 className="font-medium">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-7xl px-6 py-16">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-signal-orange/30 bg-signal-orange/5 p-6 sm:p-8 lg:flex-row lg:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-2xl font-medium tracking-tight">
                <IconCalendar className="size-6 shrink-0 text-signal-orange" aria-hidden />
                The next deadline is closer than it looks.
              </h2>
              <p className="mt-2 max-w-xl text-muted-foreground">
                Podium is itself a hackathon entry. It was built for the{" "}
                <a href={HACKATHON_URL} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-2">
                  Builder.io Agent-Native Hackathon
                </a>
                , and it works for yours too.
              </p>
            </div>
            <Button size="lg" asChild className="h-11 shrink-0 rounded-full bg-signal-orange px-5 font-medium text-white hover:bg-ember">
              <Link to="/home">
                Get started <IconArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-6 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2">
            <img src="/podium-icon.svg" alt="Podium logo" className="size-5" />
            Podium · Built during the Builder.io Agent-Native Hackathon, Nov 2026.
          </p>
          <p>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
              GitHub
            </a>
            {" · "}
            <a href={LIVE_URL} className="underline underline-offset-2 hover:text-foreground">
              Live app
            </a>
            {" · "}
            <Link to="/privacy" className="underline underline-offset-2 hover:text-foreground">
              Privacy
            </Link>
            {" · "}
            <Link to="/terms" className="underline underline-offset-2 hover:text-foreground">
              Terms
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
