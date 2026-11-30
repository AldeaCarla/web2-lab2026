import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: { "/api/reports/*": ["./src/lib/reports/fonts/NotoSans-Regular.ttf"], "/api/portal/*": ["./src/lib/reports/fonts/NotoSans-Regular.ttf"] },
  serverExternalPackages: ["pdfjs-dist", "pdfkit"],
};

export default nextConfig;
