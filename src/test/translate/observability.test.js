import express from 'express';
import request from 'supertest';
import { describe, expect, it } from '@jest/globals';

import httpMetricsMiddleware from '../../app/observability/httpMetricsMiddleware.js';
import observabilityMetrics from '../../app/observability/observabilityMetrics.js';
import {
  httpRequestsTotal,
  rpcDuration,
  rpcRequestsTotal,
  startRpcTimer,
} from '../../app/observability/selfMetrics.js';

const getCounterValue = async (counter, labels) => {
  const { values } = await counter.get();
  const match = values.find((value) => Object.entries(labels)
    .every(([key, expected]) => value.labels[key] === expected));

  return match ? match.value : 0;
};

const buildApp = () => {
  const app = express();

  app.use(httpMetricsMiddleware);
  app.get('/items/:id', (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.get('/metrics/observability', observabilityMetrics);

  return app;
};

describe('Observability metrics', () => {
  it('should expose metrics in OpenMetrics format', async () => {
    const response = await request(buildApp()).get('/metrics/observability');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/openmetrics-text');
    // Em OpenMetrics o nome da família do counter não leva o sufixo _total (só as amostras levam).
    expect(response.text).toContain('# TYPE translator_api_http_requests counter');
    expect(response.text).toContain('# TYPE translator_api_rpc_duration_seconds histogram');
    expect(response.text).toContain('translator_api_process_cpu_user_seconds');
    expect(response.text).toMatch(/# EOF\s*$/);
  });

  it('should label HTTP requests with the route pattern, not the real URL', async () => {
    const app = buildApp();
    const labels = { method: 'GET', route: '/items/:id', status_code: '200' };
    const before = await getCounterValue(httpRequestsTotal, labels);

    await request(app).get('/items/123');
    await request(app).get('/items/456');

    expect(await getCounterValue(httpRequestsTotal, labels)).toBe(before + 2);
  });

  it('should label requests without a matching route as unmatched', async () => {
    const labels = { method: 'GET', route: 'unmatched', status_code: '404' };
    const before = await getCounterValue(httpRequestsTotal, labels);

    await request(buildApp()).get('/does-not-exist');

    expect(await getCounterValue(httpRequestsTotal, labels)).toBe(before + 1);
  });

  it('should record an RPC outcome only once', async () => {
    const queue = 'test.queue';
    const endRpc = startRpcTimer(queue);

    endRpc('success');
    endRpc('timeout');

    expect(await getCounterValue(rpcRequestsTotal, { queue, outcome: 'success' })).toBe(1);
    expect(await getCounterValue(rpcRequestsTotal, { queue, outcome: 'timeout' })).toBe(0);

    const { values } = await rpcDuration.get();
    const count = values.find((value) => value.metricName.endsWith('_count')
      && value.labels.queue === queue
      && value.labels.outcome === 'success');
    expect(count.value).toBe(1);
  });
});
