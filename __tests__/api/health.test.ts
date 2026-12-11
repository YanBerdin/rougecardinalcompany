import { describe, expect, it } from "vitest";
import { GET, HEAD } from "@/app/api/health/route";

describe("GET /api/health", () => {
    it("returns 200 with status ok and no-store", async () => {
        const res = GET();
        expect(res.status).toBe(200);
        expect(res.headers.get("Cache-Control")).toBe("no-store");
        await expect(res.json()).resolves.toEqual({ status: "ok" });
    });

    it("answers HEAD with an empty 200", async () => {
        const res = HEAD();
        expect(res.status).toBe(200);
        expect(await res.text()).toBe("");
    });
});
