import { calculateSegmentTimings } from "./timeline";
import type { ProjectDocument } from "./types";

export class AudioEngine {
  private context?: AudioContext;
  private buffers = new Map<string, AudioBuffer>();
  private sources: AudioBufferSourceNode[] = [];

  async prepare(project: ProjectDocument): Promise<void> {
    this.context ??= new AudioContext();
    await Promise.all(
      project.audioAssets.map(async (asset) => {
        if (this.buffers.has(asset.id)) return;
        const response = await fetch(
          `/api/audio/file?projectId=${project.id}&key=${encodeURIComponent(asset.objectKey)}`,
        );
        if (!response.ok) throw new Error(`오디오를 불러오지 못했습니다: ${asset.name}`);
        const data = await response.arrayBuffer();
        const buffer = await this.context!.decodeAudioData(data.slice(0));
        this.buffers.set(asset.id, buffer);
      }),
    );
  }

  async play(project: ProjectDocument, fromMs: number): Promise<void> {
    this.stop();
    this.context ??= new AudioContext();
    if (this.context.state === "suspended") {
      // Do not block visual playback when a browser keeps audio suspended
      // (for example, a background tab). The scheduled sources start once
      // the context is allowed to resume.
      void this.context.resume();
    }
    await this.prepare(project);
    const timings = calculateSegmentTimings(project.audioSegments);
    const now = this.context.currentTime + 0.035;

    project.audioSegments.forEach((segment, index) => {
      const timing = timings[index];
      if (timing.endMs <= fromMs) return;
      const buffer = this.buffers.get(segment.assetId);
      if (!buffer) return;

      const elapsedInside = Math.max(0, fromMs - timing.startMs);
      const sourceOffsetMs = segment.sourceStartMs + elapsedInside;
      const remainingMs = segment.sourceEndMs - sourceOffsetMs;
      if (remainingMs <= 0) return;

      const source = this.context!.createBufferSource();
      const gain = this.context!.createGain();
      source.buffer = buffer;
      source.connect(gain).connect(this.context!.destination);

      const delayMs = Math.max(0, timing.startMs - fromMs);
      const startAt = now + delayMs / 1000;
      const durationSeconds = remainingMs / 1000;
      const originalSegmentDuration = segment.sourceEndMs - segment.sourceStartMs;
      const elapsedAtStart = sourceOffsetMs - segment.sourceStartMs;
      const initialGain =
        segment.fadeInMs > 0 && elapsedAtStart < segment.fadeInMs
          ? Math.max(0.001, elapsedAtStart / segment.fadeInMs)
          : 1;

      gain.gain.setValueAtTime(initialGain, startAt);
      if (segment.fadeInMs > elapsedAtStart) {
        gain.gain.linearRampToValueAtTime(
          1,
          startAt + (segment.fadeInMs - elapsedAtStart) / 1000,
        );
      }
      const fadeOutStart = originalSegmentDuration - segment.fadeOutMs;
      if (segment.fadeOutMs > 0 && elapsedAtStart + remainingMs > fadeOutStart) {
        const relativeFadeStart = Math.max(0, fadeOutStart - elapsedAtStart);
        gain.gain.setValueAtTime(1, startAt + relativeFadeStart / 1000);
        gain.gain.linearRampToValueAtTime(
          0.001,
          startAt + durationSeconds,
        );
      }
      source.start(startAt, sourceOffsetMs / 1000, durationSeconds);
      this.sources.push(source);
    });
  }

  stop(): void {
    this.sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // A source that already ended can be ignored.
      }
    });
    this.sources = [];
  }

  clearAsset(assetId: string): void {
    this.buffers.delete(assetId);
  }
}

export async function inspectAudioFile(file: File): Promise<{
  durationMs: number;
  peaks: number[];
}> {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData((await file.arrayBuffer()).slice(0));
    const channel = buffer.getChannelData(0);
    const bucketCount = 360;
    const bucketSize = Math.max(1, Math.floor(channel.length / bucketCount));
    const peaks: number[] = [];
    for (let bucket = 0; bucket < bucketCount; bucket += 1) {
      let peak = 0;
      const start = bucket * bucketSize;
      const end = Math.min(channel.length, start + bucketSize);
      for (let index = start; index < end; index += 1) {
        peak = Math.max(peak, Math.abs(channel[index]));
      }
      peaks.push(Math.min(1, peak));
    }
    return { durationMs: Math.round(buffer.duration * 1000), peaks };
  } finally {
    await context.close();
  }
}
