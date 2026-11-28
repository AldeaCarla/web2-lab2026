import { ReportsScreen, type ReportSearch } from "./screen";

export default function DemoReports({ searchParams }: { searchParams: ReportSearch }) {
  return <ReportsScreen environment="DEMO" searchParams={searchParams} />;
}
