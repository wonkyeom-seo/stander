import type {
  AudioSegment,
  PersonState,
  ProjectDocument,
  Scene,
} from "./types";

export interface SegmentTiming {
  id: string;
  startMs: number;
  endMs: number;
  durationMs: number;
}

export function getSegmentDuration(segment: AudioSegment): number {
  return Math.max(0, segment.sourceEndMs - segment.sourceStartMs);
}

export function calculateSegmentTimings(
  segments: AudioSegment[],
): SegmentTiming[] {
  let cursor = 0;
  return segments.map((segment, index) => {
    const gap = index === 0 ? 0 : Math.max(0, segment.gapBeforeMs);
    const overlap = index === 0 ? 0 : Math.max(0, segment.overlapBeforeMs);
    const startMs = Math.max(0, cursor + gap - overlap);
    const durationMs = getSegmentDuration(segment);
    const endMs = startMs + durationMs;
    cursor = Math.max(cursor, endMs);
    return { id: segment.id, startMs, endMs, durationMs };
  });
}

export function getTimelineDuration(project: ProjectDocument): number {
  const timings = calculateSegmentTimings(project.audioSegments);
  const audioEnd = timings.at(-1)?.endMs ?? 0;
  const sceneEnd = project.scenes.at(-1)?.timeMs ?? 0;
  return Math.max(audioEnd, sceneEnd, 10_000);
}

export function getInterpolatedFormation(
  scenes: Scene[],
  timeMs: number,
): Record<string, PersonState> {
  if (!scenes.length) return {};
  const sorted = [...scenes].sort((a, b) => a.timeMs - b.timeMs);
  if (timeMs <= sorted[0].timeMs) return sorted[0].people;
  if (timeMs >= sorted.at(-1)!.timeMs) return sorted.at(-1)!.people;

  const nextIndex = sorted.findIndex((scene) => scene.timeMs >= timeMs);
  const previous = sorted[nextIndex - 1];
  const next = sorted[nextIndex];
  const intervalMs = next.timeMs - previous.timeMs;
  const movementMs = Math.min(Math.max(next.transitionMs, 0), intervalMs);
  const movementStart = next.timeMs - movementMs;
  const progress =
    movementMs === 0 || timeMs < movementStart
      ? 0
      : Math.min(1, (timeMs - movementStart) / movementMs);

  const ids = new Set([
    ...Object.keys(previous.people),
    ...Object.keys(next.people),
  ]);
  return Object.fromEntries(
    [...ids].map((id) => {
      const from = previous.people[id] ?? next.people[id];
      const to = next.people[id] ?? previous.people[id];
      const active = timeMs < next.timeMs ? from.active : to.active;
      return [
        id,
        {
          x: from.x + (to.x - from.x) * progress,
          y: from.y + (to.y - from.y) * progress,
          active,
        },
      ];
    }),
  );
}

export function rippleScenes(
  scenes: Scene[],
  editAtMs: number,
  deltaMs: number,
  removedEndMs?: number,
): Scene[] {
  return scenes
    .map((scene) => {
      if (
        deltaMs < 0 &&
        removedEndMs !== undefined &&
        scene.timeMs >= editAtMs &&
        scene.timeMs < removedEndMs
      ) {
        return { ...scene, timeMs: editAtMs };
      }
      if (scene.timeMs >= (removedEndMs ?? editAtMs)) {
        return { ...scene, timeMs: Math.max(0, scene.timeMs + deltaMs) };
      }
      return scene;
    })
    .sort((a, b) => a.timeMs - b.timeMs);
}

export function formatTime(ms: number): string {
  const safe = Math.max(0, ms);
  const minutes = Math.floor(safe / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${minutes}:${seconds.toString().padStart(2, "0")}.${tenths}`;
}
