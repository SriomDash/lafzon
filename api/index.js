'use strict';

const { sendJson } = require('../lib/withApiHandler');
const { formatErrorResponse, NotFoundError } = require('../lib/errors');

// Modular route handlers live in lib/routes/ so Vercel Hobby only counts 1 Serverless Function (limit: 12)
const ROUTES = Object.freeze({
  '/api/health': require('../lib/routes/health'),
  '/api/showcases': require('../lib/routes/showcases'),
  '/api/works': require('../lib/routes/works'),
  '/api/work': require('../lib/routes/work'),
  '/api/search': require('../lib/routes/search'),
  '/api/writers': require('../lib/routes/writers'),
  '/api/poets': require('../lib/routes/poets'),
  '/api/auth/config': require('../lib/routes/auth/config'),
  '/api/auth/session': require('../lib/routes/auth/session'),
  '/api/auth/me': require('../lib/routes/auth/me'),
  '/api/auth/profile': require('../lib/routes/auth/profile'),
  '/api/auth/logout': require('../lib/routes/auth/logout'),
  '/api/profile/check-username': require('../lib/routes/profile/check-username'),
  '/api/profile/identity': require('../lib/routes/profile/identity'),
  '/api/profile/avatar': require('../lib/routes/profile/avatar'),
  '/api/profile/works': require('../lib/routes/profile/works'),
  '/api/profile/saved': require('../lib/routes/profile/saved')
});

/**
 * Resolves the canonical /api/... route path from either direct req.url
 * or Vercel's rewrite query parameter (?__route=...) and strips internal params.
 */
function resolveApiRoute(req) {
  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  let pathname = parsedUrl.pathname.replace(/\/+$/g, '') || '/';

  const queryRoute = (req.query && req.query.__route) || parsedUrl.searchParams.get('__route') || '';
  if ((pathname === '/api/index' || pathname === '/api/index.js' || pathname === '/api') && queryRoute) {
    const cleanSub = String(queryRoute).replace(/^\/+|\/+$/g, '');
    pathname = `/api/${cleanSub}`;
  }

  // Strip internal __route param so downstream route handlers see only caller params
  if (parsedUrl.searchParams.has('__route')) {
    parsedUrl.searchParams.delete('__route');
    const qs = parsedUrl.searchParams.toString();
    req.url = qs ? `${pathname}?${qs}` : pathname;
  }
  if (req.query && Object.prototype.hasOwnProperty.call(req.query, '__route')) {
    const cleanedQuery = { ...req.query };
    delete cleanedQuery.__route;
    req.query = cleanedQuery;
  }

  return pathname.toLowerCase();
}

/**
 * Single Vercel Serverless Function entry point dispatching all /api/* routes.
 */
async function apiRouter(req, res) {
  const routePath = resolveApiRoute(req);
  const handler = Object.prototype.hasOwnProperty.call(ROUTES, routePath) ? ROUTES[routePath] : null;

  if (!handler) {
    const { statusCode, payload } = formatErrorResponse(
      new NotFoundError(`API endpoint "${routePath}" not found.`)
    );
    return sendJson(res, statusCode, payload);
  }

  return handler(req, res);
}

apiRouter.ROUTES = ROUTES;
apiRouter.resolveApiRoute = resolveApiRoute;

module.exports = apiRouter;
