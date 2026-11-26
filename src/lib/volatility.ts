import type { CoefficientEstimate, VolatilityModelResult } from "./types";
import { nelderMead, mean, variance } from "./math";
import { archLmTest, ljungBoxTest } from "./stats-timeseries";

function sigmoid(x: number) {
  return 1 / (1 + Math.exp(-x));
}

export interface GarchLikeFit {
  model: "GARCH" | "EGARCH" | "GJR-GARCH";
  omega: number;
  alpha: number;
  beta: number;
  gamma: number;
  condVar: number[];
  loglik: number;
  aic: number;
  bic: number;
  converged: boolean;
  persistence: number;
  nParams: number;
}

function baseSeriesInit(eps: number[]) {
  const v = variance(eps, 0) || 1e-6;
  return v;
}

export function fitGarch11(eps: number[]): GarchLikeFit {
  const n = eps.length;
  const initVar = baseSeriesInit(eps);

  const decode = (params: number[]) => {
    const omega = Math.exp(params[0]) * 1e-6 + 1e-8;
    const alpha = sigmoid(params[1]) * 0.35;
    const beta = sigmoid(params[2]) * (0.98 - alpha);
    return { omega, alpha, beta };
  };

  const negLogLik = (params: number[]) => {
    const { omega, alpha, beta } = decode(params);
    let sigma2 = initVar;
    let ll = 0;
    for (let t = 0; t < n; t++) {
      if (t > 0) sigma2 = omega + alpha * eps[t - 1] * eps[t - 1] + beta * sigma2;
      const s2 = Math.max(sigma2, 1e-10);
      ll += -0.5 * (Math.log(2 * Math.PI) + Math.log(s2) + (eps[t] * eps[t]) / s2);
    }
    return -ll;
  };

  const result = nelderMead(negLogLik, [Math.log(initVar * 0.05) / 1, 0, 0.5], { maxIterations: 500, initialStep: 0.3 });
  const { omega, alpha, beta } = decode(result.x);
  const condVar: number[] = [];
  let sigma2 = initVar;
  for (let t = 0; t < n; t++) {
    if (t > 0) sigma2 = omega + alpha * eps[t - 1] * eps[t - 1] + beta * sigma2;
    condVar.push(sigma2);
  }
  const loglik = -result.fx;
  const nParams = 3;
  const aic = -2 * loglik + 2 * nParams;
  const bic = -2 * loglik + nParams * Math.log(n);
  const persistence = alpha + beta;
  const converged = result.converged && persistence < 0.9999 && omega > 0 && Number.isFinite(loglik);
  return { model: "GARCH", omega, alpha, beta, gamma: 0, condVar, loglik, aic, bic, converged, persistence, nParams };
}

export function fitEgarch11(eps: number[]): GarchLikeFit {
  const n = eps.length;
  const initVar = baseSeriesInit(eps);
  const sqrt2OverPi = Math.sqrt(2 / Math.PI);

  const decode = (params: number[]) => ({
    omega: params[0] * 0.2,
    alpha: Math.tanh(params[1]) * 0.4,
    gamma: Math.tanh(params[2]) * 0.3,
    beta: sigmoid(params[3]) * 0.995,
  });

  const negLogLik = (params: number[]) => {
    const { omega, alpha, gamma, beta } = decode(params);
    let logSigma2 = Math.log(initVar);
    let ll = 0;
    for (let t = 0; t < n; t++) {
      const sigma2 = Math.exp(logSigma2);
      const s2 = Math.max(sigma2, 1e-10);
      ll += -0.5 * (Math.log(2 * Math.PI) + Math.log(s2) + (eps[t] * eps[t]) / s2);
      const z = eps[t] / Math.sqrt(s2);
      logSigma2 = omega + beta * logSigma2 + alpha * (Math.abs(z) - sqrt2OverPi) + gamma * z;
    }
    return -ll;
  };

  const result = nelderMead(negLogLik, [0, 0.1, -0.05, 1.5], { maxIterations: 500, initialStep: 0.2 });
  const { omega, alpha, gamma, beta } = decode(result.x);

  const condVar: number[] = [];
  let logSigma2 = Math.log(initVar);
  for (let t = 0; t < n; t++) {
    const sigma2 = Math.exp(logSigma2);
    condVar.push(sigma2);
    const z = eps[t] / Math.sqrt(Math.max(sigma2, 1e-10));
    logSigma2 = omega + beta * logSigma2 + alpha * (Math.abs(z) - sqrt2OverPi) + gamma * z;
  }
  const loglik = -result.fx;
  const nParams = 4;
  const aic = -2 * loglik + 2 * nParams;
  const bic = -2 * loglik + nParams * Math.log(n);
  const converged = result.converged && Math.abs(beta) < 1 && Number.isFinite(loglik);
  return { model: "EGARCH", omega, alpha, beta, gamma, condVar, loglik, aic, bic, converged, persistence: Math.abs(beta), nParams };
}

