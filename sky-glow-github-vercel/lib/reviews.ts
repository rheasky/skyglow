import { createHash } from 'node:crypto';

export type Review = { id: string; display_name: string; rating: number; comment: string; photo_path: string; created_at: string; verified_purchase: boolean; status: 'pending' | 'approved' | 'rejected'; order_reference?: string; photo_url?: string };
export class ReviewError extends Error { status: number; constructor(message: string, status = 400) { super(message); this.status = status; } }
export function settings() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anon = process.env.SUPABASE_ANON_KEY;
  const admins = process.env.REVIEW_ADMIN_EMAILS?.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return url && key && anon && admins?.length ? { url, key, anon, admins } : null;
}
export async function db(path: string, init: RequestInit = {}) {
  const config = settings();
  if (!config) throw new ReviewError('Customer reviews are not open yet.', 503);
  const response = await fetch(config.url + path, { ...init, cache: 'no-store', headers: { apikey: config.key, Authorization: `Bearer ${config.key}`, ...init.headers } });
  if (!response.ok) throw new ReviewError('Unable to save or load reviews. Please try again later.', 502);
  return response;
}
export async function requireAdmin(request: Request) {
  const config = settings();
  if (!config) throw new ReviewError('Reviews need to be connected first.', 503);
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) throw new ReviewError('Please sign in.', 401);
  const response = await fetch(config.url + '/auth/v1/user', { cache: 'no-store', headers: { apikey: config.anon, Authorization: authorization } });
  if (!response.ok) throw new ReviewError('Your session expired. Please sign in again.', 401);
  const user = await response.json();
  if (!user.email_confirmed_at || !config.admins.includes(String(user.email).toLowerCase())) throw new ReviewError('This account cannot manage reviews.', 403);
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) throw new ReviewError('Please submit from the Sky Glow website.', 403);
}
export function validateReview(data: FormData) {
  const value = (key: string) => String(data.get(key) ?? '').trim();
  if (value('website')) throw new ReviewError('Unable to accept this submission.');
  const display_name = value('display_name'), comment = value('comment'), order_reference = value('order_reference');
  const rating = Number(value('rating'));
  if (display_name.length < 2 || display_name.length > 60) throw new ReviewError('Use a display name between 2 and 60 characters.');
  if (comment.length < 10 || comment.length > 1500) throw new ReviewError('Write a comment between 10 and 1,500 characters.');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ReviewError('Choose a rating from 1 to 5.');
  if (order_reference.length > 100) throw new ReviewError('Order reference is too long.');
  if (value('consent') !== 'yes') throw new ReviewError('Please confirm permission to publish your review.');
  return { display_name, comment, rating, order_reference };
}
export function ipHash(request: Request) {
  // Vercel supplies x-vercel-forwarded-for. Do not trust client-controlled x-forwarded-for.
  const address = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || 'unknown';
  return createHash('sha256').update(settings()!.key + ':' + address).digest('hex');
}
export async function photoUrl(path: string) {
  const response = await db('/storage/v1/object/sign/customer-reviews/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 300 }) });
  const result = await response.json();
  if (typeof result.signedURL !== 'string') throw new ReviewError('Photo unavailable.', 502);
  return settings()!.url + '/storage/v1' + result.signedURL;
}
export async function readReviews(admin = false) {
  const fields = admin ? 'id,display_name,rating,comment,photo_path,created_at,verified_purchase,status,order_reference' : 'id,display_name,rating,comment,photo_path,created_at,verified_purchase';
  const response = await db('/rest/v1/customer_reviews?select=' + fields + (admin ? '&photo_ready=eq.true' : '&status=eq.approved&photo_ready=eq.true') + '&order=created_at.desc&limit=100');
  const rows: Review[] = await response.json();
  return Promise.all(rows.map(async ({ photo_path, ...row }) => ({ ...row, photo_url: await photoUrl(photo_path) })));
}
export function failure(error: unknown) {
  return Response.json({ error: error instanceof ReviewError ? error.message : 'Something went wrong. Please try again.' }, { status: error instanceof ReviewError ? error.status : 500, headers: { 'Cache-Control': 'no-store' } });
}
