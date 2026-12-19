'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { adminSessionStorage, REMEMBER_KEY } from '../../../lib/admin-session';
type Row = { id: string; display_name: string; rating: number; comment: string; photo_url: string; order_reference: string; status: string; verified_purchase: boolean };
type Config = { enabled: boolean; url?: string; anon?: string };
export default function ReviewAdmin() {
  const [config,setConfig]=useState<Config|null>(null), [token,setToken]=useState(''), [rows,setRows]=useState<Row[]>([]), [error,setError]=useState(''), [busy,setBusy]=useState(false), [filter,setFilter]=useState('pending'), [notice,setNotice]=useState('');
  const client=useRef<SupabaseClient|null>(null);
  const [ready,setReady]=useState(false), [remember,setRemember]=useState(false), [settingPassword,setSettingPassword]=useState(false);
  useEffect(()=>{
    let active=true; let unsubscribe=()=>{};
    fetch('/api/reviews/access').then(r=>r.json()).then(async (data:Config)=>{
      if(!active)return; setConfig(data);
      if(!data.enabled||!data.url||!data.anon){setReady(true);return;}
      const preference=localStorage.getItem(REMEMBER_KEY)==='yes';setRemember(preference);
      const recovery=new URLSearchParams(window.location.hash.slice(1)).get('type')==='recovery';
      if(recovery)setSettingPassword(true);
      const auth=createClient(data.url,data.anon,{auth:{flowType:'implicit',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:adminSessionStorage(localStorage,sessionStorage)}});client.current=auth;
      const {data:listener}=auth.auth.onAuthStateChange((event,session)=>{
        if(!active)return;
        if(event==='PASSWORD_RECOVERY')setSettingPassword(true);
        setToken(session?.access_token||'');if(!session)setRows([]);
      });unsubscribe=()=>listener.subscription.unsubscribe();
      const {data:sessionData,error}=await auth.auth.getSession();
      if(!active)return;
      if(error)setError('Your session ended. Please sign in again.');
      setToken(sessionData.session?.access_token||'');setReady(true);
    }).catch(()=>{if(active){setError('Could not connect. Please reload this page.');setReady(true);}});
    return()=>{active=false;unsubscribe();client.current?.auth.stopAutoRefresh();};
  },[]);
  useEffect(()=>{if(token)load(token).catch(e=>setError(e.message));},[token]);
  async function load(accessToken:string) {const r=await fetch('/api/reviews/moderate',{headers:{Authorization:`Bearer ${accessToken}`}});const data=await r.json();if(!r.ok)throw new Error(data.error||'Could not load reviews.');setRows(data.reviews);}
  async function login(e:FormEvent<HTMLFormElement>){e.preventDefault();setError('');setNotice('');setBusy(true);const form=new FormData(e.currentTarget);try{
    localStorage.setItem(REMEMBER_KEY,remember?'yes':'no');
    const {error}=await client.current!.auth.signInWithPassword({email:String(form.get('email')).trim(),password:String(form.get('password'))});
    if(error)throw new Error('Could not sign in. Check your email and password, or choose Set / reset password.');
  }catch(e){setError(e instanceof Error?e.message:'Sign-in failed.');}finally{setBusy(false);}}
  async function requestPassword(email:string){setBusy(true);setError('');setNotice('');try{
    const {error}=await client.current!.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+'/admin/reviews'});
    if(error)throw new Error(error.code==='over_email_send_rate_limit'?'The email service has reached its sending limit. Please try Set / reset password again in about an hour.':error.code==='over_request_rate_limit'?'Please wait a minute before requesting another setup email.':'Could not send the setup email. Please try again later.');
    setNotice('If this email has an account, a password setup email is on its way. Open its link once to choose your password.');
  }catch(e){setError(e instanceof Error?e.message:'Could not send email.');}finally{setBusy(false);}}
  async function savePassword(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=new FormData(e.currentTarget);setError('');if(form.get('password')!==form.get('confirm')){setError('The passwords do not match.');return;}setBusy(true);try{
    const {error}=await client.current!.auth.updateUser({password:String(form.get('password'))});if(error)throw new Error(error.message);
    setSettingPassword(false);setNotice('Password saved. Next time, sign in with your email and password.');
  }catch(e){setError(e instanceof Error?e.message:'Could not save password.');}finally{setBusy(false);}}
  async function signOut(){setBusy(true);setError('');const result=await client.current!.auth.signOut({scope:'local'});if(result.error)setError('Could not sign out. Please try again.');else{setToken('');setRows([]);setSettingPassword(false);setNotice('Signed out.');}setBusy(false);}
  async function update(row:Row,status:string){if(status==='approved'&&!window.confirm('Publish this review and photo? Check that private details are covered.'))return;setBusy(true);setError('');try{const r=await fetch('/api/reviews/moderate',{method:'PATCH',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({id:row.id,status,verified_purchase:row.verified_purchase})});const data=await r.json();if(!r.ok)throw new Error(data.error);await load(token);}catch(e){setError(e instanceof Error?e.message:'Could not save.');}finally{setBusy(false);}}
  return <main className="review-admin section"><a href="/">← Back to Sky Glow</a><p className="eyebrow">SKY GLOW · PRIVATE REVIEW DESK</p><h1>Customer review approvals</h1><p>Only approved reviews appear publicly. Check order records before marking a purchase as verified.</p>{error&&<p role="alert" className="review-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!config||!ready?<p>Connecting…</p>:!config.enabled?<p>Photo submissions are not connected yet.</p>:!token?<form className="review-login" onSubmit={login}><label>Admin email<input name="email" type="email" autoComplete="username" required/></label><label>Password<input name="password" type="password" autoComplete="current-password" required/></label><label className="review-consent"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/><span>Keep me signed in on this device</span></label><button className="review-cta" disabled={busy}>{busy?'Please wait…':'Sign in'}</button><button type="button" disabled={busy} onClick={e=>{const form=e.currentTarget.form!;const email=form.elements.namedItem('email') as HTMLInputElement;if(email.reportValidity())void requestPassword(email.value);}}>Set / reset password</button><p>First time? Enter your admin email and choose Set / reset password. Email verification is only needed to set or recover your password.</p></form>:settingPassword?<form className="review-login" onSubmit={savePassword}><h2>Choose your password</h2><label>New password<input name="password" type="password" minLength={12} autoComplete="new-password" required/></label><label>Confirm password<input name="confirm" type="password" minLength={12} autoComplete="new-password" required/></label><p>Use at least 12 characters.</p><button className="review-cta" disabled={busy}>{busy?'Saving…':'Save password'}</button><button type="button" disabled={busy} onClick={signOut}>Sign out</button></form>:<><div className="review-admin-tools"><label>Show<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label><button disabled={busy} onClick={()=>load(token).catch(e=>setError(e.message))}>Refresh photos</button><button disabled={busy} onClick={signOut}>Sign out</button><button disabled={busy} onClick={()=>{setSettingPassword(true);setNotice('');}}>Change password</button></div><div className="reviews-grid">{rows.filter(r=>r.status===filter).map(row=><article className="review-card" key={row.id}><a href={row.photo_url} target="_blank" rel="noopener noreferrer"><img src={row.photo_url} alt={`Photo by ${row.display_name}`} /></a><div><b>{row.display_name} · {row.rating}/5</b><p className="review-comment">{row.comment}</p><p>Private order reference: {row.order_reference||'Not supplied'}</p><label className="review-consent"><input type="checkbox" checked={row.verified_purchase} onChange={e=>setRows(rows.map(r=>r.id===row.id?{...r,verified_purchase:e.target.checked}:r))}/><span>I matched this purchase to an order</span></label><div className="review-admin-actions"><button disabled={busy} onClick={()=>update(row,'approved')}>{row.status==='approved'?'Save approval':'Approve & publish'}</button><button disabled={busy} onClick={()=>update(row,'rejected')}>Reject / unpublish</button>{row.status!=='pending'&&<button disabled={busy} onClick={()=>update(row,'pending')}>Return to pending</button>}</div></div></article>)}</div>{!rows.some(r=>r.status===filter)&&<p>No {filter} reviews.</p>}</>}
  </main>;
}
