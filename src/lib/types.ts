export type DisplayMode = "number" | "name";

export interface Person {
  id: string;
  number: number;
  name: string;
  color: string;
  order: number;
}

export interface PersonState {
  x: number;
  y: number;
  active: boolean;
}

export interface Scene {
  id: string;
  title: string;
  timeMs: number;
  transitionMs: number;
  people: Record<string, PersonState>;
}

export interface AudioAsset {
  id: string;
  name: string;
  mimeType: string;
  objectKey: string;
  durationMs: number;
  size: number;
  peaks: number[];
}

export interface AudioSegment {
  id: string;
  assetId: string;
  sourceStartMs: number;
  sourceEndMs: number;
  gapBeforeMs: number;
  overlapBeforeMs: number;
  fadeInMs: number;
  fadeOutMs: number;
}

export interface StageSettings {
  aspectRatio: number;
  gridSize: number;
  snapToGrid: boolean;
  displayMode: DisplayMode;
}

export interface ProjectDocument {
  id: string;
  title: string;
  revision: number;
  people: Person[];
  scenes: Scene[];
  audioAssets: AudioAsset[];
  audioSegments: AudioSegment[];
  stage: StageSettings;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  peopleCount: number;
  sceneCount: number;
  durationMs: number;
  updatedAt: string;
}

export interface ProjectVersion {
  id: string;
  projectId: string;
  revision: number;
  createdAt: string;
  reason: "auto" | "session" | "restore";
  document?: ProjectDocument;
}

export interface AuthUser {
  id: string;
  username: string;
  recoveryEmail?: string;
}

export interface ApiError {
  error: string;
  code?: string;
  currentRevision?: number;
}
