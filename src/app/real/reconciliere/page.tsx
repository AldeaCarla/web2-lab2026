import { ReconciliationScreen, type ReconciliationParams } from "../../reconciliere/screen";

export default function RealReconciliation({ searchParams }: { searchParams: ReconciliationParams }) {
  return <ReconciliationScreen environment="REAL" searchParams={searchParams} />;
}
