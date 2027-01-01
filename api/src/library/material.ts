import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { material } from "../db/schema/material.js";
import { upload } from "../db/schema/upload.js";
import { ApiError } from "../middleware/errors.js";
import { isWebUrl } from "../offerings/home.js";
import { isUuid, openYear } from "./program.js";

/**
 * A subject's Material: cards that link outside campus, one list per school
 * year in the teacher's order. It is written like the program and for the same
 * reasons (`program.ts`): only this year's, the whole list, never deleting.
 */

/** The previous campus's, in its order. */
export const MATERIAL_TYPES = [
  "Tutorial",
  "Herramienta",
  "Demo",
  "Bibliografía",
  "Extra",
] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

export interface MaterialInput {
  /** Absent for a new one. */
  id?: string;
  type: MaterialType;
  title: string;
  description: string;
  url: string;
  /** `/api/uploads/:id`. */
  imageId: string | null;
}

export interface Material extends MaterialInput {
  id: string;
  year: number;
}

/** Every year's, newest year first. */
export async function readMaterial(
  db: Db,
  subjectId: number,
): Promise<Material[]> {
  const rows = await db
    .select({
      id: material.id,
      year: material.year,
      type: material.type,
      title: material.title,
      description: material.description,
      url: material.url,
      imageId: material.imageId,
    })
    .from(material)
    .where(eq(material.subjectId, subjectId))
    .orderBy(desc(material.year), material.position);
  return rows as Material[];
}

export async function writeMaterial(
  db: Db,
  subjectId: number,
  cards: MaterialInput[],
): Promise<Material[]> {
  const year = await openYear(db, subjectId);
  // Both kinds of id come from the client, and could be another subject's.
  const given = new Set(cards.flatMap((one) => one.id ?? []));
  const images = new Set(cards.flatMap((one) => one.imageId ?? []));
  const [mine, uploads] = await Promise.all([
    db
      .select({ id: material.id })
      .from(material)
      .where(
        and(
          eq(material.subjectId, subjectId),
          eq(material.year, year),
          inArray(material.id, [...given]),
        ),
      ),
    db
      .select({ id: upload.id })
      .from(upload)
      .where(
        and(eq(upload.subjectId, subjectId), inArray(upload.id, [...images])),
      ),
  ]);
  if (mine.length !== given.size) {
    throw invalid("Algo de este material ya no está. Recargá la página.");
  }
  if (uploads.length !== images.size) {
    throw invalid("Esa imagen no es de esta materia.");
  }

  await db.transaction(async (tx) => {
    for (const [position, { id, ...card }] of cards.entries()) {
      if (id) {
        await tx
          .update(material)
          .set({ ...card, position })
          .where(eq(material.id, id));
      } else {
        await tx
          .insert(material)
          .values({ ...card, subjectId, year, position });
      }
    }
  });
  return (await readMaterial(db, subjectId)).filter((one) => one.year === year);
}

export async function deleteMaterial(
  db: Db,
  subjectId: number,
  id: string,
): Promise<void> {
  const removed = await db
    .delete(material)
    .where(
      and(
        eq(material.id, id),
        eq(material.subjectId, subjectId),
        eq(material.year, await openYear(db, subjectId)),
      ),
    )
    .returning({ id: material.id });
  if (removed.length === 0) {
    throw new ApiError(404, "not_found", "No encontramos ese material.");
  }
}

/** Bodies are client-supplied; this is the whole of what is accepted. */
export function checkMaterial(raw: unknown): MaterialInput[] {
  if (!Array.isArray(raw) || raw.length > 200) {
    throw invalid("Esperábamos una lista de hasta 200 materiales.");
  }
  return raw.map((one: unknown) => {
    const { id, type, title, description, url, imageId } = (one ??
      {}) as Record<string, unknown>;
    if (id !== undefined && !isUuid(id)) throw invalid("`id` no es válido.");
    if (!(MATERIAL_TYPES as readonly unknown[]).includes(type)) {
      throw invalid(`El tipo es uno de: ${MATERIAL_TYPES.join(", ")}.`);
    }
    if (
      typeof title !== "string" ||
      title.trim() === "" ||
      title.length > 200
    ) {
      throw invalid("Cada material necesita un título de hasta 200 letras.");
    }
    if (typeof description !== "string" || description.length > 1000) {
      throw invalid("La descripción es un texto de hasta 1000 letras.");
    }
    if (typeof url !== "string" || url.length > 2000 || !isWebUrl(url)) {
      throw invalid("El link es una dirección http:// o https://.");
    }
    if (imageId !== null && !isUuid(imageId)) {
      throw invalid("`imageId` no es válido.");
    }
    return {
      ...(id === undefined ? {} : { id: id.toLowerCase() }),
      type: type as MaterialType,
      title: title.trim(),
      description: description.trim(),
      url,
      imageId: imageId?.toLowerCase() ?? null,
    };
  });
}

function invalid(message: string): ApiError {
  return new ApiError(400, "invalid_body", message);
}
