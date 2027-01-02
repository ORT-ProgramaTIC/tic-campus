# M1 — the rebuild: closed deploy-day entries

Closed `DEPLOY-DAY.md` entries whose source item is in `docs/features/M1-the-rebuild.md`, moved verbatim.

---

### D1 · tic-campus answers tic-platform's doctor

- **Assumed:** on the box, `bin/doctor.py` finds nothing failing, and tic-platform's
  `bin/tic-doctor` gets campus's report over the contract (`stack-doctor-tic-campus`, `schema_version: 2`)
  rather than skipping it. Backups need no entry: tic-platform's nightly dump covers the
  `campus` schema and archives the `tic-campus-uploads` volume (`tic-platform/bin/backup.sh`).
- **Why not verified locally:** the doctor reads the box's docker socket and the deployed stack,
  and the aggregator only runs in `/opt/tic-platform`.
- **Check:**
  1. As root in `/opt/tic-campus`: `make doctor`. No `[fail]` line.
  2. As root in `/opt/tic-platform`: `bin/tic-doctor`. The tic-campus stack has a verdict, not `skip`.
- **If it fails:** a `[fail]` names its check (README, "Doctor"). A `skip` in step 2 means the
  aggregator did not reach `bin/doctor.py --json` in `/opt/tic-campus`; see
  `stack-doctor-tic-campus` in `tic-platform/bin/tic-doctor`.
- **Source:** F31
- **Done 2026-11-09:** the user ran `make doctor` in `/opt/tic-platform` (`bin/tic-doctor`):
  `stack-doctor-tic-campus — tic-campus doctor: platform clean (5 checks)`, a verdict rather than
  a skip. The same run showed `tic-campus-edge` with exactly its three members,
  `tic-campus.ort.edu.ar` and `campus-tic.ort.edu.ar` answering `/api/health` 200, `campus_owner`
  and `campus_svc` capped at 3 and 15, `/opt/tic-campus` level with `origin/main`, and the
  nightly backup fresh. Platform verdict: 72 ok, 1 warn (tic-host's, not campus's).

### D2 · Campus calls tic-registry as itself

- **Assumed:** tic-auth gives campus a `client_credentials` token with `activities:act`, tic-proxy
  carries it to tic-registry, and the new secret still signs people in.
- **Why not verified locally:** the real client, its secrets, and tic-proxy.
- **Check**, as root, in `/opt/tic-auth`. The old secret keeps working until step 6:
  1. `docker compose exec -T app python -m scripts.manage_clients set-grants --client-id tic-campus --grant authorization_code --grant refresh_token --grant client_credentials`
  2. `docker compose exec -T app python -m scripts.manage_clients set-scopes --client-id tic-campus --scope activities:act`
  3. `(umask 077; docker compose exec -T app python -m scripts.manage_clients issue-secret --client-id tic-campus --name 'campus api 2027' --scope activities:act --days 365 --quiet > /opt/tic-campus/secrets/tic_auth_client_secret.new) && test -s /opt/tic-campus/secrets/tic_auth_client_secret.new && mv /opt/tic-campus/secrets/tic_auth_client_secret.new /opt/tic-campus/secrets/tic_auth_client_secret`
  4. `make -C /opt/tic-campus deploy`, with the release that has this code.
  5. Sign out and in, then open Dashboard › Actividades: it lists the subject's activities.
  6. `docker compose exec -T app python -m scripts.manage_clients list-secrets --client-id tic-campus`,
     then `revoke-secret` with the old one's prefix.
- **If it fails:** `docker logs tic-campus-api` has a `registry:` line. `tic-auth` in it is 1 to 3;
  a 401 or 403 is the scope or the audience; `not JSON` is the `Host` tic-proxy was sent.
- **Source:** F52
- **Done 2027-01-01:** six steps run; sign-in works and Actividades loads with the new secret alone,
  both old ones revoked. It failed first: the proxy is `tic-edge`, not `tic-proxy`, which the
  default of `TIC_REGISTRY_INTERNAL_BASE_URL` still named (`ENOTFOUND tic-proxy`). The box's `.env`
  sets it; the default is corrected in the release after `v2027.1.0`.
