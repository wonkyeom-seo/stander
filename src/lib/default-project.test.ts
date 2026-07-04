import { describe, expect, it } from "vitest";
import { createDefaultProject, createPeople } from "./default-project";

describe("default project", () => {
  it("caps a project at 60 people with stable numbers", () => {
    const people = createPeople(100);
    expect(people).toHaveLength(60);
    expect(people[0].number).toBe(1);
    expect(people.at(-1)?.number).toBe(60);
  });

  it("creates normalized cross-device stage coordinates", () => {
    const project = createDefaultProject(
      "fbf49773-3764-4afd-b2a1-661f15e10e40",
      "test",
      60,
    );
    const states = Object.values(project.scenes[0].people);
    expect(states).toHaveLength(60);
    expect(
      states.every(
        (state) =>
          state.x >= 0 && state.x <= 1 && state.y >= 0 && state.y <= 1,
      ),
    ).toBe(true);
  });
});
