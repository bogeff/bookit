import { describe, it, expect } from "vitest";
import {
  clientCapabilities,
  isReadOnly,
  type ClientCapabilities,
} from "./client-capabilities";

describe("clientCapabilities", () => {
  it("gives clientAdmin everything", () => {
    const caps = clientCapabilities("clientAdmin");
    expect(Object.values(caps).every(Boolean)).toBe(true);
  });

  it("withholds every gated write from clientManager", () => {
    const caps = clientCapabilities("clientManager");
    expect(caps.manageBusinessProfile).toBe(false);
    expect(caps.manageCalendarSync).toBe(false);
    expect(caps.manageServices).toBe(false);
    expect(caps.manageStaff).toBe(false);
    expect(caps.manageBusinessHours).toBe(false);
    expect(caps.manageClosures).toBe(false);
  });

  it("hides only the two reads the API actually gates", () => {
    // GET /client/business/deposit and GET /client/analytics are the only
    // clientAdmin-only reads. Everything else a manager may open, so hiding
    // more would take away pages they are allowed to see. → F-1
    const caps = clientCapabilities("clientManager");
    expect(caps.viewDepositConfig).toBe(false);
    expect(caps.viewAnalytics).toBe(false);
  });

  it("lets clientManager view the business, services and hours by omission", () => {
    const caps = clientCapabilities("clientManager");
    const hiddenReads = (Object.keys(caps) as (keyof ClientCapabilities)[]).filter(
      (k) => k.startsWith("view") && !caps[k],
    );
    expect(hiddenReads).toEqual(["viewDepositConfig", "viewAnalytics"]);
  });

  it("follows the API on subscription rather than inventing a gate", () => {
    // PUT /client/subscription is ungated for both roles today — DISC-34.
    expect(clientCapabilities("clientManager").changeSubscription).toBe(true);
  });

  it("treats an unknown or missing role as the least privileged", () => {
    for (const role of [null, undefined, "", "user", "internalAdmin"]) {
      expect(clientCapabilities(role).manageServices).toBe(false);
    }
  });

  it("isReadOnly inverts a capability", () => {
    expect(isReadOnly(true)).toBe(false);
    expect(isReadOnly(false)).toBe(true);
  });
});
