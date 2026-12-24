import {
  type ImportRow,
  importActivityFile,
  previewActivityFile,
} from '@/api/activity-file-import';
import { formatDurationShort } from '@/components/training-plan-wizard/format';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { m } from '@/paraglide/messages';
import { getErrorMessage } from '@/utils/error-message';
import { AlertTriangle, FileCheck2, Upload } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

const STATUS_LABELS: Record<ImportRow['status'], () => string> = {
  ready: () => m.activity_import_status_ready(),
  merge: () => m.activity_import_status_merge(),
  imported: () => m.activity_import_status_imported(),
  merged: () => m.activity_import_status_merged(),
  duplicate: () => m.activity_import_status_duplicate(),
  error: () => m.activity_import_status_error(),
};

const isImportable = (row: ImportRow) =>
  row.status === 'ready' || row.status === 'merge';

export function ActivityFileImport() {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [busy, setBusy] = useState<'reading' | 'importing' | null>(null);

  const choose = async (selected: File | undefined) => {
    if (!selected) return;
    setFile(selected);
    setRows([]);
    setBusy('reading');
    try {
      setRows(await previewActivityFile(selected));
    } catch (error) {
      toast.error(getErrorMessage(error, m.activity_import_read_failed()));
    } finally {
      setBusy(null);
    }
  };

  const importRows = async () => {
    if (!file) return;
    setBusy('importing');
    try {
      setRows(await importActivityFile(file, rows));
      toast.success(m.activity_import_done());
    } catch (error) {
      toast.error(getErrorMessage(error, m.activity_import_failed()));
    } finally {
      setBusy(null);
    }
  };

  const importableCount = rows.filter(isImportable).length;

  return (
    <Card className="overflow-hidden border-primary/20 bg-primary/[0.03]">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-primary/10 p-2 text-primary">
            <Upload className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-base">
              {m.activity_import_title()}
            </CardTitle>
            <CardDescription>{m.activity_import_description()}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input
          type="file"
          accept=".fit,.tcx,.gpx,.zip,.gz"
          aria-label={m.activity_import_file_label()}
          onChange={(event) => choose(event.target.files?.[0])}
          disabled={busy !== null}
        />
        {busy === 'reading' && (
          <p className="text-sm text-muted-foreground" role="status">
            {m.activity_import_reading()}
          </p>
        )}
        {rows.length > 0 && (
          <ul className="space-y-2">
            {rows.map((row, index) => (
              <li
                key={`${row.sourceFile}-${index}`}
                className="flex items-center justify-between gap-3 rounded-md border bg-background p-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium">
                    <FileCheck2
                      className="h-4 w-4 text-primary"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {row.name ?? row.sourceFile}
                    </span>
                  </div>
                  <div className="text-muted-foreground">
                    {row.startDate
                      ? new Date(row.startDate).toLocaleDateString()
                      : '—'}{' '}
                    ·{' '}
                    {row.distance
                      ? `${(row.distance / 1000).toFixed(2)} km`
                      : m.activity_import_summary_only()}
                    {row.movingTime
                      ? ` · ${formatDurationShort(row.movingTime)}`
                      : ''}
                  </div>
                </div>
                {row.status === 'error' ? (
                  <span className="flex items-center gap-1 text-destructive">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    {row.error ?? STATUS_LABELS.error()}
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {STATUS_LABELS[row.status]?.() ?? row.status}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {importableCount > 0 && (
          <Button
            onClick={importRows}
            disabled={busy !== null}
            isLoading={busy === 'importing'}
          >
            {busy === 'importing'
              ? m.activity_import_importing()
              : m.activity_import_button({ count: String(importableCount) })}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
