import { ReportsScreen, type ReportSearch } from "../../rapoarte/screen";

export default function RealReports({ searchParams }: { searchParams: ReportSearch }) {
  return <ReportsScreen environment="REAL" searchParams={searchParams} />;
}
