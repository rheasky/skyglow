import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { settings, db, sameOrigin, validateReview, ipHash, readReviews, failure, ReviewError } from '../../../lib/reviews';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  if (!settings()) return Response.json({ enabled: false, reviews: [] }, { headers: { 'Cache-Control': 'no-store' } });
  try { return Response.json({ enabled: true, reviews: await readReviews() }, { headers: { 'Cache-Control': 'no-store' } }); } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    if (!settings()) throw new ReviewError('Customer reviews are not open yet.', 503);
    if (Number(request.headers.get('content-length') || 0) > 4_000_000) throw new ReviewError('Please use a photo smaller than 3 MB.', 413);
    const form = await request.formData();
    const fields = validateReview(form);
    const file = form.get('photo');
    if (!(file instanceof File) || !file.size || file.size > 3_000_000) throw new ReviewError('Add one JPG, PNG or WebP photo smaller than 3 MB.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new ReviewError('Use a JPG, PNG or WebP photo.');
    // Decode, limit pixel count, resize, and re-encode to strip metadata and reject disguised files.
    let photo: Buffer;
    try { const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 25_000_000 }); const metadata = await source.metadata(); if (!['jpeg', 'png', 'webp'].includes(metadata.format || '')) throw new Error('Unsupported image'); photo = await source.rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer(); }
    catch { throw new ReviewError('This photo could not be opened. Please choose another JPG, PNG or WebP.'); }
    const id = randomUUID(), path = id + '.jpg';
    // Atomic DB reservation enforces the limit across serverless instances.
    const reservation = await db('/rest/v1/rpc/reserve_customer_review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ submission_id: id, submission_name: fields.display_name, submission_rating: fields.rating, submission_comment: fields.comment, submission_reference: fields.order_reference, submission_photo: path, submission_ip: ipHash(request) }) });
    const accepted = await reservation.json();
    if (!accepted) throw new ReviewError('You have reached the submission limit. Please try again tomorrow.', 429);
    try {
      await db('/storage/v1/object/customer-reviews/' + path, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, body: new Uint8Array(photo) });
      await db('/rest/v1/customer_reviews?id=eq.' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ photo_ready: true }) });
    } catch (error) {
      // Incomplete submissions remain private and cannot be approved.
      await db('/rest/v1/customer_reviews?id=eq.' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'rejected' }) }).catch(() => {});
      throw error;
    }
    return Response.json({ message: 'Thank you! Your review was received and is waiting for approval.' }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return failure(error); }
}
