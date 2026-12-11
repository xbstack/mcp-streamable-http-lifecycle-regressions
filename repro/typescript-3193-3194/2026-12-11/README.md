# #3194: independent SDK regression, 2026-12-11

macOS, Node v22.18.0. Local-only fixtures; no model calls, credentials, remote MCP servers or external tools. Published v2.4.0 vs the exact PR #3258 preview (94c0ebc); both lockfiles retain integrity and source metadata. Preview package metadata still says 2.4.0; the resolved URL distinguishes it from the released package.

Run separately in each directory:
```sh
npm ci --ignore-scripts --no-audit --no-fund
node regression-3194-20261211.mjs released # in released/
node regression-3194-20261211.mjs pr3258 # in pr3258/
node gated-pr3258.mjs # in pr3258/
```

## Single-run observations

| Test | Released | PR preview |
|---|---|---|
| Normally exiting bad child: unsupported initialize, immediate same-Client retry | rejected, Connection closed (94 ms first rejection) | resolved; listTools works (116 ms) |
| Stubborn bad child ignoring EOF/SIGTERM | retry resolved before later close; explicitly injected stale close then caused Not connected (86 ms first rejection) | retry resolved; listTools still works after injected stale close (4110 ms first rejection) |

The explicit late callback injection is labeled separately from the physical subprocess lifecycle. Single run, not a benchmark or complete timing matrix.

## Independent follow-up

The gated transport fixture uses the actual SDK Client with deterministic in-memory transport callbacks. After A's deferred close and B's negotiated connection, the remaining stale-message/error and delayed close-state cases are observable in the PR preview. B's request resolves with the stale fixture result, and A's close completion clears B's server metadata/capabilities despite B being current. A separate synchronous callback-rebind control completes successfully; it is not evidence that all rebind permutations are safe. These are synthetic local regression fixtures, not a claim of exploitability or a patched implementation. See raw JSON for exact behavior. The open PR addresses the initialize/close race, not the entire follow-up; no claim of a released fix.

Upstream: https://github.com/modelcontextprotocol/typescript-sdk/issues/3194 and https://github.com/modelcontextprotocol/typescript-sdk/pull/3258

AI-assisted test development and execution; observations are actual local SDK runs. Related long-form lifecycle guide (earlier verified revision): https://www.xbstack.com/en/ai/mcp-streamable-http-deployment/?utm_source=github&utm_medium=referral&utm_campaign=mcp_ts_transport_lifecycle&utm_content=repro_readme
