// Numerical foundations shared by the statistics, forecasting and
// volatility engines: probability distributions, linear algebra (OLS)
// and a derivative-free optimizer (Nelder-Mead) used for CSS-ARIMA and
// GARCH-family maximum likelihood estimation.
import jStat from "jstat";

export function mean(x: number[]): number {
  if (x.length === 0) return NaN;
  return x.reduce((a, b) => a + b, 0) / x.length;
}

export function variance(x: number[], ddof = 1): number {
  const m = mean(x);
  const n = x.length;
  if (n - ddof <= 0) return NaN;
  return x.reduce((a, b) => a + (b - m) ** 2, 0) / (n - ddof);
}

export function stdDev(x: number[], ddof = 1): number {
  return Math.sqrt(variance(x, ddof));
}

export function quantile(sorted: number[], p: number): number {
  const arr = [...sorted].sort((a, b) => a - b);
  const idx = (arr.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return arr[lo];
  return arr[lo] + (arr[hi] - arr[lo]) * (idx - lo);
}

export function skewness(x: number[]): number {
  const n = x.length;
  const m = mean(x);
  const s = stdDev(x, 0);
  if (s === 0 || n < 3) return 0;
  const g1 = x.reduce((a, b) => a + ((b - m) / s) ** 3, 0) / n;
  return (Math.sqrt(n * (n - 1)) / (n - 2)) * g1;
}

// In math.ts
export function kurtosis(x: number[]): number {
  const n = x.length;
  const m = mean(x);
  const s = stdDev(x, 0);
  if (s === 0 || n < 4) return 0;
  const m4 = x.reduce((a, b) => a + (b - m) ** 4, 0) / n;
  const m2 = x.reduce((a, b) => a + (b - m) ** 2, 0) / n;
  return m4 / (m2 * m2) - 3;
}

// Add this line to satisfy your var-models.ts requirement without breaking anything
export const excessKurtosis = kurtosis;

export function normalCdf(x: number): number {
  return jStat.normal.cdf(x, 0, 1);
}

export function normalInv(p: number): number {
  return jStat.normal.inv(p, 0, 1);
}

export function chiSquareCdf(x: number, df: number): number {
  if (x <= 0) return 0;
  return jStat.chisquare.cdf(x, df);
}

export function studentTCdf(x: number, df: number): number {
  return jStat.studentt.cdf(x, df);
}

export function diff(x: number[], lag = 1): number[] {
  const out: number[] = [];
  for (let i = lag; i < x.length; i++) out.push(x[i] - x[i - lag]);
  return out;
}

export function logReturns(prices: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < prices.length; i++) out.push(Math.log(prices[i] / prices[i - 1]));
  return out;
}

export function cumsum(x: number[], start = 0): number[] {
  const out: number[] = [];
  let acc = start;
  for (const v of x) {
    acc += v;
    out.push(acc);
  }
  return out;
}

// ---------------------------------------------------------------------
// Linear algebra: OLS via normal equations (Gauss-Jordan elimination).
// ---------------------------------------------------------------------
export function matMul(a: number[][], b: number[][]): number[][] {
  const rows = a.length;
  const inner = b.length;
  const cols = b[0].length;
  const out = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < inner; k++) {
      const aik = a[i][k];
      if (aik === 0) continue;
      for (let j = 0; j < cols; j++) {
        out[i][j] += aik * b[k][j];
      }
    }
  }
  return out;
}

export function transpose(a: number[][]): number[][] {
  const rows = a.length;
  const cols = a[0].length;
  const out = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) out[j][i] = a[i][j];
  return out;
}

export function invertMatrix(m: number[][]): number[][] {
  const n = m.length;
  const A = m.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > maxVal) {
        maxVal = Math.abs(A[r][col]);
        pivotRow = r;
      }
    }
    if (maxVal < 1e-12) {
      // Singular / near-singular: add ridge regularization to diagonal.
      A[col][col] += 1e-8;
    }
    [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
    const pivot = A[col][col];
    for (let j = 0; j < 2 * n; j++) A[col][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) A[r][j] -= factor * A[col][j];
    }
  }
  return A.map((row) => row.slice(n));
}

export interface OlsResult {
  coefficients: number[];
  stdErrors: number[];
  tValues: number[];
  pValues: number[];
  residuals: number[];
  fitted: number[];
  rSquared: number;
  sigma2: number;
}

