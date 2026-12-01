import type { CallResponse, PaymentRequiredBody, ServicesListResponse } from "./types.js";

export class StoaClient {
  constructor(private readonly apiBase: string) {}

  async listServices(): Promise<ServicesListResponse> {
    const res = await fetch(`${this.apiBase}/api/v1/services`);
    if (!res.ok) {
      throw new Error(`list services failed: HTTP ${res.status}`);
    }
    return (await res.json()) as ServicesListResponse;
  }

  async getCall(serviceId: string): Promise<CallResponse> {
    const res = await fetch(`${this.apiBase}/api/v1/services/${encodeURIComponent(serviceId)}/call`);
    if (!res.ok) {
      throw new Error(`get call terms failed: HTTP ${res.status}`);
    }
    return (await res.json()) as CallResponse;
  }

  async verify(params: { service: string; pay: string; consume?: boolean }): Promise<Record<string, unknown>> {
    const u = new URL(`${this.apiBase}/api/v1/services/verify`);
    u.search = new URLSearchParams({
      service: params.service,
      pay: params.pay,
      consume: params.consume === false ? "0" : "1",
    }).toString();
    const res = await fetch(u);
    if (!res.ok) {
      throw new Error(`verify failed: HTTP ${res.status}`);
    }
    return (await res.json()) as Record<string, unknown>;
  }

  async callEndpoint(endpoint: string, header: string, query?: Record<string, string>): Promise<{ status: number; body: unknown }> {
    const url = new URL(endpoint);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        url.searchParams.set(key, value);
      }
    }
    const res = await fetch(url, { headers: { "X-Stoa-Pay": header } });
    const text = await res.text();
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      // keep the raw text when the service does not return JSON
    }
    return { status: res.status, body };
  }
}

export function asPaymentRequired(body: unknown): PaymentRequiredBody {
  return body as PaymentRequiredBody;
}
