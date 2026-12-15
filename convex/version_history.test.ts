import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { addUser, push, setup } from "./mcp/test.setup";

describe("listLatest", () => {
  test("returns each service's latest push for the given tags", async () => {
    const t = setup();
    await push(t, "funrun", "20261101T000000Z-aaaaaaaaaaaa", "pro");
    await push(t, "funrun", "20261102T000000Z-bbbbbbbbbbbb", "pro");
    await push(t, "funrun", "20261103T000000Z-cccccccccccc", "default");
    await push(t, "porter", "20261101T000000Z-dddddddddddd", "staging");

    const pro = await t.query(api.version_history.listLatest, {
      release_tags: ["pro"],
    });
    expect(pro.map((r) => [r.service, r.version])).toEqual([
      ["funrun", "20261102T000000Z-bbbbbbbbbbbb"],
    ]);

    const untagged = await t.query(api.version_history.listLatest, {
      release_tags: [null],
    });
    expect(untagged).toEqual([]);
  });

  test("without a tag, returns only default and biz pushes", async () => {
    const t = setup();
    await push(t, "funrun", "20261101T000000Z-aaaaaaaaaaaa", "default");
    await push(t, "funrun", "20261102T000000Z-bbbbbbbbbbbb", "pro");

    const latest = await t.query(api.version_history.listLatest, {});
    expect(latest.map((r) => r.release_tag)).toEqual(["default"]);
  });

  test("returns the latest push per service for each selected tag", async () => {
    const t = setup();
    await push(t, "funrun", "20261101T000000Z-aaaaaaaaaaaa", "default");
    await push(t, "funrun", "20261102T000000Z-bbbbbbbbbbbb", "biz");
    await push(t, "funrun", "20261103T000000Z-cccccccccccc", "pro");

    const latest = await t.query(api.version_history.listLatest, {
      release_tags: ["default", "biz"],
    });
    expect(latest.map((r) => r.release_tag)).toEqual(["biz", "default"]);
  });
});

describe("list", () => {
  test("merges the selected tags in push order", async () => {
    const t = setup();
    await push(t, "funrun", "20261101T000000Z-aaaaaaaaaaaa", "default");
    await push(t, "porter", "20261101T000000Z-bbbbbbbbbbbb", "pro");
    await push(t, "funrun", "20261102T000000Z-cccccccccccc", "biz");
    await push(t, "funrun", "20261103T000000Z-dddddddddddd", "staging");
    await push(t, "porter", "20261102T000000Z-eeeeeeeeeeee", "default");
    const { asUser } = await addUser(t);

    const list = (args: {
      service?: string;
      release_tags?: (string | null)[];
    }) =>
      asUser.query(api.version_history.list, {
        ...args,
        paginationOpts: { numItems: 2, cursor: null },
      });

    const first = await list({ release_tags: ["default", "biz"] });
    expect(first.page.map((r) => r.version.slice(-1))).toEqual(["e", "c"]);
    const second = await asUser.query(api.version_history.list, {
      release_tags: ["default", "biz"],
      paginationOpts: { numItems: 2, cursor: first.continueCursor },
    });
    expect(second.page.map((r) => r.version.slice(-1))).toEqual(["a"]);

    const funrun = await list({
      service: "funrun",
      release_tags: ["staging", "default"],
    });
    expect(funrun.page.map((r) => r.version.slice(-1))).toEqual(["d", "a"]);

    expect((await list({ release_tags: [] })).page).toEqual([]);
  });
});
