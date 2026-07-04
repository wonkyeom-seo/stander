"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ProjectDocument } from "@/lib/types";
import { loadDraft, removeDraft, saveDraft } from "@/lib/indexed-draft";

export type SaveStatus =
  | "saved"
  | "saving"
  | "unsaved"
  | "offline"
  | "conflict";

interface HistoryEntry {
  label: string;
  document: ProjectDocument;
}

export function useEditorState(initialProject: ProjectDocument) {
  const [project, setProject] = useState(initialProject);
  const [selectedSceneId, setSelectedSceneId] = useState(
    initialProject.scenes[0].id,
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [changeVersion, setChangeVersion] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const undoStack = useRef<HistoryEntry[]>([]);
  const redoStack = useRef<HistoryEntry[]>([]);
  const projectRef = useRef(project);
  const changeRef = useRef(0);
  const savingRef = useRef(false);
  const queuedSaveRef = useRef(false);
  const hydratedRef = useRef(false);

  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  const markChanged = useCallback((next: ProjectDocument) => {
    projectRef.current = next;
    setProject(next);
    changeRef.current += 1;
    setChangeVersion(changeRef.current);
    setSaveStatus("unsaved");
    void saveDraft(next);
  }, []);

  const updateProject = useCallback(
    (
      label: string,
      transform: (current: ProjectDocument) => ProjectDocument,
    ) => {
      const current = projectRef.current;
      const next = transform(structuredClone(current));
      if (JSON.stringify(current) === JSON.stringify(next)) return;
      undoStack.current.push({ label, document: structuredClone(current) });
      if (undoStack.current.length > 100) undoStack.current.shift();
      redoStack.current = [];
      setHistoryVersion((value) => value + 1);
      markChanged(next);
    },
    [markChanged],
  );

  const replaceWithoutHistory = useCallback(
    (next: ProjectDocument, dirty = false) => {
      projectRef.current = next;
      setProject(next);
      if (dirty) {
        changeRef.current += 1;
        setChangeVersion(changeRef.current);
        setSaveStatus("unsaved");
      }
    },
    [],
  );

  const persist = useCallback(async () => {
    if (savingRef.current) {
      queuedSaveRef.current = true;
      return;
    }
    savingRef.current = true;
    const startedAtVersion = changeRef.current;
    const document = projectRef.current;
    setSaveStatus("saving");
    try {
      const response = await fetch(`/api/projects/${document.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedRevision: document.revision,
          document,
        }),
      });
      const result = await response.json();
      if (response.status === 409) {
        setSaveStatus("conflict");
        return;
      }
      if (!response.ok) throw new Error(result.error);

      const hasNewerChanges = changeRef.current !== startedAtVersion;
      const current = projectRef.current;
      const next = hasNewerChanges
        ? {
            ...current,
            revision: result.project.revision,
            updatedAt: result.project.updatedAt,
          }
        : result.project;
      projectRef.current = next;
      setProject(next);
      if (!hasNewerChanges) {
        setSaveStatus("saved");
        await removeDraft(document.id);
      } else {
        setSaveStatus("unsaved");
        queuedSaveRef.current = true;
      }
    } catch {
      setSaveStatus("offline");
    } finally {
      savingRef.current = false;
      if (queuedSaveRef.current) {
        queuedSaveRef.current = false;
        window.setTimeout(() => void persist(), 150);
      }
    }
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    const timer = window.setTimeout(() => void persist(), 750);
    return () => window.clearTimeout(timer);
  }, [changeVersion, persist]);

  useEffect(() => {
    let active = true;
    void loadDraft(initialProject.id).then((draft) => {
      if (!active || hydratedRef.current) return;
      hydratedRef.current = true;
      if (
        draft &&
        draft.savedAt > new Date(initialProject.updatedAt).getTime() + 500
      ) {
        const recovered = {
          ...draft.document,
          revision: initialProject.revision,
          updatedAt: initialProject.updatedAt,
        };
        replaceWithoutHistory(recovered, true);
        setSaveStatus("unsaved");
      }
    });
    return () => {
      active = false;
    };
  }, [initialProject, replaceWithoutHistory]);

  useEffect(() => {
    const snapshotTimer = window.setInterval(() => {
      if (saveStatus === "saved") {
        void fetch(`/api/projects/${initialProject.id}/versions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "auto" }),
        });
      }
    }, 5 * 60_000);
    return () => window.clearInterval(snapshotTimer);
  }, [initialProject.id, saveStatus]);

  const undo = useCallback(() => {
    const entry = undoStack.current.pop();
    if (!entry) return;
    redoStack.current.push({
      label: entry.label,
      document: structuredClone(projectRef.current),
    });
    setHistoryVersion((value) => value + 1);
    markChanged(structuredClone(entry.document));
  }, [markChanged]);

  const redo = useCallback(() => {
    const entry = redoStack.current.pop();
    if (!entry) return;
    undoStack.current.push({
      label: entry.label,
      document: structuredClone(projectRef.current),
    });
    setHistoryVersion((value) => value + 1);
    markChanged(structuredClone(entry.document));
  }, [markChanged]);

  const reloadFromServer = useCallback(async () => {
    const response = await fetch(`/api/projects/${initialProject.id}`);
    const result = await response.json();
    if (response.ok) {
      undoStack.current = [];
      redoStack.current = [];
      setHistoryVersion((value) => value + 1);
      replaceWithoutHistory(result.project);
      await removeDraft(initialProject.id);
      setSaveStatus("saved");
    }
  }, [initialProject.id, replaceWithoutHistory]);

  const saveAsCopy = useCallback(async () => {
    const current = projectRef.current;
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `${current.title} 충돌 복사본`,
        peopleCount: current.people.length,
      }),
    });
    const result = await response.json();
    if (!response.ok) return null;
    const copy = {
      ...current,
      id: result.project.id,
      title: `${current.title} 충돌 복사본`,
      revision: 0,
      createdAt: result.project.createdAt,
      updatedAt: result.project.updatedAt,
    };
    await fetch(`/api/projects/${copy.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 0, document: copy }),
    });
    return copy.id as string;
  }, []);

  return {
    project,
    selectedSceneId,
    setSelectedSceneId,
    saveStatus,
    updateProject,
    undo,
    redo,
    canUndo: undoStack.current.length > 0,
    canRedo: redoStack.current.length > 0,
    historyVersion,
    persist,
    reloadFromServer,
    saveAsCopy,
    replaceWithoutHistory,
  };
}