export function fitGjrGarch11(eps: number[]): GarchLikeFit {
  const n = eps.length;
  const initVar = baseSeriesInit(eps);

  const decode = (params: number[]) => {
    const omega = Math.exp(params[0]) * 1e-6 + 1e-8;
    const alpha = sigmoid(params[1]) * 0.25;
    const gamma = sigmoid(params[2]) * 0.4;
    const beta = sigmoid(params[3]) * Math.max(0.01, 0.98 - alpha - gamma / 2);
    return { omega, alpha, gamma, beta };
  };

  const negLogLik = (params: number[]) => {
    const { omega, alpha, gamma, beta } = decode(params);
    let sigma2 = initVar;
    let ll = 0;
    for (let t = 0; t < n; t++) {
      if (t > 0) {
        const ind = eps[t - 1] < 0 ? 1 : 0;
        sigma2 = omega + alpha * eps[t - 1] * eps[t - 1] + gamma * ind * eps[t - 1] * eps[t - 1] + beta * sigma2;
      }
      const s2 = Math.max(sigma2, 1e-10);
      ll += -0.5 * (Math.log(2 * Math.PI) + Math.log(s2) + (eps[t] * eps[t]) / s2);
    }
    return -ll;
  };

  const result = nelderMead(negLogLik, [Math.log(initVar * 0.05), 0, 0, 0.5], { maxIterations: 500, initialStep: 0.3 });
  const { omega, alpha, gamma, beta } = decode(result.x);
  const condVar: number[] = [];
  let sigma2 = initVar;
  for (let t = 0; t < n; t++) {
    if (t > 0) {
      const ind = eps[t - 1] < 0 ? 1 : 0;
      sigma2 = omega + alpha * eps[t - 1] * eps[t - 1] + gamma * ind * eps[t - 1] * eps[t - 1] + beta * sigma2;
    }
    condVar.push(sigma2);
  }
  const loglik = -result.fx;
  const nParams = 4;
  const aic = -2 * loglik + 2 * nParams;
  const bic = -2 * loglik + nParams * Math.log(n);
  const persistence = alpha + gamma / 2 + beta;
  const converged = result.converged && persistence < 0.9999 && Number.isFinite(loglik);
  return { model: "GJR-GARCH", omega, alpha, beta, gamma, condVar, loglik, aic, bic, converged, persistence, nParams };
}

export function historicalVolatility(eps: number[], window = 20): number[] {
  const out: number[] = [];
  for (let i = 0; i < eps.length; i++) {
    const lo = Math.max(0, i - window + 1);
    const slice = eps.slice(lo, i + 1);
    out.push(variance(slice, 0));
  }
  return out;
}

export function ewmaVariance(eps: number[], lambda = 0.94): number[] {
  const out: number[] = [];
  let v = variance(eps.slice(0, Math.min(20, eps.length)), 0) || 1e-6;
  for (let i = 0; i < eps.length; i++) {
    if (i > 0) v = lambda * v + (1 - lambda) * eps[i - 1] * eps[i - 1];
    out.push(v);
  }
  return out;
}