// X: n x k design matrix (should include intercept column if needed), y: n
export function ols(X: number[][], y: number[]): OlsResult {
  const n = X.length;
  const k = X[0].length;
  const Xt = transpose(X);
  const XtX = matMul(Xt, X);
  const XtXinv = invertMatrix(XtX);
  const Xty = matMul(
    Xt,
    y.map((v) => [v])
  );
  const betaMat = matMul(XtXinv, Xty);
  const beta = betaMat.map((r) => r[0]);
  const fitted = X.map((row) => row.reduce((a, x, j) => a + x * beta[j], 0));
  const residuals = y.map((v, i) => v - fitted[i]);
  const rss = residuals.reduce((a, e) => a + e * e, 0);
  const sigma2 = rss / Math.max(1, n - k);
  const yMean = mean(y);
  const tss = y.reduce((a, v) => a + (v - yMean) ** 2, 0);
  const rSquared = tss > 0 ? 1 - rss / tss : 0;
  const stdErrors = beta.map((_, j) => Math.sqrt(Math.max(sigma2 * XtXinv[j][j], 0)));
  const tValues = beta.map((b, j) => (stdErrors[j] > 0 ? b / stdErrors[j] : 0));
  const df = Math.max(1, n - k);
  const pValues = tValues.map((t) => 2 * (1 - studentTCdf(Math.abs(t), df)));
  return { coefficients: beta, stdErrors, tValues, pValues, residuals, fitted, rSquared, sigma2 };
}

// ---------------------------------------------------------------------
// Nelder-Mead simplex optimizer (minimization), used for CSS-ARIMA and
// GARCH-family maximum likelihood estimation where analytic gradients
// are impractical to derive robustly for a general-purpose engine.
// ---------------------------------------------------------------------
export interface NelderMeadOptions {
  maxIterations?: number;
  tolerance?: number;
  initialStep?: number;
}

export function nelderMead(
  f: (x: number[]) => number,
  x0: number[],
  options: NelderMeadOptions = {}
): { x: number[]; fx: number; iterations: number; converged: boolean } {
  const n = x0.length;
  const maxIterations = options.maxIterations ?? 400;
  const tol = options.tolerance ?? 1e-8;
  const step = options.initialStep ?? 0.05;

  const alpha = 1,
    gamma = 2,
    rho = 0.5,
    sigma = 0.5;

  let simplex: { x: number[]; f: number }[] = [];
  simplex.push({ x: [...x0], f: f(x0) });
  for (let i = 0; i < n; i++) {
    const xi = [...x0];
    xi[i] += xi[i] !== 0 ? xi[i] * step : step;
    simplex.push({ x: xi, f: f(xi) });
  }

  let iterations = 0;
  let converged = false;
  for (; iterations < maxIterations; iterations++) {
    simplex.sort((a, b) => a.f - b.f);
    const best = simplex[0].f;
    const worst = simplex[simplex.length - 1].f;
    if (Math.abs(worst - best) < tol * (Math.abs(best) + tol)) {
      converged = true;
      break;
    }

    const centroid = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) centroid[j] += simplex[i].x[j] / n;
    }

    const worstPoint = simplex[n];
    const reflected = centroid.map((c, j) => c + alpha * (c - worstPoint.x[j]));
    const fReflected = f(reflected);

    if (fReflected < simplex[0].f) {
      const expanded = centroid.map((c, j) => c + gamma * (reflected[j] - c));
      const fExpanded = f(expanded);
      simplex[n] = fExpanded < fReflected ? { x: expanded, f: fExpanded } : { x: reflected, f: fReflected };
    } else if (fReflected < simplex[n - 1].f) {
      simplex[n] = { x: reflected, f: fReflected };
    } else {
      const contracted = centroid.map((c, j) => c + rho * (worstPoint.x[j] - c));
      const fContracted = f(contracted);
      if (fContracted < worstPoint.f) {
        simplex[n] = { x: contracted, f: fContracted };
      } else {
        for (let i = 1; i <= n; i++) {
          simplex[i].x = simplex[i].x.map((xv, j) => simplex[0].x[j] + sigma * (xv - simplex[0].x[j]));
          simplex[i].f = f(simplex[i].x);
        }
      }
    }
  }

  simplex.sort((a, b) => a.f - b.f);
  return { x: simplex[0].x, fx: simplex[0].f, iterations, converged };
}

export function safeNumber(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

export function round(v: number, decimals = 4): number {
  if (!Number.isFinite(v)) return v;
  const f = Math.pow(10, decimals);
  return Math.round(v * f) / f;
}

export function linspace(start: number, end: number, count: number): number[] {
  if (count <= 1) return [start];
  const step = (end - start) / (count - 1);
  return Array.from({ length: count }, (_, i) => start + i * step);
}
