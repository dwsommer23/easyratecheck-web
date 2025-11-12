import React, { useMemo, useState, useEffect } from "react";
import { CheckCircle2, Home, ChevronRight, ShieldCheck, Users, LogIn, LogOut, PlusCircle, ClipboardList, Settings, Download, DollarSign, FileEdit, Link as LinkIcon, Network, Ban, Mail, Building2 } from "lucide-react";

const DEFAULT_RATES = [
  { type: "30-Year Fixed", rate: 6.70, apr: 6.85 },
  { type: "15-Year Fixed", rate: 6.05, apr: 6.20 },
  { type: "5/1 ARM", rate: 6.30, apr: 7.10 },
  { type: "FHA 30-Year", rate: 6.45, apr: 7.05 },
];

const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const token = () => `tok_${Math.random().toString(36).slice(2,8)}`;

function distributeLead(lead, partners, maxRecipients=5){
  const {purpose, zip=""} = lead;
  const eligible = partners.filter(p=>{
    if(!p.active) return false;
    const t = p.targets||{};
    const okPurpose = !t.purposes?.length || t.purposes.includes(purpose);
    const okZip = !t.zips?.length || t.zips.some(pref=>zip.startsWith(pref));
    return okPurpose && okZip;
  });
  const sorted = eligible.sort((a,b)=>(a.assignedCount||0)-(b.assignedCount||0));
  return sorted.slice(0, Math.min(maxRecipients,sorted.length)).map(p=>p.id);
}
function isDuplicate(leads, {email,phone}, days=30){
  const cutoff = Date.now()-days*86400000;
  const key = `${(email||'').toLowerCase()}|${(phone||'').replace(/\D/g,'')}`;
  return leads.some(l=>`${(l.email||'').toLowerCase()}|${(l.phone||'').replace(/\D/g,'')}`===key && new Date(l.createdAt).getTime()>=cutoff);
}
function isSuppressed(list,{email,phone}){
  const e=(email||'').toLowerCase(); const p=(phone||'').replace(/\D/g,'');
  return list.some(s=>(s.email&&s.email.toLowerCase()===e)||(s.phone&&s.phone.replace(/\D/g,'')===p));
}
function toCSV(rows){
  if(!rows.length) return "";
  const headers=Object.keys(rows[0]);
  const esc=v=>`"${String(v??'').replaceAll('"','""')}"`;
  return [headers.join(','),...rows.map(r=>headers.map(h=>esc(r[h])).join(','))].join('\n');
}

