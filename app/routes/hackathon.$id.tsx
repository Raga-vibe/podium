import {
  actionErrorMessage,
  callAction,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconArrowLeft,
  IconCheck,
  IconFolder,
  IconLoader2,
  IconSparkles,
  IconX,
} from "@tabler/icons-react";
import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/podium/ConfirmDialog";
import { Countdown } from "@/components/podium/Countdown";
import { DraftPanel } from "@/components/podium/DraftPanel";
import { ImportBar } from "@/components/podium/ImportBar";
import { MissionBoard } from "@/components/podium/MissionBoard";
import { ProjectDrawer } from "@/components/podium/ProjectDrawer";
import { RubricPanel } from "@/components/podium/RubricPanel";
import { TimelinePanel } from "@/components/podium/TimelinePanel";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  askAgent,
  formatInZone,
  formatLocal,
  HERMES_HACKATHON_URL,
  sameHackathonUrl,
  SEED_HACKATHON_URL,
  weakestCriterion,
} from "@/lib/podium";

export function meta() {
  return [{ title: "Podium: Mission board" }];
}

type Selection =
  | { kind: "requirement"; id: string; text: string }
  | { kind: "criterion"; id: string; text: string }
  | null;

interface WhatsLeftResult {
  open: Array<{ id: string; title: string; state: string }>;
  deadline: string | null;
  timeLeft: { days: number; hours: number; overdue: boolean } | null;
  weakestCriterion: { name: string; score: number; topFix: string | null } | null;
  counts: { total: number; done: number; open: number };
}

interface ReadinessResult {
  ready: boolean;
  checks: Array<{ label: string; ok: boolean; detail: string }>;
  fixes: string[];
}

