/** Error carrying an HTTP status and a machine-readable code for API clients. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, string>,
  ) {
    super(message);
    this.name = "HttpError";
  }
}
