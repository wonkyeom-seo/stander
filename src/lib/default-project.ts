import type { Person, PersonState, ProjectDocument, Scene } from "./types";

const COLORS = [
  "#6852d9",
  "#e2538a",
  "#258a75",
  "#e37b35",
  "#3679c7",
  "#ad5aa1",
  "#65833d",
  "#c24f4f",
];

export function createPeople(count: number): Person[] {
  const safeCount = Math.max(1, Math.min(60, Math.round(count)));
  return Array.from({ length: safeCount }, (_, index) => ({
    id: crypto.randomUUID(),
    number: index + 1,
    name: "",
    color: COLORS[index % COLORS.length],
    order: index,
  }));
}

export function createFormation(people: Person[]): Record<string, PersonState> {
  const columns = Math.ceil(Math.sqrt(people.length * 1.6));
  const rows = Math.ceil(people.length / columns);
  const left = 0.14;
  const right = 0.86;
  const top = 0.22;
  const bottom = 0.82;

  return Object.fromEntries(
    people.map((person, index) => {
      const row = Math.floor(index / columns);
      const itemsInRow = Math.min(columns, people.length - row * columns);
      const col = index - row * columns;
      const rowWidth = itemsInRow <= 1 ? 0 : right - left;
      const x =
        itemsInRow <= 1
          ? 0.5
          : left + (col / (itemsInRow - 1)) * rowWidth;
      const y = rows <= 1 ? 0.5 : top + (row / (rows - 1)) * (bottom - top);
      return [person.id, { x, y, active: true }];
    }),
  );
}

export function createScene(
  people: Person[],
  timeMs = 0,
  title = "장면 1",
): Scene {
  return {
    id: crypto.randomUUID(),
    title,
    timeMs,
    transitionMs: timeMs === 0 ? 0 : 2000,
    people: createFormation(people),
  };
}

export function createDefaultProject(
  id: string,
  title: string,
  peopleCount: number,
): ProjectDocument {
  const people = createPeople(peopleCount);
  const now = new Date().toISOString();
  return {
    id,
    title,
    revision: 0,
    people,
    scenes: [createScene(people)],
    audioAssets: [],
    audioSegments: [],
    stage: {
      aspectRatio: 16 / 9,
      gridSize: 20,
      snapToGrid: true,
      displayMode: "number",
    },
    createdAt: now,
    updatedAt: now,
  };
}
