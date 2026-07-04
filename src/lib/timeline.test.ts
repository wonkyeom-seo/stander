import { describe, expect, it } from "vitest";
import {
  calculateSegmentTimings,
  getInterpolatedFormation,
  rippleScenes,
} from "./timeline";
import type { AudioSegment, Scene } from "./types";

describe("timeline", () => {
  it("calculates gaps and overlaps", () => {
    const segments: AudioSegment[] = [
      {
        id: "a",
        assetId: "asset",
        sourceStartMs: 0,
        sourceEndMs: 10_000,
        gapBeforeMs: 0,
        overlapBeforeMs: 0,
        fadeInMs: 0,
        fadeOutMs: 500,
      },
      {
        id: "b",
        assetId: "asset",
        sourceStartMs: 0,
        sourceEndMs: 8_000,
        gapBeforeMs: 0,
        overlapBeforeMs: 2_000,
        fadeInMs: 1_000,
        fadeOutMs: 0,
      },
    ];
    expect(calculateSegmentTimings(segments)).toEqual([
      { id: "a", startMs: 0, endMs: 10_000, durationMs: 10_000 },
      { id: "b", startMs: 8_000, endMs: 16_000, durationMs: 8_000 },
    ]);
  });

  it("holds before a destination transition then interpolates", () => {
    const scenes: Scene[] = [
      {
        id: "one",
        title: "one",
        timeMs: 0,
        transitionMs: 0,
        people: { p: { x: 0, y: 0, active: true } },
      },
      {
        id: "two",
        title: "two",
        timeMs: 10_000,
        transitionMs: 2_000,
        people: { p: { x: 1, y: 1, active: true } },
      },
    ];
    expect(getInterpolatedFormation(scenes, 7_000).p.x).toBe(0);
    expect(getInterpolatedFormation(scenes, 9_000).p.x).toBe(0.5);
    expect(getInterpolatedFormation(scenes, 10_000).p.x).toBe(1);
  });

  it("clamps a long transition and switches visibility at the marker", () => {
    const scenes: Scene[] = [
      {
        id: "one",
        title: "one",
        timeMs: 2_000,
        transitionMs: 0,
        people: { p: { x: 0, y: 0, active: true } },
      },
      {
        id: "two",
        title: "two",
        timeMs: 4_000,
        transitionMs: 10_000,
        people: { p: { x: 1, y: 1, active: false } },
      },
    ];
    expect(getInterpolatedFormation(scenes, 3_000).p).toEqual({
      x: 0.5,
      y: 0.5,
      active: true,
    });
    expect(getInterpolatedFormation(scenes, 4_000).p.active).toBe(false);
  });

  it("ripples later scenes and clamps removed scenes to the edit point", () => {
    const scenes = [0, 5_000, 10_000].map((timeMs, index) => ({
      id: String(index),
      title: String(index),
      timeMs,
      transitionMs: 0,
      people: {},
    }));
    expect(rippleScenes(scenes, 4_000, -3_000, 7_000).map((s) => s.timeMs))
      .toEqual([0, 4_000, 7_000]);
  });
});
