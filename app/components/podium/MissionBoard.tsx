import {
  actionErrorMessage,
  useActionMutation,
} from "@agent-native/core/client/hooks";
import {
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconGripVertical,
  IconPlus,
  IconRobot,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/podium/ConfirmDialog";
import { selectItem } from "@/components/podium/selection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_CATEGORY_LABELS,
  type Requirement,
  type RequirementCategory,
} from "@/lib/podium";

const RequirementRow = memo(function RequirementRow({
  requirement,
  hackathonId,
  requirements,
  selected,
  onSelect,
}: {
  requirement: Requirement;
  hackathonId: string;
  /** Full board order, so a move can rebuild the whole id list. */
  requirements: Requirement[];
  selected: boolean;
  onSelect: (id: string, title: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(requirement.title);
  const [dragging, setDragging] = useState(false);
  // Guards the Enter-then-blur double save: Enter calls saveTitle and the
  // blur that follows would call it again before the prop updates.
  const savingRef = useRef(false);
  const toggle = useActionMutation("toggle-requirement");
  const update = useActionMutation("update-requirement");
  const accept = useActionMutation("accept-requirement");
  const remove = useActionMutation("delete-requirement");
  const reorder = useActionMutation("reorder-requirements");

  // The title is local state while editing; sync it when the saved title
  // changes from elsewhere (agent edit, resave), but never while editing.
  useEffect(() => {
    if (!editing) setTitle(requirement.title);
  }, [requirement.title, editing]);

  function saveTitle() {
    if (savingRef.current) return;
    setEditing(false);
    const next = title.trim();
    if (next && next !== requirement.title) {
      savingRef.current = true;
      update.mutate(
        { id: requirement.id, title: next },
        {
          onError: (error) => toast.error(actionErrorMessage(error) ?? "Could not save the title."),
          onSettled: () => {
            savingRef.current = false;
          },
        },
      );
    } else {
      setTitle(requirement.title);
    }
  }

  // The board displays requirements grouped by category, so a move only
  // makes sense inside the item's own group: the category is a property of
  // the requirement, and get-hackathon re-sorts by group, so a cross-group
  // move would snap back on refetch. The group is contiguous in board
  // order, so the reordered group splices back in at its start.
  function reorderGroup(newGroup: string[]) {
    const groupSet = new Set(newGroup);
    const allIds = requirements.map((r) => r.id);
    const firstIndex = allIds.findIndex((id) => groupSet.has(id));
    const rest = allIds.filter((id) => !groupSet.has(id));
    const ids = [...rest];
    ids.splice(firstIndex < 0 ? ids.length : firstIndex, 0, ...newGroup);
    reorder.mutate(
      { hackathonId, ids },
      { onError: (error) => toast.error(actionErrorMessage(error) ?? "Could not reorder.") },
    );
  }

  function move(direction: -1 | 1) {
    const group = requirements
      .filter((r) => r.category === requirement.category)
      .map((r) => r.id);
    const index = group.indexOf(requirement.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= group.length) return;
    const newGroup = [...group];
    const [moved] = newGroup.splice(index, 1);
    if (moved === undefined) return;
    newGroup.splice(target, 0, moved);
    reorderGroup(newGroup);
  }

  function onDrop(event: React.DragEvent) {
    event.preventDefault();
    setDragging(false);
    const draggedId = event.dataTransfer.getData("text/podium-requirement");
    if (!draggedId || draggedId === requirement.id) return;
    const dragged = requirements.find((r) => r.id === draggedId);
    // Cross-group drops are ignored: the category is a property of the
    // requirement, so a drop into another group cannot stick.
    if (!dragged || dragged.category !== requirement.category) return;
    const group = requirements
      .filter((r) => r.category === requirement.category)
      .map((r) => r.id)
      .filter((id) => id !== draggedId);
    const targetIndex = group.indexOf(requirement.id);
    group.splice(targetIndex, 0, draggedId);
    reorderGroup(group);
  }

  const group = requirements.filter((r) => r.category === requirement.category);
  const groupIndex = group.findIndex((r) => r.id === requirement.id);
  const isFirstInGroup = groupIndex <= 0;
  const isLastInGroup = groupIndex < 0 || groupIndex >= group.length - 1;

  return (
    <li
      draggable={!editing}
      onDragStart={(event) => {
        event.dataTransfer.setData("text/podium-requirement", requirement.id);
        event.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      onClick={() => onSelect(requirement.id, requirement.title)}
      className={`flex items-start gap-3 rounded-xl border p-4 transition-colors duration-150 ${
        selected
          ? "border-signal-orange/70 bg-signal-orange/5"
          : "border-border bg-card hover:border-signal-orange/40"
      } ${dragging ? "border-dashed border-signal-orange" : ""}`}
    >
      <span
        className="mt-0.5 cursor-grab text-muted-foreground"
        title="Drag to reorder"
        aria-hidden
      >
        <IconGripVertical className="size-4" />
      </span>
      <input
        type="checkbox"
        checked={requirement.done}
        disabled={toggle.isPending}
        onChange={() =>
          toggle.mutate(
            { id: requirement.id, done: !requirement.done },
            { onError: (error) => toast.error(actionErrorMessage(error) ?? "Could not update.") },
          )
        }
        onClick={(event) => event.stopPropagation()}
        aria-label={`Mark "${requirement.title}" as ${requirement.done ? "not done" : "done"}`}
        className="mt-0.5 size-6 shrink-0 accent-signal-orange disabled:opacity-50"
      />
      <div className="min-w-0 flex-1">
        {editing ? (
          <Input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={saveTitle}
            onKeyDown={(event) => {
              // Blur triggers the save through onBlur; calling saveTitle
              // here too would save twice.
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") {
                setTitle(requirement.title);
                setEditing(false);
              }
            }}
            onClick={(event) => event.stopPropagation()}
            aria-label="Requirement title"
            className="h-8"
          />
        ) : (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onSelect(requirement.id, requirement.title);
              savingRef.current = false;
              setEditing(true);
            }}
            className={`block w-full text-left text-base font-medium outline-none focus-visible:ring-2 focus-visible:ring-signal-orange focus-visible:ring-offset-2 focus-visible:ring-offset-background rounded ${
              requirement.done ? "text-muted-foreground line-through" : ""
            }`}
            title="Click to edit"
          >
            {requirement.title}
          </button>
        )}
        {requirement.detail ? (
          <p className="mt-0.5 text-sm text-muted-foreground">{requirement.detail}</p>
        ) : null}
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {requirement.source === "agent" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-signal-orange/15 px-2 py-0.5 font-medium text-burnt-orange dark:text-ember">
              <IconRobot className="size-3" aria-hidden /> agent
            </span>
          ) : null}
          {requirement.state === "proposed" ? (
            <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground">
              Needs review
            </span>
          ) : null}
          {requirement.status === "proposed" ? (
            <>
              <Button
                size="sm"
                variant="outline"
                className="h-9 px-3 text-xs"
                disabled={accept.isPending}
                onClick={(event) => {
                  event.stopPropagation();
                  accept.mutate(
                    { id: requirement.id, accept: true },
                    {
                      onSuccess: () => toast.success("Requirement accepted."),
                      onError: (error) => toast.error(actionErrorMessage(error) ?? "Could not accept."),
                    },
                  );
                }}
              >
                <IconCheck className="size-3" aria-hidden /> Accept
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-9 px-3 text-xs"
                disabled={accept.isPending}
                onClick={(event) => {
                  event.stopPropagation();
                  accept.mutate(
                    { id: requirement.id, accept: false },
                    {
                      onSuccess: () => toast.success("Requirement rejected."),
                      onError: (error) => toast.error(actionErrorMessage(error) ?? "Could not reject."),
                    },
                  );
                }}
              >
                <IconX className="size-3" aria-hidden /> Reject
              </Button>
            </>
          ) : null}
        </p>
      </div>
      <span className="flex shrink-0 flex-col">
        <Button
          size="sm"
          variant="ghost"
          className="h-10 w-10 p-0"
          disabled={reorder.isPending || isFirstInGroup}
          onClick={(event) => {
            event.stopPropagation();
            move(-1);
          }}
          aria-label={`Move "${requirement.title}" up`}
        >
          <IconChevronUp className="size-4" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-10 w-10 p-0"
          disabled={reorder.isPending || isLastInGroup}
          onClick={(event) => {
            event.stopPropagation();
            move(1);
          }}
          aria-label={`Move "${requirement.title}" down`}
        >
          <IconChevronDown className="size-4" />
        </Button>
      </span>
      <ConfirmDialog
        title={`Delete "${requirement.title}"?`}
        description="This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() =>
          remove.mutate(
            { id: requirement.id },
            {
              onSuccess: () => toast.success("Requirement deleted."),
              onError: (error) => toast.error(actionErrorMessage(error) ?? "Could not delete."),
            },
          )
        }
        trigger={
          <Button
            size="sm"
            variant="ghost"
            className="h-10 w-10 shrink-0 p-0 text-muted-foreground hover:text-red-600 dark:hover:text-red-400"
            disabled={remove.isPending}
            onClick={(event) => event.stopPropagation()}
            aria-label={`Delete "${requirement.title}"`}
          >
            <IconTrash className="size-4" />
          </Button>
        }
      />
    </li>
  );
});

