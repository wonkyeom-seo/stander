"use client";

import {
  AlignHorizontalSpaceAround,
  AlignVerticalSpaceAround,
  ArrowLeft,
  Cloud,
  CloudOff,
  Columns3,
  History,
  LoaderCircle,
  Redo2,
  Rows3,
  Save,
  Undo2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AudioEngine } from "@/lib/audio-engine";
import { getInterpolatedFormation, getTimelineDuration } from "@/lib/timeline";
import type {
  PersonState,
  ProjectDocument,
  ProjectVersion,
  Scene,
} from "@/lib/types";
import { useEditorState, type SaveStatus } from "@/hooks/use-editor-state";
import { AudioTimeline } from "./audio-timeline";
import { PeoplePanel } from "./people-panel";
import { SceneSidebar } from "./scene-sidebar";
import { Stage } from "./stage";

interface Props {
  initialProject: ProjectDocument;
}

const STATUS: Record<
  SaveStatus,
  { label: string; icon: typeof Save; className: string }
> = {
  saved: { label: "모든 변경사항 저장됨", icon: Cloud, className: "saved" },
  saving: { label: "저장 중…", icon: LoaderCircle, className: "saving" },
  unsaved: { label: "저장 대기 중", icon: Save, className: "unsaved" },
  offline: { label: "오프라인 · 기기에 보관됨", icon: CloudOff, className: "offline" },
  conflict: { label: "다른 탭과 저장 충돌", icon: CloudOff, className: "conflict" },
};

