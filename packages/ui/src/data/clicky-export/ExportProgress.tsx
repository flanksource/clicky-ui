/** What the export dialog says while the server writes the file. */
export function ExportProgress({ rows }: { rows: number }) {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {rows > 0 ? `Writing the file: ${rows.toLocaleString()} rows so far.` : "Running the query…"}
    </p>
  );
}
