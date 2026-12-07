import { useId, useRef, useState } from "react";

import { FileSpreadsheet, Play, Upload, User, Users, X } from "lucide-react";

import PageHeader from "../components/PageHeader";
import { WORKSPACE_ROLES } from "../lib/status";

const ACCEPT =
  ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// Matches the API's upload limit (multer fileSize in tracelink-api/src/routes/batches.js).
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function isSupported(file) {
  const name = file.name.toLowerCase();
  return name.endsWith(".csv") || name.endsWith(".xlsx");
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// SRS FR-3.5 / FR-4.1 / UC-02 (updated 20261207): upload and check the file,
// review the batch summary, then start the scan or save the batch for later.
function NewScan({ workspaces, defaultWorkspace, isScanning = false, onPrepare, onScanBatch, onViewSaved, onManageWorkspaces }) {
  const fileInputRef = useRef(null);
  const errorId = useId();

  const [selectedFile, setSelectedFile] = useState(null);
  const [scopeId, setScopeId] = useState(defaultWorkspace?.id ?? null);
  const [keyword, setKeyword] = useState("");
  const keywordId = useId();
  const keywordHintId = useId();
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [prepared, setPrepared] = useState(null); // the stored batch, once checked
  const [preparing, setPreparing] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");

  const workspace = workspaces.find((item) => item.id === scopeId) || null;

  function chooseFile(file) {
    if (!file) return;

    if (!isSupported(file)) {
      setSelectedFile(null);
      setError(`${file.name} isn't a CSV or XLSX file. Save the sheet in one of those formats and try again.`);
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setError(
        `${file.name} is ${formatSize(file.size)}. The limit is 10 MB, so split the sheet into smaller files and scan each one.`
      );
      return;
    }

    setSelectedFile(file);
    setError("");
  }

  function handleRemoveFile() {
    setSelectedFile(null);
    setPrepared(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    if (!isScanning) chooseFile(event.dataTransfer.files?.[0]);
  }

  // Step 1: upload and check the file. The batch is stored either way (UC-02 postcondition 1).
  async function handlePrepare() {
    if (!selectedFile) {
      setError("Choose a CSV or XLSX file first.");
      return;
    }
    setError("");
    setSavedNotice("");
    setPreparing(true);
    try {
      setPrepared(await onPrepare(selectedFile, workspace, keyword));
    } catch (err) {
      setError(err.message || "The file couldn't be checked. Try again.");
    } finally {
      setPreparing(false);
    }
  }

  // Step 2a: scan now.
  async function handleStartScan() {
    setError("");
    try {
      await onScanBatch(prepared.batchId);
    } catch (err) {
      setError(err.message || "The scan didn't start. Try again.");
    }
  }

  // Step 2b: keep the batch and scan it later from Scan history (UC-02 alternative flow 1).
  function handleSaveForLater() {
    setSavedNotice(`${prepared.fileName} is saved. Start it any time from Scan history, under Saved for later.`);
    setPrepared(null);
    setSelectedFile(null);
    setKeyword("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <div className="page">
      <PageHeader title="New scan">
        Upload a spreadsheet of URLs. TraceLink checks each one and reports which still work.
      </PageHeader>

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT}
        onChange={(event) => chooseFile(event.target.files?.[0])}
        hidden
      />

      <div className="split">
        <div className="split-main">
          <section className="panel" aria-labelledby="file-heading">
            <div className="panel-head">
              <div>
                <h2 id="file-heading">File</h2>
                <p>CSV or XLSX, one URL per row, up to 10 MB.</p>
              </div>
            </div>
            <div className="panel-body">
              {!selectedFile ? (
                <div
                  className={`dropzone${isDragging ? " is-dragging" : ""}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                >
                  <span className="dropzone-icon" aria-hidden="true">
                    <Upload size={22} />
                  </span>
                  <p className="dropzone-title">Drop your file here</p>
                  <p className="dropzone-hint">or</p>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isScanning}
                    aria-describedby={error ? errorId : undefined}
                  >
                    Browse files
                  </button>
                </div>
              ) : (
                <div className="file-chip">
                  <FileSpreadsheet size={22} className="file-chip-icon" aria-hidden="true" />
                  <div className="file-chip-text">
                    <strong>{selectedFile.name}</strong>
                    <span>{formatSize(selectedFile.size)}</span>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={handleRemoveFile}
                    aria-label={`Remove ${selectedFile.name}`}
                    disabled={isScanning}
                  >
                    <X size={18} />
                  </button>
                </div>
              )}
            </div>
          </section>

          <section className="panel" aria-labelledby="keyword-heading">
            <div className="panel-head">
              <div>
                <h2 id="keyword-heading">Target keyword</h2>
                <p>Optional. With a keyword, pages that load are also checked for relevance and quality.</p>
              </div>
            </div>
            <div className="panel-body">
              <div className="field">
                <label htmlFor={keywordId}>Keyword</label>
                <input
                  id={keywordId}
                  type="text"
                  maxLength={250}
                  placeholder="e.g. project management software"
                  aria-describedby={keywordHintId}
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                />
                <p id={keywordHintId} className="field-hint">
                  Leave blank to skip the AI evaluation. The evaluator is currently a mock, labelled as such in the results.
                </p>
              </div>
            </div>
          </section>

          <section className="panel" aria-labelledby="save-heading">
            <div className="panel-head">
              <div>
                <h2 id="save-heading">Save to</h2>
                <p>Choose who can open and export this scan.</p>
              </div>
            </div>
            <div className="panel-body">
              <fieldset className="choice-list">
                <legend className="sr-only">Save to</legend>
                <label className={`choice${scopeId === null ? " is-selected" : ""}`}>
                  <input
                    type="radio"
                    name="scope"
                    checked={scopeId === null}
                    onChange={() => setScopeId(null)}
                  />
                  <User size={18} aria-hidden="true" />
                  <span className="choice-text">
                    <strong>Personal</strong>
                    <small>Only you</small>
                  </span>
                </label>
                {workspaces.map((item) => (
                  <label key={item.id} className={`choice${scopeId === item.id ? " is-selected" : ""}`}>
                    <input
                      type="radio"
                      name="scope"
                      checked={scopeId === item.id}
                      onChange={() => setScopeId(item.id)}
                    />
                    <Users size={18} aria-hidden="true" />
                    <span className="choice-text">
                      <strong>{item.name}</strong>
                      <small>Workspace, you're {WORKSPACE_ROLES[item.role]?.toLowerCase() ?? "a member"}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              {workspaces.length === 0 && (
                <p className="panel-note">
                  Want to share scans with your team?{" "}
                  <button type="button" className="link-button" onClick={onManageWorkspaces}>
                    Create a workspace
                  </button>
                </p>
              )}
            </div>
          </section>

          {error && (
            <p id={errorId} className="banner banner-error" role="alert">
              {error}
            </p>
          )}

          {savedNotice && (
            <p className="banner banner-ok" role="status">
              {savedNotice}{" "}
              {onViewSaved && (
                <button type="button" className="link-button" onClick={onViewSaved}>
                  Open Scan history
                </button>
              )}
            </p>
          )}

          {prepared ? (
            <section className="panel batch-summary" aria-labelledby="summary-heading">
              <div className="panel-head">
                <div>
                  <h2 id="summary-heading">Check the batch</h2>
                  <p>
                    {prepared.fileName}, saved to {workspace ? workspace.name : "Personal"}
                    {keyword.trim() ? `, keyword "${keyword.trim()}"` : ""}.
                  </p>
                </div>
              </div>
              <dl className="count-grid">
                <div>
                  <dt>Rows in file</dt>
                  <dd>{prepared.totalUrls}</dd>
                </div>
                <div>
                  <dt>Will be checked</dt>
                  <dd className={prepared.validCount ? "text-ok" : "text-error"}>{prepared.validCount}</dd>
                </div>
                <div>
                  <dt>Invalid</dt>
                  <dd>{prepared.invalidCount}</dd>
                </div>
                <div>
                  <dt>Repeats</dt>
                  <dd>{prepared.duplicateCount}</dd>
                </div>
              </dl>
              <div className="panel-body form-stack">
                {prepared.validCount === 0 ? (
                  <p className="field-error" role="alert">
                    None of the rows has a usable URL, so there's nothing to scan. Check that the URL column holds full addresses
                    such as https://example.com, then choose the corrected file.
                  </p>
                ) : (
                  <p className="muted">
                    Invalid rows and repeats stay in the results for reference but aren't requested.
                  </p>
                )}
                <div className="button-row">
                  {prepared.validCount > 0 && (
                    <>
                      <button type="button" className="button button-primary button-large" onClick={handleStartScan} disabled={isScanning}>
                        <Play size={16} aria-hidden="true" />
                        {isScanning ? "Starting scan…" : `Start scan of ${prepared.validCount} URL${prepared.validCount === 1 ? "" : "s"}`}
                      </button>
                      <button type="button" className="button button-secondary" onClick={handleSaveForLater} disabled={isScanning}>
                        Save for later
                      </button>
                    </>
                  )}
                  <button type="button" className="button button-ghost" onClick={handleRemoveFile} disabled={isScanning}>
                    Choose another file
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <div className="form-actions">
              <button type="button" className="button button-primary button-large" onClick={handlePrepare} disabled={preparing}>
                <Upload size={16} aria-hidden="true" />
                {preparing ? "Checking file…" : "Upload and check"}
              </button>
              <span className="form-actions-note">
                {selectedFile
                  ? `Saving to ${workspace ? workspace.name : "Personal"}. You'll see a summary before anything is scanned.`
                  : "Choose a file to continue."}
              </span>
            </div>
          )}
        </div>

        <aside className="split-side panel" aria-labelledby="format-heading">
          <div className="panel-head">
            <div>
              <h2 id="format-heading">File format</h2>
            </div>
          </div>
          <div className="panel-body help">
            <p>
              Put one URL per row. A header such as <code>url</code>, <code>link</code> or{" "}
              <code>page</code> helps TraceLink find the right column; without one, it reads the
              first column.
            </p>

            <table className="sheet-sample" aria-label="Example spreadsheet">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Row</span>
                  </th>
                  <th scope="col">A</th>
                  <th scope="col">B</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">1</th>
                  <td>title</td>
                  <td>url</td>
                </tr>
                <tr>
                  <th scope="row">2</th>
                  <td>Pricing</td>
                  <td>example.com/pricing</td>
                </tr>
                <tr>
                  <th scope="row">3</th>
                  <td>Blog</td>
                  <td>example.com/blog</td>
                </tr>
              </tbody>
            </table>

            <p className="muted">
              Invalid rows and repeats of an earlier row are kept in the results but not checked.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default NewScan;