export function Editor({ initialProject }: Props) {
  const router = useRouter();
  const state = useEditorState(initialProject);
  const {
    project,
    selectedSceneId,
    setSelectedSceneId,
    saveStatus,
    updateProject,
  } = state;
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [playheadMs, setPlayheadMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [playbackError, setPlaybackError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<ProjectVersion[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const audioEngine = useRef<AudioEngine | undefined>(undefined);
  const animationFrame = useRef<number | undefined>(undefined);
  const playbackStart = useRef(0);
  const playbackOrigin = useRef(0);
  const projectRef = useRef(project);
  const sessionSnapshotCreated = useRef(false);

  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  const scene =
    project.scenes.find((item) => item.id === selectedSceneId) ??
    project.scenes[0];
  const durationMs = getTimelineDuration(project);
  const formation = playing
    ? getInterpolatedFormation(project.scenes, playheadMs)
    : scene.people;

  const stopPlayback = useCallback(() => {
    setPlaying(false);
    audioEngine.current?.stop();
    if (animationFrame.current) cancelAnimationFrame(animationFrame.current);
  }, []);

  const tick = useCallback(() => {
    const elapsed = performance.now() - playbackStart.current;
    const next = playbackOrigin.current + elapsed;
    const max = getTimelineDuration(projectRef.current);
    if (next >= max) {
      setPlayheadMs(max);
      stopPlayback();
      return;
    }
    setPlayheadMs(next);
    animationFrame.current = requestAnimationFrame(tick);
  }, [stopPlayback]);

  async function togglePlayback() {
    if (playing) {
      stopPlayback();
      return;
    }
    const start = playheadMs >= durationMs - 30 ? 0 : playheadMs;
    setPlayheadMs(start);
    setPlaybackError("");
    audioEngine.current ??= new AudioEngine();
    try {
      if (project.audioSegments.length) {
        await audioEngine.current.play(project, start);
      }
    } catch (error) {
      setPlaybackError(
        error instanceof Error ? error.message : "오디오를 재생하지 못했습니다.",
      );
    }
    playbackOrigin.current = start;
    playbackStart.current = performance.now();
    setPlaying(true);
    animationFrame.current = requestAnimationFrame(tick);
  }

  useEffect(
    () => () => {
      audioEngine.current?.stop();
      if (animationFrame.current) cancelAnimationFrame(animationFrame.current);
    },
    [],
  );

  useEffect(() => {
    if (sessionSnapshotCreated.current) return;
    sessionSnapshotCreated.current = true;
    void fetch(`/api/projects/${project.id}/versions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "session" }),
    });
  }, [project.id]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
        target.isContentEditable
      ) {
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        state.redo();
        return;
      }
      const delta = event.shiftKey ? 0.025 : 0.005;
      const direction = {
        ArrowLeft: [-delta, 0],
        ArrowRight: [delta, 0],
        ArrowUp: [0, -delta],
        ArrowDown: [0, delta],
      }[event.key];
      if (!direction || !selectedIds.size || playing) return;
      event.preventDefault();
      updateProject("인원 미세 이동", (draft) => {
        const targetScene = draft.scenes.find(
          (item) => item.id === selectedSceneId,
        );
        selectedIds.forEach((id) => {
          const person = targetScene?.people[id];
          if (!person) return;
          person.x = Math.max(0, Math.min(1, person.x + direction[0]));
          person.y = Math.max(0, Math.min(1, person.y + direction[1]));
        });
        return draft;
      });
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [playing, selectedIds, selectedSceneId, state, updateProject]);

  function addScene() {
    const nextScene: Scene = {
      id: crypto.randomUUID(),
      title: `장면 ${project.scenes.length + 1}`,
      timeMs: Math.round(playheadMs / 100) * 100,
      transitionMs: 2000,
      people: structuredClone(
        getInterpolatedFormation(project.scenes, playheadMs),
      ),
    };
    updateProject("장면 추가", (draft) => {
      draft.scenes.push(nextScene);
      draft.scenes.sort((a, b) => a.timeMs - b.timeMs);
      return draft;
    });
    setSelectedSceneId(nextScene.id);
  }

  function duplicateScene(source: Scene) {
    const next: Scene = {
      ...structuredClone(source),
      id: crypto.randomUUID(),
      title: `${source.title} 복사`,
      timeMs: source.timeMs + 2000,
    };
    updateProject("장면 복제", (draft) => {
      draft.scenes.push(next);
      draft.scenes.sort((a, b) => a.timeMs - b.timeMs);
      return draft;
    });
    setSelectedSceneId(next.id);
    setPlayheadMs(next.timeMs);
  }

  function deleteScene(target: Scene) {
    if (project.scenes.length <= 1) return;
    const index = project.scenes.findIndex((item) => item.id === target.id);
    const nextScene = project.scenes[index - 1] ?? project.scenes[index + 1];
    updateProject("장면 삭제", (draft) => {
      draft.scenes = draft.scenes.filter((item) => item.id !== target.id);
      return draft;
    });
    setSelectedSceneId(nextScene.id);
    setPlayheadMs(nextScene.timeMs);
  }

  function movePeople(next: Record<string, PersonState>) {
    updateProject("인원 이동", (draft) => {
      const target = draft.scenes.find((item) => item.id === selectedSceneId);
      if (target) target.people = next;
      return draft;
    });
  }

  function alignSelected(mode: "x" | "y" | "distribute-x" | "distribute-y") {
    if (selectedIds.size < 2) return;
    updateProject("선택 인원 정렬", (draft) => {
      const target = draft.scenes.find((item) => item.id === selectedSceneId);
      if (!target) return draft;
      const states = [...selectedIds]
        .map((id) => ({ id, state: target.people[id] }))
        .filter((item) => item.state);
      if (mode === "x" || mode === "y") {
        const average =
          states.reduce((sum, item) => sum + item.state[mode], 0) /
          states.length;
        states.forEach((item) => {
          item.state[mode] = average;
        });
      } else {
        const axis = mode === "distribute-x" ? "x" : "y";
        const sorted = states.sort((a, b) => a.state[axis] - b.state[axis]);
        const min = sorted[0].state[axis];
        const max = sorted.at(-1)!.state[axis];
        sorted.forEach((item, index) => {
          item.state[axis] =
            min + ((max - min) * index) / Math.max(1, sorted.length - 1);
        });
      }
      return draft;
    });
  }

  async function openHistory() {
    setHistoryOpen(true);
    setHistoryLoading(true);
    const response = await fetch(`/api/projects/${project.id}/versions`);
    const result = await response.json();
    setVersions(response.ok ? result.versions : []);
    setHistoryLoading(false);
  }

  async function restoreVersion(versionId: string) {
    if (!window.confirm("현재 상태를 버전 기록에 남기고 선택한 버전을 복원할까요?"))
      return;
    const response = await fetch(
      `/api/projects/${project.id}/versions/${versionId}/restore`,
      { method: "POST" },
    );
    const result = await response.json();
    if (response.ok) {
      state.replaceWithoutHistory(result.project);
      setSelectedSceneId(result.project.scenes[0].id);
      setPlayheadMs(0);
      setHistoryOpen(false);
    }
  }

  const status = STATUS[saveStatus];
  const StatusIcon = status.icon;

  return (
    <main className="editor-shell">
      <header className="editor-header">
        <div className="editor-title-area">
          <button
            className="icon-button"
            onClick={async () => {
              await state.persist();
              router.push("/projects");
            }}
            title="프로젝트 목록"
          >
            <ArrowLeft size={19} />
          </button>
          <input
            className="project-title-input"
            value={project.title}
            onChange={(event) =>
              updateProject("프로젝트 이름 변경", (draft) => {
                draft.title = event.target.value;
                return draft;
              })
            }
            maxLength={120}
            aria-label="프로젝트 이름"
          />
        </div>
        <div className="editor-header-actions">
          <div className={`save-status ${status.className}`}>
            <StatusIcon
              size={15}
              className={saveStatus === "saving" ? "spin" : undefined}
            />
            <span>{status.label}</span>
          </div>
          <button
            className="icon-button"
            onClick={state.undo}
            disabled={!state.canUndo}
            title="실행 취소 (Ctrl+Z)"
          >
            <Undo2 size={18} />
          </button>
          <button
            className="icon-button"
            onClick={state.redo}
            disabled={!state.canRedo}
            title="다시 실행 (Ctrl+Y)"
          >
            <Redo2 size={18} />
          </button>
          <button className="button compact" onClick={openHistory}>
            <History size={16} />
            버전
          </button>
        </div>
      </header>
      <div className="editor-workspace">
        <SceneSidebar
          scenes={project.scenes}
          selectedId={scene.id}
          onSelect={(next) => {
            stopPlayback();
            setSelectedSceneId(next.id);
            setPlayheadMs(next.timeMs);
          }}
          onAdd={addScene}
          onDuplicate={duplicateScene}
          onDelete={deleteScene}
        />
        <div className="stage-workspace">
          {selectedIds.size > 1 && !playing && (
            <div className="selection-toolbar">
              <strong>{selectedIds.size}명 선택</strong>
              <button onClick={() => alignSelected("x")} title="세로선에 정렬">
                <Columns3 size={15} /> 세로 정렬
              </button>
              <button onClick={() => alignSelected("y")} title="가로선에 정렬">
                <Rows3 size={15} /> 가로 정렬
              </button>
              <button
                onClick={() => alignSelected("distribute-x")}
                disabled={selectedIds.size < 3}
              >
                <AlignHorizontalSpaceAround size={15} /> 가로 간격
              </button>
              <button
                onClick={() => alignSelected("distribute-y")}
                disabled={selectedIds.size < 3}
              >
                <AlignVerticalSpaceAround size={15} /> 세로 간격
              </button>
            </div>
          )}
          {playbackError && <div className="playback-error">{playbackError}</div>}
          <Stage
            people={project.people}
            formation={formation}
            stage={project.stage}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            onMove={movePeople}
            editable={!playing}
          />
        </div>
        <PeoplePanel
          project={project}
          scene={scene}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onUpdate={updateProject}
        />
      </div>
      <AudioTimeline
        project={project}
        playheadMs={playheadMs}
        playing={playing}
        onSeek={(time) => {
          stopPlayback();
          setPlayheadMs(time);
          const nearest = [...project.scenes]
            .sort((a, b) => Math.abs(a.timeMs - time) - Math.abs(b.timeMs - time))[0];
          if (nearest) setSelectedSceneId(nearest.id);
        }}
        onTogglePlayback={togglePlayback}
        onUpdate={updateProject}
      />
      {historyOpen && (
        <div className="modal-backdrop" onMouseDown={() => setHistoryOpen(false)}>
          <div className="modal version-modal" onMouseDown={(event) => event.stopPropagation()}>
            <h2>버전 기록</h2>
            <p className="muted">자동 저장본을 열어 이전 상태로 돌아갈 수 있습니다.</p>
            {historyLoading ? (
              <div className="version-loading">
                <LoaderCircle className="spin" size={22} /> 불러오는 중…
              </div>
            ) : versions.length ? (
              <div className="version-list">
                {versions.map((version) => (
                  <div className="version-row" key={version.id}>
                    <div>
                      <strong>리비전 {version.revision}</strong>
                      <span>
                        {new Intl.DateTimeFormat("ko-KR", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }).format(new Date(version.createdAt))}
                      </span>
                    </div>
                    <button
                      className="button compact"
                      onClick={() => restoreVersion(version.id)}
                    >
                      복원
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="version-empty">아직 저장된 버전이 없습니다.</div>
            )}
            <div className="modal-actions">
              <button className="button" onClick={() => setHistoryOpen(false)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
      {saveStatus === "conflict" && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>다른 탭에서 변경됨</h2>
            <p className="muted">
              서버의 최신 내용을 불러오거나, 현재 편집 내용을 새 프로젝트로 보관하세요.
            </p>
            <div className="modal-actions conflict-actions">
              <button className="button" onClick={state.reloadFromServer}>
                서버 버전 불러오기
              </button>
              <button
                className="button primary"
                onClick={async () => {
                  const id = await state.saveAsCopy();
                  if (id) router.push(`/projects/${id}`);
                }}
              >
                복사본으로 저장
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
