// B29a: does Playwright's WebKit trust the per-run e2e CA? (docs/architecture/chronograph.md 10.1, threat T21,
// section 11 row B29a; Q60 is the fallback if it doesn't.)
//
// Runs in the cross-browser job after .github/scripts/e2e-tls.sh and before the WebKit e2e step, every time, so a
// Playwright upgrade that changes how WebKit reads the system trust store fails here by name rather than as a
// service-worker timeout. CI only: WebKit is never installed on a developer machine.
//
// Two Node https servers listen on 127.0.0.1 (loopback only) on free ports, and every client reaches them as
// https://localhost:<port>/. Not listen('localhost'): Node binds the first address the resolver returns, which is ::1
// in the Playwright container, while Node's client (and GLib's resolver, which WebKit uses) asks with AI_ADDRCONFIG,
// gets only 127.0.0.1 there and was refused (run 50853283173: "server listens on ::1 ... ECONNREFUSED 127.0.0.1").
// localhost always resolves to 127.0.0.1, so binding that serves every client; the leaf names both localhost and
// 127.0.0.1.
//   trusted    serves the e2e leaf (CHRONOGRAPH_E2E_TLS_CERT and CHRONOGRAPH_E2E_TLS_KEY, absolute paths)
//   untrusted  serves the self-signed untrusted.crt and untrusted.key from the same folder
// First Node itself checks that each server answers over TLS for `localhost` (trusted against ca.crt, untrusted
// against untrusted.crt), so a refusal below is about trust and not a dead server. Then WebKit from node_modules,
// with default settings (no ignoreHTTPSErrors), opens https://localhost:<port>/ on each:
//   trusted    must load with status 200 and the marker text, isSecureContext true and 'serviceWorker' in navigator
//              (the preconditions for the service worker the offline specs need)
//   untrusted  must be refused: navigation throws an error that is not a timeout, and no WebKit request reaches the
//              server (the positive control that this probe can fail)
// Prints one fixed `ok` or `FAIL` line for each, with at most one sanitised `detail:` line after a FAIL, every line
// starting with `webkit-tls-probe: `; exit 0 when both are ok, 1 otherwise. Never prints a key or file contents.

import { readFileSync } from 'node:fs';
import { createServer, get } from 'node:https';
import { dirname, isAbsolute, join } from 'node:path';
import { errors, webkit } from '@playwright/test';

const TIMEOUT_MS = 5_000;
const MARKER = 'chronograph-webkit-tls-probe';
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>probe</title><p id="m">${MARKER}</p>`;

// Every line the probe writes goes through here and starts with the fixed text `webkit-tls-probe: `. Two things keep
// an output line from being read as a GitHub workflow command:
//   `::name::` commands  the runner trims leading whitespace and then looks for `::` at the start of the line; every
//                        line here starts with `webkit-tls-probe:`, so that never matches (indenting alone would not
//                        help, because of the trim)
//   `##[name]` commands  the runner's older syntax is matched anywhere in a line, so a prefix does not stop it; the
//                        fixed text passed here contains no `#`, and detail() replaces every `#` with `?`
// Callers pass fixed text that starts with `ok` or `FAIL`, or the sanitised text from detail().
function line(text) {
  process.stdout.write(`webkit-tls-probe: ${text}\n`);
}

// The first line of an error message, with `#` and every character outside printable ASCII (control characters,
// newlines, non-ASCII) replaced by `?` and the result capped at 200 characters, printed through line() as
// `webkit-tls-probe: detail: ...`.
function detail(error) {
  const first = String(error instanceof Error ? error.message : error).split('\n')[0] ?? '';
  const clean = first.replace(/[^\x20-\x22\x24-\x7e]/g, '?').slice(0, 200);
  line(`detail: ${clean}`);
}

const certFile = process.env['CHRONOGRAPH_E2E_TLS_CERT'] ?? '';
const keyFile = process.env['CHRONOGRAPH_E2E_TLS_KEY'] ?? '';
if (!isAbsolute(certFile) || !isAbsolute(keyFile)) {
  line('FAIL CHRONOGRAPH_E2E_TLS_CERT and CHRONOGRAPH_E2E_TLS_KEY must both be absolute paths');
  process.exit(1);
}
const folder = dirname(certFile);

function startServer(cert, key) {
  const state = { requests: 0 };
  const server = createServer({ cert, key }, (_request, response) => {
    state.requests += 1;
    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    });
    response.end(PAGE);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        reject(new Error('no port'));
        return;
      }
      resolve({
        server,
        state,
        url: `https://localhost:${address.port}/`,
        address: address.address,
      });
    });
  });
}

// Node's own TLS check (OpenSSL): the server answers for localhost with a chain that verifies against `ca`.
// Resolves to null when it does, or to what went wrong (an Error, or fixed text), for detail() to print.
function nodeReaches(url, ca) {
  return new Promise((resolve) => {
    const request = get(url, { ca, timeout: TIMEOUT_MS }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        body += chunk;
      });
      response.on('end', () =>
        resolve(
          response.statusCode === 200 && body.includes(MARKER)
            ? null
            : `status ${String(response.statusCode)} or the marker is missing`,
        ),
      );
    });
    // Node only reports the timeout; without destroy() the request would stay open and this promise might never settle.
    request.on('timeout', () => request.destroy(new Error('timeout')));
    request.on('error', (error) => resolve(error));
  });
}

