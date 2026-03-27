import { Injectable, Logger } from '@nestjs/common';
import { AgentService } from '../agents/agent.service.js';
import { ToolRegistryService } from './tools/tool-registry.service.js';
import { mapAgentEvent, type ServerMessage } from './agent-event-mapper.js';
import {
  FOOD_ANALYST_SYSTEM_PROMPT,
  FOOD_ANALYST_USER_PROMPT,
} from './prompts/food-analyst.prompt.js';
import { SNAPCAL_SYSTEM_PROMPT } from './prompt.js';
import { NutritionSearchTool } from './tools/nutrition-search.tool.js';
import {
  validateFoodIdentification,
  type FoodIdentificationResult,
  type AnalysisResult,
  type EnrichedFoodItem,
} from './types/food-analysis.types.js';

const MAX_RETRIES = 1;

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    private readonly agent: AgentService,
    private readonly toolRegistry: ToolRegistryService,
    private readonly nutritionSearch: NutritionSearchTool,
  ) {}

  // ── Public API ──

  async analyzePhotoStreaming(
    photoBase64: string,
    userId: string,
    emit: (event: ServerMessage) => void,
  ): Promise<void> {
    const startTime = Date.now();

    // Step 1: Identify
    const identification = await this.runIdentification(photoBase64, emit);
    if (!identification) {
      emit({ type: 'error', message: 'Could not identify food items' });
      return;
    }

    // Step 2: Enrich with macros (direct DB, no LLM)
    await this.runEnrichment(identification, userId, emit);

    this.logger.log(`Workflow complete in ${Date.now() - startTime}ms`);
  }

  async analyzePhotoBlocking(
    photoBase64: string,
  ): Promise<{ data: AnalysisResult; timing: { total_ms: number } }> {
    const startTime = Date.now();

    const identification = await this.runIdentification(photoBase64);
    if (!identification) {
      throw new Error('Could not identify food items');
    }

    const enriched = await this.runEnrichment(identification, 'system');

    return { data: enriched, timing: { total_ms: Date.now() - startTime } };
  }

  async sendMessageStreaming(
    message: string,
    userId: string,
    emit: (event: ServerMessage) => void,
  ): Promise<void> {
    await this.agent.run({
      messages: [{ role: 'user', content: message }],
      systemPrompt: SNAPCAL_SYSTEM_PROMPT,
      tools: this.toolRegistry.getDefinitions(),
      executeTool: this.toolRegistry.toExecutorFn(userId),
      onEvent: (event) => mapAgentEvent(event, emit),
    });
  }

  async sendMessageBlocking(
    message: string,
    userId: string,
  ): Promise<{ text: string }> {
    const response = await this.agent.run({
      messages: [{ role: 'user', content: message }],
      systemPrompt: SNAPCAL_SYSTEM_PROMPT,
      tools: this.toolRegistry.getDefinitions(),
      executeTool: this.toolRegistry.toExecutorFn(userId),
    });
    return { text: response };
  }

  // ── Step 1: Identify (Gemini) ──

  private async runIdentification(
    photoBase64: string,
    emit?: (event: ServerMessage) => void,
  ): Promise<FoodIdentificationResult | null> {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        if (attempt > 0) {
          this.logger.warn(`Identification retry ${attempt}`);
        }

        const responseText = await this.agent.run({
          provider: 'gemini-vision',
          messages: [
            {
              role: 'user',
              content: FOOD_ANALYST_USER_PROMPT,
              imageBase64: photoBase64,
              imageMimeType: 'image/jpeg',
            },
          ],
          systemPrompt: FOOD_ANALYST_SYSTEM_PROMPT,
          onEvent: emit ? (event) => mapAgentEvent(event, emit) : undefined,
        });

        let parsed = JSON.parse(responseText) as unknown;

        // Gemini sometimes returns an array instead of object — unwrap it
        if (Array.isArray(parsed)) {
          this.logger.warn('Gemini returned array, wrapping as items');
          parsed = {
            meal_summary: '',
            items: parsed,
            scale_references_used: '',
            needs_clarification: false,
            clarification_questions: [],
          };
        }

        const validation = validateFoodIdentification(parsed);

        if (!validation.success) {
          this.logger.warn(
            `Identification validation failed: ${validation.error}`,
          );
          continue;
        }

        const data = validation.data;

        if (emit) {
          emit({
            type: 'items_identified',
            items: data.items.map((item) => ({
              name: item.name,
              estimated_weight_g: item.estimated_weight_g,
            })),
          });
        }

        this.logger.log(`Step 1 (identify): ${data.items.length} items found`);
        for (const item of data.items) {
          this.logger.log(
            `  ${item.name}: ${item.estimated_weight_g}g | qty: ${item.quantity ?? 1} | ${item.confidence}`,
          );
        }

        return data;
      } catch (err) {
        this.logger.error(
          `Identification attempt ${attempt} failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // Fallback to default provider
    try {
      this.logger.warn('Falling back to default provider for identification');
      const responseText = await this.agent.run({
        messages: [
          {
            role: 'user',
            content: FOOD_ANALYST_USER_PROMPT,
            imageBase64: photoBase64,
            imageMimeType: 'image/jpeg',
          },
        ],
        systemPrompt: FOOD_ANALYST_SYSTEM_PROMPT,
      });

      const parsed = JSON.parse(responseText) as unknown;
      const validation = validateFoodIdentification(parsed);
      if (validation.success) return validation.data;
    } catch {
      this.logger.error('Fallback identification also failed');
    }

    return null;
  }

  // ── Step 2: Enrich with macros (direct DB lookup, no LLM) ──

  private async runEnrichment(
    identification: FoodIdentificationResult,
    _userId: string,
    emit?: (event: ServerMessage) => void,
  ): Promise<AnalysisResult> {
    const enrichedItems: EnrichedFoodItem[] = [];

    for (const item of identification.items) {
      try {
        const resultJson = await this.nutritionSearch.execute('system', {
          query: item.name,
          quantity_grams: item.estimated_weight_g,
        });

        const result = JSON.parse(resultJson) as {
          best_match?: {
            food_name: string;
            source: string;
            similarity: number;
            actual?: {
              calories: number;
              protein: number;
              carbs: number;
              fat: number;
            };
          };
          matches?: unknown[];
        };

        if (result.best_match?.actual) {
          enrichedItems.push({
            ...item,
            matched_to: result.best_match.food_name,
            source: result.best_match.source as EnrichedFoodItem['source'],
            calories: result.best_match.actual.calories,
            protein_g: result.best_match.actual.protein,
            carbs_g: result.best_match.actual.carbs,
            fat_g: result.best_match.actual.fat,
          });

          this.logger.log(
            `  DB match: "${item.name}" → "${result.best_match.food_name}" (${result.best_match.similarity}) | ${result.best_match.actual.calories} kcal`,
          );
        } else {
          enrichedItems.push({
            ...item,
            matched_to: null,
            source: 'estimated',
            calories: 0,
            protein_g: 0,
            carbs_g: 0,
            fat_g: 0,
          });

          this.logger.warn(`  No DB match for "${item.name}"`);
        }
      } catch (err) {
        this.logger.error(
          `  DB lookup failed for "${item.name}": ${err instanceof Error ? err.message : String(err)}`,
        );
        enrichedItems.push({
          ...item,
          matched_to: null,
          source: 'estimated',
          calories: 0,
          protein_g: 0,
          carbs_g: 0,
          fat_g: 0,
        });
      }
    }

    const totals = enrichedItems.reduce(
      (acc, i) => ({
        calories: acc.calories + i.calories,
        protein: acc.protein + i.protein_g,
        carbs: acc.carbs + i.carbs_g,
        fat: acc.fat + i.fat_g,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    if (emit) {
      emit({
        type: 'analysis_complete',
        data: { items: enrichedItems, totals } as unknown as Record<
          string,
          unknown
        >,
      });
    }

    this.logger.log(
      `Step 2 (enrich): ${totals.calories} kcal | P:${totals.protein}g C:${totals.carbs}g F:${totals.fat}g`,
    );

    return {
      meal_summary: identification.meal_summary,
      items: enrichedItems,
      total_calories: totals.calories,
      total_protein_g: totals.protein,
      total_carbs_g: totals.carbs,
      total_fat_g: totals.fat,
      scale_references_used: identification.scale_references_used,
      needs_clarification: identification.needs_clarification,
      clarification_questions: identification.clarification_questions,
    };
  }

  private identificationOnly(
    identification: FoodIdentificationResult,
  ): AnalysisResult {
    return {
      meal_summary: identification.meal_summary,
      items: identification.items.map((item) => ({
        ...item,
        matched_to: null,
        source: 'estimated' as const,
        calories: 0,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
      })),
      total_calories: 0,
      total_protein_g: 0,
      total_carbs_g: 0,
      total_fat_g: 0,
      scale_references_used: identification.scale_references_used,
      needs_clarification: identification.needs_clarification,
      clarification_questions: identification.clarification_questions,
    };
  }
}
