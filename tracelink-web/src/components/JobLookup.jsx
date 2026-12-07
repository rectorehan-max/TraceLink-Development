import { useId, useState } from "react";

// Opens a scan by its job number. Used until the API offers a scan list.
function JobLookup({ onOpenJob, compact = false }) {
  const inputId = useId();
  const errorId = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    const jobId = Number(value);

    if (!Number.isInteger(jobId) || jobId <= 0) {
      setError("Enter a job number, such as 12.");
      return;
    }

    setError("");
    onOpenJob(jobId);
  }

  return (
    <form className={`job-lookup${compact ? " is-compact" : ""}`} onSubmit={handleSubmit} noValidate>
      <label htmlFor={inputId}>Job number</label>
      <div className="job-lookup-row">
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="e.g. 12"
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => setValue(event.target.value.replace(/\D/g, ""))}
        />
        <button type="submit" className="button button-secondary">
          Open scan
        </button>
      </div>
      {error && (
        <p id={errorId} className="field-error">
          {error}
        </p>
      )}
    </form>
  );
}

export default JobLookup;
