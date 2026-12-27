import { Card } from "@/components/ui/card";

type MetricCardProps = {
  label: string;
  value: string;
  hint?: string;
  emphasize?: boolean;
};

export function MetricCard({ label, value, hint, emphasize = false }: MetricCardProps) {
  return (
    <Card className={emphasize ? "min-w-0 space-y-2 !border-moss/20 !bg-wash" : "min-w-0 space-y-2"}>
      <p className="text-sm font-semibold text-slate">{label}</p>
      <p
        className={`font-heading break-words font-bold tabular-nums text-ink ${
          emphasize
            ? "text-[clamp(1.5rem,2.1vw,1.9rem)] leading-tight text-moss"
            : "text-2xl"
        }`}
      >
        {value}
      </p>
      {hint ? <p className="text-sm text-slate">{hint}</p> : null}
    </Card>
  );
}
