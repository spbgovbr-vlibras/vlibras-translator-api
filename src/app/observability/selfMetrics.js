import client from 'prom-client';

// Registry próprio, separado do /metrics (JSON de negócio consumido pelo stats-api).
// Formato OpenMetrics para permitir exemplars na etapa de tracing.
export const observabilityRegistry = new client.Registry(client.openMetricsContentType);

const PREFIX = 'translator_api_';

client.collectDefaultMetrics({ prefix: PREFIX, register: observabilityRegistry });

export const httpRequestsTotal = new client.Counter({
  name: `${PREFIX}http_requests_total`,
  help: 'Total de requisições HTTP recebidas',
  labelNames: ['method', 'route', 'status_code'],
  registers: [observabilityRegistry],
});

export const httpRequestDuration = new client.Histogram({
  name: `${PREFIX}http_request_duration_seconds`,
  help: 'Duração das requisições HTTP em segundos',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30],
  registers: [observabilityRegistry],
});

export const rpcRequestsTotal = new client.Counter({
  name: `${PREFIX}rpc_requests_total`,
  help: 'Total de requisições RPC via RabbitMQ, por resultado',
  labelNames: ['queue', 'outcome'],
  registers: [observabilityRegistry],
});

export const rpcDuration = new client.Histogram({
  name: `${PREFIX}rpc_duration_seconds`,
  help: 'Tempo entre a publicação na fila e o resultado do RPC, em segundos',
  labelNames: ['queue', 'outcome'],
  buckets: [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 30],
  registers: [observabilityRegistry],
});

export const queueConsumers = new client.Gauge({
  name: `${PREFIX}queue_consumers`,
  help: 'Consumidores ativos na fila, lido na última requisição que consultou a fila',
  labelNames: ['queue'],
  registers: [observabilityRegistry],
});

export const cacheLookupsTotal = new client.Counter({
  name: `${PREFIX}cache_lookups_total`,
  help: 'Consultas ao cache de traduções (Redis), por resultado',
  labelNames: ['result'],
  registers: [observabilityRegistry],
});

export const sentimentRequestsTotal = new client.Counter({
  name: `${PREFIX}sentiment_requests_total`,
  help: 'Chamadas à API da DeepSeek para análise de sentimento, por resultado',
  labelNames: ['status'],
  registers: [observabilityRegistry],
});

export const sentimentRequestDuration = new client.Histogram({
  name: `${PREFIX}sentiment_request_duration_seconds`,
  help: 'Duração de cada chamada à API da DeepSeek, em segundos',
  buckets: [0.25, 0.5, 1, 2, 5, 10, 20, 30],
  registers: [observabilityRegistry],
});

export const glossRefinementTotal = new client.Counter({
  name: `${PREFIX}gloss_refinement_total`,
  help: 'Refinamentos de glosa, por resultado',
  labelNames: ['outcome'],
  registers: [observabilityRegistry],
});

export const dbErrorsTotal = new client.Counter({
  name: `${PREFIX}db_errors_total`,
  help: 'Erros de escrita no banco que não interrompem a requisição',
  labelNames: ['operation'],
  registers: [observabilityRegistry],
});

export const elapsedSeconds = (start) => Number(process.hrtime.bigint() - start) / 1e9;

/**
 * Inicia a medição de um RPC na fila. Retorna uma função que registra o resultado
 * uma única vez: chamadas seguintes (ex.: timeout disparando depois do sucesso) são ignoradas.
 */
export const startRpcTimer = (queue) => {
  const start = process.hrtime.bigint();
  let finished = false;

  return (outcome) => {
    if (finished) return;
    finished = true;

    rpcRequestsTotal.inc({ queue, outcome });
    rpcDuration.observe({ queue, outcome }, elapsedSeconds(start));
  };
};

export const observeSentimentRequest = (start, status) => {
  sentimentRequestsTotal.inc({ status });
  sentimentRequestDuration.observe(elapsedSeconds(start));
};
