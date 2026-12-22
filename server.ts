import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';

const ALLOWED_CATEGORIES = [
  'Electronics',
  'Audio',
  'Office',
  'Home & Kitchen',
  'Apparel',
  'Accessories',
  'Fitness',
  'Other',
] as const;

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatApiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'API key check failed. Please verify your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw.slice(0, 280) || 'Unable to process AI request.',
  };
}

interface ProductSummaryInput {
  name: string;
  category: string;
  merchant: string;
  price: number;
  purchaseDate: string;
  warrantyMonths: number;
  returnDeadline: string;
  orderNumber?: string;
  serialNumber?: string;
  notes?: string;
}

const app = express();
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Parse receipt text or uploaded receipt image into structured purchase fields
app.post('/api/ai/parse-receipt', async (req: Request, res: Response) => {
  try {
    const { text, imageBase64, imageMimeType, today } = req.body ?? {};
    const trimmedText = typeof text === 'string' ? text.trim().slice(0, 10000) : '';
    const hasImage =
      typeof imageBase64 === 'string' &&
      imageBase64.length > 0 &&
      typeof imageMimeType === 'string' &&
      ALLOWED_IMAGE_MIMES.has(imageMimeType);

    if (!trimmedText && !hasImage) {
      res.status(400).json({
        error: 'Provide receipt text or a valid PNG, JPEG, or WebP receipt image.',
      });
      return;
    }

    if (hasImage && imageBase64.length > 8_000_000) {
      res.status(400).json({ error: 'Receipt image is too large (max ~6 MB).' });
      return;
    }

    const ai = getGeminiClient();
    const referenceDate =
      typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
        ? today
        : new Date().toISOString().slice(0, 10);

    const promptText = `Extract purchase details from this receipt or order confirmation.
Reference today date: ${referenceDate}.
Rules:
- Pick the single closest category from: ${ALLOWED_CATEGORIES.join(', ')}.
- If multiple line items appear, pick the primary/most expensive purchased item (or summarize the order name cleanly).
- Use the total amount paid for price (numeric value only, >= 0).
- Use YYYY-MM-DD for purchaseDate and returnDeadline. If no return window is stated, leave returnDeadline as "". If warranty duration is not stated, infer a typical manufacturer warranty in months (e.g., 12 for electronics, 0 if consumables/unknown).
- Leave orderNumber, serialNumber, and notes as "" if not present.
${trimmedText ? `\nReceipt text:\n${trimmedText}` : ''}`;

    const input = hasImage
      ? [
          {
            type: 'image' as const,
            mime_type: imageMimeType,
            data: imageBase64,
          },
          {
            type: 'text' as const,
            text: promptText,
          },
        ]
      : promptText;

    const interaction = await ai.interactions.create({
      model: MODEL,
      input,
      system_instruction:
        'You are a precise receipt and invoice extraction engine for KEEPly. Output only structured JSON matching the requested schema. Do not invent order numbers or serial numbers.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Concise product name' },
            category: {
              type: 'string',
              enum: [...ALLOWED_CATEGORIES],
            },
            merchant: { type: 'string', description: 'Store or vendor name' },
            price: { type: 'number', description: 'Numeric purchase price' },
            purchaseDate: {
              type: 'string',
              description: 'ISO date YYYY-MM-DD',
            },
            warrantyMonths: {
              type: 'number',
              description: 'Warranty length in months (0 to 240)',
            },
            returnDeadline: {
              type: 'string',
              description: 'ISO date YYYY-MM-DD or empty string',
            },
            orderNumber: { type: 'string' },
            serialNumber: { type: 'string' },
            notes: { type: 'string', description: 'Short helpful detail extracted from receipt' },
          },
          required: [
            'name',
            'category',
            'merchant',
            'price',
            'purchaseDate',
            'warrantyMonths',
            'returnDeadline',
            'orderNumber',
            'serialNumber',
            'notes',
          ],
        },
      },
    });

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
      return;
    }

    const parsed = JSON.parse(rawJson);
    res.json({ extracted: parsed });
  } catch (error) {
    const { status, message } = formatApiError(error);
    res.status(status).json({ error: message });
  }
});

