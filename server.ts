import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  fetchCityCensusRecord,
  validateCensusKeyAndLoadCatalog,
  validateCensusKeyFormat,
} from './server/censusService.ts';
import {
  explainCalculatedRecommendation,
  GeminiServiceError,
  suggestCandidateCities,
} from './server/geminiService.ts';
import type {
  CandidateCity,
  InternalWorkbookData,
  ScoringResult,
  StrategyDefinition,
} from './shared/dssTypes.ts';

const app = express();
app.use(express.json({ limit: '10mb' }));

function extractCensusKey(req: express.Request): string {
  const headerVal = req.header('x-census-api-key');
  return typeof headerVal === 'string' ? headerVal.trim() : '';
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
});

app.post('/api/census/validate', async (req, res) => {
  try {
    const apiKey = extractCensusKey(req);
    const result = await validateCensusKeyAndLoadCatalog(apiKey);
    if (!result.valid) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Census validation failed.';
    res.status(502).json({ valid: false, error: message });
  }
});

app.post('/api/census/city-metrics', async (req, res) => {
  try {
    const apiKey = extractCensusKey(req);
    if (!validateCensusKeyFormat(apiKey)) {
      res.status(401).json({
        error: 'Valid U.S. Census API key required in Step 1 before fetching live city data.',
      });
      return;
    }

    const body = req.body as {
      city?: CandidateCity;
      preferredPrimaryVintage?: number;
    };
    if (!body?.city || !body.city.placeFips || !body.city.stateFips) {
      res.status(400).json({ error: 'Invalid candidate city payload.' });
      return;
    }

    const record = await fetchCityCensusRecord({
      apiKey,
      city: body.city,
      preferredPrimaryVintage: body.preferredPrimaryVintage,
    });
    res.json(record);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch Census city metrics.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/suggest-cities', async (req, res) => {
  const reqStart = Date.now();
  const reqAbort = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded) {
      reqAbort.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const body = req.body as {
      strategy?: StrategyDefinition;
      catalog?: CandidateCity[];
      existingSelectedIds?: string[];
      internalSummary?: InternalWorkbookData['portfolioTotals'] | null;
    };
    if (!body?.strategy || !Array.isArray(body?.catalog)) {
      res.status(400).json({ error: 'Missing strategy or PNW city catalog.' });
      return;
    }
    const result = await suggestCandidateCities({
      strategy: body.strategy,
      catalog: body.catalog,
      existingSelectedIds: body.existingSelectedIds ?? [],
      internalSummary: body.internalSummary ?? null,
      signal: reqAbort.signal,
    });
    if (res.writableEnded) return;
    console.log(
      `[API /api/ai/suggest-cities] status=200 strategy=${body.strategy.id} model=${result.model} count=${result.suggestions.length} durationMs=${Date.now() - reqStart}`
    );
    res.json({
      suggestions: result.suggestions,
      model: result.model,
      durationMs: result.durationMs,
    });
  } catch (err) {
    const durationMs = Date.now() - reqStart;
    if (err instanceof GeminiServiceError) {
      console.error(
        `[API /api/ai/suggest-cities] status=${err.httpStatus} code=${err.code} durationMs=${durationMs} error=${err.message}`
      );
      if (!res.writableEnded) {
        res.status(err.httpStatus).json({ error: err.message, code: err.code });
      }
      return;
    }
    const message = err instanceof Error ? err.message : 'Gemini city suggestion failed.';
    console.error(
      `[API /api/ai/suggest-cities] status=502 code=UPSTREAM_ERROR durationMs=${durationMs} error=${message}`
    );
    if (!res.writableEnded) {
      res.status(502).json({ error: message, code: 'UPSTREAM_ERROR' });
    }
  } finally {
    res.off('close', handleClose);
  }
});

app.post('/api/ai/explain-recommendation', async (req, res) => {
  const reqStart = Date.now();
  const reqAbort = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded) {
      reqAbort.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const body = req.body as {
      strategy?: StrategyDefinition;
      scoring?: ScoringResult;
      internalData?: InternalWorkbookData | null;
    };
    if (!body?.strategy || !body?.scoring) {
      res.status(400).json({ error: 'Missing strategy or calculated scoring payload.' });
      return;
    }
    const result = await explainCalculatedRecommendation({
      strategy: body.strategy,
      scoring: body.scoring,
      internalData: body.internalData ?? null,
      signal: reqAbort.signal,
    });
    if (res.writableEnded) return;
    console.log(
      `[API /api/ai/explain-recommendation] status=200 strategy=${body.strategy.id} model=${result.model} durationMs=${Date.now() - reqStart}`
    );
    res.json({
      explanation: result.explanation,
      model: result.model,
      durationMs: result.durationMs,
    });
  } catch (err) {
    const durationMs = Date.now() - reqStart;
    if (err instanceof GeminiServiceError) {
      console.error(
        `[API /api/ai/explain-recommendation] status=${err.httpStatus} code=${err.code} durationMs=${durationMs} error=${err.message}`
      );
      if (!res.writableEnded) {
        res.status(err.httpStatus).json({ error: err.message, code: err.code });
      }
      return;
    }
    const message =
      err instanceof Error ? err.message : 'Gemini recommendation briefing failed.';
    console.error(
      `[API /api/ai/explain-recommendation] status=502 code=UPSTREAM_ERROR durationMs=${durationMs} error=${message}`
    );
    if (!res.writableEnded) {
      res.status(502).json({ error: message, code: 'UPSTREAM_ERROR' });
    }
  } finally {
    res.off('close', handleClose);
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found or method not supported.' });
});

app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.originalUrl.startsWith('/api')) {
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const message =
        err instanceof Error ? err.message : 'Unexpected server error.';
      res.status(status).json({ error: message });
      return;
    }
    next(err);
  }
);

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const distDir = path.resolve(import.meta.dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(distDir));
  const httpServer = http.createServer(app);

  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        ws: { server: httpServer },
        watch: hmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Cascadia Brews DSS listening on port ${port} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});
