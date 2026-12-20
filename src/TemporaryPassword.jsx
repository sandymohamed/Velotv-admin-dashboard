import React,{useState} from 'react';
export default function TemporaryPassword({api,role,row,close}){
  const [busy,setBusy]=useState(false),[password,setPassword]=useState(''),[error,setError]=useState(''),[copied,setCopied]=useState(false);
  async function create(){setBusy(true);setError('');setPassword('');try{const result=await api(`accounts/${role}/${row.id}/temporary-password`,{body:{}});setPassword(result.temporary_password);}catch(err){setError(err.message);}finally{setBusy(false);}}
  async function copy(){try{await navigator.clipboard.writeText(password);setCopied(true);}catch{setError('Copy was blocked. Select the password and copy it manually.');}}
  return <div className="form dialog-form"><p className="muted">Create a one-time temporary password for {row.username}. Share it with the account owner privately. The next sign-in will require a new password.</p>
    {!password&&<button className="primary" onClick={create} disabled={busy}>{busy?'Creating…':'Create temporary password'}</button>}
    {password&&<><label>Temporary password<input readOnly value={password} onFocus={event=>event.target.select()}/></label><div className="actions"><button className="secondary" onClick={copy}>{copied?'Copied':'Copy password'}</button><button className="primary" onClick={close}>Done</button></div><p className="muted">This password is shown only now. Ask the user to sign in and replace it immediately.</p></>}
    {error&&<p className="notice error" role="alert">{error}</p>}
  </div>;
}
