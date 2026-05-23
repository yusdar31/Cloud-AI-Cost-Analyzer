import Link from "next/link";
import { redirect } from "next/navigation";
import { MarkdownContent } from "../../components/MarkdownContent";
import { getReportById, getServerSessionUser } from "../../../lib/server-api";

type ReportPreviewPageProps = {
  params: Promise<{
    reportId: string;
  }>;
};

function formatGeneratedAt(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function ReportPreviewPage({ params }: ReportPreviewPageProps) {
  const currentUser = await getServerSessionUser();
  if (!currentUser) {
    redirect("/");
  }

  const { reportId } = await params;
  const report = await getReportById(Number(reportId));

  return (
    <main className="report-page-shell">
      <div className="report-page-wrap">
        <div className="report-page-topbar">
          <Link href="/" className="report-back-link">
            Back to dashboard
          </Link>
          <a
            href={`http://localhost:8000/api/v1/reports/export?format=md&report_id=${report.id}`}
            className="report-export-link"
            target="_blank"
            rel="noreferrer"
          >
            Download markdown
          </a>
        </div>

        <article className="report-page-card">
          <div className="report-page-head">
            <p className="report-page-kicker">Saved report</p>
            <h1>{report.top_opportunity}</h1>
            <p className="report-page-meta">Generated {formatGeneratedAt(report.generated_at)}</p>
          </div>

          <section className="report-page-summary">
            <h2>AI Summary</h2>
            <p>{report.ai_summary}</p>
          </section>

          <section className="report-page-markdown">
            <h2>Markdown Preview</h2>
            <MarkdownContent content={report.markdown_body} />
          </section>
        </article>
      </div>
    </main>
  );
}
