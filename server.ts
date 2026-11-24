import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import {fileURLToPath} from 'url';
import dotenv from 'dotenv';
import {GoogleGenAI, Type} from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const mealPlanResponseSchema = {
  type: Type.OBJECT,
  properties: {
    planTitle: {
      type: Type.STRING,
      description: 'Short, warm title for the meal plan (max 8 words).',
    },
    summary: {
      type: Type.STRING,
      description:
        'Two-sentence overview explaining how the plan uses existing pantry items.',
    },
    estimatedSavingsNote: {
      type: Type.STRING,
      description:
        'Practical South African note on how much waste or top-up shopping is saved.',
    },
    buddyReply: {
      type: Type.STRING,
      description:
        'Friendly conversational reply when refining an existing plan, or short tip for a fresh plan.',
    },
    days: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dayLabel: {
            type: Type.STRING,
            description: 'Day label like "Day 1 · Monday" or "Day 1".',
          },
          meals: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                slot: {
                  type: Type.STRING,
                  description: 'One of Breakfast, Lunch, Dinner, or Snack.',
                },
                title: {
                  type: Type.STRING,
                  description: 'Descriptive, appetizing meal name.',
                },
                prepMinutes: {
                  type: Type.INTEGER,
                  description: 'Estimated total prep and cook minutes.',
                },
                description: {
                  type: Type.STRING,
                  description: 'Short 1-sentence appetizing description.',
                },
                pantryIngredientsUsed: {
                  type: Type.ARRAY,
                  items: {type: Type.STRING},
                  description:
                    'Ingredients from the user pantry used in this meal.',
                },
                missingIngredients: {
                  type: Type.ARRAY,
                  items: {type: Type.STRING},
                  description:
                    'Additional ingredients not in the pantry (keep minimal, or empty array if pantry covers everything).',
                },
                steps: {
                  type: Type.ARRAY,
                  items: {type: Type.STRING},
                  description: '3 to 4 concise preparation steps.',
                },
              },
              required: [
                'slot',
                'title',
                'prepMinutes',
                'description',
                'pantryIngredientsUsed',
                'missingIngredients',
                'steps',
              ],
            },
          },
        },
        required: ['dayLabel', 'meals'],
      },
    },
    consolidatedShoppingList: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          item: {
            type: Type.STRING,
            description:
              'Simple grocery search term suitable for Checkers/Pick n Pay/Shoprite matching (e.g. "onions", "tomato paste", "garlic").',
          },
          reason: {
            type: Type.STRING,
            description: 'Which meal(s) need this item.',
          },
        },
        required: ['item', 'reason'],
      },
    },
  },
  required: [
    'planTitle',
    'summary',
    'estimatedSavingsNote',
    'buddyReply',
    'days',
    'consolidatedShoppingList',
  ],
};

