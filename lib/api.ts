export async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return body.error ?? `Request failed (${response.status})`;
}
