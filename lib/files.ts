import api from "./api";

/**
 * Downloads a file from an authenticated API route (exports, templates, certificates).
 * A plain link cannot send the login token, so the file is fetched and saved from memory.
 */
export async function downloadFile(path: string, filename: string, open = false): Promise<void> {
  const res = await api.get(path, { responseType: "blob" }).catch(async (err) => {
    // Errors come back as a blob too: turn them into the usual JSON so apiError can read the message.
    const data = err?.response?.data;
    if (data instanceof Blob) {
      try {
        err.response.data = JSON.parse(await data.text());
      } catch {
        /* keep the original error */
      }
    }
    throw err;
  });
  const url = URL.createObjectURL(res.data);
  if (open) {
    window.open(url, "_blank", "noopener");
  } else {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
