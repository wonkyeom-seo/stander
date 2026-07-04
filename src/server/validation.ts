import { z } from "zod";

const personStateSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  active: z.boolean(),
});

export const projectDocumentSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  revision: z.number().int().nonnegative(),
  people: z
    .array(
      z.object({
        id: z.string().uuid(),
        number: z.number().int().min(1).max(60),
        name: z.string().max(40),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        order: z.number().int().nonnegative(),
      }),
    )
    .min(1)
    .max(60),
  scenes: z
    .array(
      z.object({
        id: z.string().uuid(),
        title: z.string().max(80),
        timeMs: z.number().int().nonnegative().max(86_400_000),
        transitionMs: z.number().int().nonnegative().max(600_000),
        people: z.record(z.string(), personStateSchema),
      }),
    )
    .min(1)
    .max(500),
  audioAssets: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().max(200),
        mimeType: z.string().max(100),
        objectKey: z.string().min(1).max(500),
        durationMs: z.number().int().positive().max(86_400_000),
        size: z.number().int().nonnegative().max(262_144_000),
        peaks: z.array(z.number().min(0).max(1)).max(2000),
      }),
    )
    .max(100),
  audioSegments: z
    .array(
      z.object({
        id: z.string().uuid(),
        assetId: z.string().uuid(),
        sourceStartMs: z.number().int().nonnegative(),
        sourceEndMs: z.number().int().positive(),
        gapBeforeMs: z.number().int().nonnegative().max(600_000),
        overlapBeforeMs: z.number().int().nonnegative().max(600_000),
        fadeInMs: z.number().int().nonnegative().max(600_000),
        fadeOutMs: z.number().int().nonnegative().max(600_000),
      }),
    )
    .max(200),
  stage: z.object({
    aspectRatio: z.number().min(0.5).max(4),
    gridSize: z.number().int().min(4).max(100),
    snapToGrid: z.boolean(),
    displayMode: z.enum(["number", "name"]),
  }),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const credentialsSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{4,32}$/),
  password: z.string().min(8).max(128),
  recoveryEmail: z.string().email().max(200).optional().or(z.literal("")),
});