export default function HackathonRoute() {
  const { id } = useParams();
  const navigate = useNavigate();
  const hackathonId = id ?? "";
  const query = useActionQuery("get-hackathon", { id: hackathonId });
  const [projectOpen, setProjectOpen] = useState(false);
  const [selection, setSelection] = useState<Selection>(null);
  const [resetting, setResetting] = useState(false);
  const [clearing, setClearing] = useState(false);
  // Direct results for the deterministic actions: the board answers
  // "what's left?" and "am I ready?" itself, without waiting on the agent.
  const [whatsLeft, setWhatsLeft] = useState<WhatsLeftResult | null>(null);
  const [readiness, setReadiness] = useState<ReadinessResult | null>(null);
  const [checking, setChecking] = useState<"whats-left" | "readiness" | null>(null);

  const handleSelect = useCallback((next: Selection) => setSelection(next), []);

  async function resetDemo() {
    setResetting(true);
    try {
      await callAction("reset-demo", {});
      await query.refetch();
      toast.success("Demo board reset");
    } catch {
      toast.error("Could not reset the demo board. Try again.");
    } finally {
      setResetting(false);
    }
  }

  async function clearBoard() {
    setClearing(true);
    try {
      // Clearing the Hermes starter board on purpose: remember it, so Home
      // does not seed it back on the next visit.
      if (query.data && sameHackathonUrl(query.data.hackathon.url, HERMES_HACKATHON_URL)) {
        try {
          window.localStorage.setItem("podium:hermes-declined", "1");
        } catch {
          // Storage unavailable: the board still clears; it may re-seed.
        }
      }
      await callAction("clear-board", { id: hackathonId });
      toast.success("Board cleared");
      navigate("/home");
    } catch {
      toast.error("Could not clear the board. Try again.");
    } finally {
      setClearing(false);
    }
  }

  async function showWhatsLeft() {
    setChecking("whats-left");
    setReadiness(null);
    try {
      const result = (await callAction(
        "whats-left",
        { hackathonId },
        { method: "GET" },
      )) as WhatsLeftResult;
      setWhatsLeft(result);
    } catch {
      toast.error("Could not check what's left. Try again.");
    } finally {
      setChecking(null);
    }
  }

  async function showReadiness() {
    setChecking("readiness");
    setWhatsLeft(null);
    try {
      const result = (await callAction(
        "check-readiness",
        { hackathonId },
        { method: "GET" },
      )) as ReadinessResult;
      setReadiness(result);
    } catch {
      toast.error("Could not check readiness. Try again.");
    } finally {
      setChecking(null);
    }
  }

  if (query.isPending) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 px-6 py-8">
        <Skeleton className="h-10 w-2/3 rounded-2xl" />
        <Skeleton className="h-6 w-1/2 rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-96 rounded-2xl lg:col-span-2" />
          <div className="space-y-4">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-48 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="mx-auto w-full max-w-7xl px-6 py-8">
        <Card className="rounded-2xl shadow-none">
          <CardContent className="py-10 text-center">
            <p role="alert" className="text-sm">
              Could not load this hackathon.{" "}
              {actionErrorMessage(query.error) ?? "It may not exist."}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Button variant="outline" onClick={() => void query.refetch()}>
                Retry
              </Button>
              <Button asChild variant="ghost">
                <Link to="/home">Back to Podium</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const data = query.data;
  const { hackathon } = data;
  const weakest = weakestCriterion(data.rubricCriteria, data.scores);
  const organizerTime = formatInZone(
    hackathon.submissionDeadline,
    hackathon.organizerTimezone,
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-8">
      <Link
        to="/home"
        className="mb-4 inline-flex items-center gap-1 rounded text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-signal-orange focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <IconArrowLeft className="size-4" aria-hidden /> All hackathons
      </Link>
      <div className="mb-6">
        <ImportBar />
      </div>

      <header className="mt-3 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-4xl leading-[1.1] font-normal tracking-[-0.02em]">
              {hackathon.name}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {hackathon.organizer ? `${hackathon.organizer} · ` : ""}
              <a
                href={hackathon.url}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                Hackathon page
              </a>
              {hackathon.prizeSummary ? ` · ${hackathon.prizeSummary}` : ""}
            </p>
            <div className="mt-4">
              <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
                Submissions close in
              </p>
              <p className="mt-1">
                <Countdown
                  deadline={hackathon.submissionDeadline}
                  className="font-display text-3xl text-signal-orange"
                />
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                due {formatLocal(hackathon.submissionDeadline)}
                {organizerTime ? ` · ${organizerTime}` : ""}
              </p>
            </div>
          </div>
          <Button variant="outline" className="h-10 rounded-full px-4" onClick={() => setProjectOpen(true)}>
            <IconFolder className="size-4" aria-hidden />
            {data.project ? data.project.name : "Add your project"}
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2" aria-label="Check the board">
          <Button
            size="sm"
            variant="outline"
            className="h-10 rounded-full px-4"
            disabled={checking !== null}
            onClick={() => void showWhatsLeft()}
          >
            {checking === "whats-left" ? "Checking…" : "What's left?"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-10 rounded-full px-4"
            disabled={checking !== null}
            onClick={() => void showReadiness()}
          >
            {checking === "readiness" ? "Checking…" : "Am I ready to submit?"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-10 rounded-full px-4"
            disabled={!weakest}
            onClick={() =>
              weakest &&
              askAgent(
                `Fix my weakest criterion for the hackathon "${hackathon.name}": "${weakest.criterion.name}" is at ${weakest.score.score}/10. Top fix: ${weakest.score.topFix ?? "not given"}. Tell me the single most impactful change and update the board.`,
                { hackathonId, criterionId: weakest.criterion.id, skill: "rubric-coach" },
              )
            }
          >
            Fix my weakest criterion
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-10 rounded-full px-4"
            onClick={() =>
              askAgent(
                `Draft my submission for the hackathon "${hackathon.name}" using the submission-writer skill. Write the submission description plus the "built during the event" disclosure from the board and project, then save the draft.`,
                { hackathonId, skill: "submission-writer" },
              )
            }
          >
            <IconSparkles className="size-4" aria-hidden /> Draft my submission
          </Button>
          {sameHackathonUrl(hackathon.url, SEED_HACKATHON_URL) ? (
            <ConfirmDialog
              title="Reset the demo board?"
              description="All ticks, scores and the draft on this board will be cleared, and the rubric restored to the official criteria."
              confirmLabel="Reset demo"
              onConfirm={() => void resetDemo()}
              trigger={
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={resetting}
                  title="Restore the demo board to its fresh state"
                >
                  {resetting ? (
                    <>
                      <IconLoader2
                        className="size-4 motion-safe:animate-spin"
                        aria-hidden
                      />{" "}
                      Resetting…
                    </>
                  ) : (
                    "Reset demo"
                  )}
                </Button>
              }
            />
          ) : null}
          <ConfirmDialog
            title="Clear this board?"
            description={`This deletes the hackathon and everything on it (requirements, scores, draft, project). This cannot be undone.${sameHackathonUrl(hackathon.url, HERMES_HACKATHON_URL) ? " The Hermes starter board will not come back." : ""}`}
            confirmLabel="Clear board"
            destructive
            onConfirm={() => void clearBoard()}
            trigger={
              <Button
                size="sm"
                variant="ghost"
                disabled={clearing}
                title="Delete this board and everything on it"
                className="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
              >
                {clearing ? (
                  <>
                    <IconLoader2
                      className="size-4 motion-safe:animate-spin"
                      aria-hidden
                    />{" "}
                    Clearing…
                  </>
                ) : (
                  "Clear board"
                )}
              </Button>
            }
          />
        </div>
        {whatsLeft || readiness ? (
          <div className="mt-4 rounded-2xl border p-4" role="status">
            <div className="flex items-start justify-between gap-3">
              <p className="font-medium">
                {readiness
                  ? readiness.ready
                    ? "Ready to submit"
                    : "Not ready yet"
                  : whatsLeft
                    ? `${whatsLeft.counts.open} of ${whatsLeft.counts.total} requirements left`
                    : ""}
              </p>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 w-8 p-0"
                aria-label="Dismiss"
                onClick={() => {
                  setWhatsLeft(null);
                  setReadiness(null);
                }}
              >
                <IconX className="size-4" aria-hidden />
              </Button>
            </div>
            {whatsLeft ? (
              <div className="mt-2 space-y-2 text-sm">
                {whatsLeft.timeLeft ? (
                  <p className="text-muted-foreground">
                    {whatsLeft.timeLeft.overdue
                      ? `Overdue by ${whatsLeft.timeLeft.days}d ${whatsLeft.timeLeft.hours}h`
                      : `${whatsLeft.timeLeft.days}d ${whatsLeft.timeLeft.hours}h left`}
                  </p>
                ) : null}
                {whatsLeft.open.length === 0 ? (
                  <p>Nothing open. Every requirement is done.</p>
                ) : (
                  <ul className="list-disc space-y-1 pl-5">
                    {whatsLeft.open.map((r) => (
                      <li key={r.id}>
                        {r.title}
                        {r.state === "proposed" ? " (needs review)" : ""}
                      </li>
                    ))}
                  </ul>
                )}
                {whatsLeft.weakestCriterion ? (
                  <p className="text-muted-foreground">
                    Weakest criterion: {whatsLeft.weakestCriterion.name} at{" "}
                    {whatsLeft.weakestCriterion.score} / 10
                    {whatsLeft.weakestCriterion.topFix
                      ? `, top fix: ${whatsLeft.weakestCriterion.topFix}`
                      : ""}
                  </p>
                ) : null}
              </div>
            ) : null}
            {readiness ? (
              <div className="mt-2 space-y-2 text-sm">
                <ul className="space-y-1">
                  {readiness.checks.map((c) => (
                    <li key={c.label} className="flex items-start gap-2">
                      {c.ok ? (
                        <IconCheck className="mt-0.5 size-4 shrink-0 text-green-600 dark:text-green-400" aria-hidden />
                      ) : (
                        <IconX className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden />
                      )}
                      <span>
                        <span className="font-medium">{c.label}:</span> {c.detail}
                      </span>
                    </li>
                  ))}
                </ul>
                {readiness.fixes.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                    {readiness.fixes.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {selection ? (
          <p className="mt-3 text-xs text-muted-foreground" role="status">
            Selected: {selection.text}. Type “fix this” in the agent sidebar
            and the agent targets it.
          </p>
        ) : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="rounded-2xl shadow-none lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-xl font-medium">Mission board</CardTitle>
          </CardHeader>
          <CardContent>
            <MissionBoard
              hackathonId={hackathonId}
              requirements={data.requirements}
              selectedId={selection?.kind === "requirement" ? selection.id : null}
              onSelect={handleSelect}
            />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-2xl shadow-none">
            <CardHeader>
              <CardTitle className="text-xl font-medium">Rubric</CardTitle>
            </CardHeader>
            <CardContent>
              <RubricPanel
                hackathonId={hackathonId}
                hackathonName={hackathon.name}
                criteria={data.rubricCriteria}
                scores={data.scores}
                weightedTotal={data.weightedTotal}
                selectedId={selection?.kind === "criterion" ? selection.id : null}
                onSelect={handleSelect}
              />
            </CardContent>
          </Card>

          <Card className="rounded-2xl shadow-none">
            <CardHeader>
              <CardTitle className="text-xl font-medium">Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <TimelinePanel
                hackathonId={hackathonId}
                milestones={data.milestones}
                deadline={hackathon.submissionDeadline}
                organizerTimezone={hackathon.organizerTimezone}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="mt-6 rounded-2xl shadow-none">
        <CardHeader>
          <CardTitle className="text-xl font-medium">Submission draft</CardTitle>
        </CardHeader>
        <CardContent>
          <DraftPanel
            hackathonId={hackathonId}
            hackathonName={hackathon.name}
            initialBody={data.draft?.body ?? null}
            links={{
              repoUrl: data.project?.repoUrl ?? null,
              demoUrl: data.project?.demoUrl ?? null,
              liveUrl: data.project?.liveUrl ?? null,
            }}
          />
        </CardContent>
      </Card>

      <ProjectDrawer
        hackathonId={hackathonId}
        hackathonName={hackathon.name}
        project={data.project}
        open={projectOpen}
        onOpenChange={setProjectOpen}
      />
    </div>
  );
}
