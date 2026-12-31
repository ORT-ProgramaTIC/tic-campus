import { Router } from "express";
import { request } from "undici";
import { TokenEndpointError, type TokenClient } from "./auth/token-client.js";
import type { AuthConfig } from "./config.js";
import { ApiError } from "./middleware/errors.js";

/**
 * tic-registry's activities (F52), relayed for whoever is signed in.
 *
 * Campus calls with its own client credentials and names the person in
 * `Acting-User`. **What that person may do is tic-registry's to decide**, on
 * every call (its `routes/campus.py`), so nothing here checks a role.
 */

const AUDIENCE = "tic-directory";
const SCOPE = "activities:act";
/** Renewed this long before it expires, so none dies in flight. */
const MARGIN_MS = 60_000;

export interface Registry {
  call(
    userId: number,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; body: unknown }>;
}

export function createRegistry(
  config: AuthConfig,
  tokens: Pick<TokenClient, "clientCredentials">,
): Registry {
  let token: { value: string; until: number } | undefined;
  let minting: Promise<string> | undefined;

  /** One exchange however many requests are waiting for it. */
  function bearer(): Promise<string> {
    if (token && Date.now() < token.until) return Promise.resolve(token.value);
    return (minting ??= tokens
      .clientCredentials(AUDIENCE, SCOPE)
      .then(({ accessToken, expiresIn }) => {
        token = {
          value: accessToken,
          until: Date.now() + expiresIn * 1000 - MARGIN_MS,
        };
        return accessToken;
      })
      .finally(() => (minting = undefined)));
  }

  return {
    async call(userId, method, path, body) {
      let status: number;
      let text: string;
      try {
        const response = await request(
          `${config.registryBaseUrl}/campus${path}`,
          {
            method: method as "GET",
            headers: {
              host: config.registryHost,
              authorization: `Bearer ${await bearer()}`,
              "acting-user": String(userId),
              ...(body === undefined
                ? {}
                : { "content-type": "application/json" }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            headersTimeout: 15_000,
            bodyTimeout: 15_000,
          },
        );
        status = response.statusCode;
        text = await response.body.text();
      } catch (cause) {
        const why =
          cause instanceof TokenEndpointError ? "tic-auth" : "tic-registry";
        console.error(`registry: ${why}`, cause);
        throw unavailable();
      }

      let answer: unknown = null;
      try {
        if (text) answer = JSON.parse(text);
      } catch {
        // Not tic-registry's: nginx's own page, whatever status it came with.
        console.error(`registry: ${method} ${path} ${status}, not JSON`);
        throw unavailable();
      }
      if (status < 300) return { status, body: answer };

      // Never a 401: that is campus's credential, and the browser would answer
      // it with a login that fixes nothing.
      if (status === 401 || status >= 500) {
        if (status === 401) token = undefined;
        console.error(`registry: ${method} ${path} ${status}`, answer);
        throw unavailable();
      }
      // Its refusals are written for a person, except a 422's list of fields.
      const { detail } = (answer ?? {}) as { detail?: unknown };
      throw new ApiError(
        status,
        "registry_refused",
        typeof detail === "string" ? detail : "Hay un dato que no es válido.",
      );
    },
  };
}

const unavailable = () =>
  new ApiError(
    502,
    "registry_unavailable",
    "Las actividades no están disponibles en este momento.",
  );

/** `/api/registry/<path>` is tic-registry's `/campus/<path>`, as the caller. */
export function createRegistryRoutes(registry: Registry): Router {
  const router = Router();
  router.use((req, _res, next) => {
    // No dots and no escapes, so a path cannot climb out of `/campus`.
    next(
      /^(\/[a-z0-9-]+)+$/.test(req.path)
        ? undefined
        : new ApiError(404, "not_found", "No encontrado."),
    );
  });
  router.use((req, res, next) => {
    void (async () => {
      try {
        const { status, body } = await registry.call(
          req.session!.record.userId,
          req.method,
          req.path,
          req.method === "GET" ? undefined : req.body,
        );
        res.setHeader("Cache-Control", "no-store");
        if (status === 204) res.status(204).end();
        else res.status(status).json(body);
      } catch (cause) {
        next(cause);
      }
    })();
  });
  return router;
}
