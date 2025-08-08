import React, { useEffect, useMemo, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type UserRole = "admin" | "driver";
type User = { name: string; role: UserRole };
const USERS_BY_PIN: Record<string, User> = {
  "0717": { name: "Admin", role: "admin" },
  "111111": { name: "Ákos", role: "driver" },
  "222222": { name: "Gyuri", role: "driver" },
  "333333": { name: "Vasárnapi", role: "driver" },
};

function validatePin(pin: string): User | null { return USERS_BY_PIN[pin] ?? null; }

type CrateTypeId = string;
type Partner = { id: string; name: string; contact?: string; note?: string };
type CrateType = { id: CrateTypeId; label: string; archived?: boolean };
type Movement = { id: string; partnerId: string; direction: "out"|"in"; crateTypeId: CrateTypeId; qty: number; date: string; note?: string; driverName?: string };

const DEFAULT_CRATE_TYPES: CrateType[] = [
  { id: "M10", label: "M10 – kicsi láda", archived: false },
  { id: "M20", label: "M20 – nagy láda", archived: false },
];

const LS_KEYS = { partners: "crateapp.partners", crateTypes: "crateapp.crateTypes", movements: "crateapp.movements", session: "crateapp.session" };
const SELECT_ALL = "__ALL__";

const uid = (p="id")=> `${p}_${Math.random().toString(36).slice(2,10)}`;
const save = <T,>(k:string,v:T)=> localStorage.setItem(k, JSON.stringify(v));
const load = <T,>(k:string,fb:T):T => { try{ const r=localStorage.getItem(k); return r? JSON.parse(r): fb } catch { return fb } };
function csvEscape(v:any){ return `"${String(v ?? "").replace(/"/g, '""')}"`; }
function toCSV(rows: Record<string,string|number>[]) {
  if(!rows.length) return "";
  const headers = Object.keys(rows[0]);
  return [headers.map(csvEscape).join(","), ...rows.map(r=> headers.map(h=> csvEscape(r[h])).join(","))].join("\n");
}
function movementMatchesFilters(m:{partnerId:string; crateTypeId:string}, fp:string, ft:string, pb:Record<string,Partner>, cb:Record<string,CrateType>){
  const partnerOk = !fp || (pb[fp]? m.partnerId===fp : true);
  const typeOk = !ft || (cb[ft]? m.crateTypeId===ft : true);
  return partnerOk && typeOk;
}
function formatCrateTypeLabel(map:Record<string,CrateType>, id:string){ return map[id]?.label ?? `${id} (törölt)`; }
function computeBalances(movements:Movement[]){ const map=new Map<string,number>(); for(const m of movements){ const key=`${m.partnerId}|${m.crateTypeId}`; const sign=m.direction==='out'?1:-1; const prev=map.get(key)||0; const next=prev+sign*(Number.isFinite(m.qty as number)? (m.qty as number):0); map.set(key,next);} return map; }
function canDeleteCrateType(id:string, ms:Movement[]){ return ms.every(m=> m.crateTypeId!==id); }
function visibleCrateTypesForEntry(cts:CrateType[]){ return cts.filter(c=> !c.archived); }

export default function App(){
  const [partners, setPartners] = useState<Partner[]>(()=> load(LS_KEYS.partners, [] as Partner[]));
  const [crateTypes, setCrateTypes] = useState<CrateType[]>(()=> load(LS_KEYS.crateTypes, DEFAULT_CRATE_TYPES));
  const [movements, setMovements] = useState<Movement[]>(()=> load(LS_KEYS.movements, [] as Movement[]));
  const [user, setUser] = useState<User|null>(()=> load(LS_KEYS.session, null as User|null));
  useEffect(()=> save(LS_KEYS.partners, partners), [partners]);
  useEffect(()=> save(LS_KEYS.crateTypes, crateTypes), [crateTypes]);
  useEffect(()=> save(LS_KEYS.movements, movements), [movements]);
  useEffect(()=> save(LS_KEYS.session, user), [user]);
  const isLoggedIn = !!user;

  const balances = useMemo(()=> computeBalances(movements), [movements]);
  const partnersById = useMemo(()=> Object.fromEntries(partners.map(p=>[p.id,p])), [partners]);
  const crateTypesById = useMemo(()=> Object.fromEntries(crateTypes.map(c=>[c.id,c])), [crateTypes]);
  const resetAll = ()=>{ if(!confirm("Biztosan törlöd az összes adatot?")) return; setPartners([]); setCrateTypes(DEFAULT_CRATE_TYPES); setMovements([]); };

  return <div className="min-h-screen bg-gray-50 p-4 md:p-8">
    <div className="max-w-6xl mx-auto space-y-6">
      { !isLoggedIn ? (
        <Login onLogin={setUser} />
      ) : (
      <header className="flex items-center justify-between">
        <div><h1 className="text-2xl md:text-3xl font-semibold">Ládanyilvántartó</h1><div className="text-sm text-gray-500">Bejelentkezve: <span className="font-medium">{user.name}</span> ({user.role==='admin'?'Admin':'Sofőr'})</div></div>
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={()=> exportCSV(partners, crateTypes, movements)}>Export</button>
          {user.role!=='admin' ? <button className="btn btn-secondary" onClick={()=> setUser(null)}>Kijelentkezés / Admin mód</button> : <><button className="btn btn-secondary" onClick={()=> setUser(null)}>Kijelentkezés</button><button className="btn btn-danger" onClick={resetAll}>Összes törlése</button></>}
        </div>
      </header>
      <Tabs tabs={[{key:'movements',label:'Mozgások'},{key:'balances',label:'Egyenlegek'}, ...(user.role==='admin'?[{key:'partners',label:'Partnerek'}]:[]), ...(user.role==='admin'?[{key:'settings',label:'Beállítások'}]:[])]} render={(k)=>{
        switch(k){
          case 'movements': return <><MovementEntry user={user} partners={partners} crateTypes={crateTypes} onAdd={(m)=> setMovements(s=> [{...m,id:uid('mv')}, ...s])}/><MovementTable user={user} movements={movements} partnersById={partnersById} crateTypesById={crateTypesById} onDelete={(id)=> setMovements(s=> s.filter(m=> m.id!==id))}/></>;
          case 'balances': return <BalancesTable balances={balances} partnersById={partnersById} crateTypes={crateTypes}/>;
          case 'partners': return <PartnersCard partners={partners} setPartners={setPartners}/>;
          case 'settings': return <SettingsCard crateTypes={crateTypes} setCrateTypes={setCrateTypes} movements={movements}/>;
          default: return null;
        }
      }}/>
      )}
    </div>
  </div>
}

function Login({onLogin}:{onLogin:(u:User)=>void}){
  const [pin,setPin] = useState(""); const [err,setErr]=useState<string|null>(null);
  const submit = ()=>{ const u=validatePin(pin.trim()); if(!u){ setErr("Hibás PIN. Próbáld újra."); return; } onLogin(u); };
  return <div className="min-h-screen grid place-items-center bg-gray-50 p-4"><div className="card w-full max-w-sm"><div className="card-header"><div className="card-title">Belépés PIN-kóddal</div></div><div className="card-content space-y-3"><div><label className="label">PIN</label><input className="input" type="password" inputMode="numeric" value={pin} onChange={(e)=> setPin(e.target.value)} placeholder="PIN megadása"/></div>{err && <div className="text-sm text-red-600">{err}</div>}<div className="flex justify-end"><button className="btn" onClick={submit}>Belépés</button></div></div></div></div>
}

function Tabs({tabs, render}:{tabs:{key:string,label:string}[]; render:(k:string)=>React.ReactNode}){
  const [active,setActive]=useState(tabs[0]?.key ?? ""); return <div className="space-y-3"><div className="inline-grid grid-flow-col gap-2 bg-gray-100 rounded-md p-1">{tabs.map(t=> <button key={t.key} className={`px-3 py-1 text-sm rounded-md ${active===t.key?'bg-white shadow':''}`} onClick={()=> setActive(t.key)}>{t.label}</button>)}</div><div>{render(active)}</div></div>
}

function MovementEntry({ user, partners, crateTypes, onAdd }:{ user:User; partners:Partner[]; crateTypes:CrateType[]; onAdd:(m:Omit<Movement,'id'>)=>void }){
  const activeCrateTypes = useMemo(()=> visibleCrateTypesForEntry(crateTypes), [crateTypes]);
  const [partnerId,setPartnerId]=useState<string>(partners[0]?.id || ""); const [direction,setDirection]=useState<Movement['direction']>('out'); const [crateTypeId,setCrateTypeId]=useState<string>(activeCrateTypes[0]?.id || ""); const [qty,setQty]=useState<string>("1"); const [date,setDate]=useState<string>(new Date().toISOString().slice(0,10)); const [note,setNote]=useState<string>("");
  useEffect(()=>{ if(!partnerId && partners[0]) setPartnerId(partners[0].id); }, [partners, partnerId]);
  useEffect(()=>{ if(crateTypeId && !activeCrateTypes.some(c=> c.id===crateTypeId)) setCrateTypeId(""); }, [activeCrateTypes, crateTypeId]);
  return <div className="card mb-4"><div className="card-header"><div className="card-title">Új mozgás rögzítése – {user.name}</div></div><div className="card-content grid md:grid-cols-6 gap-3">
    <div className="md:col-span-2"><label className="label">Partner</label><select className="select" value={partnerId} onChange={(e)=> setPartnerId(e.target.value)}><option value="" disabled>Válassz partnert</option>{partners.map(p=> <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
    <div><label className="label">Irány</label><select className="select" value={direction} onChange={(e)=> setDirection(e.target.value as Movement['direction'])}><option value="out">Kiadás (náluk lesz több)</option><option value="in">Visszahozatal</option></select></div>
    <div><label className="label">Ládatípus</label><select className="select" value={crateTypeId} onChange={(e)=> setCrateTypeId(e.target.value)}><option value="" disabled>{activeCrateTypes.length? 'Válassz ládatípust' : 'Nincs aktív ládatípus'}</option>{activeCrateTypes.map(c=> <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
    <div><label className="label">Mennyiség</label><input className="input" type="number" min={1} value={qty} onChange={(e)=> setQty(e.target.value)}/></div>
    <div><label className="label">Dátum</label><input className="input" type="date" value={date} onChange={(e)=> setDate(e.target.value)}/></div>
    <div className="md:col-span-6"><label className="label">Megjegyzés</label><textarea className="textarea" value={note} onChange={(e)=> setNote(e.target.value)} placeholder="pl. sofőr neve, bizonylatszám…"/></div>
    <div className="md:col-span-6 flex items-center justify-end gap-2"><button className="btn" onClick={()=>{ if(!partnerId) return alert('Válassz partnert!'); if(!crateTypeId) return alert('Válassz ládatípust!'); const v=parseInt(qty,10); if(!Number.isFinite(v)||v<=0) return alert('Adj meg érvényes mennyiséget!'); onAdd({ partnerId, direction, crateTypeId, qty:v, date, note, driverName:user.name }); setQty('1'); setNote(''); }}>Rögzítés</button><button className="btn btn-secondary" onClick={()=>{ setDirection('out'); setCrateTypeId(activeCrateTypes[0]?.id || ''); setQty('1'); setDate(new Date().toISOString().slice(0,10)); setNote(''); }}>Űrlap tisztítása</button></div>
  </div></div>
}

function MovementTable({ user, movements, partnersById, crateTypesById, onDelete }:{ user:User; movements:Movement[]; partnersById:Record<string,Partner>; crateTypesById:Record<string,CrateType>; onDelete:(id:string)=>void }){
  const [filterPartner,setFilterPartner]=useState<string>(""); const [filterType,setFilterType]=useState<string>(""); const filtered = useMemo(()=> movements.filter(m=> movementMatchesFilters(m, filterPartner, filterType, partnersById, crateTypesById)), [movements, filterPartner, filterType, partnersById, crateTypesById]);
  return <div className="card"><div className="card-header flex flex-col md:flex-row md:items-center md:justify-between gap-2"><div className="card-title">Rögzített mozgások</div><div className="flex gap-2">
    <select className="select" value={filterPartner || SELECT_ALL} onChange={(e)=> setFilterPartner(e.target.value===SELECT_ALL? '' : e.target.value)}><option value={SELECT_ALL}>(Összes partner)</option>{Object.values(partnersById).map(p=> <option key={p.id} value={p.id}>{p.name}</option>)}</select>
    <select className="select" value={filterType || SELECT_ALL} onChange={(e)=> setFilterType(e.target.value===SELECT_ALL? '' : e.target.value)}><option value={SELECT_ALL}>(Összes típus)</option>{Object.values(crateTypesById).map(c=> <option key={c.id} value={c.id}>{c.label}{c.archived?' (archív)':''}</option>)}</select>
    {(filterPartner||filterType) && <button className="btn btn-secondary" onClick={()=>{ setFilterPartner(''); setFilterType(''); }}>Szűrők törlése</button>}</div></div>
    <div className="card-content"><div className="overflow-auto"><table className="table"><thead><tr><th>Dátum</th><th>Sofőr</th><th>Partner</th><th>Irány</th><th>Típus</th><th>Mennyiség</th><th>Megjegyzés</th><th className="text-right">Művelet</th></tr></thead><tbody>
      {filtered.map(m=> <tr key={m.id}><td className="whitespace-nowrap">{m.date}</td><td>{m.driverName||'–'}</td><td>{partnersById[m.partnerId]?.name||'?'}</td><td>{m.direction==='out'?'Kiadás':'Visszahozatal'}</td><td>{formatCrateTypeLabel(crateTypesById, m.crateTypeId)}</td><td>{m.qty}</td><td className="max-w-[24rem] truncate" title={m.note}>{m.note}</td><td className="text-right">{user.role==='admin' && <button className="btn" onClick={()=> onDelete(m.id)}>Törlés</button>}</td></tr>)}
      {filtered.length===0 && <tr><td colSpan={8} className="text-center text-sm text-gray-500">Még nincs adat.</td></tr>}
    </tbody></table></div></div></div>
}

function BalancesTable({ balances, partnersById, crateTypes }:{ balances:Map<string,number>; partnersById:Record<string,Partner>; crateTypes:CrateType[] }){
  const rows = useMemo(()=>{ const out:{partnerId:string;partnerName:string;sums:Record<string,number>;total:number}[]=[]; for(const p of Object.values(partnersById)){ const sums:Record<string,number>={}; let total=0; for(const ct of crateTypes){ const key=`${p.id}|${ct.id}`; const v=balances.get(key)||0; sums[ct.id]=v; total+=v; } out.push({partnerId:p.id, partnerName:p.name, sums, total}); } out.sort((a,b)=> b.total-a.total); return out; }, [balances, partnersById, crateTypes]);
  return <div className="card"><div className="card-header"><div className="card-title">Aktuális egyenlegek</div></div><div className="card-content"><div className="overflow-auto"><table className="table"><thead><tr><th>Partner</th>{crateTypes.map(ct=> <th key={ct.id}>{ct.label}</th>)}<th>Összesen</th></tr></thead><tbody>{rows.map(r=> <tr key={r.partnerId}><td>{r.partnerName}</td>{crateTypes.map(ct=> <td key={ct.id}>{r.sums[ct.id]}</td>)}<td className="font-medium">{r.total}</td></tr>)}{rows.length===0 && <tr><td colSpan={crateTypes.length+2} className="text-center text-sm text-gray-500">Nincs partner / mozgás.</td></tr>}</tbody></table></div></div></div>
}

function PartnersCard({partners,setPartners}:{partners:Partner[]; setPartners:React.Dispatch<React.SetStateAction<Partner[]>>}){
  const [open,setOpen]=useState(false); const [name,setName]=useState(""); const [contact,setContact]=useState(""); const [note,setNote]=useState("");
  const add=()=>{ if(!name.trim()) return alert('A partner neve kötelező.'); setPartners(s=> [...s, { id: uid('p'), name:name.trim(), contact:contact.trim()||undefined, note:note.trim()||undefined }]); setName(''); setContact(''); setNote(''); setOpen(false); };
  const remove=(id:string)=>{ if(!confirm('Biztosan törlöd a partnert? (A mozgások nem törlődnek.)')) return; setPartners(s=> s.filter(p=> p.id!==id)); };
  return <div className="card"><div className="card-header flex items-center justify-between"><div className="card-title">Partnerek</div>{!open && <button className="btn" onClick={()=> setOpen(true)}>Új partner</button>}</div><div className="card-content">{open && <div className="dialog-overlay"><div className="dialog-content"><div className="text-lg font-semibold mb-2">Új partner</div><div className="grid gap-3 py-2"><div><label className="label">Név *</label><input className="input" value={name} onChange={(e)=> setName(e.target.value)}/></div><div><label className="label">Elérhetőség</label><input className="input" value={contact} onChange={(e)=> setContact(e.target.value)} placeholder="telefon / email"/></div><div><label className="label">Megjegyzés</label><textarea className="textarea" value={note} onChange={(e)=> setNote(e.target.value)}/></div></div><div className="flex justify-end gap-2 mt-2"><button className="btn btn-secondary" onClick={()=> setOpen(false)}>Mégse</button><button className="btn" onClick={add}>Mentés</button></div></div></div>}<div className="overflow-auto mt-4"><table className="table"><thead><tr><th>Név</th><th>Elérhetőség</th><th>Megjegyzés</th><th className="text-right">Művelet</th></tr></thead><tbody>{partners.map(p=> <tr key={p.id}><td>{p.name}</td><td>{p.contact}</td><td className="max-w-[24rem] truncate" title={p.note}>{p.note}</td><td className="text-right"><button className="btn" onClick={()=> remove(p.id)}>Törlés</button></td></tr>)}{partners.length===0 && <tr><td colSpan={4} className="text-center text-sm text-gray-500">Még nincs partner.</td></tr>}</tbody></table></div></div></div>
}

function SettingsCard({ crateTypes, setCrateTypes, movements }:{ crateTypes:CrateType[]; setCrateTypes:React.Dispatch<React.SetStateAction<CrateType[]>>; movements:Movement[] }){
  const [id,setId]=useState(""); const [label,setLabel]=useState("");
  const addType=()=>{ const cleanId=id.trim(); if(!cleanId) return alert('Az azonosító kötelező (pl. M10)'); if(crateTypes.some(c=> c.id===cleanId)) return alert('Ilyen azonosító már létezik.'); setCrateTypes(s=> [...s, { id: cleanId, label: label.trim()||cleanId, archived:false }]); setId(''); setLabel(''); };
  const toggleArchive=(rid:string, makeArchived:boolean)=> setCrateTypes(s=> s.map(c=> c.id===rid? {...c, archived:makeArchived}: c));
  const removeType=(rid:string)=>{ const usedCount = movements.filter(m=> m.crateTypeId===rid).length; const msg = usedCount>0 ? `Erre a ládatípusra ${usedCount} mozgás hivatkozik.\nTörlöd VÉGLEG? A korábbi mozgásoknál a típus "${rid} (törölt)" felirattal fog látszani.` : `Biztosan törlöd a ládatípust?`; if(!confirm(msg)) return; setCrateTypes(s=> s.filter(c=> c.id!==rid)); };
  return <div className="card"><div className="card-header"><div className="card-title">Ládatípusok</div></div><div className="card-content space-y-4"><div className="grid md:grid-cols-3 gap-3"><div><label className="label">Azonosító *</label><input className="input" value={id} onChange={(e)=> setId(e.target.value.toUpperCase())} placeholder="pl. M10"/></div><div><label className="label">Megnevezés</label><input className="input" value={label} onChange={(e)=> setLabel(e.target.value)} placeholder="pl. M10 – kicsi láda"/></div><div className="flex items-end"><button className="btn" onClick={addType}>Hozzáadás</button></div></div><div className="overflow-auto"><table className="table"><thead><tr><th>Azonosító</th><th>Megnevezés</th><th>Státusz</th><th className="text-right">Művelet</th></tr></thead><tbody>{crateTypes.map(c=>{ const used = !canDeleteCrateType(c.id, movements); return <tr key={c.id}><td>{c.id}</td><td>{c.label}</td><td>{c.archived?'Archivált':'Aktív'}{used?' • használatban':''}</td><td className="text-right space-x-2">{c.archived? <button className="btn btn-secondary" onClick={()=> toggleArchive(c.id,false)}>Visszaállít</button> : <button className="btn btn-secondary" onClick={()=> toggleArchive(c.id,true)}>Archivál</button>}<button className="btn" onClick={()=> removeType(c.id)} title={used? 'Használatban – archiváljuk inkább':'Végleges törlés'}>Törlés</button></td></tr>; })}{crateTypes.length===0 && <tr><td colSpan={4} className="text-center text-sm text-gray-500">Nincsenek típusok.</td></tr>}</tbody></table></div></div></div>
}

function exportCSV(partners: Partner[], crateTypes: CrateType[], movements: Movement[]){
  const pMap = Object.fromEntries(partners.map(p=> [p.id,p]));
  const cMap = Object.fromEntries(crateTypes.map(c=> [c.id,c]));
  const rows = movements.map(m=> ({
    date: m.date,
    partner: pMap[m.partnerId]?.name || m.partnerId,
    direction: m.direction,
    crateType: cMap[m.crateTypeId]?.label || m.crateTypeId,
    qty: m.qty,
    note: m.note || "",
    driver: m.driverName || "",
  }));
  const csv = toCSV(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `ladanyilvantarto_export_${new Date().toISOString().slice(0,10)}.csv`; a.click();
  URL.revokeObjectURL(url);
}
