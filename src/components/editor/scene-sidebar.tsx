"use client";

import { Copy, Plus, Trash2 } from "lucide-react";
import type { Scene } from "@/lib/types";
import { formatTime } from "@/lib/timeline";

interface Props {
  scenes: Scene[];
  selectedId: string;
  onSelect: (scene: Scene) => void;
  onAdd: () => void;
  onDuplicate: (scene: Scene) => void;
  onDelete: (scene: Scene) => void;
}

export function SceneSidebar({
  scenes,
  selectedId,
  onSelect,
  onAdd,
  onDuplicate,
  onDelete,
}: Props) {
  return (
    <aside className="scene-sidebar">
      <div className="panel-heading">
        <div>
          <span className="panel-kicker">SCENES</span>
          <strong>장면 {scenes.length}</strong>
        </div>
        <button
          className="icon-button panel-add"
          onClick={onAdd}
          title="현재 시간에 장면 추가"
          data-testid="add-scene"
        >
          <Plus size={17} />
        </button>
      </div>
      <div className="scene-list">
        {[...scenes]
          .sort((a, b) => a.timeMs - b.timeMs)
          .map((scene, index) => (
            <button
              className={`scene-item ${selectedId === scene.id ? "active" : ""}`}
              key={scene.id}
              onClick={() => onSelect(scene)}
              data-scene-id={scene.id}
            >
              <span className="scene-index">{index + 1}</span>
              <span className="scene-copy">
                <strong>{scene.title}</strong>
                <small>{formatTime(scene.timeMs)}</small>
              </span>
              {selectedId === scene.id && (
                <span className="scene-actions">
                  <span
                    role="button"
                    tabIndex={0}
                    title="장면 복제"
                    onClick={(event) => {
                      event.stopPropagation();
                      onDuplicate(scene);
                    }}
                  >
                    <Copy size={14} />
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    title="장면 삭제"
                    onClick={(event) => {
                      event.stopPropagation();
                      onDelete(scene);
                    }}
                  >
                    <Trash2 size={14} />
                  </span>
                </span>
              )}
            </button>
          ))}
      </div>
    </aside>
  );
}
