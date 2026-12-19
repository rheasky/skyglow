# Customer Reviews & Photos

Customer section: `/#customer-reviews`. Private approval desk: `/admin/reviews`.

## Connect storage before opening submissions
1. Create or select a Sky Glow Supabase project.
2. Run `supabase/customer-reviews.sql` in its SQL editor. It creates a private photo bucket and a review table with RLS enabled and no anonymous access. Do not make the bucket public.
3. In Supabase Authentication > Users, invite the owner account and have the owner set their password and confirm their email.
4. Add the four variables listed in `.env.reviews.example` to Vercel Production. `REVIEW_ADMIN_EMAILS` is the comma-separated list of owners allowed to moderate. Use the legacy anon/service_role API keys, not the database password. The service role key stays on the server.
5. Redeploy. Missing configuration keeps uploads disabled with an opening-soon message. Review load failures also disable uploads.
6. Sign in at `/admin/reviews`. Submit one clearly labeled test photo, check it stays out of the public gallery, then approve it and confirm it appears. Reject it afterward to hide it.

## Moderation
- Check photos and comments for personal details before publishing. Reject submissions that contain them, and ask the customer to resubmit a covered photo.
- An order reference is optional and private. Check it against your records before selecting “I matched this purchase to an order.” Only approved reviews with that flag get a Verified Purchase badge.
- Reject / unpublish hides a review. It does not permanently delete it. Previously generated photo links expire within five minutes.
- The desk shows the latest 100 complete submissions. Sign in with email and password. First-time owners use Set / reset password to receive one verification email, then choose a password privately. Authenticated owners can also use Change password. Supabase refreshes sessions automatically. By default sessions use sessionStorage; Keep me signed in uses localStorage on that device. Sign out revokes the device session and clears both stores. Use Refresh photos if signed photo links expire.

## Limits and privacy
One photo per submission (JPG/PNG/WebP, maximum 3 MB), maximum 25 million decoded pixels. Photos are re-encoded as JPEG without original metadata. Names/comments have server-enforced length limits. An atomic database function limits each hashed client address to three submissions per 24 hours. On Vercel, the trusted platform client address is used. Other hosting environments need a trusted address adapter before enabling uploads. Customers sharing an address share the limit.

Public responses include only approved content, never order references, IP hashes, pending records, or rejected records. Photos remain in a private bucket and are served through short-lived signed URLs. Admin authorization is checked on every moderation request against Supabase Auth and the confirmed-email allowlist. New records always start pending and unverified, regardless of request input.

## Validation
Run `node --experimental-strip-types --test tests/admin-session.test.mjs tests/reviews.test.mjs`, `npx tsc --noEmit`, and `npx next build`. A storage-backed end-to-end check is required after the owner connects Supabase. No dummy reviews are seeded.
