const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";

export async function createBatch(file) {
  const formData = new FormData();

  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/batches`, {
    method: "POST",
    body: formData,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Failed to upload URL batch.");
  }

  return data;
}

export async function startBatchScan(batchId) {
  const response = await fetch(
    `${API_BASE_URL}/batches/${batchId}/scan`,
    {
      method: "POST",
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Failed to start batch scan.");
  }

  return data;
}

export async function getJobProgress(jobId) {
  const response = await fetch(
    `${API_BASE_URL}/jobs/${jobId}`
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Failed to retrieve scan progress.");
  }

  return data;
}

function buildFilterParams(filters = {}) {
  const params = new URLSearchParams();

  if (filters.status) {
    params.set("status", filters.status);
  }

  if (filters.finding) {
    params.set("finding", filters.finding);
  }

  if (filters.q) {
    params.set("q", filters.q);
  }

  return params;
}

export async function getJobResults(jobId, filters = {}) {
  const query = buildFilterParams(filters).toString();

  const response = await fetch(
    `${API_BASE_URL}/jobs/${jobId}/results${query ? `?${query}` : ""}`
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Failed to retrieve scan results.");
  }

  return data;
}

// Downloads the scan report as CSV or XLSX. `filters` limits the export to the
// rows currently shown (same filter object used for getJobResults).
export async function downloadJobExport(jobId, format, filters = {}) {
  const params = buildFilterParams(filters);
  params.set("format", format);

  const response = await fetch(
    `${API_BASE_URL}/jobs/${jobId}/export?${params.toString()}`
  );

  if (!response.ok) {
    let message = "Failed to export scan report.";

    try {
      const data = await response.json();
      message = data.error || message;
    } catch {
      // response was not JSON; keep the default message
    }

    throw new Error(message);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `tracelink-job-${jobId}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}