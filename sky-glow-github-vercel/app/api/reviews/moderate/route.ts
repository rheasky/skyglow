import { requireAdmin, sameOrigin, db, readReviews, failure, ReviewError } from '../../../../lib/reviews';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try { await requireAdmin(request); return Response.json({ reviews: await readReviews(true) }, { headers: { 'Cache-Control': 'no-store' } }); } catch (error) { return failure(error); }
}
export async function PATCH(request: Request) {
  try {
    sameOrigin(request); await requireAdmin(request);
    const { id, status, verified_purchase } = await request.json();
    if (!/^[0-9a-f-]{36}$/.test(id) || !['pending', 'approved', 'rejected'].includes(status) || typeof verified_purchase !== 'boolean') throw new ReviewError('Invalid review update.');
    const response = await db('/rest/v1/customer_reviews?id=eq.' + id + '&photo_ready=eq.true', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ status, verified_purchase: status === 'approved' && verified_purchase }) });
    if (!(await response.json()).length) throw new ReviewError('This review is not ready or no longer exists.', 409);
    return Response.json({ saved: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return failure(error); }
}
