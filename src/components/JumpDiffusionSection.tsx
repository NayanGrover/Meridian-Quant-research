import type { AnalysisResult } from "@/lib/types";
import { Card } from "@/components/ui";
import { formatPercent } from "@/lib/format";

export function JumpDiffusionSection({ result }: { result: AnalysisResult }) {
  const jd = result.jumpDiffusion;
  if (!jd) {
    return (
      <Card padded>
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Jump diffusion analysis was not available for this run.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card padded>
        <h3 className="text-lg font-semibold mb-2">Jump Diffusion Model</h3>
        <p className="text-sm mb-4" style={{ color: "var(--text-muted)" }}>
          Captures sudden large price movements (jumps) alongside normal diffusion.
          Model automatically selected based on volatility persistence and leverage.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>Selected Model</p>
            <p className="font-semibold">{jd.selectedModel}</p>
          </div>
          <div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>Jump Intensity (λ)</p>
            <p className="font-mono">{jd.parameters.lambda.toFixed(5)}</p>
          </div>
          <div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>Mean Jump Size (log)</p>
            <p className="font-mono">{jd.parameters.muJ.toFixed(5)}</p>
          </div>
          <div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>Jump Volatility</p>
            <p className="font-mono">{jd.parameters.sigmaJ.toFixed(5)}</p>
          </div>
          <div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>Daily Jump Probability</p>
            <p className="font-semibold">{formatPercent(jd.parameters.jumpProbability * 100)}</p>
          </div>
          <div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>Expected Jump Impact (%)</p>
            <p className="font-semibold">{(jd.expectedJumpImpact ?? 0).toFixed(2)}%</p>
          </div>
        </div>

        <div className="mt-4 p-3 rounded" style={{ background: "var(--surface-2)" }}>
          <p className="text-sm font-medium mb-1">Jump Significance</p>
          <div className="flex flex-wrap gap-4 text-sm">
            <span>Statistic: <strong>{jd.jumpSignificance.statistic.toFixed(2)}</strong></span>
            <span>p-value: <strong>{jd.jumpSignificance.pValue.toFixed(4)}</strong></span>
            <span>
              Significant at 5%:{" "}
              <strong style={{ color: jd.jumpSignificance.rejectNull ? "var(--positive)" : "var(--negative)" }}>
                {jd.jumpSignificance.rejectNull ? "Yes ✅" : "No ❌"}
              </strong>
            </span>
          </div>
        </div>

        <p className="text-sm italic mt-3" style={{ color: "var(--text-muted)" }}>
          {jd.selectionReason}
        </p>

        <div className="mt-3 p-3 rounded" style={{ background: "var(--warning-bg)", borderColor: "var(--warning)" }}>
          <p className="text-xs" style={{ color: "var(--warning)" }}>
            Jump diffusion models are statistical estimates; actual jump occurrences are unpredictable.
          </p>
        </div>
      </Card>
    </div>
  );
}