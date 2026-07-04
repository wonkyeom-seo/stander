"use client";

import {
  ChevronLeft,
  ChevronRight,
  Music2,
  Pause,
  Play,
  Scissors,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { inspectAudioFile } from "@/lib/audio-engine";
import {
  calculateSegmentTimings,
  formatTime,
  getTimelineDuration,
  rippleScenes,
} from "@/lib/timeline";
import type {
  AudioAsset,
  AudioSegment,
  ProjectDocument,
} from "@/lib/types";

interface Props {
  project: ProjectDocument;
  playheadMs: number;
  playing: boolean;
  onSeek: (timeMs: number) => void;
  onTogglePlayback: () => void;
  onUpdate: (
    label: string,
    transform: (project: ProjectDocument) => ProjectDocument,
  ) => void;
}

const ACCEPTED_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  aac: "audio/aac",
};

export function AudioTimeline({
  project,
  playheadMs,
  playing,
  onSeek,
  onTogglePlayback,
  onUpdate,
}: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(
    project.audioSegments[0]?.id ?? null,
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [markerPreview, setMarkerPreview] = useState<{
    id: string;
    timeMs: number;
  } | null>(null);
  const durationMs = getTimelineDuration(project);
  const timings = useMemo(
    () => calculateSegmentTimings(project.audioSegments),
    [project.audioSegments],
  );
  const selectedIndex = project.audioSegments.findIndex(
    (item) => item.id === selectedSegmentId,
  );
  const selected =
    selectedIndex >= 0 ? project.audioSegments[selectedIndex] : undefined;
  const selectedTiming = selectedIndex >= 0 ? timings[selectedIndex] : undefined;

  function mimeFor(file: File): string {
    if (file.type && file.type.startsWith("audio/")) return file.type;
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    return ACCEPTED_TYPES[extension] ?? "";
  }

  async function uploadAudio(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const contentType = mimeFor(file);
    if (!Object.values(ACCEPTED_TYPES).includes(contentType)) {
      setError("MP3, WAV, M4A/AAC 파일만 사용할 수 있습니다.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const assetId = crypto.randomUUID();
      const analysis = await inspectAudioFile(file);
      const intentResponse = await fetch("/api/audio/upload-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          assetId,
          filename: file.name,
          contentType,
          size: file.size,
        }),
      });
      const intent = await intentResponse.json();
      if (!intentResponse.ok) throw new Error(intent.error);
      const uploadResponse = await fetch(intent.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: file,
      });
      if (!uploadResponse.ok) throw new Error("파일 업로드에 실패했습니다.");

      const asset: AudioAsset = {
        id: assetId,
        name: file.name,
        mimeType: contentType,
        objectKey: intent.objectKey,
        durationMs: analysis.durationMs,
        size: file.size,
        peaks: analysis.peaks,
      };
      const segment: AudioSegment = {
        id: crypto.randomUUID(),
        assetId,
        sourceStartMs: 0,
        sourceEndMs: analysis.durationMs,
        gapBeforeMs: 0,
        overlapBeforeMs: 0,
        fadeInMs: 0,
        fadeOutMs: 0,
      };
      onUpdate("오디오 추가", (draft) => {
        draft.audioAssets.push(asset);
        draft.audioSegments.push(segment);
        return draft;
      });
      setSelectedSegmentId(segment.id);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "오디오를 추가하지 못했습니다.",
      );
    } finally {
      setUploading(false);
    }
  }

  function updateSegment(
    field: keyof AudioSegment,
    value: number,
    label: string,
  ) {
    if (!selected || !selectedTiming) return;
    onUpdate(label, (draft) => {
      const beforeTimings = calculateSegmentTimings(draft.audioSegments);
      const beforeIndex = draft.audioSegments.findIndex(
        (item) => item.id === selected.id,
      );
      const beforeTiming = beforeTimings[beforeIndex];
      const segment = draft.audioSegments[beforeIndex];
      const bounded = Math.max(0, Math.round(value));
      if (field === "sourceStartMs") {
        segment.sourceStartMs = Math.min(
          bounded,
          segment.sourceEndMs - 100,
        );
      } else if (field === "sourceEndMs") {
        const asset = draft.audioAssets.find(
          (item) => item.id === segment.assetId,
        );
        segment.sourceEndMs = Math.max(
          segment.sourceStartMs + 100,
          Math.min(bounded, asset?.durationMs ?? bounded),
        );
      } else if (typeof segment[field] === "number") {
        (segment[field] as number) = bounded;
      }
      const afterTimings = calculateSegmentTimings(draft.audioSegments);
      const afterTiming = afterTimings[beforeIndex];
      const delta =
        (afterTimings.at(-1)?.endMs ?? 0) -
        (beforeTimings.at(-1)?.endMs ?? 0);
      if (delta !== 0) {
        const editAt =
          field === "gapBeforeMs" || field === "overlapBeforeMs"
            ? beforeTiming.startMs
            : beforeTiming.endMs;
        draft.scenes = rippleScenes(draft.scenes, editAt, delta);
      }
      segment.fadeInMs = Math.min(
        segment.fadeInMs,
        afterTiming.durationMs,
      );
      segment.fadeOutMs = Math.min(
        segment.fadeOutMs,
        afterTiming.durationMs,
      );
      return draft;
    });
  }

  function splitSegment() {
    if (!selected || !selectedTiming) return;
    const elapsed = playheadMs - selectedTiming.startMs;
    if (elapsed < 100 || elapsed > selectedTiming.durationMs - 100) {
      setError("재생 헤드를 선택 구간의 안쪽에 놓아주세요.");
      return;
    }
    const sourceSplit = Math.round(selected.sourceStartMs + elapsed);
    const secondId = crypto.randomUUID();
    onUpdate("오디오 분할", (draft) => {
      const index = draft.audioSegments.findIndex(
        (item) => item.id === selected.id,
      );
      const first = draft.audioSegments[index];
      const second: AudioSegment = {
        ...structuredClone(first),
        id: secondId,
        sourceStartMs: sourceSplit,
        gapBeforeMs: 0,
        overlapBeforeMs: 0,
        fadeInMs: 0,
      };
      first.sourceEndMs = sourceSplit;
      first.fadeOutMs = 0;
      draft.audioSegments.splice(index + 1, 0, second);
      return draft;
    });
    setSelectedSegmentId(secondId);
  }

  function deleteSegment() {
    if (!selected || !selectedTiming) return;
    onUpdate("오디오 구간 삭제", (draft) => {
      const before = calculateSegmentTimings(draft.audioSegments);
      const beforeEnd = before.at(-1)?.endMs ?? 0;
      draft.audioSegments = draft.audioSegments.filter(
        (item) => item.id !== selected.id,
      );
      const after = calculateSegmentTimings(draft.audioSegments);
      const delta = (after.at(-1)?.endMs ?? 0) - beforeEnd;
      draft.scenes = rippleScenes(
        draft.scenes,
        selectedTiming.startMs,
        delta,
        selectedTiming.endMs,
      );
      if (
        !draft.audioSegments.some(
          (segment) => segment.assetId === selected.assetId,
        )
      ) {
        draft.audioAssets = draft.audioAssets.filter(
          (asset) => asset.id !== selected.assetId,
        );
      }
      return draft;
    });
    const next = project.audioSegments[selectedIndex + 1] ??
      project.audioSegments[selectedIndex - 1];
    setSelectedSegmentId(next?.id ?? null);
  }

  function moveSegment(direction: -1 | 1) {
    if (!selected || selectedIndex + direction < 0) return;
    if (selectedIndex + direction >= project.audioSegments.length) return;
    onUpdate("오디오 순서 변경", (draft) => {
      const index = draft.audioSegments.findIndex(
        (item) => item.id === selected.id,
      );
      const [item] = draft.audioSegments.splice(index, 1);
      draft.audioSegments.splice(index + direction, 0, item);
      return draft;
    });
  }

  function seekFromPointer(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return Math.max(
      0,
      Math.min(durationMs, ((clientX - rect.left) / rect.width) * durationMs),
    );
  }

  return (
    <section className="audio-timeline">
      <div className="timeline-top">
        <div className="transport">
          <button
            className="play-button"
            onClick={onTogglePlayback}
            aria-label={playing ? "일시정지" : "재생"}
            data-testid="play"
          >
            {playing ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}
          </button>
          <strong>{formatTime(playheadMs)}</strong>
          <span>/ {formatTime(durationMs)}</span>
        </div>
        <div className="timeline-actions">
          {error && <span className="timeline-error">{error}</span>}
          <button
            className="button compact"
            onClick={() => fileInput.current?.click()}
            disabled={uploading}
          >
            <Upload size={15} />
            {uploading ? "분석·업로드 중…" : "오디오 추가"}
          </button>
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            accept=".mp3,.wav,.m4a,.aac,audio/*"
            onChange={uploadAudio}
          />
        </div>
      </div>
      <div
        className="timeline-track"
        ref={trackRef}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest("[data-segment]")) return;
          onSeek(seekFromPointer(event.clientX));
        }}
      >
        <div className="timeline-ruler">
          {Array.from({ length: 11 }).map((_, index) => (
            <span key={index} style={{ left: `${index * 10}%` }}>
              {formatTime((durationMs * index) / 10).replace(".0", "")}
            </span>
          ))}
        </div>
        <div className="audio-lane">
          {project.audioSegments.map((segment, index) => {
            const timing = timings[index];
            const asset = project.audioAssets.find(
              (item) => item.id === segment.assetId,
            );
            const width = (timing.durationMs / durationMs) * 100;
            const left = (timing.startMs / durationMs) * 100;
            return (
              <button
                className={`audio-clip ${selectedSegmentId === segment.id ? "selected" : ""}`}
                key={segment.id}
                data-segment={segment.id}
                style={{ left: `${left}%`, width: `${Math.max(width, 1.2)}%` }}
                onClick={() => setSelectedSegmentId(segment.id)}
                title={asset?.name}
              >
                <span className="clip-name">
                  <Music2 size={12} /> {asset?.name ?? "오디오"}
                </span>
                <span className="waveform" aria-hidden="true">
                  {(asset?.peaks ?? []).filter((_, peakIndex) => peakIndex % 6 === 0)
                    .map((peak, peakIndex) => (
                      <i key={peakIndex} style={{ height: `${12 + peak * 70}%` }} />
                    ))}
                </span>
              </button>
            );
          })}
          {!project.audioSegments.length && (
            <button
              className="empty-audio"
              onClick={() => fileInput.current?.click()}
            >
              <Music2 size={18} /> 음악을 추가해 타임라인을 시작하세요
            </button>
          )}
        </div>
        <div className="scene-marker-lane">
          {project.scenes.map((scene, index) => {
            const markerTime =
              markerPreview?.id === scene.id ? markerPreview.timeMs : scene.timeMs;
            return (
              <button
                key={scene.id}
                className="scene-marker"
                style={{ left: `${(markerTime / durationMs) * 100}%` }}
                title={`${scene.title} · ${formatTime(markerTime)}`}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setMarkerPreview({ id: scene.id, timeMs: scene.timeMs });
                }}
                onPointerMove={(event) => {
                  if (markerPreview?.id !== scene.id) return;
                  setMarkerPreview({
                    id: scene.id,
                    timeMs: Math.round(seekFromPointer(event.clientX) / 100) * 100,
                  });
                }}
                onPointerUp={() => {
                  if (!markerPreview || markerPreview.id !== scene.id) return;
                  const nextTime = markerPreview.timeMs;
                  onUpdate("장면 시간 이동", (draft) => {
                    const target = draft.scenes.find(
                      (item) => item.id === scene.id,
                    );
                    if (target) target.timeMs = nextTime;
                    draft.scenes.sort((a, b) => a.timeMs - b.timeMs);
                    return draft;
                  });
                  onSeek(nextTime);
                  setMarkerPreview(null);
                }}
              >
                <span>{index + 1}</span>
              </button>
            );
          })}
        </div>
        <div
          className="playhead"
          style={{ left: `${(playheadMs / durationMs) * 100}%` }}
        >
          <span />
        </div>
      </div>
      {selected && selectedTiming && (
        <div className="clip-inspector">
          <div className="clip-tools">
            <button
              className="icon-button"
              onClick={() => moveSegment(-1)}
              disabled={selectedIndex === 0}
              title="앞으로 이동"
            >
              <ChevronLeft size={17} />
            </button>
            <button
              className="icon-button"
              onClick={() => moveSegment(1)}
              disabled={selectedIndex === project.audioSegments.length - 1}
              title="뒤로 이동"
            >
              <ChevronRight size={17} />
            </button>
            <button className="icon-button" onClick={splitSegment} title="재생 헤드에서 분할">
              <Scissors size={17} />
            </button>
            <button className="icon-button danger" onClick={deleteSegment} title="구간 삭제">
              <Trash2 size={17} />
            </button>
          </div>
          <NumberField
            label="시작"
            value={selected.sourceStartMs}
            onChange={(value) =>
              updateSegment("sourceStartMs", value, "오디오 시작점 변경")
            }
          />
          <NumberField
            label="끝"
            value={selected.sourceEndMs}
            onChange={(value) =>
              updateSegment("sourceEndMs", value, "오디오 끝점 변경")
            }
          />
          <NumberField
            label="앞 공백"
            value={selected.gapBeforeMs}
            disabled={selectedIndex === 0}
            onChange={(value) =>
              updateSegment("gapBeforeMs", value, "오디오 공백 변경")
            }
          />
          <NumberField
            label="앞 겹침"
            value={selected.overlapBeforeMs}
            disabled={selectedIndex === 0}
            onChange={(value) =>
              updateSegment("overlapBeforeMs", value, "오디오 겹침 변경")
            }
          />
          <NumberField
            label="페이드 인"
            value={selected.fadeInMs}
            onChange={(value) =>
              updateSegment("fadeInMs", value, "페이드 인 변경")
            }
          />
          <NumberField
            label="페이드 아웃"
            value={selected.fadeOutMs}
            onChange={(value) =>
              updateSegment("fadeOutMs", value, "페이드 아웃 변경")
            }
          />
        </div>
      )}
    </section>
  );
}

function NumberField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className="clip-field">
      <span>{label}</span>
      <div>
        <input
          type="number"
          min={0}
          step={0.1}
          value={(value / 1000).toFixed(1)}
          disabled={disabled}
          onChange={(event) =>
            onChange(Math.max(0, Math.round(Number(event.target.value) * 1000)))
          }
        />
        <small>초</small>
      </div>
    </label>
  );
}
