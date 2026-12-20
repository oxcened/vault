export function csvText(value: string) {
  // Spreadsheet apps may interpret user-entered text as a formula.
  const safeValue = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(value)
    ? "'" + value
    : value;
  return '"' + safeValue.replaceAll('"', '""') + '"';
}

export function csvDownloadHeaders(
  filename: string,
  downloadId: string | null,
) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Content-Type": "text/csv; charset=utf-8",
  });
  if (downloadId && /^[a-f0-9]{32}$/.test(downloadId)) {
    headers.append(
      "Set-Cookie",
      `csv-export-${downloadId}=ready; Path=/; Max-Age=120; SameSite=Strict`,
    );
  }
  return headers;
}