const RateTable = ({ rates, onEdit }) => (
  <div style={{overflowX:'auto', marginTop:16}}>
    <table className="min-w-full text-sm" style={{width:'100%', border:'1px solid #e5e7eb'}}>
      <thead style={{background:'#f1f5f9'}}>
        <tr>
          <th className="p-3" style={{textAlign:'left', padding:12}}>Loan Type</th>
          <th className="p-3" style={{textAlign:'left', padding:12}}>Avg. Rate</th>
          <th className="p-3" style={{textAlign:'left', padding:12}}>Avg. APR</th>
          {onEdit && <th className="p-3" style={{textAlign:'right', padding:12}}>Edit</th>}
        </tr>
      </thead>
      <tbody>
        {rates.map((r,i)=>(
          <tr key={i} style={{borderTop:'1px solid #e5e7eb'}}>
            <td className="p-3" style={{padding:12}}>{r.type}</td>
            <td className="p-3" style={{padding:12}}>{Number(r.rate).toFixed(2)}%</td>
            <td className="p-3" style={{padding:12}}>{Number(r.apr).toFixed(2)}%</td>
            {onEdit && (
              <td className="p-3" style={{padding:12, textAlign:'right'}}>
                <button onClick={()=>onEdit(i)} className="small" style={{color:'#065f46'}}>Edit</button>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
    <p className="small" style={{textAlign:'center', marginTop:8}}>Source: aggregated lender data. Not a loan offer.</p>
  </div>
);

const Field = ({label,children,required}) => (
  <label style={{display:'block'}}>
    <span className="small" style={{display:'block', fontWeight:600, color:'#374151'}}>
      {label}{required && <span style={{color:'#ef4444'}}> *</span>}
    </span>
    <div style={{marginTop:6}}>{children}</div>
  </label>
);

function Tab({active, onClick, children}){
  return <button className={`tab ${active?'active':''}`} onClick={onClick}>{children}</button>
}

export default function App(){
  const [tab,setTab] = useState("market");
  const [rates,setRates] = useState(load("erc.rates", DEFAULT_RATES));
  const [partners,setPartners] = useState(load("erc.partners",[
    { id:1, name:"GreenTree Mortgage", email:"quotes@greentree.com", token:token(), active:true, pricePerLead:35, webhook:"https://greentree.com/webhook", targets:{ zips:["48"], purposes:["Purchase"] } },
    { id:2, name:"Summit Home Loans", email:"contact@summithomeloans.com", token:token(), active:true, pricePerLead:30, webhook:"https://summithomeloans.com/webhook", targets:{ zips:["48","49"], purposes:["Purchase","Refinance"] } },
    { id:3, name:"Lighthouse Funding", email:"info@lighthousefunding.com", token:token(), active:true, pricePerLead:25, webhook:"", targets:{ zips:[], purposes:[] } },
  ]));
  const [deliveries,setDeliveries] = useState(load("erc.deliveries", []));
  const [leads,setLeads] = useState(load("erc.leads", []));
  const [settings,setSettings] = useState(load("erc.settings", { maxRecipients:5 }));
  const [suppression,setSuppression] = useState(load("erc.suppression", []));
  const [auth,setAuth] = useState(load("erc.auth",{ token:"", id:null }));

  useEffect(()=>save("erc.rates",rates),[rates]);
  useEffect(()=>save("erc.partners",partners),[partners]);
  useEffect(()=>save("erc.deliveries",deliveries),[deliveries]);
  useEffect(()=>save("erc.leads",leads),[leads]);
  useEffect(()=>save("erc.settings",settings),[settings]);
  useEffect(()=>save("erc.suppression",suppression),[suppression]);
  useEffect(()=>save("erc.auth",auth),[auth]);

  // Simple tests in console
  useEffect(()=>{
    const selected = distributeLead({purpose:'Purchase',zip:'48124'}, partners, 5);
    console.log("Test selection (<=5 ids):", selected);
  },[]);

  // Lead Form
  const [form,setForm] = useState({ firstName:"", lastName:"", email:"", phone:"", purpose:"Purchase", loanAmount:"", zip:"", consent:false, honey:"" });
  const [submitState,setSubmitState] = useState({ ok:false, matchedIds:[], message:"" });
  const upd = k => e => setForm(f=>({...f,[k]: e.target.type==='checkbox'? e.target.checked : e.target.value }));

  function submitLead(e){
    e.preventDefault();
    if(form.honey) return alert("Submission blocked.");
    if(!form.firstName||!form.lastName||!form.email||!form.phone) return alert("Please complete contact fields");
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) return alert("Please enter a valid email");
    if(!form.consent) return alert("Please agree to be contacted by matched lenders.");
    if(isSuppressed(suppression,form)) { setSubmitState({ ok:false, matchedIds:[], message:"We can’t process this request right now."}); return; }

    if(isDuplicate(leads,form,30)){
      setSubmitState({ ok:false, matchedIds:[], message:"Looks like we already received your info recently. We’ll re‑share with your matched lenders." });
      return;
    }
    const id = Date.now();
    const lead = { id, createdAt:new Date().toISOString(), status:'new', notes:'', ...form };
    const selected = distributeLead(lead, partners.map(p=>({...p, assignedCount: deliveries.filter(d=>d.partnerId===p.id).length})), settings.maxRecipients||5);
    const newDeliveries = selected.map(pid => ({ leadId:id, partnerId:pid, createdAt:new Date().toISOString(), status:'sent', attempts:1 }));
    setLeads(ls=>[lead,...ls]);
    setDeliveries(ds=>[...newDeliveries,...ds]);
    setSubmitState({ ok:true, matchedIds:selected, message:"" });
  }

  const matchedPartners = useMemo(()=> partners.filter(p=> submitState.matchedIds.includes(p.id)), [partners, submitState.matchedIds]);

  // Partner auth
  function portalLogin(e){
    e.preventDefault();
    const t = new FormData(e.currentTarget).get("token");
    const m = partners.find(p=>p.token===t);
    if(!m) return alert("Invalid token");
    setAuth({ token:t, id:m.id });
  }
  function portalLogout(){ setAuth({ token:"", id:null }); }
  function registerPartner(e){
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = fd.get("name"); const email = fd.get("email");
    const zips = (fd.get("zips")||"").split(",").map(s=>s.trim()).filter(Boolean);
    const pricePerLead = Number(fd.get("ppl"))||25;
    const webhook = (fd.get("webhook")||"").trim();
    const purposes = Array.from(e.currentTarget.querySelectorAll("input[name=purp]:checked")).map(i=>i.value);
    const id = Math.max(0,...partners.map(p=>p.id))+1;
    const p = { id, name, email, token:token(), active:true, pricePerLead, webhook, targets:{ zips, purposes } };
    setPartners(ps=>[p,...ps]);
    alert("Partner created. Save your API token: "+p.token);
  }

  // Partner views
  function setLeadStatus(leadId,status){ setLeads(ls=>ls.map(l=>l.id===leadId?{...l,status}:l)); }
  function setLeadNotes(leadId,notes){ setLeads(ls=>ls.map(l=>l.id===leadId?{...l,notes}:l)); }
  const myLeads = useMemo(()=>{
    if(!auth.id) return [];
    const ids = deliveries.filter(d=>d.partnerId===auth.id).map(d=>d.leadId);
    return leads.filter(l=>ids.includes(l.id));
  },[auth.id,deliveries,leads]);
  const thisMonth = new Date().toISOString().slice(0,7);
  const myPartner = partners.find(p=>p.id===auth.id);
  const myDeliveriesThisMonth = useMemo(()=> deliveries.filter(d=> auth.id && d.partnerId===auth.id && d.createdAt.startsWith(thisMonth)), [deliveries, auth.id, thisMonth]);
  const myEstBill = (myPartner?.pricePerLead||0) * myDeliveriesThisMonth.length;
  function exportMyLeadsCSV(){
    const rows = myLeads.map(l=>({id:l.id,firstName:l.firstName,lastName:l.lastName,email:l.email,phone:l.phone,purpose:l.purpose,loanAmount:l.loanAmount,zip:l.zip,status:l.status,notes:l.notes,createdAt:l.createdAt}));
    const csv = toCSV(rows); const blob = new Blob([csv],{type:'text/csv'}); const url=URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download=`leads_partner_${auth.id}.csv`; a.click(); URL.revokeObjectURL(url);
  }

  // Admin helpers
  const [adminKey,setAdminKey] = useState(load("erc.adminKey",""));
  useEffect(()=>save("erc.adminKey",adminKey),[adminKey]);
  const isAdmin = adminKey==="letmein";
  function updateRate(i,next){ setRates(rs=>rs.map((r,idx)=>idx===i?next:r)); }
  function exportDeliveriesCSV(){
    const rows = deliveries.map(d=>({leadId:d.leadId,partnerId:d.partnerId,status:d.status,attempts:d.attempts||0,createdAt:d.createdAt}));
    const csv = toCSV(rows); const blob = new Blob([csv],{type:'text/csv'}); const url=URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download=`deliveries_${new Date().toISOString().slice(0,10)}.csv`; a.click(); URL.revokeObjectURL(url);
  }
  function addSuppression(e){
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email=(fd.get('s_email')||'').toString().trim();
    const phone=(fd.get('s_phone')||'').toString().trim();
    if(!email && !phone) return alert('Enter email or phone');
    setSuppression(s=>[{email:email||undefined, phone:phone||undefined}, ...s.filter(x=>(email&&x.email!==email)||(phone&&x.phone!==phone))]);
    e.currentTarget.reset();
  }
  function removeSupp(idx){ setSuppression(s=>s.filter((_,i)=>i!==idx)); }

  return (
    <div style={{minHeight:'100vh', background:'linear-gradient(#f8fafc,#fff)'}}>
      {/* TOP BAR */}
      <header style={{position:'sticky', top:0, zIndex:30, backdropFilter:'blur(6px)', background:'rgba(255,255,255,0.85)', borderBottom:'1px solid #e5e7eb'}}>
        <div className="container" style={{display:'flex', alignItems:'center', justifyContent:'space-between', padding:'12px 16px'}}>
          <div style={{display:'flex', gap:8, alignItems:'center'}}>
            <div style={{width:36,height:36,borderRadius:12,background:'#059669',display:'grid',placeItems:'center',color:'#fff',fontWeight:700}}>ER</div>
            <div>
              <div style={{fontWeight:600,lineHeight:1}}>EasyRateCheck</div>
              <div className="small" style={{lineHeight:1}}>Unbiased Rates • Lender Marketplace</div>
            </div>
          </div>
          <div style={{display:'flex', gap:8, alignItems:'center'}}>
            <div style={{display:'flex', gap:8}}>
              <Tab active={tab==='market'} onClick={()=>setTab('market')}><ShieldCheck size={14}/> Marketplace</Tab>
              <Tab active={tab==='portal'} onClick={()=>setTab('portal')}><Users size={14}/> Partner Portal</Tab>
              <Tab active={tab==='admin'} onClick={()=>setTab('admin')}><Settings size={14}/> Admin</Tab>
            </div>
          </div>
        </div>
      </header>

      {/* CONTENT */}
      {tab==='market' ? (
        <section className="container" style={{padding:'48px 16px', display:'grid', gap:48, gridTemplateColumns:'repeat(1,minmax(0,1fr))'}}>
          {/* Info */}
          <div>
            <span className="badge"><ShieldCheck size={14}/> Independent & advertiser-supported</span>
            <h1 style={{marginTop:16, fontSize:40, fontWeight:800, lineHeight:1.1}}>Compare mortgage quotes in minutes.</h1>
            <p style={{marginTop:16, color:'#4b5563', maxWidth:680}}>See national averages, then share your info once and let up to <strong>{settings.maxRecipients}</strong> vetted lenders compete for your business. We’re not a lender; we connect you with them.</p>
            <RateTable rates={rates} />
          </div>

          {/* Lead form */}
          <div className="card">
            {!submitState.ok ? (
              <form onSubmit={submitLead} style={{display:'grid', gap:12}}>
                <h3 style={{fontSize:18, fontWeight:700, display:'flex', alignItems:'center', gap:8}}><Home size={18}/> Get personalized quotes</h3>
                <Field label="First name" required><input value={form.firstName} onChange={upd('firstName')} className="input" style={{width:'100%',border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} /></Field>
                <Field label="Last name" required><input value={form.lastName} onChange={upd('lastName')} className="input" style={{width:'100%',border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} /></Field>
                <Field label="Email" required><input type="email" value={form.email} onChange={upd('email')} className="input" style={{width:'100%',border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} /></Field>
                <Field label="Phone" required><input type="tel" value={form.phone} onChange={upd('phone')} className="input" style={{width:'100%',border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} /></Field>
                <Field label="Purpose">
                  <select value={form.purpose} onChange={upd('purpose')} style={{width:'100%',border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}}>
                    <option>Purchase</option><option>Refinance</option><option>Cash-Out Refi</option>
                  </select>
                </Field>
                <Field label="Approx. loan amount ($)"><input value={form.loanAmount} onChange={upd('loanAmount')} style={{width:'100%',border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} /></Field>
                <Field label="ZIP code"><input value={form.zip} onChange={upd('zip')} placeholder="48124" style={{width:'100%',border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} /></Field>
                <input className="hidden" tabIndex={-1} autoComplete="off" value={form.honey} onChange={upd("honey")} placeholder="Don’t fill this out" style={{display:'none'}} />
                <label className="small" style={{display:'flex', gap:8}}>
                  <input type="checkbox" checked={form.consent} onChange={upd('consent')} />
                  <span>By submitting, you agree that EasyRateCheck may share your information with up to {settings.maxRecipients} matched lenders who may contact you at the number provided, including via autodialer/text. Consent not required to obtain services.</span>
                </label>
                <button className="btn">Compare lender offers <ChevronRight size={18}/></button>
                {submitState.message && <div className="small" style={{background:'#fffbeb',border:'1px solid #fde68a',padding:8,borderRadius:12}}>{submitState.message}</div>}
              </form>
            ) : (
              <div style={{textAlign:'center', padding:'24px 0'}}>
                <CheckCircle2 size={48} color="#059669" style={{margin:'0 auto'}} />
                <h3 style={{marginTop:12,fontSize:22,fontWeight:800}}>Thanks! You’re matched.</h3>
                <p className="small" style={{marginTop:8}}>We shared your info with these lenders (up to {settings.maxRecipients}):</p>
                <div style={{marginTop:16, display:'grid', gap:12}}>
                  {matchedPartners.length ? matchedPartners.map(p=>(
                    <div key={p.id} className="card" style={{padding:12}}>
                      <div style={{fontWeight:600}}>{p.name}</div>
                      <div className="small">{p.email}</div>
                      <div className="small">${p.pricePerLead||25}/lead</div>
                    </div>
                  )) : <div className="small">No eligible lenders yet. Add some in the Partner Portal tab.</div>}
                </div>
              </div>
            )}
          </div>
        </section>
      ) : tab==='portal' ? (
        <section className="container" style={{padding:'48px 16px', display:'grid', gap:48, gridTemplateColumns:'repeat(1,minmax(0,1fr))'}}>
          <div className="card">
            <h2 style={{fontSize:24,fontWeight:800,display:'flex',alignItems:'center',gap:8}}><Users size={20}/> Partner Portal</h2>
            {!auth.id ? (
              <>
                <h3 style={{marginTop:12,fontWeight:700,display:'flex',gap:8,alignItems:'center'}}><LogIn size={16}/> Login</h3>
                <form onSubmit={portalLogin} style={{marginTop:8, display:'flex', gap:8}}>
                  <input name="token" placeholder="Paste your API token" style={{flex:1,border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} />
                  <button className="btn secondary" type="submit">Login</button>
                </form>

                <h3 style={{marginTop:16,fontWeight:700,display:'flex',gap:8,alignItems:'center'}}><PlusCircle size={16}/> Register as a Lender/Broker</h3>
                <form onSubmit={registerPartner} style={{marginTop:8, display:'grid', gap:10}}>
                  <input name="name" placeholder="Company name" required style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} />
                  <input name="email" placeholder="Contact email" required style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} />
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                    <input name="zips" placeholder="Target ZIP prefixes (e.g. 48,49)" style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} />
                    <input name="ppl" placeholder="$ per lead (e.g. 35)" style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} />
                  </div>
                  <input name="webhook" placeholder="Webhook URL (https://...)" style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} />
                  <div className="small">Target purposes:</div>
                  <div style={{display:'flex',flexWrap:'wrap',gap:12}}>
                    {['Purchase','Refinance','Cash-Out Refi'].map(v=>(
                      <label key={v} style={{display:'flex',alignItems:'center',gap:6}}><input type="checkbox" name="purp" value={v}/> {v}</label>
                    ))}
                  </div>
                  <button className="btn" type="submit">Create Partner <ChevronRight size={18}/></button>
                </form>
              </>
            ) : (
              <>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                  <div>
                    <div className="small">Logged in as</div>
                    <div style={{fontWeight:600}}>{partners.find(p=>p.id===auth.id)?.name}</div>
                    <div className="small">Token: {auth.token}</div>
                    {myPartner?.webhook ? (
                      <div className="small" style={{display:'flex',gap:6,alignItems:'center'}}><Network size={12}/> Webhook: {myPartner.webhook}</div>
                    ) : (
                      <div className="small" style={{display:'flex',gap:6,alignItems:'center',color:'#92400e'}}><Network size={12}/> No webhook — leads visible in portal only</div>
                    )}
                  </div>
                  <button className="btn secondary" onClick={portalLogout}><LogOut size={16}/> Logout</button>
                </div>

                <div className="card" style={{marginTop:12}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                    <div style={{display:'flex',alignItems:'center',gap:8}} className="small"><DollarSign size={16}/> Est. bill this month</div>
                    <div style={{fontWeight:600}}>{myDeliveriesThisMonth.length} leads × ${myPartner?.pricePerLead||0} = ${myEstBill}</div>
                  </div>
                </div>

                <h3 style={{marginTop:16,fontWeight:700,display:'flex',gap:8,alignItems:'center'}}><ClipboardList size={16}/> Assigned Leads</h3>
                <div style={{marginTop:8, display:'grid', gap:12}}>
                  {myLeads.length ? myLeads.map(l=>(
                    <div key={l.id} className="card">
                      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                        <div style={{fontWeight:600}}>{l.firstName} {l.lastName} • {l.purpose}</div>
                        <span className="small" style={{background:'#e5e7eb',padding:'2px 8px',borderRadius:999}}>{l.status}</span>
                      </div>
                      <div className="small">{l.email} • {l.phone} • ZIP {l.zip||'—'}</div>
                      <div className="small" style={{marginTop:4}}>Received: {new Date(l.createdAt).toLocaleString()}</div>
                      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8, marginTop:8}}>
                        <select value={l.status} onChange={e=>setLeadStatus(l.id,e.target.value)} style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}}>
                          {['new','contacted','working','closed'].map(s=><option key={s} value={s}>{s}</option>)}
                        </select>
                        <input placeholder="Notes" value={l.notes||''} onChange={e=>setLeadNotes(l.id,e.target.value)} style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}}/>
                      </div>
                    </div>
                  )) : <div className="small">No leads yet. Submit one from the Marketplace tab that matches your targeting.</div>}
                </div>
                <div style={{display:'flex',justifyContent:'flex-end',marginTop:8}}>
                  <button className="btn secondary" onClick={exportMyLeadsCSV}><Download size={16}/> Export CSV</button>
                </div>
              </>
            )}
          </div>

          <div className="card">
            <h3 style={{fontSize:18,fontWeight:700}}>Featured Lenders</h3>
            <p className="small">Demo list of currently registered partners. Newest first.</p>
            <div style={{marginTop:8, display:'grid', gap:10}}>
              {partners.length ? partners.map(p=>(
                <div key={p.id} className="card" style={{padding:12}}>
                  <div style={{fontWeight:600}}>{p.name}</div>
                  <div className="small">{p.email}</div>
                  <div className="small">${p.pricePerLead||25}/lead • Targets: ZIPs {p.targets?.zips?.join(", ")||"All"} • {p.targets?.purposes?.join(", ")||"All purposes"}</div>
                  {p.webhook ? (
                    <div className="small" style={{display:'flex',gap:6,alignItems:'center',marginTop:4}}><LinkIcon size={12}/> Webhook on file</div>
                  ) : (
                    <div className="small" style={{display:'flex',gap:6,alignItems:'center',marginTop:4,color:'#92400e'}}><LinkIcon size={12}/> No webhook configured</div>
                  )}
                </div>
              )) : <div className="small">No partners yet — register one on the left.</div>}
            </div>
          </div>
        </section>
      ) : (
        <section className="container" style={{padding:'48px 16px', display:'grid', gap:16}}>
          <div className="card">
            <h2 style={{fontSize:24,fontWeight:800,display:'flex',gap:8,alignItems:'center'}}><Settings size={20}/> Admin</h2>
            {!isAdmin ? (
              <div style={{marginTop:12, display:'flex', gap:8}}>
                <input value={adminKey} onChange={e=>setAdminKey(e.target.value)} placeholder="Enter admin key (demo: letmein)" style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px',flex:1}} />
              </div>
            ) : (
              <>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginTop:12}}>
                  <div className="card">
                    <h3 style={{fontWeight:700,display:'flex',gap:8,alignItems:'center'}}><Settings size={16}/> Settings</h3>
                    <div style={{display:'grid',gap:10,marginTop:8}}>
                      <Field label="Max lenders per lead">
                        <input type="number" min={1} max={5} value={settings.maxRecipients} onChange={e=>setSettings(s=>({...s,maxRecipients:Math.max(1,Math.min(5,parseInt(e.target.value||'5')))}))} style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} />
                      </Field>
                      <button className="btn secondary" onClick={exportDeliveriesCSV}><Download size={16}/> Export Deliveries CSV</button>
                    </div>
                  </div>
                  <div className="card">
                    <h3 style={{fontWeight:700,display:'flex',gap:8,alignItems:'center'}}><FileEdit size={16}/> National Averages</h3>
                    <RateTable rates={rates} onEdit={(idx)=>{
                      const r=rates[idx];
                      const nextType = prompt('Loan Type', r.type) ?? r.type;
                      const nextRate = Number(prompt('Avg. Rate', r.rate)) || r.rate;
                      const nextApr = Number(prompt('Avg. APR', r.apr)) || r.apr;
                      setRates(rs=>rs.map((x,i)=>i===idx?{type:nextType,rate:nextRate,apr:nextApr}:x));
                    }} />
                  </div>
                </div>

                <div className="card">
                  <h3 style={{fontWeight:700,display:'flex',gap:8,alignItems:'center'}}><Ban size={16}/> Suppression List (email or phone)</h3>
                  <form onSubmit={addSuppression} style={{display:'grid',gridTemplateColumns:'1fr 1fr auto',gap:8,marginTop:8}}>
                    <input name="s_email" placeholder="email@example.com" style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} />
                    <input name="s_phone" placeholder="Phone (digits)" style={{border:'1px solid #e5e7eb',borderRadius:12,padding:'10px 12px'}} />
                    <button className="btn secondary" type="submit">Add</button>
                  </form>
                  <div style={{marginTop:12, display:'grid', gap:8}}>
                    {suppression.length ? suppression.map((s,idx)=>(
                      <div key={idx} className="card" style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                        <div className="small">{s.email||'—'} {s.phone?`• ${s.phone}`:''}</div>
                        <button className="small" onClick={()=>removeSupp(idx)} style={{color:'#b91c1c'}}>Remove</button>
                      </div>
                    )) : <div className="small">No suppressed entries yet.</div>}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* FOOTER */}
      <footer className="footer">
        <div className="container" style={{padding:'24px 16px', display:'grid', gap:16, gridTemplateColumns:'1fr'}}>
          <div style={{display:'flex', gap:8, alignItems:'center'}}>
            <div style={{width:32,height:32,borderRadius:12,background:'#059669',display:'grid',placeItems:'center',color:'#fff',fontWeight:700}}>ER</div>
            <div>
              <div style={{fontWeight:600}}>EasyRateCheck</div>
              <div className="small" style={{display:'flex',alignItems:'center',gap:6}}><Building2 size={14}/> 21733 Audrey St, Dearborn, MI 48124</div>
            </div>
          </div>
          <div style={{textAlign:'right'}}>
            <div style={{display:'flex',justifyContent:'flex-end',alignItems:'center',gap:8}} className="small"><Mail size={14}/> info@easyratecheck.com</div>
            <div className="small" style={{marginTop:6}}>© {new Date().getFullYear()} EasyRateCheck. All rights reserved.</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