// Answer questions and generate insights across the user's purchase ledger
app.post('/api/ai/insights', async (req: Request, res: Response) => {
  try {
    const { question, products, currency, today } = req.body ?? {};
    const trimmedQuestion = typeof question === 'string' ? question.trim().slice(0, 1200) : '';
    if (!trimmedQuestion) {
      res.status(400).json({ error: 'Please enter a question about your purchases.' });
      return;
    }

    const safeProducts: ProductSummaryInput[] = Array.isArray(products)
      ? products.slice(0, 100).map((p: ProductSummaryInput) => ({
          name: String(p?.name ?? '').slice(0, 120),
          category: String(p?.category ?? 'Other').slice(0, 40),
          merchant: String(p?.merchant ?? '').slice(0, 80),
          price: Number.isFinite(Number(p?.price)) ? Number(p.price) : 0,
          purchaseDate: String(p?.purchaseDate ?? '').slice(0, 10),
          warrantyMonths: Number.isFinite(Number(p?.warrantyMonths)) ? Number(p.warrantyMonths) : 0,
          returnDeadline: String(p?.returnDeadline ?? '').slice(0, 10),
          orderNumber: p?.orderNumber ? String(p.orderNumber).slice(0, 60) : '',
          notes: p?.notes ? String(p.notes).slice(0, 240) : '',
        }))
      : [];

    const safeCurrency =
      typeof currency === 'string' && ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'].includes(currency)
        ? currency
        : 'USD';

    const referenceDate =
      typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
        ? today
        : new Date().toISOString().slice(0, 10);

    const totalSpent = safeProducts.reduce((sum, item) => sum + item.price, 0);

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: `You are KEEPly's purchase intelligence assistant.
Today's date is ${referenceDate}. Display currency is ${safeCurrency}.
Use ONLY the user's purchase records provided below. Never fabricate products, dates, or dollar amounts.
Always double-check math carefully: exact computed total spending across the ${safeProducts.length} records is ${totalSpent.toFixed(2)} ${safeCurrency}.
Respond clearly in concise, well-structured prose with short bullet points when helpful (no markdown headings above ###, no code blocks, plain and executive-friendly tone).`,
      input: `User purchase records (${safeProducts.length} items):
${JSON.stringify(safeProducts)}

User question:
${trimmedQuestion}`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'AI returned an empty answer. Please try again.' });
      return;
    }

    res.json({ answer });
  } catch (error) {
    const { status, message } = formatApiError(error);
    res.status(status).json({ error: message });
  }
});

// Draft a concise return request or warranty claim message for a specific product
app.post('/api/ai/claim-draft', async (req: Request, res: Response) => {
  try {
    const { product, purpose, issueDescription, currency } = req.body ?? {};
    if (!product || typeof product.name !== 'string') {
      res.status(400).json({ error: 'Valid product details are required.' });
      return;
    }

    const mode = purpose === 'warranty' ? 'warranty' : 'return';
    const issue =
      typeof issueDescription === 'string' && issueDescription.trim()
        ? issueDescription.trim().slice(0, 1000)
        : mode === 'warranty'
          ? 'The product developed a defect during normal use under warranty.'
          : 'I would like to return this item within the eligible return window.';

    const safeCurrency =
      typeof currency === 'string' && ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'].includes(currency)
        ? currency
        : 'USD';

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        'You draft polite, firm, professional customer support emails for returns and warranty claims. Use exact product details provided. Leave "[Your Name]" as a sign-off placeholder.',
      input: `Draft a ${mode === 'warranty' ? 'warranty claim' : 'return request'} email for this purchase:
- Product: ${String(product.name).slice(0, 120)}
- Merchant: ${String(product.merchant ?? '').slice(0, 80)}
- Purchase date: ${String(product.purchaseDate ?? '').slice(0, 10)}
- Price: ${Number(product.price ?? 0).toFixed(2)} ${safeCurrency}
- Order number: ${String(product.orderNumber || 'Not specified').slice(0, 60)}
- Serial number: ${String(product.serialNumber || 'Not specified').slice(0, 80)}
- Warranty months: ${Number(product.warrantyMonths ?? 0)}
- Return deadline: ${String(product.returnDeadline || 'Not specified').slice(0, 10)}
- User reason / issue: ${issue}`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            subject: { type: 'string' },
            body: { type: 'string' },
          },
          required: ['subject', 'body'],
        },
      },
    });

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      res.status(502).json({ error: 'AI returned an empty draft. Please try again.' });
      return;
    }

    const draft = JSON.parse(rawJson);
    res.json({ draft });
  } catch (error) {
    const { status, message } = formatApiError(error);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found' });
          return;
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KEEPly server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
