import type { Health, Resource } from "./api";

export function HealthDot({ health }: { health: Health | string }) {
  return <span className={`dot dot-${health}`} aria-label={health} title={health} />;
}

export function KindLabel({ kind }: { kind: string }) {
  const labels: Record<string, string> = {
    ec2_instance: "EC2",
    lightsail_instance: "Lightsail",
    rds_instance: "RDS",
    sqs_queue: "SQS",
    alert: "Alert",
  };
  return <span className="kind">{labels[kind] ?? kind}</span>;
}

export function ErrorNote({ error }: { error: string }) {
  return error ? <p className="error">{error}</p> : null;
}

export function EnvCell({ r }: { r: Resource }) {
  if (!r.attributes.env_guessed) return <>{r.env}</>;
  return (
    <span className="guessed" title="No environment tag on this resource; guessed from its name">
      {r.env}
      <span className="guess-mark">guess</span>
    </span>
  );
}
