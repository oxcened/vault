import { beforeEach, describe, expect, it, vi } from "vitest";

const { env, refresh } = vi.hoisted(() => ({
  env: { CRON_SECRET: undefined as string | undefined },
  refresh: vi.fn(),
}));

vi.mock("~/env", () => ({ env }));
vi.mock("~/server/db", () => ({ db: {} }));
vi.mock("~/server/services/stockPricing/refresh", () => ({
  refreshStockPrices: refresh,
}));

import { GET } from "./route";

const request = (secret?: string) =>
  new Request("http://localhost/api/cron/stock-prices", {
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });

describe("asset price cron", () => {
  beforeEach(() => {
    env.CRON_SECRET = undefined;
    refresh.mockReset();
  });

  it("fails closed when the secret is unset or the request is unauthorized", async () => {
    expect((await GET(request("anything"))).status).toBe(401);
    env.CRON_SECRET = "test-cron-secret-for-vault";
    expect((await GET(request())).status).toBe(401);
    expect((await GET(request("wrong"))).status).toBe(401);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("calls the shared refresh service for an authorized cron request", async () => {
    env.CRON_SECRET = "test-cron-secret-for-vault";
    refresh.mockResolvedValue({ refreshed: 2 });
    const response = await GET(request(env.CRON_SECRET));
    expect(await response.json()).toEqual({ refreshed: 2 });
    expect(refresh).toHaveBeenCalledWith({}, { mode: "cron" });
  });
});
