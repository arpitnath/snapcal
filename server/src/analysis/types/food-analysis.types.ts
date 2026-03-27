import { z } from 'zod';

const IdentifiedFoodItemSchema = z.object({
  name: z.string(),
  quantity: z.number().optional(),
  reasoning: z.string(),
  estimated_weight_g: z.number(),
  weight_range: z.object({
    low: z.number(),
    high: z.number(),
  }),
  confidence: z.enum(['high', 'medium', 'low']),
  confidence_reason: z.string(),
  bounding_box: z.array(z.number()).optional(),
});

const FoodIdentificationResultSchema = z.object({
  meal_summary: z.string(),
  items: z.array(IdentifiedFoodItemSchema),
  scale_references_used: z.string(),
  needs_clarification: z.boolean(),
  clarification_questions: z.array(z.string()),
});

export type IdentifiedFoodItem = z.infer<typeof IdentifiedFoodItemSchema>;
export type FoodIdentificationResult = z.infer<
  typeof FoodIdentificationResultSchema
>;

export function validateFoodIdentification(
  data: unknown,
):
  | { success: true; data: FoodIdentificationResult }
  | { success: false; error: string } {
  const result = FoodIdentificationResultSchema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return {
    success: false,
    error: result.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join(', '),
  };
}

// Enriched result — identification + macros from DB
export interface EnrichedFoodItem extends IdentifiedFoodItem {
  matched_to: string | null;
  source: 'ifct' | 'indb' | 'custom' | 'estimated';
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface AnalysisResult {
  meal_summary: string;
  items: EnrichedFoodItem[];
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  scale_references_used: string;
  needs_clarification: boolean;
  clarification_questions: string[];
}

export { FoodIdentificationResultSchema, IdentifiedFoodItemSchema };
