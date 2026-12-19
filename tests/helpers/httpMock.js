'use strict';

const { performance } = require('perf_hooks');

/**
 * Lightweight mock HTTP request/response invoker for testing Vercel/Node API routes
 * without binding network ports. Measures exact latency in milliseconds.
 */
function invokeHandler(handler, options = {}) {
  const {
    method = 'GET',
    url = '/',
    query = undefined,
    body = undefined,
    ip = '127.0.0.1',
    headers: extraHeaders = {}
  } = options;

  return new Promise((resolve, reject) => {
    const start = performance.now();
    const resHeaders = {};
    let settled = false;

    const req = {
      method,
      url,
      headers: {
        'x-forwarded-for': ip,
        ...extraHeaders
      },
      socket: { remoteAddress: ip }
    };

    if (query !== undefined) {
      req.query = query;
    }
    if (body !== undefined) {
      req.body = body;
    }

    function finish(statusCode, body) {
      if (settled) return;
      settled = true;
      const durationMs = Number((performance.now() - start).toFixed(2));
      resolve({ status: statusCode, headers: resHeaders, body, durationMs });
    }

    const res = {
      statusCode: 200,
      setHeader(name, value) {
        resHeaders[String(name).toLowerCase()] = value;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        finish(this.statusCode, payload);
        return this;
      },
      end(raw) {
        let parsed = raw;
        if (typeof raw === 'string') {
          try {
            parsed = JSON.parse(raw);
          } catch {
            parsed = raw;
          }
        }
        finish(this.statusCode, parsed);
        return this;
      }
    };

    Promise.resolve(handler(req, res)).catch(reject);
  });
}

module.exports = {
  invokeHandler
};