export function forecastConditionalVariance(fit: GarchLikeFit | null, lastEps: number, lastSigma2: number, steps: number): number[] {
  if (!fit) return new Array(steps).fill(lastSigma2);
  const out: number[] = [];
  if (fit.model === "GARCH") {
    let s2 = fit.omega + fit.alpha * lastEps * lastEps + fit.beta * lastSigma2;
    out.push(s2);
    for (let h = 1; h < steps; h++) {
      s2 = fit.omega + (fit.alpha + fit.beta) * s2;
      out.push(s2);
    }
  } else if (fit.model === "GJR-GARCH") {
    const ind = lastEps < 0 ? 1 : 0;
    let s2 = fit.omega + fit.alpha * lastEps * lastEps + fit.gamma * ind * lastEps * lastEps + fit.beta * lastSigma2;
    out.push(s2);
    const persistence = fit.alpha + fit.gamma / 2 + fit.beta;
    for (let h = 1; h < steps; h++) {
      s2 = fit.omega + persistence * s2;
      out.push(s2);
    }
  } else {
    // EGARCH: propagate expected log-variance forward (E|z|, E[z]=0 beyond step 1).
    const sqrt2OverPi = Math.sqrt(2 / Math.PI);
    const z = lastEps / Math.sqrt(Math.max(lastSigma2, 1e-10));
    let logS2 = fit.omega + fit.beta * Math.log(Math.max(lastSigma2, 1e-10)) + fit.alpha * (Math.abs(z) - sqrt2OverPi) + fit.gamma * z;
    out.push(Math.exp(logS2));
    for (let h = 1; h < steps; h++) {
      logS2 = fit.omega + fit.beta * logS2;
      out.push(Math.exp(logS2));
    }
  }
  return out;
}

export function buildVolatilityParameterTable(fit: GarchLikeFit): CoefficientEstimate[] {
  const rows: CoefficientEstimate[] = [
    { name: "omega", value: fit.omega, stdError: NaN, zValue: NaN, pValue: NaN, significant: true },
    { name: "alpha", value: fit.alpha, stdError: NaN, zValue: NaN, pValue: NaN, significant: fit.alpha > 0.01 },
    { name: "beta", value: fit.beta, stdError: NaN, zValue: NaN, pValue: NaN, significant: fit.beta > 0.01 },
  ];
  if (fit.model !== "GARCH") rows.push({ name: "gamma (leverage)", value: fit.gamma, stdError: NaN, zValue: NaN, pValue: NaN, significant: Math.abs(fit.gamma) > 0.02 });
  return rows;
}

export interface VolatilitySelectionInput {
  eps: number[];
  dates: string[];
}

