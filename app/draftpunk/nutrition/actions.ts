"use server";
import { requireBrewer } from "@/lib/draftpunk/server";
import { nutritionCode } from "@/lib/draftpunk/nutrition";
import { NUTRITION_BASE } from "@/lib/draftpunk/nutritionBase";

export async function newNutritionLink(): Promise<string> {
  const { userId } = await requireBrewer();
  return `${NUTRITION_BASE}/${await nutritionCode(userId, true)}`;
}
