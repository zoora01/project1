import apiClient from './apiClient';

/**
 * Downloads a binary file (PDF / Excel / etc.) from the backend with auth headers.
 * Extracts safe filename from Content-Disposition header if available.
 */
export async function downloadExportFile(
  endpointUrl: string,
  defaultFilename: string,
  params?: Record<string, any>
): Promise<void> {
  const response = await apiClient.get(endpointUrl, {
    params,
    responseType: 'blob',
  });

  // Extract filename from header
  let filename = defaultFilename;
  const disposition = response.headers['content-disposition'];
  if (disposition) {
    const filenameMatch = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
    if (filenameMatch && filenameMatch[1]) {
      filename = filenameMatch[1].replace(/['"]/g, '').trim();
    }
  }

  const contentType = typeof response.headers['content-type'] === 'string'
    ? response.headers['content-type']
    : 'application/octet-stream';

  const blob = new Blob([response.data], { type: contentType });

  const blobUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(blobUrl);
}
