import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileUp, Upload } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { ProgressMorphButton } from '@/components/motion/TactilePrimitives';
import { useEkaStore } from '@/store/useEkaStore';
import { getEkaBridge } from '@/lib/bridge';
import type { IcsPreviewItem } from '@shared/types';
import { formatDateTimeInTz } from '@shared/dates';

export const IcsImportExportModal: React.FC = () => {
  const {
    icsModalOpen,
    setIcsModalOpen,
    calendars,
    preferences,
    bootstrap,
    pushToast,
  } = useEkaStore();

  const localCals = calendars.filter((c) => !c.readOnly);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rawContent, setRawContent] = useState<string | null>(null);
  const [preview, setPreview] = useState<IcsPreviewItem[]>([]);
  const [targetCalendarId, setTargetCalendarId] = useState(
    localCals.find((c) => c.id === preferences.defaultCalendarId)?.id ?? localCals[0]?.id ?? 'cal-personal',
  );
  const [duplicatePolicy, setDuplicatePolicy] = useState<'skip' | 'overwrite' | 'duplicate'>('skip');

  const handlePickIcs = async () => {
    const picked = await getEkaBridge().pickAndPreviewIcs();
    if (!picked) return;
    setFileName(picked.fileName);
    setRawContent(picked.rawContent);
    setPreview(picked.preview);
  };

  const handleCommitImport = async () => {
    if (!rawContent) return;
    const summary = await getEkaBridge().commitIcsImport({
      rawContent,
      targetCalendarId,
      duplicatePolicy,
    });
    await bootstrap();
    pushToast({
      tone: 'success',
      title: 'ICS import complete',
      detail: `Imported ${summary.imported}, updated ${summary.updated}, skipped ${summary.skipped}`,
    });
    setFileName(null);
    setRawContent(null);
    setPreview([]);
    setIcsModalOpen(false);
  };

  const handleExportIcs = async () => {
    const res = await getEkaBridge().exportIcsFile();
    if (!res) return;
    pushToast({
      tone: 'success',
      title: `Exported ${res.count} events to ICS`,
      detail: res.filePath,
    });
  };

  const dupCount = preview.filter((p) => p.isDuplicate).length;
  const errCount = preview.filter((p) => p.validationError).length;

  return (
    <Modal
      open={icsModalOpen}
      onClose={() => setIcsModalOpen(false)}
      title="Import & Export ICS"
      subtitle="Preview iCalendar (.ics) files safely before importing, or export local events"
      maxWidth="max-w-2xl"
    >
      <div className="p-5 space-y-5">
        {/* Export Section */}
        <div
          className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
          style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              Export Calendars (.ics)
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Save all Eka events into a standard RFC 5545 iCalendar file for backup or sharing.
            </p>
          </div>
          <ProgressMorphButton
            variant="secondary"
            label="Export .ics"
            loadingLabel="Exporting…"
            successLabel="Saved"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={handleExportIcs}
          />
        </div>

        {/* Import Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                Import .ics File
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Inspect events, duplicates, and validation issues before writing to SQLite.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handlePickIcs()}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <FileUp className="h-3.5 w-3.5 text-[var(--accent)]" />
              Choose .ics file…
            </button>
          </div>

          {fileName && (
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  {fileName} — {preview.length} event{preview.length === 1 ? '' : 's'} detected
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  {dupCount > 0 && (
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 font-medium text-amber-600 dark:text-amber-400">
                      {dupCount} duplicate{dupCount === 1 ? '' : 's'}
                    </span>
                  )}
                  {errCount > 0 && (
                    <span
                      className="rounded px-2 py-0.5 font-medium"
                      style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                    >
                      {errCount} invalid
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                    Target Calendar
                  </label>
                  <select
                    value={targetCalendarId}
                    onChange={(e) => setTargetCalendarId(e.target.value)}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
                  >
                    {localCals.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                    Duplicate Handling
                  </label>
                  <select
                    value={duplicatePolicy}
                    onChange={(e) =>
                      setDuplicatePolicy(e.target.value as 'skip' | 'overwrite' | 'duplicate')
                    }
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value="skip">Skip existing duplicates (Safe)</option>
                    <option value="overwrite">Update matching existing events</option>
                    <option value="duplicate">Import as separate copies</option>
                  </select>
                </div>
              </div>

              <div
                className="max-h-56 overflow-y-auto divide-y rounded-lg border"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {preview.map((item, idx) => (
                  <div key={`${item.uid}-${idx}`} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {item.validationError ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                        )}
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {item.title}
                        </span>
                      </div>
                      <div className="pl-5 text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {item.validationError
                          ? item.validationError
                          : formatDateTimeInTz(
                              item.startAt,
                              preferences.timezone,
                              preferences.dateFormat,
                              preferences.timeFormat,
                            )}
                      </div>
                    </div>
                    {item.isDuplicate && (
                      <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                        Duplicate
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-1">
                <ProgressMorphButton
                  label={`Import ${preview.length - errCount} Valid Event${preview.length - errCount === 1 ? '' : 's'}`}
                  loadingLabel="Importing…"
                  successLabel="Imported"
                  icon={<Upload className="h-3.5 w-3.5" />}
                  disabled={preview.length - errCount <= 0}
                  onClick={handleCommitImport}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
