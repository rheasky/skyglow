'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
type PublicReview = { id: string; display_name: string; rating: number; comment: string; created_at: string; verified_purchase: boolean; photo_url: string };
export default function CustomerReviews() {
  const [enabled, setEnabled] = useState(false), [reviews, setReviews] = useState<PublicReview[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [rating, setRating] = useState(5);
  const dialog = useRef<HTMLDialogElement>(null), form = useRef<HTMLFormElement>(null);
  const autoOpened = useRef(false);
  useEffect(() => {
    function openLinkedForm() {
      const linked = new URLSearchParams(window.location.search).get('review') === 'write' || window.location.hash === '#customer-reviews';
      if (enabled && linked && !autoOpened.current && dialog.current) {
        autoOpened.current = true;
        dialog.current.showModal();
      }
    }
    openLinkedForm();
    window.addEventListener('hashchange', openLinkedForm);
    return () => window.removeEventListener('hashchange', openLinkedForm);
  }, [enabled]);
  useEffect(() => { fetch('/api/reviews').then(async r => { const data = await r.json(); if (!r.ok) throw new Error(data.error); setEnabled(data.enabled); setReviews(data.reviews); }).catch(() => setError('Reviews could not be loaded. Please refresh and try again.')).finally(() => setLoading(false)); }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setMessage(''); setBusy(true);
    try {
      const data = new FormData(event.currentTarget); data.set('rating', String(rating));
      const photo = data.get('photo');
      if (!(photo instanceof File) || photo.size > 3_000_000) throw new Error('Choose a JPG, PNG or WebP photo smaller than 3 MB.');
      const response = await fetch('/api/reviews', { method: 'POST', body: data }); const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Your review could not be sent. Please try again.');
      setMessage(result.message); form.current?.reset(); setRating(5);
    } catch (e) { setError(e instanceof Error ? e.message : 'Your review could not be sent.'); } finally { setBusy(false); }
  }
  return <section className="customer-reviews section" id="customer-reviews">
    <div className="section-head"><div><p className="eyebrow">FROM OUR SKY GLOW COMMUNITY</p><h2>Customer Reviews <em>&amp; Photos</em></h2></div><div><p>Share your purchase, your unboxing, and your experience. Every submission is reviewed before it appears here.</p><button className="review-cta" disabled={!enabled || loading} onClick={() => { setError(''); setMessage(''); dialog.current?.showModal(); }}>Share your experience <span>✦</span></button></div></div>
    {loading ? <p role="status">Loading reviews…</p> : !enabled ? <p className="reviews-notice">Customer photo submissions are opening soon. You can browse our verified customer orders above.</p> : reviews.length ? <div className="reviews-grid">{reviews.map(review => <article className="review-card" key={review.id}><a href={review.photo_url} target="_blank" rel="noopener noreferrer"><img src={review.photo_url} alt={`Purchase photo shared by ${review.display_name}`} loading="lazy" /></a><div><div className="review-stars" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</div><p className="review-comment">{review.comment}</p><b>{review.display_name}</b>{review.verified_purchase && <span className="verified-purchase">✓ Verified Purchase</span>}<time dateTime={review.created_at}>{new Date(review.created_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' })}</time></div></article>)}</div> : <p className="reviews-notice">Be the first to share your Sky Glow experience.</p>}
    {error && !dialog.current?.open && <p role="alert">{error}</p>}
    <dialog className="review-dialog" ref={dialog} onCancel={e => { if (busy) e.preventDefault(); }}><button className="review-close" type="button" aria-label="Close review form" disabled={busy} onClick={() => dialog.current?.close()}>×</button><p className="eyebrow">YOUR EXPERIENCE MATTERS</p><h3>Share a little <em>Sky Glow</em></h3>
      {message ? <div role="status"><p>{message}</p><button className="review-cta" onClick={() => dialog.current?.close()}>Done</button></div> : <form ref={form} onSubmit={submit}>
        <label>Display name<input name="display_name" minLength={2} maxLength={60} required autoComplete="nickname" placeholder="A name you’re comfortable sharing" /></label>
        <fieldset className="rating-picker"><legend>Your rating</legend>{[1,2,3,4,5].map(n=><label key={n}><input type="radio" name="rating" value={n} checked={rating===n} onChange={()=>setRating(n)} /><span aria-hidden="true">{n <= rating ? '★' : '☆'}</span><span className="review-sr-only">{n} {n===1?'star':'stars'}</span></label>)}</fieldset>
        <label>Your experience<textarea name="comment" minLength={10} maxLength={1500} rows={4} required placeholder="Tell us about your purchase, packaging, or service…" /></label>
        <label>Purchase photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required /><small>One JPG, PNG or WebP, up to 3 MB. Cover names, addresses, phone numbers, tracking codes, and payment details before uploading.</small></label>
        <label>Order reference <span>(optional, private)</span><input name="order_reference" maxLength={100} placeholder="Helps us verify your purchase" /><small>This is only visible to Sky Glow, never on your public review.</small></label>
        <label className="review-honeypot" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
        <label className="review-consent"><input name="consent" type="checkbox" value="yes" required /><span>I own this photo and give Sky Glow permission to publish my display name, rating, comment, and photo after review. I have covered private details.</span></label>
        <p className="review-help">Your review stays private until approved. A Verified Purchase badge is added only after Sky Glow checks your order.</p>
        {error && <p role="alert" className="review-error">{error}</p>}<button className="review-cta" type="submit" disabled={busy}>{busy?'Sending…':'Submit for approval'} <span>↗</span></button>
      </form>}
    </dialog>
  </section>;
}
