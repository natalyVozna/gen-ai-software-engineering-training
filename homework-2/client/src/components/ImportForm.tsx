import { useRef, useState, type SubmitEvent } from 'react';
import { IMPORT_MAX_BYTES } from '../../../src/models/ticket';
import { importTickets, type ImportSummary } from '../api';
import { setFilters } from '../route';
import { ErrorMessage, ScreenTitle } from './common';
import { Field } from './Field';

const ACCEPT =
  '.csv,.json,.xml,text/csv,application/json,application/xml,text/xml';

function checkFile(file: File | undefined) {
  if (!file) return 'Choose a file to import.';
  if (!/\.(csv|json|xml)$/i.test(file.name)) {
    return 'Choose a .csv, .json or .xml file.';
  }
  if (file.size === 0) return 'The file is empty. Choose another file.';
  if (file.size > IMPORT_MAX_BYTES) {
    return 'The file is larger than 1\u00a0MB. Split it into smaller files.';
  }
}

function Summary({
  fileName,
  summary,
}: {
  fileName: string;
  summary: ImportSummary;
}) {
  const { total, successful, failed, errors } = summary;
  return (
    <section className="panel" aria-labelledby="summary-title">
      <h3 id="summary-title">Result for {fileName}</h3>
      <dl className="totals">
        <div>
          <dt>Total</dt>
          <dd>{total}</dd>
        </div>
        <div data-result="successful">
          <dt>Imported</dt>
          <dd>{successful}</dd>
        </div>
        <div data-result={failed > 0 ? 'failed' : undefined}>
          <dt>Failed</dt>
          <dd>{failed}</dd>
        </div>
      </dl>
      {errors.length > 0 && (
        <table className="import-errors">
          <caption>Fix these records and import only them again.</caption>
          <thead>
            <tr>
              <th scope="col">Record</th>
              <th scope="col">Problem</th>
            </tr>
          </thead>
          <tbody>
            {errors.map(({ row, field, message }) => (
              <tr key={`${row} ${field} ${message}`}>
                <td>{row}</td>
                <td>
                  <strong translate="no">{field}</strong>
                  <br />
                  {message}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function ImportForm({
  onImported,
}: {
  onImported: (message: string) => void;
}) {
  const [file, setFile] = useState<File>();
  const [autoClassify, setAutoClassify] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [failure, setFailure] = useState<Error>();
  const [result, setResult] = useState<{
    fileName: string;
    summary: ImportSummary;
  }>();
  const [isImporting, setImporting] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setFailure(undefined);
    setResult(undefined);
    const problem = checkFile(file);
    setFileError(problem);
    if (problem || !file) {
      input.current?.focus();
      return;
    }

    setImporting(true);
    try {
      const summary = await importTickets(file, autoClassify);
      setResult({ fileName: file.name, summary });
      // The same file is not sent twice by accident.
      setFile(undefined);
      if (input.current) input.current.value = '';
      // New tickets would otherwise be hidden by the current filters.
      if (summary.successful > 0) setFilters({});
      onImported(
        `Imported ${summary.successful} of ${summary.total} tickets from ${file.name}.`,
      );
    } catch (caught) {
      setFailure(caught as Error);
    } finally {
      setImporting(false);
    }
  }

  return (
    <>
      <form className="form" onSubmit={submit} noValidate>
        <ScreenTitle>Import tickets</ScreenTitle>
        <Field
          name="file"
          label="Ticket file"
          error={fileError}
          hint={'CSV, JSON or XML, up to 1\u00a0MB and 1000 tickets.'}
        >
          {(control) => (
            <input
              {...control}
              ref={input}
              type="file"
              accept={ACCEPT}
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                setFile(chosen);
                setFileError(chosen && checkFile(chosen));
                setFailure(undefined);
              }}
            />
          )}
        </Field>
        <label className="checkbox">
          <input
            type="checkbox"
            name="auto_classify"
            checked={autoClassify}
            onChange={(event) => setAutoClassify(event.target.checked)}
          />
          <span>
            Auto-classify imported tickets. A category or priority in the file
            is kept.
          </span>
        </label>
        {failure && <ErrorMessage error={failure} />}
        <div className="actions">
          <button
            type="submit"
            className="button primary"
            disabled={isImporting}
          >
            {isImporting ? 'Importing…' : 'Import tickets'}
          </button>
        </div>
      </form>
      {result && <Summary {...result} />}
    </>
  );
}
