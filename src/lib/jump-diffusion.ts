import type { VolatilityModelResult, JumpDiffusionParams, JumpDiffusionResult } from "./types";
import { mean, variance, stdDev, logReturns } from "./math";

/**
 * Estimate jump parameters using the method of moments on extreme returns.
 * Filters returns beyond a threshold (2.5 sigma) to isolate jumps.
 */
function estimateJumpMoments(returns: number[], threshold = 2.5): { lambda: number; muJ: number; sigmaJ: number } {
    const n = returns.length;
    const sd = stdDev(returns);
    const filtered = returns.filter(r => Math.abs(r) > threshold * sd);
    const k = filtered.length;
    const lambda = k / n; // jump intensity per day
    const muJ = k > 0 ? mean(filtered) : 0;
    const sigmaJ = k > 1 ? stdDev(filtered) : 0.01;
    return { lambda, muJ, sigmaJ };
}

/**
 * Merton jump-diffusion: constant volatility + compound Poisson jumps.
 */
function estimateMerton(returns: number[], vol: number): JumpDiffusionParams {
    const { lambda, muJ, sigmaJ } = estimateJumpMoments(returns);
    return {
        modelType: "Merton",
        lambda,
        muJ,
        sigmaJ,
        jumpProbability: 1 - Math.exp(-lambda),
        dailyVol: vol,
        // Additional diagnostic
        jumpContribution: lambda * (muJ * muJ + sigmaJ * sigmaJ),
    };
}

/**
 * Bates (SVJ) model: stochastic volatility (Heston) + jumps.
 * Here we approximate by adapting Merton parameters with volatility persistence.
 */
function estimateBates(returns: number[], volResult: VolatilityModelResult): JumpDiffusionParams {
    const base = estimateJumpMoments(returns);
    // Adjust jump intensity based on volatility persistence (higher persistence => more frequent jumps)
    const persistence = volResult.persistence ?? 0.9;
    const adjustedLambda = base.lambda * (0.5 + 0.5 * persistence);
    // Mean jump size may be more negative in high leverage
    const leverage = volResult.leverageDetected ? -0.2 : 0;
    const muJ = base.muJ + leverage * stdDev(returns);
    return {
        modelType: "Bates (SVJ)",
        lambda: adjustedLambda,
        muJ,
        sigmaJ: base.sigmaJ,
        jumpProbability: 1 - Math.exp(-adjustedLambda),
        dailyVol: volResult.conditionalVolatility[volResult.conditionalVolatility.length - 1]?.value ?? 0.2,
        jumpContribution: adjustedLambda * (muJ * muJ + base.sigmaJ * base.sigmaJ),
    };
}

/**
 * Select the best model based on volatility characteristics.
 * - If volatility is highly persistent (>0.95) and leverage is present, choose Bates.
 * - Else, choose Merton.
 */
export function selectJumpDiffusionModel(
    returns: number[],
    volResult: VolatilityModelResult
): JumpDiffusionResult {
    const persistence = volResult.persistence ?? 0.9;
    const leverage = volResult.leverageDetected ?? false;
    const archPval = volResult.archEffectsTest?.pValue ?? 1;

    let selected: JumpDiffusionParams;
    let reason: string;

    // Decision rule
    if (persistence > 0.93 && leverage && archPval < 0.05) {
        selected = estimateBates(returns, volResult);
        reason = "High volatility persistence and leverage effect detected → Bates (SVJ) better captures time-varying jump risk.";
    } else {
        selected = estimateMerton(returns, volResult.dailyVol ?? 0.2);
        reason = "Moderate persistence or no leverage → Merton model is sufficient and more parsimonious.";
    }

    // Compute significance test (simple: compare jump intensity to 0)
    const pValueJump = 1 - Math.exp(-selected.lambda * returns.length); // approximate

    return {
        selectedModel: selected.modelType,
        parameters: selected,
        selectionReason: reason,
        jumpSignificance: {
            statistic: selected.lambda * returns.length,
            pValue: pValueJump,
            rejectNull: pValueJump < 0.05,
        },
        // Forecast: probability of at least one jump in the next H days
        jumpProbabilityHorizon: (horizon: number) => 1 - Math.exp(-selected.lambda * horizon),
        // Expected jump size impact (in %)
        expectedJumpImpact: selected.lambda * selected.muJ * 100,
        // Simulated jump-adjusted forecast (simplified: add drift adjustment)
        driftAdjustment: -selected.lambda * (Math.exp(selected.muJ + 0.5 * selected.sigmaJ * selected.sigmaJ) - 1),
    };
}

/**
 * Simulate jump-diffusion paths (for display / scenario analysis).
 * Returns an array of simulated log-returns for N paths and T steps.
 */
export function simulateJumpDiffusion(
    params: JumpDiffusionParams,
    steps: number,
    paths: number = 1000
): { logReturns: number[][]; jumpIndicator: boolean[][] } {
    const { lambda, muJ, sigmaJ, dailyVol } = params;
    const simReturns: number[][] = [];
    const jumpFlags: boolean[][] = [];
    for (let p = 0; p < paths; p++) {
        const rets: number[] = [];
        const flags: boolean[] = [];
        for (let t = 0; t < steps; t++) {
            const jump = Math.random() < lambda;
            flags.push(jump);
            const normal = Math.random() * dailyVol; // simplified (use normal)
            const jumpPart = jump ? Math.random() * sigmaJ + muJ : 0;
            rets.push(normal + jumpPart);
        }
        simReturns.push(rets);
        jumpFlags.push(flags);
    }
    return { logReturns: simReturns, jumpIndicator: jumpFlags };
}