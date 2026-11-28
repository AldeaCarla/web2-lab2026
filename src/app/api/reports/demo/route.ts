import { downloadReport } from "../../../../lib/reports/download";

export const runtime = "nodejs";

export function GET(request: Request) {
  return downloadReport(request, "DEMO");
}
