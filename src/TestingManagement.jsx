import React, { useCallback, useEffect, useState } from 'react';

const inputDate = date => {
  const value = new Date(date);
  value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
  return value.toISOString().slice(0,16);
};
const asIso = value => new Date(value).toISOString();
const stamp = value => { if (!value) return '—'; const text=String(value); return new Date(text.includes('T') ? text : text.replace(' ','T')+'Z').toLocaleString(); };
const Button = ({children,...props}) => <button className="secondary" {...props}>{children}</button>;

export default function TestingManagement({api,revision,onStatus}) {
  const [tab,setTab]=useState('campaigns');
  const [overview,setOverview]=useState(null);
  const [campaigns,setCampaigns]=useState([]);
  const [selected,setSelected]=useState('');
  const [devices,setDevices]=useState([]);
  const [deviceStatus,setDeviceStatus]=useState('all');
  const [activity,setActivity]=useState(null);
  const [playlists,setPlaylists]=useState([]);
  const [feedback,setFeedback]=useState([]);
  const [report,setReport]=useState(null);
  const [settingsForm,setSettingsForm]=useState(null);
  const [editingPlaylist,setEditingPlaylist]=useState(null);
  const [playlistVersions,setPlaylistVersions]=useState([]);
  const [playlistPreview,setPlaylistPreview]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [windowForm,setWindowForm]=useState({starts_at:'',ends_at:'',reason:''});
  const [campaignForm,setCampaignForm]=useState(()=>{
    const start=new Date(); const end=new Date(Date.now()+21*86400000);
    return {name:'',description:'',starts_at:inputDate(start),ends_at:inputDate(end),max_devices:20,auto_enrollment:true,auto_activation:true,detailed_tracking:true,status:'draft',default_demo_playlist_id:''};
  });
  const [playlistForm,setPlaylistForm]=useState({name:'',description:'',change_note:'Initial version',playlist_json:'{\n  "name": "VeloTV Demo",\n  "type": "m3u",\n  "m3uUrl": "https://your-demo-playlist.m3u"\n}'});

  const load=useCallback(async()=>{
    setError('');
    try{
      const [o,c,p,f]=await Promise.all([
        api('testing/overview'),api('testing/campaigns'),api('testing/playlists'),api('testing/feedback')
      ]);
      setOverview(o.totals);setCampaigns(c.campaigns);setPlaylists(p.playlists);setFeedback(f.feedback);
      if(!selected && c.campaigns[0])setSelected(String(c.campaigns[0].id));
    }catch(e){setError(e.message);}
  },[api,selected]);
  useEffect(()=>{void load();},[load,revision]);
  useEffect(()=>{
    if(!selected)return;
    let live=true;
    api('testing/campaigns/'+selected+'/devices?status='+deviceStatus)
      .then(r=>{if(live)setDevices(r.devices);})
      .catch(e=>{if(live)setError(e.message);});
    return()=>{live=false;};
  },[api,selected,deviceStatus,revision]);

  useEffect(()=>{
    if(!current) return;
    setSettingsForm({max_devices:current.max_devices,auto_enrollment:Boolean(current.auto_enrollment),auto_activation:Boolean(current.auto_activation),detailed_tracking:Boolean(current.detailed_tracking),status:current.status,default_demo_playlist_id:current.default_demo_playlist_id??''});
  },[selected,campaigns]);
  useEffect(()=>{
    if(tab!=='reports'||!selected)return;
    let live=true;
    api('testing/campaigns/'+selected+'/report').then(r=>{if(live)setReport(r);}).catch(e=>{if(live)setError(e.message);});
    return()=>{live=false;};
  },[api,tab,selected,revision]);
  async function run(action){
    setBusy(true);setError('');
    try{await action();await load();onStatus?.('Testing Management updated.');}
    catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  async function createCampaign(e){
    e.preventDefault();
    const body={...campaignForm,starts_at:asIso(campaignForm.starts_at),ends_at:asIso(campaignForm.ends_at),max_devices:Number(campaignForm.max_devices),default_demo_playlist_id:campaignForm.default_demo_playlist_id?Number(campaignForm.default_demo_playlist_id):null};
    await run(async()=>{const r=await api('testing/campaigns',{method:'POST',body});setSelected(String(r.id));setTab('devices');});
  }
  async function addWindow(e){
    e.preventDefault();
    await run(()=>api('testing/campaigns/'+selected+'/windows',{method:'POST',body:{...windowForm,starts_at:asIso(windowForm.starts_at),ends_at:asIso(windowForm.ends_at)}}));
    setWindowForm({starts_at:'',ends_at:'',reason:''});
  }
  async function createPlaylist(e){
    e.preventDefault();
    let playlist_json;
    try{playlist_json=JSON.parse(playlistForm.playlist_json);}catch{return setError('Playlist JSON is invalid.');}
    if(!playlist_json || Array.isArray(playlist_json) || typeof playlist_json!=='object')return setError('Playlist data must be a JSON object.');
    await run(()=>api(editingPlaylist ? 'testing/playlists/'+editingPlaylist : 'testing/playlists',{method:editingPlaylist ? 'PATCH' : 'POST',body:{...playlistForm,playlist_json}}));
    setEditingPlaylist(null);
    setPlaylistForm({name:'',description:'',change_note:'Initial version',playlist_json:'{\n  "name": "VeloTV Demo",\n  "type": "m3u",\n  "m3uUrl": "https://your-demo-playlist.m3u"\n}'});
  }
  async function decide(id,action){await run(()=>api('testing/devices/'+id+'/decision',{method:'POST',body:{action,notes:''}}));}
  async function showActivity(id){
    try{setActivity({id,loading:true});const result=await api('testing/devices/'+id+'/activity');setActivity({id,...result});}
    catch(e){setError(e.message);setActivity(null);}
  }
  async function updateFeedback(item,status,extra={}){
    await run(()=>api('testing/feedback/'+item.id,{method:'PATCH',body:{status,fixed_version:extra.fixed_version??item.fixed_version??null,admin_response:extra.admin_response??item.admin_response??''}}));
  }
  async function editPlaylist(item){
    try{const result=await api('testing/playlists/'+item.id);const p=result.playlist;setEditingPlaylist(item.id);setPlaylistForm({name:p.name,description:p.description,change_note:'Updated version',playlist_json:JSON.stringify(p.playlist_json,null,2)});setPlaylistVersions(result.versions||[]);setTab('demo-playlists');setError('');}catch(e){setError(e.message);}
  }
  async function previewPlaylist(item){
    try{const result=await api('testing/playlists/'+item.id);setPlaylistPreview(result);setPlaylistVersions(result.versions||[]);}catch(e){setError(e.message);}
  }
  async function rollbackPlaylist(id,version){await run(()=>api('testing/playlists/'+id+'/rollback',{method:'POST',body:{version,change_note:'Admin rollback'}}));setPlaylistPreview(null);}
  const current=campaigns.find(x=>String(x.id)===String(selected));

  return <section className="panel section testing-management">
    <div className="metrics admin-metrics">
      {[['Campaigns',overview?.campaigns],['Active devices',overview?.active_devices],['Pending approval',overview?.pending_devices],['Active today',overview?.active_today],['Open feedback',overview?.open_feedback]].map(([label,value])=><div className="panel metric" key={label}><p>{label}</p><strong>{Number(value||0).toLocaleString()}</strong></div>)}
    </div>
    <div className="toolbar testing-tabs">
      {['campaigns','devices','demo-playlists','reports','settings','feedback'].map(x=><Button key={x} aria-pressed={tab===x} onClick={()=>{setTab(x);setActivity(null);}}>{x.replaceAll('-',' ')}</Button>)}
      <Button onClick={()=>void load()} disabled={busy}>Refresh</Button>
    </div>
    {error&&<p role="alert" className="notice error">{error}</p>}
    {tab==='campaigns'&&<>
      <h2>Testing campaigns</h2>
      <form className="form testing-form" onSubmit={createCampaign}>
        <label>Campaign name<input required minLength="2" maxLength="120" value={campaignForm.name} onChange={e=>setCampaignForm(v=>({...v,name:e.target.value}))}/></label>
        <label>Description<input maxLength="1000" value={campaignForm.description} onChange={e=>setCampaignForm(v=>({...v,description:e.target.value}))}/></label>
        <div className="form-row">
          <label>Start date<input type="datetime-local" required value={campaignForm.starts_at} onChange={e=>setCampaignForm(v=>({...v,starts_at:e.target.value}))}/></label>
          <label>End date<input type="datetime-local" required value={campaignForm.ends_at} onChange={e=>setCampaignForm(v=>({...v,ends_at:e.target.value}))}/></label>
          <label>Maximum devices (minimum 20)<input type="number" min="20" max="100000" value={campaignForm.max_devices} onChange={e=>setCampaignForm(v=>({...v,max_devices:e.target.value}))}/></label>
        </div>
        <div className="form-row">
          {['auto_enrollment','auto_activation','detailed_tracking'].map((key,i)=><label className="check" key={key}><input type="checkbox" checked={campaignForm[key]} onChange={e=>setCampaignForm(v=>({...v,[key]:e.target.checked}))}/>{['Automatic enrollment','Automatic activation','Detailed activity tracking'][i]}</label>)}
          <label>Default demo playlist<select value={campaignForm.default_demo_playlist_id} onChange={e=>setCampaignForm(v=>({...v,default_demo_playlist_id:e.target.value}))}><option value="">No demo playlist selected</option>{playlists.filter(p=>p.status==='published').map(p=><option key={p.id} value={p.id}>{p.name} · v{p.version}</option>)}</select></label>
          <label>Status<select value={campaignForm.status} onChange={e=>setCampaignForm(v=>({...v,status:e.target.value}))}><option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option></select></label>
        </div>
        <button className="primary" disabled={busy}>Create campaign</button>
      </form>
      <Table headers={['Campaign','Period','Capacity','Enrolled','Active','Pending','Status','Manage']} rows={campaigns.map(c=><tr key={c.id}>
        <td><strong>{c.name}</strong><small>{c.description}</small></td><td>{stamp(c.starts_at)} – {stamp(c.ends_at)}</td>
        <td>{c.max_devices}</td><td>{c.enrolled_devices}</td><td>{c.active_devices}</td><td>{c.pending_devices}</td><td><span className={'state state-'+c.status}>{c.status}</span></td>
        <td><div className="row-actions"><Button onClick={()=>{setSelected(String(c.id));setTab('devices');}}>Devices</Button>
          <Button disabled={busy} onClick={()=>void run(()=>api('testing/campaigns/'+c.id,{method:'PATCH',body:{status:c.status==='active'?'paused':'active'}}))}>{c.status==='active'?'Pause':'Activate'}</Button></div></td>
      </tr>)}/>

      {current&&<div className="testing-periods"><h3>Additional testing periods · {current.name}</h3>
        <p className="muted">Each added period is retained in history and can be scheduled for a future date.</p>
        <form className="form" onSubmit={addWindow}>
          <div className="form-row">
            <label>Start<input type="datetime-local" required value={windowForm.starts_at} onChange={e=>setWindowForm(v=>({...v,starts_at:e.target.value}))}/></label>
            <label>End<input type="datetime-local" required value={windowForm.ends_at} onChange={e=>setWindowForm(v=>({...v,ends_at:e.target.value}))}/></label>
            <label>Reason<input maxLength="500" value={windowForm.reason} onChange={e=>setWindowForm(v=>({...v,reason:e.target.value}))}/></label>
          </div><button className="secondary" disabled={busy}>Add future period</button>
        </form>
      </div>}
    </>}
    {tab==='devices'&&<>
      <div className="toolbar"><label>Campaign<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose campaign</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Status<select value={deviceStatus} onChange={e=>setDeviceStatus(e.target.value)}>{['all','pending','active','rejected','completed'].map(s=><option key={s}>{s}</option>)}</select></label></div>
      <Table headers={['Device reference','App version','Platform','Status','Enrolled','Last seen','Last playback','Last error','Actions']} rows={devices.map(d=><tr key={d.id}>
        <td>{d.device_ref}</td><td>{d.app_version||'—'}</td><td>{d.platform}</td><td>{d.status}</td><td>{stamp(d.enrolled_at)}</td><td>{stamp(d.last_seen_at)}</td><td>{stamp(d.last_playback_at)}</td><td>{stamp(d.last_error_at)}</td>
        <td><div className="row-actions"><Button onClick={()=>void showActivity(d.id)}>Activity</Button><Button disabled={busy} onClick={()=>void run(()=>api('testing/devices/'+d.id+'/resync',{method:'POST',body:{}}))}>Resync demo</Button>{d.status==='pending'&&<><Button disabled={busy} onClick={()=>void decide(d.id,'approve')}>Approve</Button><Button disabled={busy} onClick={()=>void decide(d.id,'reject')}>Reject</Button></>}</div></td>
      </tr>)}/>
      {activity&&<div className="testing-periods"><div className="section-head"><h3>Device activity · #{activity.id}</h3><Button onClick={()=>setActivity(null)}>Close</Button></div>
        {activity.loading?'Loading activity…':<>
          <h4>Daily activity (last 90 days)</h4>
          <Table headers={['Date','App opened','Playlist loaded','Playback started','Completed','Errors']} rows={(activity.daily||[]).map(x=><tr key={x.id}><td>{x.activity_date?.slice(0,10)}</td><td>{x.app_opened?'Yes':'No'}</td><td>{x.playlist_loaded?'Yes':'No'}</td><td>{x.playback_started?'Yes':'No'}</td><td>{x.playback_completed?'Yes':'No'}</td><td>{x.playback_errors}</td></tr>)}/>
          <h4>Recent events</h4><Table headers={['Event','Occurred','Details']} rows={(activity.events||[]).map((x,i)=><tr key={i}><td>{x.event_type}</td><td>{stamp(x.occurred_at)}</td><td><code>{JSON.stringify(x.event_data||{})}</code></td></tr>)}/>
        </>}
      </div>}
    </>}
    {tab==='demo-playlists'&&<>
      <h2>Demo playlists</h2><p className="muted">Create and version server-managed test data. Publishing a new version makes it available through the testing status endpoint without an APK update.</p>
      <form className="form testing-form" onSubmit={createPlaylist}>
        <label>Name<input required minLength="2" maxLength="120" value={playlistForm.name} onChange={e=>setPlaylistForm(v=>({...v,name:e.target.value}))}/></label>
        <label>Description<input maxLength="500" value={playlistForm.description} onChange={e=>setPlaylistForm(v=>({...v,description:e.target.value}))}/></label>
        <label>Change note<input maxLength="500" value={playlistForm.change_note} onChange={e=>setPlaylistForm(v=>({...v,change_note:e.target.value}))}/></label>
        <label>Playlist JSON<textarea rows="9" spellCheck="false" value={playlistForm.playlist_json} onChange={e=>setPlaylistForm(v=>({...v,playlist_json:e.target.value}))}/></label>
        <button className="primary" disabled={busy}>{editingPlaylist?'Save new version':'Create demo playlist'}</button>
      </form>
      <Table headers={['Name','Version','Status','Updated','Actions']} rows={playlists.map(p=><tr key={p.id}><td><strong>{p.name}</strong><small>{p.description}</small></td><td>{p.version}</td><td>{p.status}</td><td>{stamp(p.updated_at)}</td><td><div className="row-actions">
        <Button onClick={()=>void editPlaylist(p)}>Edit</Button><Button onClick={()=>void previewPlaylist(p)}>Preview / versions</Button><Button disabled={busy||p.status==='published'} onClick={()=>void run(()=>api('testing/playlists/'+p.id+'/publish',{method:'POST',body:{}}))}>Publish</Button>
      </div></td></tr>)}/>
    </>}
    {playlistPreview&&<div className="testing-periods"><div className="section-head"><h3>{playlistPreview.playlist.name} · version history</h3><Button onClick={()=>setPlaylistPreview(null)}>Close</Button></div><pre>{JSON.stringify(playlistPreview.playlist.playlist_json,null,2)}</pre><Table headers={['Version','Change note','Created','Rollback']} rows={playlistVersions.map(v=><tr key={v.version}><td>{v.version}</td><td>{v.change_note}</td><td>{stamp(v.created_at)}</td><td><Button disabled={busy||v.version===playlistPreview.playlist.version} onClick={()=>void rollbackPlaylist(playlistPreview.playlist.id,v.version)}>Rollback to this version</Button></td></tr>)}/></div>}
    {tab==='reports'&&<>
      <div className="toolbar"><label>Campaign<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose campaign</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
      <h2>Daily testing report</h2>
      <Table headers={['Date (UTC)','Devices active','App opened','Playlist loaded','Playback started','Completed','Errors']} rows={(report?.daily||[]).map(x=><tr key={String(x.activity_date)}><td>{String(x.activity_date).slice(0,10)}</td><td>{x.devices}</td><td>{x.app_opened}</td><td>{x.playlist_loaded}</td><td>{x.playback_started}</td><td>{x.playback_completed}</td><td>{x.playback_errors}</td></tr>)}/>
      <h3>Event totals</h3><Table headers={['Event','Count']} rows={(report?.events||[]).map(x=><tr key={x.event_type}><td>{x.event_type}</td><td>{x.total}</td></tr>)}/>
    </>}
    {tab==='settings'&&<>
      <div className="toolbar"><label>Campaign<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose campaign</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
      {current&&settingsForm&&<form className="form testing-form" onSubmit={e=>{e.preventDefault();void run(()=>api('testing/campaigns/'+selected,{method:'PATCH',body:{...settingsForm,max_devices:Number(settingsForm.max_devices),default_demo_playlist_id:settingsForm.default_demo_playlist_id?Number(settingsForm.default_demo_playlist_id):null}}));}}>
        <h2>Campaign settings · {current.name}</h2>
        <label>Maximum devices (minimum 20)<input type="number" min="20" max="100000" value={settingsForm.max_devices} onChange={e=>setSettingsForm(v=>({...v,max_devices:e.target.value}))}/></label>
        <label>Default published demo playlist<select value={settingsForm.default_demo_playlist_id} onChange={e=>setSettingsForm(v=>({...v,default_demo_playlist_id:e.target.value}))}><option value="">None</option>{playlists.filter(p=>p.status==='published').map(p=><option key={p.id} value={p.id}>{p.name} · v{p.version}</option>)}</select></label>
        {['auto_enrollment','auto_activation','detailed_tracking'].map((key,i)=><label className="check" key={key}><input type="checkbox" checked={settingsForm[key]} onChange={e=>setSettingsForm(v=>({...v,[key]:e.target.checked}))}/>{['Automatic enrollment','Automatic activation','Detailed tracking'][i]}</label>)}
        <label>Status<select value={settingsForm.status} onChange={e=>setSettingsForm(v=>({...v,status:e.target.value}))}><option value="draft">Draft</option><option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option></select></label>
        <button className="primary" disabled={busy}>Save settings</button>
      </form>}
    </>}
    {tab==='feedback'&&<>
      <h2>Tester feedback</h2>
      <Table headers={['Date','Device','Campaign','Category','Issue','Severity','Status','Update']} rows={feedback.map(f=><tr key={f.id}>
        <td>{stamp(f.created_at)}</td><td>{f.device_ref}</td><td>{f.campaign}</td><td>{f.category}</td><td><strong>{f.title}</strong><small>{f.description}</small></td><td>{f.severity}</td>
        <td><select value={f.status} onChange={e=>{const status=e.target.value;void updateFeedback(f,status);}}>{['new','investigating','fixed','wont_fix'].map(s=><option key={s}>{s}</option>)}</select></td>
        <td>{f.fixed_version||'—'}</td></tr>)}/>
    </>}
  </section>;
}

function Table({headers,rows}) {
  return rows.length?<div className="table-scroll" role="region" tabIndex={0}><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows}</tbody></table></div>:<p className="table-message">No records found.</p>;
}
