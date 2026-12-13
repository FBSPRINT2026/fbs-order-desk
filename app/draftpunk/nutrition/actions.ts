"use server";
import { requireBrewer } from "@/lib/draftpunk/server";
import { nutritionCode } from "@/lib/draftpunk/nutrition";
import { SITE_URL } from "@/lib/config";

export async function newNutritionLink(): Promise<string> {
  const { userId } = await requireBrewer();
  return `${SITE_URL}/draftpunk/nutrition/${await nutritionCode(userId, true)}`;
}
