import type { Bloodprint } from "@hematype/bloodprint/server";

type AuditRow = Awaited<ReturnType<Bloodprint["listEvaluations"]>>["evaluations"][number];
type Scores = Pick<AuditRow, "risk_score" | "recommended_action">;

const unscored: Scores = { risk_score: null, recommended_action: null };
const scored: Scores = { risk_score: 0, recommended_action: "allow" };