/** The add form keeps its own state, so typing a title does not re-render
 * the whole board (every row) on each keystroke. */
function AddRequirementForm({ hackathonId }: { hackathonId: string }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<RequirementCategory>("build");
  const add = useActionMutation("add-requirement");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const next = title.trim();
    if (!next) return;
    add.mutate(
      { hackathonId, title: next, category },
      {
        onSuccess: () => {
          setTitle("");
          toast.success("Requirement added.");
        },
        onError: (error) => toast.error(actionErrorMessage(error) ?? "Could not add the requirement."),
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row" aria-label="Add a requirement">
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Add a requirement, e.g. Ship a demo video"
        aria-label="New requirement title"
        className="h-11 flex-1 rounded-lg bg-card"
      />
      <select
        value={category}
        onChange={(event) => setCategory(event.target.value as RequirementCategory)}
        aria-label="Requirement category"
        className="h-11 rounded-lg border border-input bg-card px-3 text-sm"
      >
        {REQUIREMENT_CATEGORIES.map((key) => (
          <option key={key} value={key}>
            {REQUIREMENT_CATEGORY_LABELS[key]}
          </option>
        ))}
      </select>
      <Button
        type="submit"
        disabled={add.isPending || title.trim().length === 0}
        className="h-11 rounded-full bg-signal-orange px-5 font-medium text-white hover:bg-ember"
      >
        <IconPlus className="size-4" aria-hidden /> Add
      </Button>
    </form>
  );
}

export function MissionBoard({
  hackathonId,
  requirements,
  selectedId,
  onSelect,
}: {
  hackathonId: string;
  requirements: Requirement[];
  selectedId: string | null;
  onSelect: (selection: { kind: "requirement"; id: string; text: string }) => void;
}) {
  // Grouped once per board change, not once per render per group.
  const groups = useMemo(() => {
    const byCategory = new Map<RequirementCategory, Requirement[]>();
    for (const key of REQUIREMENT_CATEGORIES) byCategory.set(key, []);
    for (const r of requirements) {
      const key = (REQUIREMENT_CATEGORIES as readonly string[]).includes(r.category)
        ? (r.category as RequirementCategory)
        : "build";
      byCategory.get(key)?.push(r);
    }
    return byCategory;
  }, [requirements]);

  const handleSelect = useCallback(
    (id: string, title: string) => {
      void selectItem({
        kind: "requirement",
        id,
        text: title,
        hackathonId,
      });
      onSelect({ kind: "requirement", id, text: title });
    },
    [hackathonId, onSelect],
  );

  return (
    <div className="space-y-5">
      {REQUIREMENT_CATEGORIES.map((categoryKey) => {
        const items = groups.get(categoryKey) ?? [];
        return (
          <section key={categoryKey} aria-label={`${REQUIREMENT_CATEGORY_LABELS[categoryKey]} requirements`}>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
              {REQUIREMENT_CATEGORY_LABELS[categoryKey]} · {items.filter((i) => i.done).length}/{items.length}
            </h3>
            {items.length === 0 ? (
              <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
                Nothing in {REQUIREMENT_CATEGORY_LABELS[categoryKey]} yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {items.map((requirement) => (
                  <RequirementRow
                    key={requirement.id}
                    requirement={requirement}
                    hackathonId={hackathonId}
                    requirements={requirements}
                    selected={selectedId === requirement.id}
                    onSelect={handleSelect}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {requirements.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No requirements yet. Import a hackathon page or add the first one below.
        </p>
      ) : null}
      <AddRequirementForm hackathonId={hackathonId} />
      <p className="text-xs text-muted-foreground">
        Click a requirement to select it, then type “fix this” in the agent
        sidebar and the agent targets that item. Drag rows or use the arrows to
        reorder within a group.
      </p>
    </div>
  );
}