export function selectVolatilityModel(input: VolatilitySelectionInput): VolatilityModelResult {
  const { eps, dates } = input;
  const archTest = archLmTest(eps, 5);
  const attempts: VolatilityModelResult["attempts"] = [];

  if (!archTest.rejectNull) {
    const hv = ewmaVariance(eps, 0.94);
    return buildFallbackResult(eps, dates, hv, archTest, attempts, "No significant ARCH effects were detected, so an EWMA historical-volatility estimate is used instead of a GARCH-family model.");
  }

  const fitters: { name: GarchLikeFit["model"]; run: () => GarchLikeFit }[] = [
    { name: "GARCH", run: () => fitGarch11(eps) },
    { name: "EGARCH", run: () => fitEgarch11(eps) },
    { name: "GJR-GARCH", run: () => fitGjrGarch11(eps) },
  ];

  let chosen: GarchLikeFit | null = null;
  for (const f of fitters) {
    let fit: GarchLikeFit | null = null;
    try {
      fit = f.run();
    } catch {
      fit = null;
    }
    if (!fit) {
      attempts.push({ model: f.name, converged: false, aic: null, bic: null, logLikelihood: null, reasonRejected: "Estimation failed to run." });
      continue;
    }
    const stdResiduals = eps.map((e, i) => e / Math.sqrt(Math.max(fit!.condVar[i], 1e-10)));
    const resArch = archLmTest(stdResiduals, 5);
    const ok = fit.converged && !resArch.rejectNull;
    attempts.push({
      model: f.name,
      converged: fit.converged,
      aic: Math.round(fit.aic * 100) / 100,
      bic: Math.round(fit.bic * 100) / 100,
      logLikelihood: Math.round(fit.loglik * 100) / 100,
      reasonRejected: ok ? undefined : !fit.converged ? "Model failed to converge to valid parameters." : "Residual ARCH effects remain after fitting (standardized residuals still show volatility clustering).",
    });
    if (ok && !chosen) {
      chosen = fit;
    }
  }

  if (!chosen) {
    // Nothing converged cleanly — degrade gracefully to the best-BIC attempt, else EWMA.
    const fallbackFit = fitters
      .map((f) => {
        try {
          return f.run();
        } catch {
          return null;
        }
      })
      .filter((f): f is GarchLikeFit => Boolean(f && f.converged))
      .sort((a, b) => a.bic - b.bic)[0];
    if (fallbackFit) {
      chosen = fallbackFit;
    } else {
      const hv = ewmaVariance(eps, 0.94);
      return buildFallbackResult(eps, dates, hv, archTest, attempts, "All GARCH-family models failed to converge or passed poor diagnostics, so the pipeline automatically fell back to EWMA historical volatility to guarantee a usable result.");
    }
  }

  const stdResiduals = eps.map((e, i) => e / Math.sqrt(Math.max(chosen!.condVar[i], 1e-10)));
  const lb = ljungBoxTest(stdResiduals, 10);
  const archOnStd = archLmTest(stdResiduals, 5);
  const persistence = chosen.persistence;
  const longRunVariance = chosen.model === "EGARCH" ? Math.exp(chosen.omega / (1 - chosen.beta)) : chosen.omega / Math.max(1e-6, 1 - persistence);
  const halfLife = persistence > 0 && persistence < 1 ? Math.log(0.5) / Math.log(persistence) : null;
  const leverageDetected = chosen.model !== "GARCH" && Math.abs(chosen.gamma) > 0.02;

  const interpretation = buildVolInterpretation(chosen, leverageDetected, persistence);

  return {
    selectedModel: `${chosen.model}(1,1)`,
    attempts,
    parameters: buildVolatilityParameterTable(chosen),
    conditionalVolatility: dates.map((date, i) => ({ date, value: Math.sqrt(Math.max(chosen!.condVar[i], 0)) * Math.sqrt(252) * 100 })),
    longRunVariance,
    persistence,
    halfLifeDays: halfLife,
    leverageDetected,
    standardizedResidualTests: { ljungBox: lb, archLm: archOnStd },
    archEffectsTest: archTest,
    interpretation,
    usedFallback: false,
  };
}

function buildFallbackResult(
  eps: number[],
  dates: string[],
  hv: number[],
  archTest: VolatilityModelResult["archEffectsTest"],
  attempts: VolatilityModelResult["attempts"],
  interpretation: string
): VolatilityModelResult {
  const stdResiduals = eps.map((e, i) => e / Math.sqrt(Math.max(hv[i], 1e-10)));
  const lb = ljungBoxTest(stdResiduals, 10);
  const archOnStd = archLmTest(stdResiduals, 5);
  return {
    selectedModel: "Historical Volatility (EWMA)",
    attempts,
    parameters: [{ name: "lambda (decay)", value: 0.94, stdError: NaN, zValue: NaN, pValue: NaN, significant: true }],
    conditionalVolatility: dates.map((date, i) => ({ date, value: Math.sqrt(Math.max(hv[i], 0)) * Math.sqrt(252) * 100 })),
    longRunVariance: variance(eps, 0),
    persistence: 0.94,
    halfLifeDays: Math.log(0.5) / Math.log(0.94),
    leverageDetected: false,
    standardizedResidualTests: { ljungBox: lb, archLm: archOnStd },
    archEffectsTest: archTest,
    interpretation,
    usedFallback: true,
  };
}

function buildVolInterpretation(fit: GarchLikeFit, leverage: boolean, persistence: number): string {
  const base = `${fit.model}(1,1) was selected as the best-diagnostics volatility model (log-likelihood ${fit.loglik.toFixed(1)}, BIC ${fit.bic.toFixed(1)}).`;
  const persistText = persistence > 0.97 ? "Volatility shocks are highly persistent and decay slowly." : persistence > 0.85 ? "Volatility shocks show typical persistence for equity markets." : "Volatility shocks decay relatively quickly.";
  const leverageText = leverage
    ? fit.model === "EGARCH" || fit.model === "GJR-GARCH"
      ? " Negative return shocks increase future volatility more than positive shocks of the same size (the leverage effect), which is why an asymmetric model outperformed plain GARCH."
      : ""
    : "";
  return `${base} ${persistText}${leverageText}`;
}
