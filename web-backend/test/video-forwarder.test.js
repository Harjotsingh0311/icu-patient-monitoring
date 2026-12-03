import test from "node:test";
import assert from "node:assert/strict";
import { LocalVideoForwarder } from "../src/services/localVideoForwarder.js";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

function response({ status = 200, contentType = "image/jpeg", bytes = jpeg, failBody = false } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => name.toLowerCase() === "content-type" ? contentType : null },
    arrayBuffer: async () => {
      if (failBody) throw new Error("body read failed");
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    },
  };
}

function makeForwarder(fetchImpl) {
  return new LocalVideoForwarder({
    sourceUrl: "http://127.0.0.1:8000/api/stream/face",
    apiBase: "http://127.0.0.1:4000",
    token: "t".repeat(40),
    cvSourceId: "camera-test",
    fetchImpl,
    log: () => {},
  });
}

test("video forwarder ignores non-JPEG and malformed frame bodies", async () => {
  let posts = 0;
  const forwarder = makeForwarder(async (url) => {
    if (url.includes("/video/frame")) posts += 1;
    return url.includes("/video/frame")
      ? response({ status: 204 })
      : response({ bytes: Buffer.from("not-jpeg") });
  });

  await forwarder.pollOnce();
  assert.equal(posts, 0);

  const wrongMime = makeForwarder(async (url) => {
    if (url.includes("/video/frame")) posts += 1;
    return url.includes("/video/frame")
      ? response({ status: 204 })
      : response({ contentType: "application/octet-stream" });
  });
  await wrongMime.pollOnce();
  assert.equal(posts, 0);
});

test("video forwarder authenticates JPEG posts and suppresses unchanged frames", async () => {
  const calls = [];
  const forwarder = makeForwarder(async (url, options) => {
    calls.push({ url, options });
    return url.includes("/video/frame") ? response({ status: 202 }) : response();
  });

  await forwarder.pollOnce();
  await forwarder.pollOnce();
  const posts = calls.filter(({ url }) => url.includes("/video/frame"));
  assert.equal(posts.length, 1);
  assert.equal(posts[0].options.method, "POST");
  assert.equal(posts[0].options.headers.authorization, `Bearer ${"t".repeat(40)}`);
  assert.equal(posts[0].options.headers["content-type"], "image/jpeg");
  assert.equal(posts[0].options.headers["x-cv-source-id"], "camera-test");
  assert.deepEqual(Buffer.from(posts[0].options.body), jpeg);
});

test("video forwarder retries a 503 after backoff and catches frame-body read failures", async () => {
  const originalNow = Date.now;
  let now = 10_000;
  Date.now = () => now;
  let postCount = 0;
  let firstPost = true;
  const forwarder = makeForwarder(async (url) => {
    if (!url.includes("/video/frame")) return response();
    postCount += 1;
    if (firstPost) {
      firstPost = false;
      return response({ status: 503 });
    }
    return response({ status: 202 });
  });

  try {
    await forwarder.pollOnce();
    await forwarder.pollOnce();
    assert.equal(postCount, 1);
    now += 500;
    await forwarder.pollOnce();
    assert.equal(postCount, 2);
    await assert.doesNotReject(() => makeForwarder(async () => response({ failBody: true })).pollOnce());
  } finally {
    Date.now = originalNow;
  }
});
