import { observabilityRegistry } from './selfMetrics.js';

const observabilityMetrics = async function observabilityMetricsController(_req, res, next) {
  try {
    res.set('Content-Type', observabilityRegistry.contentType);
    res.send(await observabilityRegistry.metrics());
  } catch (error) {
    next(error);
  }
};

export default observabilityMetrics;
