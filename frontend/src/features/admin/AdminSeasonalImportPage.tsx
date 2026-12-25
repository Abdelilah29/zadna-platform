import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react';
import { importSeasonalProduceCsv } from '@/api/admin';
import { isApiClientError, translateApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import type { SeasonalImportReport } from '@/api/types';

export function AdminSeasonalImportPage() {
  const { t } = useTranslation();
  const pushToast = useToastStore((s) => s.push);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [report, setReport] = useState<SeasonalImportReport | null>(null);

  const importMutation = useMutation({
    mutationFn: (file: File) => importSeasonalProduceCsv(file),
    onSuccess: (data) => {
      setReport(data);
      pushToast({ tone: 'success', title: t('admin.importDone') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('admin.seasonalTitle')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('admin.seasonalSubtitle')}</p>
      </div>

      <section className="surface-card space-y-4 p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-olive/10 text-olive">
            <FileSpreadsheet className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div>
            <p className="text-sm font-semibold text-charcoal">{t('admin.csvHint')}</p>
            <p className="mt-1 font-mono text-xs text-charcoal/65">
              <Ltr>Tomate,VEGETABLE,4095</Ltr>
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-btn border border-olive/25 bg-cream/40 px-4 py-2.5 text-sm font-semibold text-olive hover:border-olive/50">
            <Upload className="h-4 w-4" strokeWidth={1.75} />
            <span>{selectedFile ? selectedFile.name : t('admin.chooseCsv')}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                if (file && !file.name.toLowerCase().endsWith('.csv')) {
                  setSelectedFile(null);
                  setFileError(t('admin.csvOnly'));
                } else {
                  setSelectedFile(file);
                  setFileError(null);
                }
                setReport(null);
                importMutation.reset();
              }}
            />
          </label>

          <Button
            variant="primary"
            disabled={!selectedFile || Boolean(fileError)}
            loading={importMutation.isPending}
            onClick={() => {
              if (selectedFile) importMutation.mutate(selectedFile);
            }}
          >
            {t('admin.uploadCsv')}
          </Button>
        </div>

        {fileError && <ErrorBanner message={fileError} />}
        {importMutation.isError && (
          <ErrorBanner message={translateApiError(importMutation.error)} />
        )}
      </section>

      {report && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: t('admin.reportRowsRead'), value: report.rows_read },
              { label: t('admin.reportInserted'), value: report.inserted },
              { label: t('admin.reportUpdated'), value: report.updated },
              { label: t('admin.reportUnchanged'), value: report.unchanged },
              { label: t('admin.reportRejected'), value: report.rejected },
              { label: t('admin.reportLinked'), value: report.linked_products },
            ].map((stat) => (
              <div key={stat.label} className="surface-card p-4">
                <p className="text-xs font-medium text-charcoal/70">{stat.label}</p>
                <p className="mt-1 font-sora text-2xl font-bold text-charcoal tabular-figures">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <section className="surface-card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-olive/10 px-5 py-3.5">
              {report.rejected_rows.length > 0 ? (
                <AlertTriangle className="h-4 w-4 text-terracotta" strokeWidth={2} />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-green" strokeWidth={2} />
              )}
              <h2 className="text-sm font-bold text-charcoal">
                {t('admin.rejectedRowsTitle')} ({report.rejected_rows.length})
              </h2>
            </div>

            {report.rejected_rows.length === 0 ? (
              <p className="p-5 text-sm text-charcoal/75">{t('admin.noRejectedRows')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-start text-sm">
                  <thead>
                    <tr className="bg-olive text-cream">
                      <th className="px-4 py-2.5 text-start text-xs font-semibold">
                        {t('admin.colLine')}
                      </th>
                      <th className="px-4 py-2.5 text-start text-xs font-semibold">
                        {t('admin.colRaw')}
                      </th>
                      <th className="px-4 py-2.5 text-start text-xs font-semibold">
                        {t('admin.colReason')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-olive/10">
                    {report.rejected_rows.map((row) => (
                      <tr key={`${row.line}-${row.raw}`}>
                        <td className="px-4 py-2.5 font-sora font-bold">
                          <Ltr>{row.line}</Ltr>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-charcoal/80">
                          <Ltr>{row.raw}</Ltr>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-terracotta">{row.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
