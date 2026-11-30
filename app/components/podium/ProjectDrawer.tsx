import {
  actionErrorMessage,
  useActionMutation,
} from "@agent-native/core/client/hooks";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Project } from "@/lib/podium";

export function ProjectDrawer({
  hackathonId,
  hackathonName,
  project,
  open,
  onOpenChange,
}: {
  hackathonId: string;
  hackathonName: string;
  project: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState(project?.name ?? "");
  const [pitch, setPitch] = useState(project?.pitch ?? "");
  const [repoUrl, setRepoUrl] = useState(project?.repoUrl ?? "");
  const [demoUrl, setDemoUrl] = useState(project?.demoUrl ?? "");
  const [liveUrl, setLiveUrl] = useState(project?.liveUrl ?? "");
  const [urlErrors, setUrlErrors] = useState<{
    repo?: string | undefined;
    demo?: string | undefined;
    live?: string | undefined;
  }>({});
  const save = useActionMutation("save-project");

  // Sync the form only when the drawer opens. Syncing on every project
  // change would wipe what the user is typing when the agent saves the
  // project (or a refetch lands) while the drawer is open.
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setName(project?.name ?? "");
      setPitch(project?.pitch ?? "");
      setRepoUrl(project?.repoUrl ?? "");
      setDemoUrl(project?.demoUrl ?? "");
      setLiveUrl(project?.liveUrl ?? "");
      setUrlErrors({});
    }
    wasOpen.current = open;
  }, [open, project]);

  function validateUrl(value: string): string | undefined {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    try {
      const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return "Use an http or https link.";
      }
      return undefined;
    } catch {
      return "That does not look like a URL.";
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Give your project a name first.");
      return;
    }
    // Inline URL validation: a bad link is caught here, not after submit.
    const errors = {
      repo: validateUrl(repoUrl),
      demo: validateUrl(demoUrl),
      live: validateUrl(liveUrl),
    };
    setUrlErrors(errors);
    if (errors.repo || errors.demo || errors.live) return;
    save.mutate(
      {
        hackathonId,
        name: trimmedName,
        pitch: pitch.trim() || undefined,
        repoUrl: repoUrl.trim() || undefined,
        demoUrl: demoUrl.trim() || undefined,
        liveUrl: liveUrl.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success("Project saved.");
          onOpenChange(false);
        },
        onError: (error) =>
          toast.error(actionErrorMessage(error) ?? "Could not save the project."),
      },
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-medium">Your project</SheetTitle>
          <SheetDescription>
            What are you building for {hackathonName}? The rubric coach scores
            this, and the submission writer drafts from it.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="project-name">Project name</Label>
            <Input
              id="project-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Podium"
              autoComplete="off"
              className="h-11 rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-pitch">Pitch</Label>
            <textarea
              id="project-pitch"
              value={pitch}
              onChange={(event) => setPitch(event.target.value)}
              placeholder="One or two sentences: what it does and why it wins."
              rows={3}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-signal-orange focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-repo">Repo URL</Label>
            <Input
              id="project-repo"
              type="url"
              inputMode="url"
              value={repoUrl}
              onChange={(event) => setRepoUrl(event.target.value)}
              placeholder="https://github.com/you/project"
              autoComplete="off"
              className="h-11 rounded-lg"
              aria-invalid={Boolean(urlErrors.repo)}
              aria-describedby={urlErrors.repo ? "project-repo-error" : undefined}
            />
            {urlErrors.repo ? (
              <p id="project-repo-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
                {urlErrors.repo}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-demo">Demo URL (Clips)</Label>
            <Input
              id="project-demo"
              type="url"
              inputMode="url"
              value={demoUrl}
              onChange={(event) => setDemoUrl(event.target.value)}
              placeholder="https://your-demo-clip-link"
              autoComplete="off"
              className="h-11 rounded-lg"
              aria-invalid={Boolean(urlErrors.demo)}
              aria-describedby={urlErrors.demo ? "project-demo-error" : undefined}
            />
            {urlErrors.demo ? (
              <p id="project-demo-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
                {urlErrors.demo}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-live">Live URL</Label>
            <Input
              id="project-live"
              type="url"
              inputMode="url"
              value={liveUrl}
              onChange={(event) => setLiveUrl(event.target.value)}
              placeholder="https://your-deployed-app"
              autoComplete="off"
              className="h-11 rounded-lg"
              aria-invalid={Boolean(urlErrors.live)}
              aria-describedby={urlErrors.live ? "project-live-error" : undefined}
            />
            {urlErrors.live ? (
              <p id="project-live-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
                {urlErrors.live}
              </p>
            ) : null}
          </div>
          <Button
            type="submit"
            disabled={save.isPending}
            className="h-11 w-full rounded-full bg-signal-orange font-medium text-white hover:bg-ember"
          >
            {save.isPending ? "Saving…" : "Save project"}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
