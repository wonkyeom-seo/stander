import type { Repository } from "./repository";
import { LocalRepository } from "./local-repository";
import { PostgresRepository } from "./postgres-repository";

const globalRepository = globalThis as typeof globalThis & {
  __standrerRepository?: Repository;
};

export function getRepository(): Repository {
  if (!globalRepository.__standrerRepository) {
    globalRepository.__standrerRepository =
      process.env.STORAGE_MODE === "postgres"
        ? new PostgresRepository()
        : new LocalRepository();
  }
  return globalRepository.__standrerRepository;
}
