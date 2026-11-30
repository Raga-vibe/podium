import { callAction } from "@agent-native/core/client/hooks";
import { IconLoader2 } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import {
  HERMES_HACKATHON_URL,
  sameHackathonUrl,
} from "@/lib/podium";

/**
 * Demo account for judges. It holds only demo boards. The demo password
 * never reaches the browser: this page posts to the server route
 * /api/guest-signin, which signs in the demo account server-side and
 * redirects here to /home. Every guest entry resets the Builder.io board
 * and clears the Hermes board, so each judge starts from fresh boards.
 */

export default function Guest() {
  const [status, setStatus] = useState("Signing you in to the demo…");
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      try {
        // Server-side demo sign-in: the password never reaches the browser.
        // The route signs in the demo account and redirects to /home (or
        // to /sign-in?demo=failed when the sign-in fails). Fetch follows
        // the redirect, so check where it landed.
        const res = await fetch("/api/guest-signin", {
          method: "POST",
          credentials: "include",
        });
        if (!res.ok || !res.url.endsWith("/home")) {
          throw new Error("Demo sign-in failed. Please sign in instead.");
        }
        setStatus("Resetting the demo boards…");
        await callAction("reset-demo", {});
        // Clear the Hermes board too, so the next Home visit seeds it fresh.
        // Best effort: if it fails, the Hermes board just keeps its progress.
        try {
          const listed = await callAction("list-hackathons", {});
          const hermes = listed.hackathons.find((h) =>
            sameHackathonUrl(h.url, HERMES_HACKATHON_URL),
          );
          if (hermes) {
            await callAction("clear-board", { id: hermes.id });
          }
        } catch {
          // Ignore: the Builder.io board is already fresh.
        }
        window.location.href = "/home";
      } catch (e) {
        setError(e instanceof Error ? e.message : "Demo sign-in failed.");
      }
    })();
  }, []);

  if (error) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 text-center">
        <p className="font-medium">Could not start the demo</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Link
          to="/sign-in"
          className="mt-4 font-medium underline underline-offset-2"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="flex items-center gap-2 font-medium">
        <IconLoader2 className="size-4 motion-safe:animate-spin" aria-hidden />
        {status}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        The demo signs you into the shared demo account and resets its
        Builder.io and Hermes boards to a fresh state.
      </p>
    </div>
  );
}
