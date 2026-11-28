import { ReconciliationScreen, type ReconciliationParams } from "./screen";

export default function DemoReconciliation({ searchParams }: { searchParams: ReconciliationParams }) {
  return <ReconciliationScreen environment="DEMO" searchParams={searchParams} />;
}
