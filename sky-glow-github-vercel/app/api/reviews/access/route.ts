import { settings } from '../../../../lib/reviews';
export const dynamic = 'force-dynamic';
export async function GET() {
  const config = settings();
  return Response.json(config ? { enabled: true, url: config.url, anon: config.anon } : { enabled: false }, { headers: { 'Cache-Control': 'no-store' } });
}
