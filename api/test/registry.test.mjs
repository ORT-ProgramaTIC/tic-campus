// The relay to tic-registry against a real HTTP server standing in for both it
// and tic-auth: whose name goes in the header, one token for many calls, and
// that nothing on the far side can turn into a 401 the browser logs in over.
import assert from "node:assert/strict";
import http from "node:http";
import test, { after, before, beforeEach } from "node:test";
import express from "express";
import { createTokenClient } from "../dist/auth/token-client.js";
import { errorHandler } from "../dist/middleware/errors.js";
import { createRegistry, createRegistryRoutes } from "../dist/registry.js";

let far, near, base;
let calls, answer;

const listen = (server) =>
  new Promise((done) =>
    server.listen(0, "127.0.0.1", () => done(server.address().port)),
  );

before(async () => {
  far = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      calls.push({ method: req.method, url: req.url, raw, ...req.headers });
      const [status, body] =
        req.url === "/token"
          ? [200, JSON.stringify({ access_token: "machine", expires_in: 900 })]
          : answer;
      res.writeHead(status).end(body);
    });
  });
  const url = `http://127.0.0.1:${await listen(far)}`;
  const config = {
    issuer: "https://tic-auth.test",
    internalBaseUrl: url,
    clientId: "tic-campus",
    clientSecret: "s",
    registryBaseUrl: url,
    registryHost: "registry.test",
  };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = { record: { userId: 7 } };
    next();
  });
  app.use(
    "/api/registry",
    createRegistryRoutes(createRegistry(config, createTokenClient(config))),
  );
  app.use(errorHandler);
  near = http.createServer(app);
  base = `http://127.0.0.1:${await listen(near)}/api/registry`;
});
after(() => {
  far.close();
  near.close();
});
beforeEach(() => {
  calls = [];
  answer = [200, "[]"];
});

const post = (path, body) =>
  fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", "acting-user": "1" },
    body: JSON.stringify(body),
  });

test("it names the session's person, with one token for every call", async () => {
  await Promise.all([fetch(base + "/activities"), fetch(base + "/activities")]);
  answer = [201, '{"id":3}'];
  const made = await post("/activities", { title: "TP" });
  assert.equal(made.status, 201);
  assert.deepEqual(await made.json(), { id: 3 });

  const minted = calls.filter((call) => call.url === "/token");
  assert.equal(minted.length, 1);
  assert.match(minted[0].raw, /scope=activities%3Aact/);
  assert.match(minted[0].raw, /audience=tic-directory/);
  const last = calls.at(-1);
  assert.equal(last.url, "/campus/activities");
  assert.equal(last.raw, '{"title":"TP"}');
  assert.equal(last.host, "registry.test");
  assert.equal(last.authorization, "Bearer machine");
  // Whatever the browser put in that header.
  assert.equal(last["acting-user"], "7");
});

test("a refusal keeps its words, and an empty answer stays empty", async () => {
  answer = [409, '{"detail":"la actividad está archivada","field":null}'];
  const refused = await post("/activities/3/archive", {});
  assert.equal(refused.status, 409);
  assert.equal(
    (await refused.json()).error.message,
    "la actividad está archivada",
  );
  answer = [422, '{"detail":[{"loc":["body","title"]}]}'];
  assert.equal((await post("/activities", {})).status, 422);
  answer = [204, ""];
  const gone = await fetch(base + "/activity-groups/3", { method: "DELETE" });
  assert.equal(gone.status, 204);
});

test("its own 401, a failure or a page that is not JSON are a 502", async () => {
  for (const bad of [
    [401, '{"detail":"no"}'],
    [500, '{"detail":"x"}'],
    [200, "<html>"],
  ]) {
    answer = bad;
    assert.equal((await fetch(base + "/activities")).status, 502, bad[0]);
  }
});

test("a path cannot climb out of /campus", async () => {
  for (const path of ["/%2e%2e/people", "/a%2F..%2Fpeople", "/a.b", "/"]) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  assert.deepEqual(calls, []);
});
