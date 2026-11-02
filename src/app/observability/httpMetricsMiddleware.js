import { elapsedSeconds, httpRequestDuration, httpRequestsTotal } from './selfMetrics.js';

// Usa o padrão da rota (não a URL real) para não gerar alta cardinalidade.
// Requisições respondidas antes de casar com uma rota (404, 401, 429) ficam como "unmatched".
const getRouteLabel = (req) => (req.route ? `${req.baseUrl}${req.route.path}` : 'unmatched');

const httpMetricsMiddleware = (req, res, next) => {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const labels = {
      method: req.method,
      route: getRouteLabel(req),
      status_code: String(res.statusCode),
    };

    httpRequestsTotal.inc(labels);
    httpRequestDuration.observe(labels, elapsedSeconds(start));
  });

  next();
};

export default httpMetricsMiddleware;
