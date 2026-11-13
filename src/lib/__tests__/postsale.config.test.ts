import { afterEach, describe, expect, it } from "vitest";
import { getPostsaleConfig, resolveDeliveryStatus, POSTSALE_MAX_ATTEMPTS } from "@/lib/postsale";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("getPostsaleConfig", () => {
  it("is disabled when POSTSALE_WEBHOOK_URL is empty", () => {
    process.env.POSTSALE_WEBHOOK_URL = "";
    expect(getPostsaleConfig()).toBeNull();
  });

  it("reads url and secret from the environment", () => {
    process.env.POSTSALE_WEBHOOK_URL = " https://n8n.exemplo.com/webhook/pinkgo ";
    process.env.POSTSALE_WEBHOOK_SECRET = "abc";
    expect(getPostsaleConfig()).toEqual({ url: "https://n8n.exemplo.com/webhook/pinkgo", secret: "abc" });
  });

  it("works without a secret", () => {
    process.env.POSTSALE_WEBHOOK_URL = "https://x.test/h";
    delete process.env.POSTSALE_WEBHOOK_SECRET;
    expect(getPostsaleConfig()).toEqual({ url: "https://x.test/h", secret: "" });
  });
});

describe("resolveDeliveryStatus", () => {
  it("marks a successful delivery as SENT", () => {
    expect(resolveDeliveryStatus(true, 1)).toBe("SENT");
  });

  it("keeps a failed delivery retryable while attempts remain", () => {
    expect(resolveDeliveryStatus(false, 1)).toBe("FAILED");
    expect(resolveDeliveryStatus(false, POSTSALE_MAX_ATTEMPTS - 1)).toBe("FAILED");
  });

  it("gives up for good at the attempt limit", () => {
    expect(resolveDeliveryStatus(false, POSTSALE_MAX_ATTEMPTS)).toBe("DEAD");
  });
});
