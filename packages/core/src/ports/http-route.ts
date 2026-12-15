/**
 * Inbound port for extra HTTP endpoints. The server package matches and runs them, so any
 * package (the simulator, a future admin module) can add routes without the server knowing it.
 *
 * `path` uses `:name` segments: `/v1/simulator/transactions/:id/approve`.
 */
export interface HttpRoute {
  method: 'GET' | 'POST';
  path: string;
  /** `true` for customer facing endpoints that must work without the secret API key. */
  public?: boolean;
  handle(request: HttpRouteRequest): Promise<HttpRouteResponse>;
}

export interface HttpRouteRequest {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
}

export interface HttpRouteResponse {
  status: number;
  body: unknown;
}
