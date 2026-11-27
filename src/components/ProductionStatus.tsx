export function ProductionStatus({ discontinued }: { discontinued: boolean }) {
  return (
    <span className={`production-status${discontinued ? " discontinued" : ""}`}>
      {discontinued ? "Discontinued" : "In production"}
    </span>
  );
}