function parseGeminiError(err: unknown): {status: number; message: string} {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 403,
      message:
        'Your Gemini API key could not be verified. Please check your key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini API quota reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to generate meal plan. Please try again.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  app.post('/api/meal-plan', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
    }

    const {
      pantryItems = [],
      days = 3,
      servings = 2,
      dietaryFocus = 'Family & Budget-friendly',
      preferences = '',
      specialsSample = [],
    } = req.body || {};

    if (!Array.isArray(pantryItems) || pantryItems.length === 0) {
      return res.status(400).json({
        error: 'Add at least one item to your pantry before creating a meal plan.',
      });
    }

    const safeDays = Math.min(7, Math.max(1, Number(days) || 3));
    const safeServings = Math.min(10, Math.max(1, Number(servings) || 2));

    const pantrySummary = pantryItems
      .slice(0, 60)
      .map((item: {name?: string; quantity?: string; storage?: string}) => {
        const qty = item.quantity ? ` (${item.quantity})` : '';
        const storage = item.storage ? ` [${item.storage}]` : '';
        return `- ${String(item.name || '').trim()}${qty}${storage}`;
      })
      .join('\n');

    const specialsHint =
      Array.isArray(specialsSample) && specialsSample.length > 0
        ? `\nOptional current South African store specials if top-up items are needed:\n${specialsSample
            .slice(0, 18)
            .map((s) => `- ${s}`)
            .join('\n')}`
        : '';

    const prompt = `Create a practical ${safeDays}-day South African meal plan for ${safeServings} people using the pantry items already on hand.

Pantry items available right now:
${pantrySummary}

Meal style / dietary focus: ${String(dietaryFocus || 'Family & Budget-friendly')}
Extra user notes: ${String(preferences || 'None')}${specialsHint}

Rules:
1. Prioritize using the pantry items listed above so the user buys as few extra groceries as possible.
2. Include Breakfast, Lunch, and Dinner for each day (and optionally a Snack if helpful).
3. Use natural South African everyday food terms where appropriate (e.g., pap, boerewors, chakalaka, sarmies, pilchards, samp, mince, vetkoek, etc. when ingredients match).
4. List exact pantry items used in pantryIngredientsUsed, and only genuinely missing items in missingIngredients.
5. Keep consolidatedShoppingList concise with clean grocery item names so they match South African supermarket searches.`;

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction:
            'You are Grocery Buddy ZA Meal Planner, a warm, practical South African home-cook assistant. You maximize ingredients already in the user pantry, minimize grocery spend, and give clear step-by-step home recipes.',
          responseMimeType: 'application/json',
          responseSchema: mealPlanResponseSchema,
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      return res.json({...parsed, generatedAt: Date.now()});
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  });

  app.post('/api/meal-plan/refine', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.',
      });
    }

    const {currentPlan, pantryItems = [], instruction = ''} = req.body || {};
    if (!currentPlan || !String(instruction).trim()) {
      return res.status(400).json({
        error: 'Provide an existing meal plan and a refinement request.',
      });
    }

    const pantrySummary = Array.isArray(pantryItems)
      ? pantryItems
          .slice(0, 60)
          .map(
            (i: {name?: string; quantity?: string}) =>
              `- ${i.name}${i.quantity ? ` (${i.quantity})` : ''}`
          )
          .join('\n')
      : '';

    const prompt = `Update this existing meal plan according to the user's request while continuing to prioritize their pantry items.

User request: "${String(instruction).trim()}"

Current pantry:
${pantrySummary}

Current meal plan JSON:
${JSON.stringify(currentPlan)}

Return the complete updated meal plan JSON and explain what changed in buddyReply.`;

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction:
            'You are Grocery Buddy ZA Meal Planner. Update the meal plan accurately according to the user feedback while keeping pantry-first cooking and clear South African supermarket ingredient names.',
          responseMimeType: 'application/json',
          responseSchema: mealPlanResponseSchema,
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      return res.json({...parsed, generatedAt: Date.now()});
    } catch (err) {
      const {status, message} = parseGeminiError(err);
      return res.status(status).json({error: message});
    }
  });

  const feedbackFile = path.resolve(__dirname, 'data', 'feedback.json');
  const allowedCategories = new Set([
    'bug',
    'missing_item',
    'tile_issue',
    'meal_plan',
    'suggestion',
  ]);

  app.post('/api/feedback', async (req, res) => {
    const {
      category = 'bug',
      page = 'buddy',
      summary = '',
      details = '',
      contact = '',
    } = req.body || {};

    const cleanSummary = String(summary).trim().slice(0, 140);
    const cleanDetails = String(details).trim().slice(0, 2000);
    const cleanContact = String(contact).trim().slice(0, 140);
    const safeCategory = allowedCategories.has(String(category))
      ? String(category)
      : 'bug';

    if (!cleanSummary && !cleanDetails) {
      return res.status(400).json({
        error: 'Please enter a short summary or details before submitting.',
      });
    }

    const entry = {
      id: `fb-${Date.now().toString(36)}`,
      category: safeCategory,
      page: String(page).slice(0, 32),
      summary: cleanSummary || cleanDetails.slice(0, 80),
      details: cleanDetails,
      contact: cleanContact || undefined,
      createdAt: Date.now(),
    };

    try {
      await fs.mkdir(path.dirname(feedbackFile), {recursive: true});
      let existing: unknown[] = [];
      try {
        const raw = await fs.readFile(feedbackFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) existing = parsed;
      } catch {
        // file does not exist yet
      }
      const updated = [entry, ...existing].slice(0, 200);
      await fs.writeFile(feedbackFile, JSON.stringify(updated, null, 2));
      return res.status(201).json({ok: true, entry});
    } catch {
      return res.status(500).json({
        error: 'Unable to save feedback right now. Please try again.',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Grocery Buddy ZA running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
