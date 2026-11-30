import { useEffect } from "react";

/**
 * The command menu (Cmd/Ctrl+K palette) is lazy-loaded: the toolkit's
 * CommandMenu module statically imports the rich-text composer, so keeping
 * the toolkit import in the shell would put the whole composer in every
 * page's initial bundle. These local helpers are the only pieces the shell
 * needs up front: the open event and the keyboard shortcut. They mirror the
 * toolkit's `openCommandMenu` / `useCommandMenuShortcut` exactly, including
 * the event name, so the lazy menu and the sidebar button keep working.
 */

/** Matches the toolkit's exported `COMMAND_MENU_OPEN_EVENT`. */
export const COMMAND_MENU_OPEN_EVENT = "agent-native:open-command-menu";

/** Ask the command menu to open, wherever its listener lives. */
export function openCommandMenu() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(COMMAND_MENU_OPEN_EVENT));
  }
}

/**
 * Open the command menu on Cmd/Ctrl+K, and when something dispatches the
 * open event. Ignores the chord inside inputs, textareas, selects and other
 * editable text, except inside the agent composer, where it still opens.
 */
export function useCommandMenuShortcut(onOpen: () => void) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k"
      ) {
        const target =
          event.target instanceof HTMLElement ? event.target : null;
        const isContentEditable = target?.isContentEditable;
        event.preventDefault();
        event.stopPropagation();
        if (
          target?.tagName === "INPUT" ||
          target?.tagName === "TEXTAREA" ||
          target?.tagName === "SELECT" ||
          isContentEditable
        ) {
          return;
        }
        onOpen();
      }
    };
    // The agent composer autofocuses on load, so without this the chord
    // would be swallowed for as long as the composer held focus.
    const handleComposerKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "k"
      ) {
        return;
      }
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        !target?.isContentEditable ||
        !target.closest('[data-agent-composer-slot="root"]')
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      onOpen();
    };
    const handleOpenRequest = () => onOpen();
    document.addEventListener("keydown", handleKeyDown, false);
    document.addEventListener("keydown", handleComposerKeyDown, true);
    window.addEventListener(COMMAND_MENU_OPEN_EVENT, handleOpenRequest);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, false);
      document.removeEventListener("keydown", handleComposerKeyDown, true);
      window.removeEventListener(COMMAND_MENU_OPEN_EVENT, handleOpenRequest);
    };
  }, [onOpen]);
}
