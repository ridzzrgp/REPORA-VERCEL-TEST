// Netlify Function entry point: wraps our shared Express app (server/app.ts)
// so all /api/* routes run as a serverless function on Netlify.
// The netlify.toml redirect (/api/* -> /.netlify/functions/api/:splat) forwards
// the original request path, so Express sees the exact same "/api/..." paths
// it already knows how to handle — no route changes needed.
import serverless from 'serverless-http';
import app from '../../server/app';

export const handler = serverless(app);