// One FAIL line per server Node could not reach, then the error through detail() (sanitised: an error message such
// as "connect ECONNREFUSED 127.0.0.1:41234" or "self-signed certificate", never file contents), with the address
// the server listens on and Node's version, so a failure names its cause in the log.
function nodeFailure(name, server, problem) {
  line(`FAIL ${name}: Node could not reach its probe server over TLS for localhost`);
  const reason =
    problem instanceof Error ? `${problem.code ?? 'error'} ${problem.message}` : String(problem);
  detail(`server listens on ${server.address}; node ${process.version}; ${reason}`);
}

let exitCode = 0;
const servers = [];
let browser;
try {
  const trusted = await startServer(readFileSync(certFile), readFileSync(keyFile));
  servers.push(trusted.server);
  const untrusted = await startServer(
    readFileSync(join(folder, 'untrusted.crt')),
    readFileSync(join(folder, 'untrusted.key')),
  );
  servers.push(untrusted.server);

  const nodeTrusted = await nodeReaches(trusted.url, readFileSync(join(folder, 'ca.crt')));
  const nodeUntrusted = await nodeReaches(
    untrusted.url,
    readFileSync(join(folder, 'untrusted.crt')),
  );
  if (nodeTrusted !== null) nodeFailure('trusted', trusted, nodeTrusted);
  if (nodeUntrusted !== null) nodeFailure('untrusted', untrusted, nodeUntrusted);
  if (nodeTrusted !== null || nodeUntrusted !== null) {
    line(
      'FAIL a probe server does not answer over TLS for localhost (Node check), so WebKit was not asked',
    );
    exitCode = 1;
  } else {
    // Node's own checks above were counted too; the verdicts below need WebKit's requests alone.
    trusted.state.requests = 0;
    untrusted.state.requests = 0;
    browser = await webkit.launch();

    // Trusted: loads in a secure context with serviceWorker.
    const trustedContext = await browser.newContext();
    const trustedPage = await trustedContext.newPage();
    try {
      const response = await trustedPage.goto(trusted.url, {
        timeout: TIMEOUT_MS,
        waitUntil: 'load',
      });
      const facts = await trustedPage.evaluate(() => ({
        secure: window.isSecureContext,
        serviceWorker: 'serviceWorker' in navigator,
        text: document.getElementById('m')?.textContent ?? '',
      }));
      if (response?.status() !== 200 || facts.text !== MARKER || trusted.state.requests === 0) {
        line('FAIL trusted: the page did not load with status 200 and the marker');
        exitCode = 1;
      } else if (!facts.secure) {
        line('FAIL trusted: the page loaded but isSecureContext is false');
        exitCode = 1;
      } else if (!facts.serviceWorker) {
        line(
          "FAIL trusted: the page loaded in a secure context but 'serviceWorker' is not in navigator",
        );
        exitCode = 1;
      } else {
        line(
          "ok trusted: WebKit loaded https://localhost (e2e CA), isSecureContext true, 'serviceWorker' in navigator",
        );
      }
    } catch (error) {
      line('FAIL trusted: WebKit did not load https://localhost signed by the e2e CA (Q60)');
      detail(error);
      exitCode = 1;
    }
    await trustedContext.close();

    // Untrusted: refused (positive control that the probe can fail).
    const untrustedContext = await browser.newContext();
    const untrustedPage = await untrustedContext.newPage();
    try {
      await untrustedPage.goto(untrusted.url, { timeout: TIMEOUT_MS, waitUntil: 'load' });
      line('FAIL untrusted: WebKit loaded https://localhost with a self-signed certificate');
      exitCode = 1;
    } catch (error) {
      if (error instanceof errors.TimeoutError) {
        line('FAIL untrusted: navigation timed out instead of being refused');
        detail(error);
        exitCode = 1;
      } else if (untrusted.state.requests !== 0) {
        line('FAIL untrusted: navigation failed, but a WebKit request reached the server');
        exitCode = 1;
      } else {
        line('ok untrusted: WebKit refused https://localhost with a self-signed certificate');
      }
    }
    await untrustedContext.close();
  }
} catch (error) {
  line('FAIL the probe could not run');
  detail(error);
  exitCode = 1;
} finally {
  // A failure here is reported through line() and detail() too, so nothing unprefixed reaches stderr.
  try {
    if (browser !== undefined) await browser.close();
  } catch (error) {
    line('FAIL the browser did not close');
    detail(error);
    exitCode = 1;
  }
  for (const server of servers) {
    // close() alone waits for open connections, which would keep the process alive.
    server.closeAllConnections();
    server.close();
  }
}
process.exitCode = exitCode;
