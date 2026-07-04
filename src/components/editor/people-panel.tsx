"use client";

import { Plus, Search, Trash2, UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  Person,
  ProjectDocument,
  Scene,
} from "@/lib/types";

interface Props {
  project: ProjectDocument;
  scene: Scene;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onUpdate: (
    label: string,
    transform: (project: ProjectDocument) => ProjectDocument,
  ) => void;
}

export function PeoplePanel({
  project,
  scene,
  selectedIds,
  onSelectionChange,
  onUpdate,
}: Props) {
  const [tab, setTab] = useState<"people" | "scene">("people");
  const [query, setQuery] = useState("");
  const people = useMemo(
    () =>
      [...project.people]
        .sort((a, b) => a.order - b.order)
        .filter(
          (person) =>
            !query ||
            person.name.toLowerCase().includes(query.toLowerCase()) ||
            String(person.number).includes(query),
        ),
    [project.people, query],
  );

  function updatePerson(personId: string, patch: Partial<Person>) {
    onUpdate("인원 정보 변경", (draft) => {
      const person = draft.people.find((item) => item.id === personId);
      if (person) Object.assign(person, patch);
      return draft;
    });
  }

  function toggleActive(personId: string, active: boolean) {
    onUpdate("등장 상태 변경", (draft) => {
      const targetScene = draft.scenes.find((item) => item.id === scene.id);
      if (targetScene?.people[personId]) {
        targetScene.people[personId].active = active;
      }
      return draft;
    });
  }

  function addPerson() {
    if (project.people.length >= 60) return;
    onUpdate("인원 추가", (draft) => {
      const number = Math.max(0, ...draft.people.map((item) => item.number)) + 1;
      const person: Person = {
        id: crypto.randomUUID(),
        number,
        name: "",
        color: ["#6852d9", "#e2538a", "#258a75", "#e37b35"][
          draft.people.length % 4
        ],
        order: draft.people.length,
      };
      draft.people.push(person);
      draft.scenes.forEach((item) => {
        item.people[person.id] = {
          x: 0.5,
          y: 0.5,
          active: item.id === scene.id,
        };
      });
      return draft;
    });
  }

  function removePerson(personId: string) {
    if (project.people.length <= 1) return;
    onUpdate("인원 삭제", (draft) => {
      draft.people = draft.people.filter((item) => item.id !== personId);
      draft.scenes.forEach((item) => delete item.people[personId]);
      return draft;
    });
    const next = new Set(selectedIds);
    next.delete(personId);
    onSelectionChange(next);
  }

  return (
    <aside className="people-panel">
      <div className="panel-tabs">
        <button
          className={tab === "people" ? "active" : ""}
          onClick={() => setTab("people")}
        >
          인원
        </button>
        <button
          className={tab === "scene" ? "active" : ""}
          onClick={() => setTab("scene")}
        >
          장면 설정
        </button>
      </div>
      {tab === "people" ? (
        <>
          <div className="people-tools">
            <label className="search-box">
              <Search size={15} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="번호 또는 이름"
              />
            </label>
            <button
              className="icon-button"
              onClick={addPerson}
              disabled={project.people.length >= 60}
              title="인원 추가"
            >
              <Plus size={17} />
            </button>
          </div>
          <div className="display-toggle">
            <span>무대 표시</span>
            <div className="segmented">
              <button
                className={project.stage.displayMode === "number" ? "active" : ""}
                onClick={() =>
                  onUpdate("표시 방식 변경", (draft) => {
                    draft.stage.displayMode = "number";
                    return draft;
                  })
                }
              >
                번호
              </button>
              <button
                className={project.stage.displayMode === "name" ? "active" : ""}
                onClick={() =>
                  onUpdate("표시 방식 변경", (draft) => {
                    draft.stage.displayMode = "name";
                    return draft;
                  })
                }
              >
                이름
              </button>
            </div>
          </div>
          <div className="people-list">
            {people.map((person) => {
              const state = scene.people[person.id];
              return (
                <div
                  className={`person-row ${selectedIds.has(person.id) ? "selected" : ""}`}
                  key={person.id}
                  onClick={() => onSelectionChange(new Set([person.id]))}
                >
                  <span
                    className="person-dot"
                    style={{ background: person.color }}
                  >
                    {person.number}
                  </span>
                  <input
                    aria-label={`${person.number}번 이름`}
                    value={person.name}
                    onChange={(event) =>
                      updatePerson(person.id, { name: event.target.value })
                    }
                    onClick={(event) => event.stopPropagation()}
                    placeholder={`${person.number}번 이름`}
                    maxLength={40}
                  />
                  <label
                    className="visibility-switch"
                    title={state?.active ? "등장 중" : "이 장면에서 숨김"}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={state?.active ?? false}
                      onChange={(event) =>
                        toggleActive(person.id, event.target.checked)
                      }
                    />
                    <span />
                  </label>
                  <button
                    className="row-delete"
                    onClick={(event) => {
                      event.stopPropagation();
                      removePerson(person.id);
                    }}
                    title="인원 삭제"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="panel-footer">
            <UserRound size={14} /> {project.people.length}/60명
          </div>
        </>
      ) : (
        <SceneSettings project={project} scene={scene} onUpdate={onUpdate} />
      )}
    </aside>
  );
}

function SceneSettings({
  project,
  scene,
  onUpdate,
}: {
  project: ProjectDocument;
  scene: Scene;
  onUpdate: Props["onUpdate"];
}) {
  function updateScene(patch: Partial<Scene>) {
    onUpdate("장면 설정 변경", (draft) => {
      const target = draft.scenes.find((item) => item.id === scene.id);
      if (target) Object.assign(target, patch);
      draft.scenes.sort((a, b) => a.timeMs - b.timeMs);
      return draft;
    });
  }

  return (
    <div className="scene-settings">
      <div className="field">
        <label htmlFor="scene-name">장면 이름</label>
        <input
          className="input small"
          id="scene-name"
          value={scene.title}
          onChange={(event) => updateScene({ title: event.target.value })}
          maxLength={80}
        />
      </div>
      <div className="field">
        <label htmlFor="scene-time">장면 시간 (초)</label>
        <input
          className="input small"
          id="scene-time"
          type="number"
          min={0}
          step={0.1}
          value={(scene.timeMs / 1000).toFixed(1)}
          onChange={(event) =>
            updateScene({
              timeMs: Math.max(0, Math.round(Number(event.target.value) * 1000)),
            })
          }
        />
      </div>
      <div className="field">
        <label htmlFor="transition-time">도착 전 이동 시간 (초)</label>
        <input
          className="input small"
          id="transition-time"
          type="number"
          min={0}
          step={0.1}
          value={(scene.transitionMs / 1000).toFixed(1)}
          onChange={(event) =>
            updateScene({
              transitionMs: Math.max(
                0,
                Math.round(Number(event.target.value) * 1000),
              ),
            })
          }
        />
      </div>
      <div className="field">
        <label htmlFor="grid-size">격자 칸 수</label>
        <input
          className="input small"
          id="grid-size"
          type="number"
          min={4}
          max={100}
          value={project.stage.gridSize}
          onChange={(event) =>
            onUpdate("격자 설정 변경", (draft) => {
              draft.stage.gridSize = Math.max(
                4,
                Math.min(100, Number(event.target.value)),
              );
              return draft;
            })
          }
        />
      </div>
      <label className="check-row">
        <input
          type="checkbox"
          checked={project.stage.snapToGrid}
          onChange={(event) =>
            onUpdate("격자 맞춤 변경", (draft) => {
              draft.stage.snapToGrid = event.target.checked;
              return draft;
            })
          }
        />
        격자에 맞춰 이동
      </label>
      <p className="setting-note">
        이동은 이 장면에 도착하기 직전 설정한 시간 동안 직선으로 재생됩니다.
      </p>
    </div>
  );
}
