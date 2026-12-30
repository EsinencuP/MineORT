"use server";

import { wear } from "@/lib/community/looks";
import type { LookPart } from "@/lib/community/achievements";
import { runInPlace, str } from "./run";

const PARTS: LookPart[] = ["title", "color", "worn"];

export async function wearAction(formData: FormData) {
  await runInPlace(
    formData,
    "/dashboard/progress",
    async (viewer) => {
      const part = PARTS.find((p) => p === formData.get("part"));
      if (!part) return;
      await wear(
        viewer.userId!,
        str(formData.get("code")),
        part,
        formData.get("on") === "1",
      );
    },
    "ff_community_progress",
  );
}
