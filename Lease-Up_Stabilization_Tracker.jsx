import { useState, useEffect } from "react";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, ReferenceArea } from "recharts";

const VIEWS = ["Portfolio Overview","Proforma","Property Detail","Weekly Entry","Strategy Board","Trend Analysis","Executive Report"];
const FP_COLORS = ["#3b82f6","#8b5cf6","#f59e0b","#10b981","#ef4444","#ec4899","#06b6d4","#84cc16","#f97316","#6366f1","#14b8a6","#a855f7","#eab308","#22d3ee","#fb923c"];
const STRAT_CATS = {
  pricing:    {label:"Pricing Adjustment", color:"#1d4ed8", bg:"#dbeafe"},
  concessions:{label:"Concession Program", color:"#6d28d9", bg:"#ede9fe"},
  velocity:   {label:"Velocity Target",    color:"#92400e", bg:"#fef3c7"},
  floorplan:  {label:"Floorplan Strategy", color:"#0c4a6e", bg:"#e0f2fe"},
};
const TGT_METRICS = [
  {v:"dscr",l:"I/O Coverage (x)"},{v:"leased_pct",l:"Leased %"},
  {v:"absorption",l:"Net Absorption / Wk"},{v:"eff_rent",l:"Blended Eff. Rent ($)"},{v:"io_gap",l:"I/O Gap ($)"},
];
const STRAT_STATUSES = ["active","completed","paused","failed"];
const STATUS_STYLE = {active:{bg:"#dcfce7",color:"#166534"},completed:{bg:"#dbeafe",color:"#1e40af"},paused:{bg:"#fef3c7",color:"#854d0e"},failed:{bg:"#fee2e2",color:"#991b1b"}};

const defaultProperties = [
  { id:1, name:"Artea",             debtService:0, targetOccupancy:93, pfOccupancy:0, pfStabDate:"", pfOpex:0, floorplans:[] },
  { id:2, name:"Flagler Phase I",   debtService:0, targetOccupancy:93, pfOccupancy:0, pfStabDate:"", pfOpex:0, floorplans:[] },
  { id:3, name:"Flagler Phase II",  debtService:0, targetOccupancy:93, pfOccupancy:0, pfStabDate:"", pfOpex:0, floorplans:[] },
  { id:4, name:"Corner on Main",    debtService:0, targetOccupancy:93, pfOccupancy:0, pfStabDate:"", pfOpex:0, floorplans:[] },
  { id:5, name:"Avion",             debtService:0, targetOccupancy:93, pfOccupancy:0, pfStabDate:"", pfOpex:0, floorplans:[] },
  { id:6, name:"Eastside",          debtService:0, targetOccupancy:93, pfOccupancy:0, pfStabDate:"", pfOpex:0, floorplans:[] },
  { id:7, name:"Lofts of Novotny",  debtService:0, targetOccupancy:93, pfOccupancy:0, pfStabDate:"", pfOpex:0, floorplans:[] },
];

const genId = () => Math.random().toString(36).slice(2,9);
const totalUnits = p => p.floorplans.reduce((s,f)=>s+(f.units||0),0);
const blendUW  = p => { const t=totalUnits(p); return t?p.floorplans.reduce((s,f)=>s+f.uwRent*f.units,0)/t:0; };
const blendEff = (p,r) => { const t=totalUnits(p); return t?p.floorplans.reduce((s,f)=>s+((r||{})[f.id]||0)*f.units,0)/t:0; };
const wkTpl = (pid,prop) => { const r={},l={}; prop.floorplans.forEach(f=>{r[f.id]=0;l[f.id]=0;}); return {propId:pid,weekEnding:new Date().toISOString().split("T")[0],leasedUnits:0,occupiedUnits:0,fpRents:r,fpLeased:l,newLeases:0,renewals:0,moveOuts:0,concessions:0,opex:0,notes:""}; };
const fmtD   = n => n==null?"—":"$"+Math.round(Number(n)).toLocaleString();
const fmtPct = n => n==null?"—":Number(n).toFixed(1)+"%";
const calcNOI = (prop,w) => { const u=totalUnits(prop),e=blendEff(prop,w.fpRents||{}); return e*u*((w.occupiedUnits||0)/u)-(w.opex||0)-(w.concessions||0); };
const pfNOI   = prop => blendUW(prop)*totalUnits(prop)*((prop.pfOccupancy||0)/100)-(prop.pfOpex||0);
const pfDSCR  = prop => prop.debtService ? pfNOI(prop)/prop.debtService : 0;
const addDays = (dateStr, days) => { const d=new Date(dateStr); d.setDate(d.getDate()+days); return d.toISOString().split("T")[0]; };
const daysBetween = (a,b) => Math.round((new Date(b)-new Date(a))/(864e5));

function calcMetrics(prop,wd) {
  if (!wd||!wd.length) return null;
  const latest=[...wd].sort((a,b)=>b.weekEnding.localeCompare(a.weekEnding))[0];
  const u=totalUnits(prop),eff=blendEff(prop,latest.fpRents||{});
  const noi=calcNOI(prop,latest),dscr=noi/prop.debtService;
  const sorted=[...wd].sort((a,b)=>a.weekEnding.localeCompare(b.weekEnding));
  const abs=wd.length>1?latest.leasedUnits-sorted.slice(-2)[0].leasedUnits:latest.newLeases;
  const unitsToStab=Math.max(0,Math.ceil(u*prop.targetOccupancy/100)-latest.leasedUnits);
  const weeksToStab=abs>0?Math.ceil(unitsToStab/Math.max(abs,1)):null;
  const projStabDate=weeksToStab!=null?addDays(latest.weekEnding,weeksToStab*7):null;
  return {latest,leasePct:(latest.leasedUnits/u)*100,occPct:(latest.occupiedUnits/u)*100,
    effRent:eff,uwRent:blendUW(prop),rentVariance:eff-blendUW(prop),
    noi,dscr,dsGap:noi-prop.debtService,absorption:abs,
    unitsToStab,weeksToStab,projStabDate,units:u};
}

function getImpact(strat,prop,wd) {
  if (!wd||!wd.length) return null;
  const sorted=[...wd].sort((a,b)=>a.weekEnding.localeCompare(b.weekEnding));
  const bl=sorted.filter(w=>w.weekEnding<=strat.weekDeployed).pop();
  const cu=sorted[sorted.length-1];
  if (!bl||!cu||bl.weekEnding===cu.weekEnding) return null;
  const bE=blendEff(prop,bl.fpRents||{}),cE=blendEff(prop,cu.fpRents||{});
  const bN=calcNOI(prop,bl),cN=calcNOI(prop,cu),u=totalUnits(prop);
  return {blWk:bl.weekEnding,cuWk:cu.weekEnding,
    wks:Math.max(1,Math.round((new Date(cu.weekEnding)-new Date(bl.weekEnding))/(7*864e5))),
    leased:{b:bl.leasedUnits/u*100,a:cu.leasedUnits/u*100},effRent:{b:bE,a:cE},
    absorption:{b:bl.newLeases-bl.moveOuts,a:cu.newLeases-cu.moveOuts},
    dscr:{b:bN/prop.debtService,a:cN/prop.debtService},ioGap:{b:bN-prop.debtService,a:cN-prop.debtService}};
}
function evalTarget(strat,impact) {
  if (!impact) return null;
  const map={dscr:impact.dscr,leased_pct:impact.leased,absorption:impact.absorption,eff_rent:impact.effRent,io_gap:impact.ioGap};
  const m=map[strat.targetMetric]; if (!m) return null;
  if (m.a>=+strat.targetValue) return "met";
  if (m.a>m.b) return "on_track";
  if (m.a===m.b) return "stagnant";
  return "off_track";
}

function StratAreas({strats,chartData}) {
  if (!strats?.length||!chartData?.length) return null;
  return strats.map((s)=>{
    const cat=STRAT_CATS[s.category]||{bg:"#f1f5f9",color:"#64748b"};
    const depWk=s.weekDeployed.slice(5);
    const startIdx=chartData.findIndex(d=>d.week>=depWk);
    if (startIdx<0) return null;
    return <ReferenceArea key={s.id} x1={chartData[startIdx].week} x2={chartData[chartData.length-1].week} fill={cat.bg} fillOpacity={0.35} stroke={cat.color} strokeOpacity={0.4} strokeWidth={1}/>;
  });
}
function StratLegend({strats}) {
  if (!strats?.length) return null;
  return (
    <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:8}}>
      {strats.map(s=>{const cat=STRAT_CATS[s.category]||{bg:"#f1f5f9",color:"#64748b"};return(
        <div key={s.id} style={{display:"flex",alignItems:"center",gap:5,fontSize:11}}>
          <div style={{width:14,height:14,borderRadius:3,background:cat.bg,border:"1px solid "+cat.color,flexShrink:0}}/>
          <span style={{fontWeight:700,color:cat.color}}>{s.title.slice(0,22)}{s.title.length>22?"…":""}</span>
          <span style={{color:"#94a3b8"}}>from {s.weekDeployed}</span>
        </div>
      );})}
    </div>
  );
}

const S = {
  card:   {background:"#fff",borderRadius:10,padding:"20px 24px",boxShadow:"0 1px 3px rgba(0,0,0,.07)",border:"1px solid #f1f5f9"},
  bGreen: {background:"#dcfce7",color:"#166534",padding:"2px 10px",borderRadius:12,fontSize:12,fontWeight:600},
  bYellow:{background:"#fef3c7",color:"#854d0e",padding:"2px 10px",borderRadius:12,fontSize:12,fontWeight:600},
  bRed:   {background:"#fee2e2",color:"#991b1b",padding:"2px 10px",borderRadius:12,fontSize:12,fontWeight:600},
  bGray:  {background:"#f1f5f9",color:"#475569",padding:"2px 10px",borderRadius:12,fontSize:12,fontWeight:600},
  bBlue:  {background:"#dbeafe",color:"#1e40af",padding:"2px 10px",borderRadius:12,fontSize:12,fontWeight:600},
  ioBadge:{background:"#dbeafe",color:"#1e40af",borderRadius:4,padding:"1px 6px",fontSize:10,fontWeight:700,marginLeft:6},
  lbl:    {fontSize:11,color:"#64748b",marginBottom:5,fontWeight:600,textTransform:"uppercase"},
  inp:    {width:"100%",padding:"8px 10px",borderRadius:6,border:"1px solid #cbd5e1",fontSize:13,boxSizing:"border-box"},
};

function SBadge({dscr}) {
  if (dscr==null) return <span style={S.bGray}>No Data</span>;
  if (dscr>=1.0)  return <span style={S.bGreen}>✓ I/O Covered</span>;
  if (dscr>=0.85) return <span style={S.bYellow}>⚠ At Risk</span>;
  return <span style={S.bRed}>✗ I/O Shortfall</span>;
}
function TgtBadge({r}) {
  const map={met:[S.bGreen,"✓ Target Met"],on_track:[S.bBlue,"↑ On Track"],stagnant:[S.bYellow,"→ Stagnant"],off_track:[S.bRed,"↓ Off Track"]};
  const m=r&&map[r]; return m?<span style={m[0]}>{m[1]}</span>:null;
}
function CatBadge({cat}) {
  const c=STRAT_CATS[cat]; if (!c) return null;
  return <span style={{background:c.bg,color:c.color,padding:"2px 10px",borderRadius:12,fontSize:11,fontWeight:700}}>{c.label}</span>;
}

function VarCell({pf,actual,fmt,higherBetter,label}) {
  const hasActual = actual!=null && actual!==0;
  const delta = hasActual ? actual-pf : null;
  const good  = delta==null?null:(higherBetter?delta>=0:delta<=0);
  return (
    <div style={{background:"#f8fafc",borderRadius:8,padding:"12px 14px"}}>
      <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:6}}>{label}</div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6,alignItems:"end"}}>
        <div>
          <div style={{fontSize:9,color:"#94a3b8",marginBottom:2}}>Proforma</div>
          <div style={{fontSize:16,fontWeight:700,color:"#92400e"}}>{fmt(pf)}</div>
        </div>
        <div>
          <div style={{fontSize:9,color:"#94a3b8",marginBottom:2}}>Actual</div>
          <div style={{fontSize:16,fontWeight:700,color:hasActual?(good?"#16a34a":"#dc2626"):"#94a3b8"}}>{hasActual?fmt(actual):"—"}</div>
        </div>
        <div>
          <div style={{fontSize:9,color:"#94a3b8",marginBottom:2}}>Variance</div>
          <div style={{fontSize:14,fontWeight:700,color:delta==null?"#94a3b8":good?"#16a34a":"#dc2626"}}>
            {delta!=null?(delta>=0?"+":"")+fmt(delta):"—"}
          </div>
        </div>
      </div>
    </div>
  );
}

function FPTable({prop,effRents,showVar}) {
  return (
    <div style={{overflowY:"auto",maxHeight:280}}>
      <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
        <thead style={{position:"sticky",top:0,background:"#f8fafc",zIndex:1}}>
          <tr>{["FP","Units","UW Rent",showVar&&"Eff. Rent",showVar&&"Variance"].filter(Boolean).map(h=>(
            <th key={h} style={{padding:"6px 8px",textAlign:"left",color:"#64748b",fontWeight:600,fontSize:10,borderBottom:"1px solid #e2e8f0",textTransform:"uppercase",whiteSpace:"nowrap"}}>{h}</th>
          ))}</tr>
        </thead>
        <tbody>
          {prop.floorplans.map(f=>{
            const eff=showVar?((effRents||{})[f.id]||0):null,v=showVar?eff-f.uwRent:null;
            return (
              <tr key={f.id} style={{borderBottom:"1px solid #f8fafc"}}>
                <td style={{padding:"5px 8px",fontWeight:700,whiteSpace:"nowrap"}}>{f.label}</td>
                <td style={{padding:"5px 8px",color:"#64748b"}}>{f.units}</td>
                <td style={{padding:"5px 8px"}}>{fmtD(f.uwRent)}</td>
                {showVar&&<td style={{padding:"5px 8px",fontWeight:600}}>{eff?fmtD(eff):"—"}</td>}
                {showVar&&<td style={{padding:"5px 8px",fontWeight:700,color:v==null?"#94a3b8":v>=0?"#16a34a":"#dc2626"}}>{v!=null&&eff>0?(v>=0?"+":"")+fmtD(v):"—"}</td>}
              </tr>
            );
          })}
          <tr style={{background:"#f0f9ff",fontWeight:700,position:"sticky",bottom:0}}>
            <td style={{padding:"6px 8px"}}>Blended</td><td style={{padding:"6px 8px"}}>{totalUnits(prop)}</td>
            <td style={{padding:"6px 8px",color:"#1d4ed8"}}>{fmtD(blendUW(prop))}</td>
            {showVar&&<td style={{padding:"6px 8px",color:"#1d4ed8"}}>{effRents?fmtD(blendEff(prop,effRents)):"—"}</td>}
            {showVar&&(()=>{const be=effRents?blendEff(prop,effRents):0,bv=be-blendUW(prop);return <td style={{padding:"6px 8px",fontWeight:700,color:be>0?(bv>=0?"#16a34a":"#dc2626"):"#94a3b8"}}>{be>0?(bv>=0?"+":"")+fmtD(bv):"—"}</td>;})()}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function FPEditor({floorplans,onChange}) {
  const add=()=>onChange([...floorplans,{id:genId(),label:"",units:"",uwRent:""}]);
  const rm=i=>onChange(floorplans.filter((_,j)=>j!==i));
  const up=(i,k,v)=>{const a=[...floorplans];a[i]={...a[i],[k]:v};if(k==="label")a[i].id=v||a[i].id;onChange(a);};
  return (
    <div>
      <div style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr auto",gap:8,marginBottom:6}}>
        {["Floorplan Label","Units","UW Rent ($)",""].map(h=><div key={h} style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase"}}>{h}</div>)}
      </div>
      <div style={{overflowY:"auto",maxHeight:300}}>
        {floorplans.map((f,i)=>(
          <div key={i} style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr auto",gap:8,marginBottom:6,alignItems:"center"}}>
            <input placeholder="e.g. A1LL" value={f.label} onChange={e=>up(i,"label",e.target.value)} style={{...S.inp,fontWeight:700}}/>
            <input type="number" placeholder="0" value={f.units} onChange={e=>up(i,"units",e.target.value)} style={S.inp}/>
            <input type="number" placeholder="0" value={f.uwRent} onChange={e=>up(i,"uwRent",e.target.value)} style={S.inp}/>
            <button onClick={()=>rm(i)} style={{background:"#fee2e2",color:"#991b1b",border:"none",borderRadius:6,padding:"7px 10px",cursor:"pointer",fontWeight:700}}>✕</button>
          </div>
        ))}
      </div>
      <button onClick={add} style={{marginTop:8,background:"#f1f5f9",border:"1px dashed #cbd5e1",borderRadius:6,padding:"7px 16px",fontSize:12,cursor:"pointer",color:"#475569",fontWeight:600,width:"100%"}}>+ Add Floorplan</button>
    </div>
  );
}

function ImpactRow({label,b,a,fmt,higherIsBetter}) {
  const delta=a-b,good=higherIsBetter?delta>0:delta<0,neutral=delta===0;
  const color=neutral?"#94a3b8":good?"#16a34a":"#dc2626";
  return (
    <tr style={{borderBottom:"1px solid #f1f5f9"}}>
      <td style={{padding:"6px 10px",fontSize:12,color:"#64748b",fontWeight:600}}>{label}</td>
      <td style={{padding:"6px 10px",fontSize:12,textAlign:"right"}}>{fmt(b)}</td>
      <td style={{padding:"6px 10px",fontSize:12,textAlign:"right",fontWeight:700}}>{fmt(a)}</td>
      <td style={{padding:"6px 10px",fontSize:12,textAlign:"right",fontWeight:700,color}}>{neutral?"—":(delta>0?"+":"")+fmt(delta)} {neutral?"—":good?"↑":"↓"}</td>
    </tr>
  );
}

function WeekSelector({weeks, value, onChange, label}) {
  if (!weeks || weeks.length === 0) return <div style={{fontSize:12,color:"#94a3b8"}}>No weeks entered yet.</div>;
  return (
    <div style={{display:"flex",alignItems:"center",gap:10}}>
      {label && <div style={{fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase",whiteSpace:"nowrap"}}>{label}</div>}
      <select value={value||""} onChange={e=>onChange(e.target.value)}
        style={{...S.inp,maxWidth:200,fontWeight:600,color:"#0f172a",background:"#fff"}}>
        {weeks.map(w=><option key={w} value={w}>{w}</option>)}
      </select>
      <div style={{display:"flex",gap:4}}>
        {["←","→"].map((arrow,i)=>{
          const idx = weeks.indexOf(value);
          const disabled = i===0 ? idx<=0 : idx>=weeks.length-1;
          return (
            <button key={arrow} onClick={()=>onChange(weeks[idx+(i===0?-1:1)])} disabled={disabled}
              style={{background:disabled?"#f1f5f9":"#0f172a",color:disabled?"#94a3b8":"#fff",border:"none",borderRadius:6,
                padding:"6px 12px",cursor:disabled?"not-allowed":"pointer",fontWeight:700,fontSize:13}}>
              {arrow}
            </button>
          );
        })}
      </div>
      <div style={{fontSize:11,color:"#94a3b8"}}>{weeks.indexOf(value)+1} of {weeks.length}</div>
    </div>
  );
}

function WeekSnapshot({prop, weekData, prevWeekData, isHistorical}) {
  if (!weekData) return <div style={{color:"#94a3b8",fontSize:13,padding:"20px 0"}}>No data for this week.</div>;
  const u = totalUnits(prop);
  const eff = blendEff(prop, weekData.fpRents||{});
  const noi = calcNOI(prop, weekData);
  const dscr = noi / prop.debtService;
  const dsGap = noi - prop.debtService;
  const leasePct = (weekData.leasedUnits / u) * 100;
  const occPct = (weekData.occupiedUnits / u) * 100;
  const rentVar = eff - blendUW(prop);
  const netAbs = weekData.newLeases - weekData.moveOuts;

  const prevEff = prevWeekData ? blendEff(prop, prevWeekData.fpRents||{}) : null;
  const prevNOI = prevWeekData ? calcNOI(prop, prevWeekData) : null;
  const prevDSCR = prevWeekData ? prevNOI / prop.debtService : null;
  const prevLeasePct = prevWeekData ? (prevWeekData.leasedUnits / u) * 100 : null;

  const wowBadge = (curr, prev, fmt, higherBetter) => {
    if (prev == null) return null;
    const d = curr - prev;
    if (d === 0) return <span style={{fontSize:10,color:"#94a3b8",marginLeft:4}}>—</span>;
    const good = higherBetter ? d > 0 : d < 0;
    return <span style={{fontSize:10,fontWeight:700,color:good?"#16a34a":"#dc2626",marginLeft:4}}>({d>0?"+":""}{fmt(d)} WoW)</span>;
  };

  const headerColor = isHistorical ? "#7c3aed" : "#0f172a";
  const headerBg = isHistorical ? "#f5f3ff" : "#f0f9ff";
  const headerBorder = isHistorical ? "#c4b5fd" : "#bfdbfe";

  return (
    <div>
      <div style={{background:headerBg,border:"1px solid "+headerBorder,borderRadius:10,padding:"14px 18px",marginBottom:16,display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10}}>
        <div>
          <div style={{fontWeight:700,fontSize:15,color:headerColor}}>
            {isHistorical ? "📅 Historical Snapshot" : "📋 Latest Week"} — Week Ending {weekData.weekEnding}
          </div>
          <div style={{fontSize:12,color:"#64748b",marginTop:2}}>{prop.name} · {u} total units</div>
        </div>
        <SBadge dscr={dscr}/>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12,marginBottom:16}}>
        {[
          {l:"Leased %", v:fmtPct(leasePct), sub:`${weekData.leasedUnits} / ${u} units`, color:leasePct>=prop.targetOccupancy?"#16a34a":"#0f172a", wow:wowBadge(leasePct,prevLeasePct,fmtPct,true)},
          {l:"Occupied %", v:fmtPct(occPct), sub:`${weekData.occupiedUnits} / ${u} units`, color:"#0f172a", wow:null},
          {l:"Blended Eff. Rent", v:fmtD(eff), sub:(rentVar>=0?"+":"")+fmtD(rentVar)+" vs proforma", color:rentVar>=0?"#16a34a":"#dc2626", wow:wowBadge(eff,prevEff,fmtD,true)},
          {l:"Monthly NOI", v:fmtD(noi), sub:"vs I/O: "+fmtD(dsGap), color:noi>=prop.debtService?"#16a34a":"#dc2626", wow:wowBadge(noi,prevNOI,fmtD,true)},
          {l:"I/O Coverage", v:dscr.toFixed(2)+"x", sub:"Target: 1.00x", color:dscr>=1?"#16a34a":dscr>=0.85?"#f59e0b":"#dc2626", wow:wowBadge(dscr,prevDSCR,n=>n.toFixed(2)+"x",true)},
          {l:"Net Absorption", v:(netAbs>=0?"+":"")+netAbs+" units", sub:`${weekData.newLeases} new · ${weekData.moveOuts} move-outs`, color:netAbs>0?"#16a34a":netAbs<0?"#dc2626":"#0f172a", wow:null},
        ].map(k=>(
          <div key={k.l} style={{background:"#f8fafc",borderRadius:8,padding:"14px 16px"}}>
            <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:6}}>{k.l}</div>
            <div style={{fontSize:20,fontWeight:700,color:k.color}}>{k.v}{k.wow}</div>
            <div style={{fontSize:11,color:"#94a3b8",marginTop:3}}>{k.sub}</div>
          </div>
        ))}
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:16}}>
        <VarCell label="Blended Rent" pf={blendUW(prop)} actual={eff} fmt={fmtD} higherBetter={true}/>
        <VarCell label="Occupancy %" pf={prop.pfOccupancy||0} actual={occPct} fmt={fmtPct} higherBetter={true}/>
        <VarCell label="Monthly NOI" pf={pfNOI(prop)} actual={noi} fmt={fmtD} higherBetter={true}/>
        <VarCell label="I/O Coverage" pf={pfDSCR(prop)} actual={dscr} fmt={n=>n.toFixed(2)+"x"} higherBetter={true}/>
      </div>

      <div style={{...S.card,marginBottom:16}}>
        <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:12}}>Floorplan Effective Rents — Week of {weekData.weekEnding}</div>
        <div style={{overflowX:"auto"}}>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
            <thead>
              <tr style={{background:"#f8fafc"}}>
                {["Floorplan","Units","UW Rent","Eff. Rent","$ Var","% Var","UW Rev/Mo","Actual Rev/Mo","Rev Var/Mo"].map(h=>(
                  <th key={h} style={{padding:"6px 10px",textAlign:h==="Floorplan"?"left":"right",color:"#64748b",fontWeight:600,fontSize:10,borderBottom:"1px solid #e2e8f0",textTransform:"uppercase",whiteSpace:"nowrap"}}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {prop.floorplans.map(f=>{
                const e = (weekData.fpRents||{})[f.id]||0;
                const rv = e ? e-f.uwRent : null;
                const rvp = e&&f.uwRent ? (rv/f.uwRent)*100 : null;
                const uwR = f.uwRent*f.units, acR = e*f.units;
                const reVar = e ? acR-uwR : null;
                const good = rv!=null&&rv>=0;
                return (
                  <tr key={f.id} style={{borderBottom:"1px solid #f1f5f9"}}>
                    <td style={{padding:"6px 10px",fontWeight:700}}>{f.label}</td>
                    <td style={{padding:"6px 10px",textAlign:"right",color:"#64748b"}}>{f.units}</td>
                    <td style={{padding:"6px 10px",textAlign:"right",color:"#92400e",fontWeight:600}}>{fmtD(f.uwRent)}</td>
                    <td style={{padding:"6px 10px",textAlign:"right",fontWeight:700,color:e?good?"#16a34a":"#dc2626":"#94a3b8"}}>{e?fmtD(e):"—"}</td>
                    <td style={{padding:"6px 10px",textAlign:"right",fontWeight:700,color:rv==null?"#94a3b8":good?"#16a34a":"#dc2626"}}>{rv!=null?(rv>=0?"+":"")+fmtD(rv):"—"}</td>
                    <td style={{padding:"6px 10px",textAlign:"right",color:rvp==null?"#94a3b8":rvp>=0?"#16a34a":"#dc2626"}}>{rvp!=null?(rvp>=0?"+":"")+rvp.toFixed(1)+"%":"—"}</td>
                    <td style={{padding:"6px 10px",textAlign:"right"}}>{fmtD(uwR)}</td>
                    <td style={{padding:"6px 10px",textAlign:"right",fontWeight:600,color:e?good?"#16a34a":"#dc2626":"#94a3b8"}}>{e?fmtD(acR):"—"}</td>
                    <td style={{padding:"6px 10px",textAlign:"right",fontWeight:700,color:reVar==null?"#94a3b8":reVar>=0?"#16a34a":"#dc2626"}}>{reVar!=null?(reVar>=0?"+":"")+fmtD(reVar):"—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{...S.card}}>
        <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:12}}>Leasing Activity & Financials</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:10}}>
          {[
            {l:"New Leases",   v:weekData.newLeases},
            {l:"Renewals",     v:weekData.renewals||0},
            {l:"Move-Outs",    v:weekData.moveOuts},
            {l:"Concessions",  v:fmtD(weekData.concessions)},
            {l:"OpEx",         v:fmtD(weekData.opex)},
          ].map(k=>(
            <div key={k.l} style={{background:"#f8fafc",borderRadius:8,padding:"12px",textAlign:"center"}}>
              <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:4}}>{k.l}</div>
              <div style={{fontSize:18,fontWeight:700,color:"#0f172a"}}>{k.v}</div>
            </div>
          ))}
        </div>
        {weekData.notes && (
          <div style={{marginTop:14,background:"#f8fafc",borderRadius:8,padding:"12px 14px"}}>
            <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:4}}>Week Notes</div>
            <div style={{fontSize:13,color:"#475569",lineHeight:1.6}}>{weekData.notes}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function ProformaView({props,weekly}) {
  const [selId,setSelId] = useState(props[0]?.id||null);
  const prop = props.find(p=>p.id===selId)||props[0];
  if (!prop) return <div style={{color:"#94a3b8"}}>No properties.</div>;

  const u = totalUnits(prop);
  const pfRent = blendUW(prop);
  const pfOcc  = prop.pfOccupancy||0;
  const pfNoi  = pfNOI(prop);
  const pfCov  = pfDSCR(prop);
  const data = (weekly[prop.id]||[]).sort((a,b)=>a.weekEnding.localeCompare(b.weekEnding));
  const m    = calcMetrics(prop, data);

  const trendData = data.map(w=>{
    const eff=blendEff(prop,w.fpRents||{});
    const noi=calcNOI(prop,w);
    const dscr=noi/prop.debtService;
    return {
      week: w.weekEnding.slice(5),
      actualRent: +eff.toFixed(0), pfRent: +pfRent.toFixed(0), rentVar: +(eff-pfRent).toFixed(0),
      actualOcc: +((w.occupiedUnits/u)*100).toFixed(1), pfOcc, occVar: +((w.occupiedUnits/u)*100-pfOcc).toFixed(1),
      actualNOI: +noi.toFixed(0), pfNOI: +pfNoi.toFixed(0), noIVar: +(noi-pfNoi).toFixed(0),
      actualDSCR: +dscr.toFixed(2), pfDSCR: +pfCov.toFixed(2), dscrVar: +(dscr-pfCov).toFixed(2),
    };
  });

  const today = new Date().toISOString().split("T")[0];
  const pfDate = prop.pfStabDate;
  const projDate = m?.projStabDate||null;
  const pfDays  = pfDate?daysBetween(today,pfDate):null;
  const projDays = projDate?daysBetween(today,projDate):null;
  const stabDelta = (pfDate&&projDate)?daysBetween(pfDate,projDate):null;
  const latestFPRents = m?.latest?.fpRents||{};

  return (
    <div>
      <div style={{display:"flex",gap:8,marginBottom:20,flexWrap:"wrap"}}>
        {props.map(p=>(
          <button key={p.id} onClick={()=>setSelId(p.id)}
            style={{padding:"8px 18px",borderRadius:8,border:"none",cursor:"pointer",fontSize:13,fontWeight:600,
              background:selId===p.id?"#0f172a":"#f1f5f9",color:selId===p.id?"#fff":"#475569"}}>
            {p.name}
          </button>
        ))}
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:24}}>
        <VarCell label="Blended Rent / Unit" pf={pfRent} actual={m?.effRent||0} fmt={fmtD} higherBetter={true}/>
        <VarCell label="Occupancy %" pf={pfOcc} actual={m?.occPct||0} fmt={fmtPct} higherBetter={true}/>
        <VarCell label="Monthly NOI" pf={pfNoi} actual={m?.noi||0} fmt={fmtD} higherBetter={true}/>
        <VarCell label="I/O Coverage" pf={pfCov} actual={m?.dscr||0} fmt={n=>n.toFixed(2)+"x"} higherBetter={true}/>
      </div>
      <div style={{...S.card,marginBottom:24}}>
        <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:12}}>
          Floorplan Proforma (UW) vs. Latest Actual Rents
        </div>
        <div style={{overflowX:"auto"}}>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
            <thead>
              <tr style={{background:"#f8fafc"}}>
                {["Floorplan","Units","UW (Proforma) Rent","Latest Eff. Rent","$ Variance","% Variance","UW Revenue/Mo","Actual Revenue/Mo","Rev. Variance/Mo"].map(h=>(
                  <th key={h} style={{padding:"7px 10px",textAlign:h==="Floorplan"?"left":"right",color:"#64748b",fontWeight:600,fontSize:10,borderBottom:"1px solid #e2e8f0",textTransform:"uppercase",whiteSpace:"nowrap"}}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {prop.floorplans.map(f=>{
                const eff=(latestFPRents[f.id]||0);
                const rentVar=eff?eff-f.uwRent:null, rentVarPct=eff&&f.uwRent?(rentVar/f.uwRent)*100:null;
                const uwRev=f.uwRent*f.units, actRev=eff*f.units, revVar=eff?actRev-uwRev:null;
                const good=rentVar!=null&&rentVar>=0;
                return (
                  <tr key={f.id} style={{borderBottom:"1px solid #f1f5f9"}}>
                    <td style={{padding:"7px 10px",fontWeight:700}}>{f.label}</td>
                    <td style={{padding:"7px 10px",textAlign:"right",color:"#64748b"}}>{f.units}</td>
                    <td style={{padding:"7px 10px",textAlign:"right",color:"#92400e",fontWeight:600}}>{fmtD(f.uwRent)}</td>
                    <td style={{padding:"7px 10px",textAlign:"right",fontWeight:700,color:eff?good?"#16a34a":"#dc2626":"#94a3b8"}}>{eff?fmtD(eff):"—"}</td>
                    <td style={{padding:"7px 10px",textAlign:"right",fontWeight:700,color:rentVar==null?"#94a3b8":good?"#16a34a":"#dc2626"}}>{rentVar!=null?(rentVar>=0?"+":"")+fmtD(rentVar):"—"}</td>
                    <td style={{padding:"7px 10px",textAlign:"right",fontWeight:600,color:rentVarPct==null?"#94a3b8":rentVarPct>=0?"#16a34a":"#dc2626"}}>{rentVarPct!=null?(rentVarPct>=0?"+":"")+rentVarPct.toFixed(1)+"%":"—"}</td>
                    <td style={{padding:"7px 10px",textAlign:"right"}}>{fmtD(uwRev)}</td>
                    <td style={{padding:"7px 10px",textAlign:"right",fontWeight:600,color:eff?good?"#16a34a":"#dc2626":"#94a3b8"}}>{eff?fmtD(actRev):"—"}</td>
                    <td style={{padding:"7px 10px",textAlign:"right",fontWeight:700,color:revVar==null?"#94a3b8":revVar>=0?"#16a34a":"#dc2626"}}>{revVar!=null?(revVar>=0?"+":"")+fmtD(revVar):"—"}</td>
                  </tr>
                );
              })}
              {(()=>{
                const totUWRev=prop.floorplans.reduce((s,f)=>s+f.uwRent*f.units,0);
                const totActRev=prop.floorplans.reduce((s,f)=>s+((latestFPRents[f.id]||0)*f.units),0);
                const hasAct=Object.values(latestFPRents).some(v=>v>0);
                const totVar=hasAct?totActRev-totUWRev:null;
                return (
                  <tr style={{background:"#f0f9ff",fontWeight:700}}>
                    <td style={{padding:"8px 10px"}}>TOTAL</td>
                    <td style={{padding:"8px 10px",textAlign:"right"}}>{u}</td>
                    <td style={{padding:"8px 10px",textAlign:"right",color:"#1d4ed8"}}>{fmtD(blendUW(prop))}</td>
                    <td style={{padding:"8px 10px",textAlign:"right",color:"#1d4ed8"}}>{hasAct?fmtD(blendEff(prop,latestFPRents)):"—"}</td>
                    <td colSpan={2} style={{padding:"8px 10px"}}/>
                    <td style={{padding:"8px 10px",textAlign:"right"}}>{fmtD(totUWRev)}</td>
                    <td style={{padding:"8px 10px",textAlign:"right",color:hasAct?"#0f172a":"#94a3b8"}}>{hasAct?fmtD(totActRev):"—"}</td>
                    <td style={{padding:"8px 10px",textAlign:"right",color:totVar==null?"#94a3b8":totVar>=0?"#16a34a":"#dc2626"}}>{totVar!=null?(totVar>=0?"+":"")+fmtD(totVar):"—"}</td>
                  </tr>
                );
              })()}
            </tbody>
          </table>
        </div>
      </div>
      {trendData.length>0&&(
        <div style={{marginBottom:24}}>
          <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",letterSpacing:.5,marginBottom:12}}>
            📈 Variance Trend — Proforma vs. Actual Over Time
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:16}}>
            <div style={S.card}>
              <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Blended Rent: Proforma vs. Actual</div>
              <ResponsiveContainer width="100%" height={170}>
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                  <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/>
                  <Tooltip/><Legend iconSize={10} wrapperStyle={{fontSize:10}}/>
                  <Line type="monotone" dataKey="pfRent" stroke="#f59e0b" strokeDasharray="5 5" strokeWidth={1.5} name="Proforma Rent" dot={false}/>
                  <Line type="monotone" dataKey="actualRent" stroke="#3b82f6" strokeWidth={2} name="Actual Rent" dot={{r:3}}/>
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div style={S.card}>
              <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Rent Variance Gap (Actual − Proforma)</div>
              <ResponsiveContainer width="100%" height={170}>
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                  <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/>
                  <Tooltip/><ReferenceLine y={0} stroke="#64748b"/>
                  <Bar dataKey="rentVar" name="Rent Variance" radius={[3,3,0,0]} fill="#3b82f6" isAnimationActive={false}/>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div style={S.card}>
              <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Monthly NOI: Proforma vs. Actual</div>
              <ResponsiveContainer width="100%" height={170}>
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                  <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/>
                  <Tooltip/><Legend iconSize={10} wrapperStyle={{fontSize:10}}/>
                  <ReferenceLine y={prop.debtService} stroke="#dc2626" strokeDasharray="4 4" label={{value:"I/O",fontSize:9,fill:"#dc2626"}}/>
                  <Line type="monotone" dataKey="pfNOI" stroke="#f59e0b" strokeDasharray="5 5" strokeWidth={1.5} name="Proforma NOI" dot={false}/>
                  <Line type="monotone" dataKey="actualNOI" stroke="#10b981" strokeWidth={2} name="Actual NOI" dot={{r:3}}/>
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div style={S.card}>
              <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>I/O Coverage: Proforma vs. Actual</div>
              <ResponsiveContainer width="100%" height={170}>
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                  <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis domain={[0,Math.max(2,pfCov+0.5)]} tick={{fontSize:10}}/>
                  <Tooltip/><Legend iconSize={10} wrapperStyle={{fontSize:10}}/>
                  <ReferenceLine y={1.0} stroke="#dc2626" strokeDasharray="4 4" label={{value:"1.0x",fontSize:9,fill:"#dc2626"}}/>
                  <Line type="monotone" dataKey="pfDSCR" stroke="#f59e0b" strokeDasharray="5 5" strokeWidth={1.5} name="Proforma I/O Cov." dot={false}/>
                  <Line type="monotone" dataKey="actualDSCR" stroke="#8b5cf6" strokeWidth={2} name="Actual I/O Cov." dot={{r:3}}/>
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
      <div style={S.card}>
        <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:16}}>
          📅 Stabilization Timeline — Proforma vs. Projected Actual
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:16,marginBottom:20}}>
          {[
            {l:"Proforma Stab. Date", v:pfDate||"Not set", sub:pfDays!=null?(pfDays>0?pfDays+" days away":Math.abs(pfDays)+" days ago"):"", color:"#92400e"},
            {l:"Projected Actual Date", v:projDate||"Insufficient data", sub:projDate&&projDays!=null?(projDays>0?projDays+" days away":Math.abs(projDays)+" days ago"):"", color:projDate?(stabDelta!=null&&stabDelta>0?"#dc2626":"#16a34a"):"#94a3b8"},
            {l:"Schedule Variance", v:stabDelta!=null?(stabDelta===0?"On Schedule":stabDelta>0?"+"+stabDelta+" days behind":""+Math.abs(stabDelta)+" days ahead"):"—",
              sub:stabDelta!=null&&stabDelta>0?"Behind proforma schedule":stabDelta!=null&&stabDelta<0?"Ahead of proforma schedule":"",
              color:stabDelta==null?"#94a3b8":stabDelta<=0?"#16a34a":"#dc2626"},
          ].map(c=>(
            <div key={c.l} style={{background:"#f8fafc",borderRadius:8,padding:"16px",textAlign:"center"}}>
              <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:6}}>{c.l}</div>
              <div style={{fontSize:17,fontWeight:700,color:c.color}}>{c.v}</div>
              {c.sub&&<div style={{fontSize:11,color:"#94a3b8",marginTop:4}}>{c.sub}</div>}
            </div>
          ))}
        </div>
        {m&&(
          <div style={{marginTop:16,background:"#f8fafc",borderRadius:8,padding:"12px 14px",fontSize:12}}>
            <div style={{fontWeight:700,color:"#0f172a",marginBottom:4}}>Current Status</div>
            <div style={{color:"#475569",lineHeight:1.7}}>
              <span style={{fontWeight:600}}>{fmtPct(m.leasePct)}</span> leased · <span style={{fontWeight:600}}>{m.unitsToStab}</span> units to stabilization · Weekly absorption: <span style={{fontWeight:600}}>{m.absorption>=0?"+":""}{m.absorption}</span> units
              {m.weeksToStab&&<span> · At this pace: <span style={{fontWeight:600,color:projDate&&pfDate&&projDate>pfDate?"#dc2626":"#16a34a"}}>{m.weeksToStab} weeks</span> to target occupancy</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ConcessionsSandbox({props, weekly}) {
  const [open, setOpen] = useState(true);
  const [propId, setPropId] = useState(String(props[0]?.id||""));
  const [fpId, setFpId] = useState("__blend__");
  const [leaseMonths, setLeaseMonths] = useState(12);
  const [numLeases, setNumLeases] = useState(5);
  const [freeWeeks, setFreeWeeks] = useState(4);
  const [reducedMonths, setReducedMonths] = useState(0);
  const [reducedAmt, setReducedAmt] = useState(0);
  const [moveIn, setMoveIn] = useState(0);
  const [waivedFees, setWaivedFees] = useState(0);
  const [rentOverride, setRentOverride] = useState("");
  const [fpDropOpen, setFpDropOpen] = useState(false);

  const prop = props.find(p=>String(p.id)===propId)||props[0];
  if (!prop) return null;
  const wd = (weekly[prop.id]||[]).sort((a,b)=>b.weekEnding.localeCompare(a.weekEnding));
  const latest = wd[0]||null;
  const u = totalUnits(prop);
  const fp = prop.floorplans.find(f=>f.id===fpId);

  const latestFpRent = fp && latest ? ((latest.fpRents||{})[fp.id]||0) : 0;
  const actualRent = fp
    ? (latestFpRent || fp.uwRent)
    : (latest ? blendEff(prop, latest.fpRents||{}) : blendUW(prop));
  const uwRent = fp ? fp.uwRent : blendUW(prop);
  const baseRent = rentOverride ? +rentOverride : actualRent;
  const rentSource = rentOverride ? "manual" : (fp ? (latestFpRent ? "actual" : "uw-fallback") : (latest ? "actual" : "uw-fallback"));
  const rentSourceLabel = {"actual":"Latest Actual","uw-fallback":"UW Rent (no actuals yet)","manual":"Manual Override"}[rentSource];
  const rentSourceColor = {"actual":"#16a34a","uw-fallback":"#f59e0b","manual":"#7c3aed"}[rentSource];
  const baseLabel = fp ? fp.label : "Blended";

  const freeRentVal = (freeWeeks/4.33)*baseRent;
  const reducedRentVal = (+reducedAmt)*(+reducedMonths);
  const totalConcPerUnit = freeRentVal+reducedRentVal+(+moveIn)+(+waivedFees);
  const grossOverTerm = baseRent*leaseMonths;
  const effMonthlyRent = grossOverTerm>0 ? (grossOverTerm-totalConcPerUnit)/leaseMonths : 0;
  const rentDrop = baseRent-effMonthlyRent;
  const concPct = grossOverTerm>0 ? (totalConcPerUnit/grossOverTerm)*100 : 0;
  const paybackMonths = effMonthlyRent>0 ? totalConcPerUnit/effMonthlyRent : null;

  const currentNOI = latest ? calcNOI(prop,latest) : pfNOI(prop);
  const ds = prop.debtService||1;
  const currentDSCR = currentNOI/ds;
  const noiDelta = -rentDrop*numLeases;
  const adjNOI = currentNOI+noiDelta;
  const adjDSCR = adjNOI/ds;

  const surplusNOI = currentNOI-ds;
  const maxLeasesBE = rentDrop>0 ? (surplusNOI>0 ? Math.floor(surplusNOI/rentDrop) : 0) : 9999;

  const allocatedDS = u>0 ? ds/u : 0;
  const netLeaseVal = effMonthlyRent-allocatedDS;

  const scenarios = [
    {label:"No Concession",         fw:0, rm:0, ra:0, mi:0, wf:0},
    {label:"Current Settings",      fw:freeWeeks, rm:reducedMonths, ra:reducedAmt, mi:+moveIn, wf:+waivedFees},
    {label:"1 Mo Free / 12-mo",     fw:4.33, rm:0, ra:0, mi:0, wf:0},
    {label:"2 Mo Free / 14-mo",     fw:8.66, rm:0, ra:0, mi:0, wf:0},
    {label:"$500 Gift Card",        fw:0, rm:0, ra:0, mi:500, wf:0},
    {label:"$100 Off × 3 Mo",       fw:0, rm:3, ra:100, mi:0, wf:0},
  ].map(s=>{
    const tv = (s.fw/4.33)*baseRent + s.ra*s.rm + s.mi + s.wf;
    const er = grossOverTerm>0 ? (grossOverTerm-tv)/leaseMonths : baseRent;
    const rd = baseRent-er;
    const pct = grossOverTerm>0 ? (tv/grossOverTerm)*100 : 0;
    const adj = currentNOI-(rd*numLeases);
    return {...s, tv, er, rd, pct, adjDSCR: adj/ds};
  });

  const inpSm = {...S.inp, padding:"6px 8px", fontSize:12};

  return (
    <div style={{...S.card,marginBottom:20,border:"2px solid #8b5cf6"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer",marginBottom:open?18:0}} onClick={()=>setOpen(!open)}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <span style={{fontSize:16}}>🧪</span>
          <div style={{fontWeight:700,fontSize:13}}>Concessions Sandbox</div>
          <span style={{background:"#ede9fe",color:"#6d28d9",fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:8}}>What-If Analyzer</span>
        </div>
        <span style={{fontSize:12,color:"#64748b"}}>{open?"Hide ▲":"Show ▼"}</span>
      </div>

      {open&&(
        <div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:12,marginBottom:16}}>
            <div>
              <div style={S.lbl}>Property</div>
              <select value={propId} onChange={e=>{setPropId(e.target.value);setFpId("__blend__");}} style={S.inp}>
                {props.map(p=><option key={p.id} value={String(p.id)}>{p.name}</option>)}
              </select>
            </div>
            <div style={{position:"relative"}}>
              <div style={S.lbl}>Floorplan / Scope</div>
              <button onClick={()=>setFpDropOpen(o=>!o)}
                style={{...S.inp,textAlign:"left",cursor:"pointer",background:"#fff",display:"flex",justifyContent:"space-between",alignItems:"center",fontWeight:600}}>
                <span>{fpId==="__blend__"?"Blended Portfolio":prop.floorplans.find(f=>f.id===fpId)?.label||"Select..."}</span>
                <span style={{fontSize:10,color:"#94a3b8"}}>{fpDropOpen?"▲":"▼"}</span>
              </button>
              {fpDropOpen&&(
                <div style={{position:"absolute",top:"100%",left:0,right:0,background:"#fff",border:"1px solid #cbd5e1",borderRadius:8,zIndex:50,boxShadow:"0 4px 16px rgba(0,0,0,.1)",overflow:"hidden",marginTop:2}}>
                  <div onClick={()=>{setFpId("__blend__");setFpDropOpen(false);}}
                    style={{padding:"10px 14px",cursor:"pointer",background:fpId==="__blend__"?"#f0f9ff":"#fff",borderBottom:"1px solid #f1f5f9",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <span style={{fontWeight:700,fontSize:13,color:"#0f172a"}}>Blended Portfolio</span>
                    <div style={{textAlign:"right"}}>
                      <div style={{fontSize:11,color:"#64748b"}}>{totalUnits(prop)} total units</div>
                      <div style={{fontSize:11,fontWeight:700,color:"#16a34a"}}>{latest?fmtD(blendEff(prop,latest.fpRents||{})):"No data"} eff. rent</div>
                    </div>
                  </div>
                  {prop.floorplans.map(f=>{
                    const fActualRent = latest?((latest.fpRents||{})[f.id]||0):0;
                    const fLeased = latest?((latest.fpLeased||{})[f.id]||0):0;
                    const fAvail = f.units - fLeased;
                    const hasLeaseData = latest && (latest.fpLeased||{})[f.id] != null && (latest.fpLeased||{})[f.id] > 0;
                    const isSelected = fpId===f.id;
                    return (
                      <div key={f.id} onClick={()=>{setFpId(f.id);setFpDropOpen(false);}}
                        style={{padding:"10px 14px",cursor:"pointer",background:isSelected?"#f0f9ff":"#fff",borderBottom:"1px solid #f1f5f9",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                        <span style={{fontWeight:700,fontSize:13,color:"#0f172a"}}>{f.label}</span>
                        <div style={{textAlign:"right",display:"flex",gap:14,alignItems:"center"}}>
                          <div>
                            <div style={{fontSize:10,color:"#94a3b8",textTransform:"uppercase",fontWeight:600}}>Available</div>
                            <div style={{fontSize:13,fontWeight:700,color:!hasLeaseData?"#94a3b8":fAvail===0?"#16a34a":fAvail<=2?"#f59e0b":"#dc2626"}}>
                              {hasLeaseData?fAvail+" / "+f.units:"—"}
                            </div>
                          </div>
                          <div>
                            <div style={{fontSize:10,color:"#94a3b8",textTransform:"uppercase",fontWeight:600}}>Eff. Rent</div>
                            <div style={{fontSize:13,fontWeight:700,color:fActualRent>0?"#16a34a":"#94a3b8"}}>{fActualRent>0?fmtD(fActualRent):"No data"}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div>
              <div style={S.lbl}>Lease Term (months)</div>
              <input type="number" value={leaseMonths} onChange={e=>setLeaseMonths(+e.target.value)} style={S.inp} min={1} max={36}/>
            </div>
            <div>
              <div style={S.lbl}>Units Receiving Concession</div>
              <input type="number" value={numLeases} onChange={e=>setNumLeases(+e.target.value)} style={S.inp} min={1}/>
            </div>
          </div>

          <div style={{background:"#f0f9ff",borderRadius:8,padding:"10px 16px",marginBottom:16,fontSize:12,display:"flex",gap:20,flexWrap:"wrap",alignItems:"center"}}>
            <span><span style={{fontWeight:700,color:"#1e40af"}}>Rent Basis:</span> <span style={{fontWeight:700,color:rentSourceColor}}>{rentSourceLabel}</span> — {baseLabel} @ {fmtD(baseRent)}/mo</span>
            <div style={{display:"flex",alignItems:"center",gap:6,marginLeft:"auto"}}>
              <span style={{fontSize:11,color:"#64748b",fontWeight:600}}>Override rent:</span>
              <input type="number" value={rentOverride} onChange={e=>setRentOverride(e.target.value)} placeholder={fmtD(actualRent).replace("$","").replace(",","")}
                style={{width:90,padding:"4px 8px",borderRadius:5,border:"1px solid "+(rentOverride?"#7c3aed":"#cbd5e1"),fontSize:12,fontWeight:rentOverride?700:400}}/>
              {rentOverride&&<button onClick={()=>setRentOverride("")} style={{background:"#f1f5f9",border:"none",borderRadius:5,padding:"4px 8px",fontSize:11,cursor:"pointer",color:"#64748b"}}>Reset</button>}
            </div>
          </div>

          <div style={{fontWeight:700,fontSize:11,color:"#6d28d9",textTransform:"uppercase",marginBottom:10,letterSpacing:.5}}>Concession Structure</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:12,marginBottom:20}}>
            <div style={{background:"#faf5ff",borderRadius:8,padding:"12px 14px",border:"1px solid #ddd6fe"}}>
              <div style={{...S.lbl,color:"#6d28d9"}}>Free Weeks of Rent</div>
              <input type="number" value={freeWeeks} onChange={e=>setFreeWeeks(+e.target.value)} style={inpSm} min={0} step={0.5}/>
              <div style={{fontSize:10,color:"#94a3b8",marginTop:5}}>≈ {(freeWeeks/4.33).toFixed(2)} months · {fmtD(freeRentVal)} value</div>
              <div style={{display:"flex",gap:4,marginTop:6,flexWrap:"wrap"}}>
                {[4.33,8.66,13].map(w=><button key={w} onClick={()=>setFreeWeeks(w)} style={{fontSize:10,padding:"2px 6px",borderRadius:4,border:"1px solid #c4b5fd",background:freeWeeks===w?"#8b5cf6":"#fff",color:freeWeeks===w?"#fff":"#6d28d9",cursor:"pointer",fontWeight:600}}>{w===4.33?"1 mo":w===8.66?"2 mo":"3 mo"}</button>)}
              </div>
            </div>
            <div style={{background:"#faf5ff",borderRadius:8,padding:"12px 14px",border:"1px solid #ddd6fe"}}>
              <div style={{...S.lbl,color:"#6d28d9"}}>Reduced Rent Period</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:4}}>
                <input type="number" value={reducedMonths} onChange={e=>setReducedMonths(+e.target.value)} style={inpSm} placeholder="# months"/>
                <input type="number" value={reducedAmt} onChange={e=>setReducedAmt(+e.target.value)} style={inpSm} placeholder="$/mo off"/>
              </div>
              <div style={{fontSize:10,color:"#94a3b8",marginTop:5}}>{reducedMonths} mo @ {fmtD(+reducedAmt)} off · {fmtD(reducedRentVal)} value</div>
            </div>
            <div style={{background:"#faf5ff",borderRadius:8,padding:"12px 14px",border:"1px solid #ddd6fe"}}>
              <div style={{...S.lbl,color:"#6d28d9"}}>Move-In Discount / Gift</div>
              <input type="number" value={moveIn} onChange={e=>setMoveIn(+e.target.value)} style={inpSm} placeholder="One-time $" min={0}/>
              <div style={{fontSize:10,color:"#94a3b8",marginTop:5}}>One-time · {fmtD(+moveIn)} value</div>
              <div style={{display:"flex",gap:4,marginTop:6,flexWrap:"wrap"}}>
                {[250,500,1000].map(v=><button key={v} onClick={()=>setMoveIn(v)} style={{fontSize:10,padding:"2px 6px",borderRadius:4,border:"1px solid #c4b5fd",background:+moveIn===v?"#8b5cf6":"#fff",color:+moveIn===v?"#fff":"#6d28d9",cursor:"pointer",fontWeight:600}}>{fmtD(v)}</button>)}
              </div>
            </div>
            <div style={{background:"#faf5ff",borderRadius:8,padding:"12px 14px",border:"1px solid #ddd6fe"}}>
              <div style={{...S.lbl,color:"#6d28d9"}}>Waived Fees</div>
              <input type="number" value={waivedFees} onChange={e=>setWaivedFees(+e.target.value)} style={inpSm} placeholder="Total $" min={0}/>
              <div style={{fontSize:10,color:"#94a3b8",marginTop:5}}>Parking, admin, pet, etc. · {fmtD(+waivedFees)} value</div>
            </div>
          </div>

          <div style={{fontWeight:700,fontSize:11,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Per-Unit Economics</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:20}}>
            {[
              {l:"Total Concession Value",   v:fmtD(totalConcPerUnit),         color:"#dc2626"},
              {l:"Effective Monthly Rent",   v:fmtD(effMonthlyRent),           color:rentDrop>0?"#dc2626":"#16a34a"},
              {l:"Concession % of Gross",    v:concPct.toFixed(1)+"%",         color:concPct>10?"#dc2626":concPct>5?"#f59e0b":"#16a34a"},
              {l:"Concession Payback",       v:paybackMonths!=null?paybackMonths.toFixed(1)+" mo":"—", color:"#0f172a"},
            ].map(k=>(
              <div key={k.l} style={{background:"#f8fafc",borderRadius:8,padding:"14px",textAlign:"center"}}>
                <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:4}}>{k.l}</div>
                <div style={{fontSize:20,fontWeight:700,color:k.color}}>{k.v}</div>
              </div>
            ))}
          </div>

          <div style={{fontWeight:700,fontSize:11,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Portfolio Impact — {numLeases} Unit{numLeases!==1?"s":""} at This Concession</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:20}}>
            {[
              {l:"Monthly NOI Impact",       v:(noiDelta>=0?"+":"")+fmtD(noiDelta),        color:noiDelta>=0?"#16a34a":"#dc2626"},
              {l:"Adjusted Monthly NOI",     v:fmtD(adjNOI),                               color:adjNOI>=ds?"#16a34a":"#dc2626"},
              {l:"Adjusted I/O Coverage",    v:adjDSCR.toFixed(2)+"x",                     color:adjDSCR>=1?"#16a34a":adjDSCR>=0.85?"#f59e0b":"#dc2626"},
              {l:"Total Concession Outlay",  v:fmtD(totalConcPerUnit*numLeases),           color:"#dc2626"},
            ].map(k=>(
              <div key={k.l} style={{background:"#f8fafc",borderRadius:8,padding:"14px",textAlign:"center"}}>
                <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:4}}>{k.l}</div>
                <div style={{fontSize:20,fontWeight:700,color:k.color}}>{k.v}</div>
              </div>
            ))}
          </div>

          <div style={{fontWeight:700,fontSize:11,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Break-Even Analysis</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:20}}>
            <div style={{background:maxLeasesBE<numLeases?"#fee2e2":"#f0fdf4",borderRadius:8,padding:"16px",border:"1px solid "+(maxLeasesBE<numLeases?"#fca5a5":"#86efac")}}>
              <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:6}}>Max Units Before DSCR Drops Below 1.0x</div>
              <div style={{fontSize:26,fontWeight:700,color:maxLeasesBE<numLeases?"#dc2626":"#16a34a"}}>{maxLeasesBE>=9999?"Unlimited":maxLeasesBE+" units"}</div>
            </div>
            <div style={{background:"#f8fafc",borderRadius:8,padding:"16px"}}>
              <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:6}}>Lease vs. Leave Vacant</div>
              <div style={{fontSize:22,fontWeight:700,color:netLeaseVal>0?"#16a34a":"#dc2626"}}>{fmtD(netLeaseVal)}/mo per unit</div>
              <div style={{marginTop:6,fontSize:11,fontWeight:700,color:netLeaseVal>0?"#16a34a":"#dc2626"}}>
                {netLeaseVal>0?"✓ Better to lease with concession than stay vacant":"✗ Vacancy may be preferable at this level"}
              </div>
            </div>
            <div style={{background:"#f8fafc",borderRadius:8,padding:"16px"}}>
              <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:6}}>Monthly Carrying Cost Avoided</div>
              <div style={{fontSize:22,fontWeight:700,color:"#0f172a"}}>{fmtD(allocatedDS*numLeases)}/mo</div>
            </div>
          </div>

          <div style={{fontWeight:700,fontSize:11,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Scenario Comparison — {numLeases} Units</div>
          <div style={{overflowX:"auto"}}>
            <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
              <thead>
                <tr style={{background:"#f8fafc"}}>
                  {["Scenario","Concession Value","Eff. Monthly Rent","% of Gross","Adj. NOI","Adj. DSCR","vs. No Concession"].map(h=>(
                    <th key={h} style={{padding:"8px 10px",textAlign:h==="Scenario"?"left":"right",color:"#64748b",fontWeight:600,fontSize:10,borderBottom:"1px solid #e2e8f0",textTransform:"uppercase",whiteSpace:"nowrap"}}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {scenarios.map((s,i)=>{
                  const isBase = i===0;
                  const isCurrent = i===1;
                  const dscrDelta = s.adjDSCR-scenarios[0].adjDSCR;
                  return (
                    <tr key={s.label} style={{borderBottom:"1px solid #f1f5f9",background:isCurrent?"#faf5ff":isBase?"#f0fdf4":"transparent"}}>
                      <td style={{padding:"8px 10px",fontWeight:700,color:isCurrent?"#6d28d9":isBase?"#166534":"#0f172a"}}>{s.label}{isCurrent&&" ◀"}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",color:"#dc2626",fontWeight:600}}>{fmtD(s.tv)}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",fontWeight:700,color:s.rd>0?"#dc2626":"#16a34a"}}>{fmtD(s.er)}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",color:s.pct>10?"#dc2626":s.pct>5?"#f59e0b":"#16a34a",fontWeight:600}}>{s.pct.toFixed(1)}%</td>
                      <td style={{padding:"8px 10px",textAlign:"right",color:s.adjDSCR*ds>=ds?"#16a34a":"#dc2626",fontWeight:600}}>{fmtD(s.adjDSCR*ds)}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",fontWeight:700,color:s.adjDSCR>=1?"#16a34a":s.adjDSCR>=0.85?"#f59e0b":"#dc2626"}}>{s.adjDSCR.toFixed(3)}x</td>
                      <td style={{padding:"8px 10px",textAlign:"right",fontWeight:700,color:isBase?"#94a3b8":dscrDelta>=0?"#16a34a":"#dc2626"}}>{isBase?"—":(dscrDelta>=0?"+":"")+dscrDelta.toFixed(3)+"x"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ExecReportView({props, weekly, strategies, meetNotes}) {
  const [selId, setSelId] = useState("portfolio");
  const [reports, setReports] = useState({});
  const [loading, setLoading] = useState({});
  const [propWeeks, setPropWeeks] = useState({});
  const [portWeek, setPortWeek] = useState("");

  const allPortWeeks = [...new Set(
    props.flatMap(p => (weekly[p.id]||[]).map(w=>w.weekEnding))
  )].sort((a,b)=>b.localeCompare(a));

  const getPropWeeks = (prop) =>
    [...(weekly[prop.id]||[])].sort((a,b)=>b.weekEnding.localeCompare(a.weekEnding)).map(w=>w.weekEnding);

  const getSelPropWeek = (prop) => {
    const weeks = getPropWeeks(prop);
    return propWeeks[prop.id] || weeks[0] || "";
  };

  const reportDate = new Date().toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"});

  function buildPropSummary(prop, asOfDate) {
    const wd = weekly[prop.id] || [];
    const wdFiltered = asOfDate ? wd.filter(w=>w.weekEnding<=asOfDate) : wd;
    const m = calcMetrics(prop, wdFiltered);
    const u = totalUnits(prop);
    const pf = { noi: pfNOI(prop), dscr: pfDSCR(prop), rent: blendUW(prop), occ: prop.pfOccupancy };
    const activeStrats = strategies.filter(s => (s.propId === String(prop.id) || s.propId === "all") && s.status === "active");
    const sorted = [...wdFiltered].sort((a,b) => a.weekEnding.localeCompare(b.weekEnding));
    const last4 = sorted.slice(-4);
    const avgAbs = last4.length ? last4.reduce((s,w) => s + (w.newLeases - w.moveOuts), 0) / last4.length : null;
    return { prop, m, u, pf, activeStrats, avgAbs };
  }

  function buildPortfolioSummary(asOfDate) {
    const summaries = props.map(p => buildPropSummary(p, asOfDate));
    let totNOI=0,totDS=0,totUnits=0,totLeased=0;
    summaries.forEach(({prop,m,u})=>{
      totUnits+=u;
      if(m){totNOI+=m.noi;totLeased+=m.latest.leasedUnits;}
      totDS+=prop.debtService;
    });
    const portDSCR=totDS>0?totNOI/totDS:0;
    const portLeasePct=totUnits>0?(totLeased/totUnits)*100:0;
    const covering=summaries.filter(({m})=>m&&m.dscr>=1.0).length;
    const atRisk=summaries.filter(({m})=>m&&m.dscr>=0.85&&m.dscr<1.0).length;
    const shortfall=summaries.filter(({m})=>m&&m.dscr<0.85).length;
    const noData=summaries.filter(({m})=>!m).length;
    return {summaries,totNOI,totDS,totUnits,totLeased,portDSCR,portLeasePct,covering,atRisk,shortfall,noData};
  }

  function buildPrompt(selId) {
    const asOfDate = selId === "portfolio" ? (portWeek||null) : (getSelPropWeek(props.find(p=>String(p.id)===selId))||null);
    const asOfLabel = asOfDate ? `As of week ending ${asOfDate}` : reportDate;

    if (selId === "portfolio") {
      const ps = buildPortfolioSummary(asOfDate);
      const propLines = ps.summaries.map(({prop,m,u,activeStrats,avgAbs})=>{
        if(!m) return `- ${prop.name}: ${u} units, no data as of this week.`;
        return `- ${prop.name}: ${u} units | Leased: ${fmtPct(m.leasePct)} | I/O Coverage: ${m.dscr.toFixed(2)}x | I/O Gap: ${fmtD(m.dsGap)}/mo | Blended Rent: ${fmtD(m.effRent)} vs PF ${fmtD(m.uwRent)} | Proj. Stab: ${m.projStabDate||"insufficient data"} | Active Strategies: ${activeStrats.length} | 4-wk avg absorption: ${avgAbs!=null?avgAbs.toFixed(1):"n/a"}`;
      }).join("\n");
      const recentNotes = meetNotes.slice(0,3).map(n=>`[${n.date}] ${n.text}`).join("\n");
      return `You are an experienced multifamily asset manager writing a weekly executive summary for a portfolio of lease-up properties. ${asOfLabel}.

PORTFOLIO SNAPSHOT:
- Total Units: ${ps.totUnits}
- Portfolio Leased %: ${fmtPct(ps.portLeasePct)}
- Portfolio I/O Coverage: ${ps.portDSCR.toFixed(2)}x
- Properties Covering I/O: ${ps.covering}/${props.length}
- At Risk (0.85–1.0x): ${ps.atRisk} | Shortfall (<0.85x): ${ps.shortfall} | No Data: ${ps.noData}

PROPERTY BREAKDOWN:
${propLines}

RECENT MEETING NOTES:
${recentNotes||"None recorded."}

Write a concise 3-paragraph executive summary suitable for a weekly investor/ownership update. Paragraph 1: portfolio-level performance and I/O coverage status. Paragraph 2: notable property-level highlights — both positive performers and properties of concern. Paragraph 3: key risks, recommended actions, and near-term outlook. Use professional tone. Be specific with numbers. Do not use bullet points — write in flowing prose.`;
    } else {
      const prop = props.find(p=>String(p.id)===selId);
      if(!prop) return null;
      const {m,u,pf,activeStrats,avgAbs} = buildPropSummary(prop, null);
      const wd = (weekly[prop.id]||[]).sort((a,b)=>a.weekEnding.localeCompare(b.weekEnding));
      const last4 = wd.slice(-4);
      const weeklyLines = last4.map(w=>{
        const eff=blendEff(prop,w.fpRents||{}),noi=calcNOI(prop,w);
        return `  Week ${w.weekEnding}: Leased ${w.leasedUnits}/${u} | Eff. Rent ${fmtD(eff)} | NOI ${fmtD(noi)} | New ${w.newLeases} Move-outs ${w.moveOuts} | Conc. ${fmtD(w.concessions)}`;
      }).join("\n");
      const stratLines = activeStrats.map(s=>`  - [${STRAT_CATS[s.category]?.label||s.category}] ${s.title}: deployed ${s.weekDeployed}, target ${s.targetMetric} >= ${s.targetValue}`).join("\n");
      // Property-specific notes + portfolio-wide notes, most recent 5
      const propNotes = meetNotes
        .filter(n=>(n.propIds||[]).includes(String(prop.id))||(n.propIds||[]).length===0)
        .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
      const notesLines = propNotes.map(n=>{
        const linkedStrats = strategies.filter(s=>(n.stratIds||[]).includes(s.id)).map(s=>s.title).join(", ");
        return `  [${n.date}]${linkedStrats?` (re: ${linkedStrats})`:""} ${n.text}`;
      }).join("\n");
      return `You are an experienced multifamily asset manager writing a weekly property-level executive summary. ${asOfLabel}.

PROPERTY: ${prop.name}
Total Units: ${u} | Floorplans: ${prop.floorplans.length} | Monthly I/O Payment: ${fmtD(prop.debtService)} | Target Occupancy: ${prop.targetOccupancy}%

PROFORMA TARGETS:
- PF Rent: ${fmtD(pf.rent)} | PF Occupancy: ${fmtPct(pf.occ)} | PF NOI: ${fmtD(pf.noi)} | PF I/O Coverage: ${pf.dscr.toFixed(2)}x

CURRENT ACTUALS:
${m?`- Leased: ${fmtPct(m.leasePct)} (${m.latest.leasedUnits}/${u} units)
- Blended Eff. Rent: ${fmtD(m.effRent)} (vs PF ${fmtD(m.uwRent)}, variance ${(m.rentVariance>=0?"+":"")+fmtD(m.rentVariance)})
- Monthly NOI: ${fmtD(m.noi)} | I/O Coverage: ${m.dscr.toFixed(2)}x | I/O Gap: ${fmtD(m.dsGap)}/mo
- Units to Stabilization: ${m.unitsToStab} | Projected Stab. Date: ${m.projStabDate||"insufficient data"}`:"No data."}

RECENT 4-WEEK LOG:
${weeklyLines||"No data."}

ACTIVE STRATEGIES (${activeStrats.length}):
${stratLines||"  None logged."}

RECENT DECISIONS & MEETING NOTES (${propNotes.length}):
${notesLines||"  None recorded."}

Write a concise 3-paragraph executive summary for ownership. Paragraph 1: current leasing and financial performance vs. proforma. Paragraph 2: strategy effectiveness, recent decisions, and absorption trends. Paragraph 3: risks, recommended actions, and path to stabilization. Professional tone, specific numbers, flowing prose — no bullet points.`;
    }
  }

  async function generateReport(id) {
    const prompt = buildPrompt(id);
    if(!prompt) return;
    const reportKey = id + "_" + (id==="portfolio" ? portWeek : getSelPropWeek(props.find(p=>String(p.id)===id)));
    setLoading(l=>({...l,[reportKey]:true}));
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:1000,messages:[{role:"user",content:prompt}]})
      });
      const data = await res.json();
      const text = data.content?.filter(b=>b.type==="text").map(b=>b.text).join("")||"Unable to generate report.";
      setReports(r=>({...r,[reportKey]:text}));
    } catch(e) {
      setReports(r=>({...r,[reportKey]:"Error generating report. Please try again."}));
    }
    setLoading(l=>({...l,[reportKey]:false}));
  }

  const selProp = selId!=="portfolio" ? props.find(p=>String(p.id)===selId) : null;
  const asOfDate = selId==="portfolio" ? (portWeek||null) : (selProp?getSelPropWeek(selProp):null);
  const ps = buildPortfolioSummary(asOfDate);
  const selSummary = selProp ? buildPropSummary(selProp, asOfDate) : null;
  const reportKey = selId + "_" + (asOfDate||"latest");

  return (
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20,flexWrap:"wrap",gap:12}}>
        <div>
          <div style={{fontWeight:700,fontSize:20,color:"#0f172a"}}>Executive Report</div>
          <div style={{fontSize:12,color:"#94a3b8",marginTop:2}}>{reportDate}</div>
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          <button onClick={()=>setSelId("portfolio")}
            style={{padding:"7px 16px",borderRadius:8,border:"none",cursor:"pointer",fontSize:12,fontWeight:600,
              background:selId==="portfolio"?"#0f172a":"#f1f5f9",color:selId==="portfolio"?"#fff":"#475569"}}>
            Portfolio
          </button>
          {props.map(p=>(
            <button key={p.id} onClick={()=>setSelId(String(p.id))}
              style={{padding:"7px 16px",borderRadius:8,border:"none",cursor:"pointer",fontSize:12,fontWeight:600,
                background:selId===String(p.id)?"#0f172a":"#f1f5f9",color:selId===String(p.id)?"#fff":"#475569"}}>
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {selId === "portfolio" && (
        <div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:12,marginBottom:20}}>
            {[
              {l:"Total Units",v:ps.totUnits.toLocaleString(),color:"#0f172a"},
              {l:"Portfolio Leased %",v:fmtPct(ps.portLeasePct),color:ps.portLeasePct>=85?"#16a34a":"#dc2626"},
              {l:"Portfolio I/O Coverage",v:ps.portDSCR>0?ps.portDSCR.toFixed(2)+"x":"—",color:ps.portDSCR>=1?"#16a34a":ps.portDSCR>=0.85?"#f59e0b":"#dc2626"},
              {l:"Covering I/O",v:`${ps.covering} / ${props.length}`,color:ps.covering===props.length?"#16a34a":"#f59e0b"},
              {l:"Active Strategies",v:strategies.filter(s=>s.status==="active").length,color:"#1d4ed8"},
            ].map(k=>(
              <div key={k.l} style={{...S.card,textAlign:"center",padding:"16px 12px"}}>
                <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:6}}>{k.l}</div>
                <div style={{fontSize:22,fontWeight:700,color:k.color}}>{k.v}</div>
              </div>
            ))}
          </div>
          <div style={{...S.card,marginBottom:20}}>
            <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:14}}>Property Status Summary</div>
            <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
              <thead>
                <tr style={{background:"#f8fafc"}}>
                  {["Property","Units","Leased %","I/O Coverage","I/O Gap/Mo","Blended Rent","vs PF","Proj. Stab.","Status"].map(h=>(
                    <th key={h} style={{padding:"7px 10px",textAlign:h==="Property"?"left":"right",color:"#64748b",fontWeight:600,fontSize:10,borderBottom:"1px solid #e2e8f0",textTransform:"uppercase",whiteSpace:"nowrap"}}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ps.summaries.map(({prop,m,u})=>{
                  const dscr=m?.dscr;
                  const dscrColor=dscr==null?"#94a3b8":dscr>=1?"#16a34a":dscr>=0.85?"#f59e0b":"#dc2626";
                  return (
                    <tr key={prop.id} style={{borderBottom:"1px solid #f1f5f9"}}>
                      <td style={{padding:"8px 10px",fontWeight:700}}>{prop.name}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",color:"#64748b"}}>{u}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",fontWeight:600}}>{m?fmtPct(m.leasePct):"—"}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",fontWeight:700,color:dscrColor}}>{m?m.dscr.toFixed(2)+"x":"—"}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",fontWeight:600,color:m?(m.dsGap>=0?"#16a34a":"#dc2626"):"#94a3b8"}}>{m?fmtD(m.dsGap):"—"}</td>
                      <td style={{padding:"8px 10px",textAlign:"right"}}>{m?fmtD(m.effRent):"—"}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",fontWeight:600,color:m?(m.rentVariance>=0?"#16a34a":"#dc2626"):"#94a3b8"}}>{m?(m.rentVariance>=0?"+":"")+fmtD(m.rentVariance):"—"}</td>
                      <td style={{padding:"8px 10px",textAlign:"right",fontSize:11,color:"#64748b"}}>{m?.projStabDate||"—"}</td>
                      <td style={{padding:"8px 10px",textAlign:"right"}}><SBadge dscr={dscr}/></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={S.card}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
              <div style={{fontWeight:700,fontSize:14,color:"#0f172a"}}>AI-Generated Executive Summary</div>
              <button onClick={()=>generateReport("portfolio")} disabled={loading[reportKey]}
                style={{background:loading[reportKey]?"#94a3b8":"#0f172a",color:"#fff",border:"none",borderRadius:8,
                  padding:"9px 20px",fontSize:12,fontWeight:700,cursor:loading[reportKey]?"not-allowed":"pointer"}}>
                {loading[reportKey]?"Generating...":"✦ Generate Summary"}
              </button>
            </div>
            {reports[reportKey]?(
              <div style={{background:"#f8fafc",borderRadius:8,padding:"20px 22px",lineHeight:1.8,fontSize:13,color:"#1e293b",whiteSpace:"pre-wrap"}}>
                {reports[reportKey]}
              </div>
            ):(
              <div style={{background:"#f8fafc",borderRadius:8,padding:"32px",textAlign:"center",color:"#94a3b8"}}>
                <div style={{fontSize:32,marginBottom:10}}>✦</div>
                <div style={{fontWeight:600,fontSize:13}}>Click "Generate Summary" to create an AI-written narrative.</div>
              </div>
            )}
          </div>
        </div>
      )}

      {selId !== "portfolio" && selProp && selSummary && (
        <div>
          <div style={{...S.card,marginBottom:20}}>
            <div style={{fontWeight:700,fontSize:18,color:"#0f172a",marginBottom:4}}>{selProp.name}</div>
            <div style={{fontSize:12,color:"#64748b"}}>{selSummary.u} units · I/O: {fmtD(selProp.debtService)}/mo</div>
          </div>
          {selSummary.m && (
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginBottom:20}}>
              <VarCell label="Blended Rent" pf={selSummary.pf.rent} actual={selSummary.m.effRent} fmt={fmtD} higherBetter={true}/>
              <VarCell label="Occupancy %" pf={selSummary.pf.occ} actual={selSummary.m.occPct} fmt={fmtPct} higherBetter={true}/>
              <VarCell label="Monthly NOI" pf={selSummary.pf.noi} actual={selSummary.m.noi} fmt={fmtD} higherBetter={true}/>
              <VarCell label="I/O Coverage" pf={selSummary.pf.dscr} actual={selSummary.m.dscr} fmt={n=>n.toFixed(2)+"x"} higherBetter={true}/>
            </div>
          )}
          <div style={S.card}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
              <div style={{fontWeight:700,fontSize:14,color:"#0f172a"}}>AI-Generated Property Summary</div>
              <button onClick={()=>generateReport(selId)} disabled={loading[reportKey]}
                style={{background:loading[reportKey]?"#94a3b8":"#0f172a",color:"#fff",border:"none",borderRadius:8,
                  padding:"9px 20px",fontSize:12,fontWeight:700,cursor:loading[reportKey]?"not-allowed":"pointer"}}>
                {loading[reportKey]?"Generating...":"✦ Generate Summary"}
              </button>
            </div>
            {reports[reportKey]?(
              <div style={{background:"#f8fafc",borderRadius:8,padding:"20px 22px",lineHeight:1.8,fontSize:13,color:"#1e293b",whiteSpace:"pre-wrap"}}>
                {reports[reportKey]}
              </div>
            ):(
              <div style={{background:"#f8fafc",borderRadius:8,padding:"32px",textAlign:"center",color:"#94a3b8"}}>
                <div style={{fontSize:32,marginBottom:10}}>✦</div>
                <div style={{fontWeight:600,fontSize:13}}>Click "Generate Summary" to create an AI-written narrative.</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [view,setView]             = useState("Portfolio Overview");
  const [props,setProps]           = useState(defaultProperties);
  const [weekly,setWeekly]         = useState({});
  const [strategies,setStrats]     = useState([]);
  const [meetNotes,setNotes]       = useState([]);
  const [selProp,setSelProp]       = useState(null);
  const [entry,setEntry]           = useState(null);
  const [saving,setSaving]         = useState(false);
  const [loaded,setLoaded]         = useState(false);
  const [showAddProp,setShowAddProp]   = useState(false);
  const [showAddStrat,setShowAddStrat] = useState(false);
  const [showAddNote,setShowAddNote]   = useState(false);
  const [showBE,setShowBE]         = useState(true);
  const [fpFilter,setFpFilter]     = useState("");
  const [beOcc,setBeOcc]           = useState(85);
  const [bePropId,setBePropId]     = useState("");
  const [newProp,setNewProp]       = useState({name:"",debtService:"",targetOccupancy:"93",pfOccupancy:"95",pfStabDate:"",pfOpex:"",floorplans:[]});
  const [editProp,setEditProp]     = useState(null);
  const [newNote,setNewNote]       = useState({date:new Date().toISOString().split("T")[0],text:"",propIds:[],stratIds:[]});
  const blankStrat = () => ({propId:String(props[0]?.id||"all"),category:"pricing",title:"",description:"",affectedFPs:[],weekDeployed:new Date().toISOString().split("T")[0],targetMetric:"dscr",targetValue:"",targetWeeks:"",status:"active"});
  const [newStrat,setNewStrat]     = useState(blankStrat());
  const [detailWeek, setDetailWeek] = useState({});
  const [expandedProp, setExpandedProp] = useState(null);
  const [showExport, setShowExport] = useState(false);
  const [copied, setCopied] = useState(false);

  function openEdit(prop) {
    setEditProp({...prop,debtService:String(prop.debtService),targetOccupancy:String(prop.targetOccupancy),pfOccupancy:String(prop.pfOccupancy||""),pfStabDate:prop.pfStabDate||"",pfOpex:String(prop.pfOpex||""),floorplans:prop.floorplans.map(f=>({...f,units:String(f.units),uwRent:String(f.uwRent)}))});
    setShowAddProp(false);
  }
  function saveEdit() {
    const fps=editProp.floorplans.filter(f=>f.label&&+f.units>0).map(f=>({id:f.label,label:f.label,units:+f.units,uwRent:+f.uwRent||0}));
    const updated=props.map(p=>p.id===editProp.id?{...p,name:editProp.name,debtService:+editProp.debtService,targetOccupancy:+editProp.targetOccupancy,pfOccupancy:+editProp.pfOccupancy,pfStabDate:editProp.pfStabDate,pfOpex:+editProp.pfOpex,floorplans:fps}:p);
    setProps(updated);persist(updated,weekly,strategies,meetNotes);setEditProp(null);
  }

  useEffect(()=>{
    async function load(){
      try {
        const p=await window.storage.get("lu_p5"),w=await window.storage.get("lu_w5"),s=await window.storage.get("lu_s5"),n=await window.storage.get("lu_n5");
        if(p)setProps(JSON.parse(p.value));
        if(w)setWeekly(JSON.parse(w.value));
        if(s)setStrats(JSON.parse(s.value));
        if(n)setNotes(JSON.parse(n.value));
      } catch(e){}
      setLoaded(true);
    }
    load();
  },[]);

  async function persist(p=props,w=weekly,s=strategies,n=meetNotes){
    setSaving(true);
    try {
      await window.storage.set("lu_p5",JSON.stringify(p));
      await window.storage.set("lu_w5",JSON.stringify(w));
      await window.storage.set("lu_s5",JSON.stringify(s));
      await window.storage.set("lu_n5",JSON.stringify(n));
    } catch(e){}
    setSaving(false);
  }

  function openEntry(prop){
    const ex=weekly[prop.id]||[],today=new Date().toISOString().split("T")[0];
    const found=ex.find(w=>w.weekEnding===today),base=wkTpl(prop.id,prop);
    if(found){const m={...base,...found};prop.floorplans.forEach(f=>{if(m.fpRents[f.id]==null)m.fpRents[f.id]=0;});setEntry(m);}
    else setEntry(base);
    setSelProp(prop);setFpFilter("");setView("Weekly Entry");
  }
  function submitEntry(){
    const upd={...weekly},arr=[...(upd[selProp.id]||[])];
    const idx=arr.findIndex(w=>w.weekEnding===entry.weekEnding);
    if(idx>=0)arr[idx]=entry;else arr.push(entry);
    upd[selProp.id]=arr;setWeekly(upd);persist(props,upd,strategies,meetNotes);
    setView("Portfolio Overview");
  }
  function addProperty(){
    const fps=newProp.floorplans.filter(f=>f.label&&+f.units>0).map(f=>({id:f.label,label:f.label,units:+f.units,uwRent:+f.uwRent||0}));
    const p={id:Date.now(),name:newProp.name,debtService:+newProp.debtService,targetOccupancy:+newProp.targetOccupancy,pfOccupancy:+newProp.pfOccupancy,pfStabDate:newProp.pfStabDate,pfOpex:+newProp.pfOpex,floorplans:fps};
    const upd=[...props,p];setProps(upd);persist(upd,weekly,strategies,meetNotes);
    setShowAddProp(false);setNewProp({name:"",debtService:"",targetOccupancy:"93",pfOccupancy:"95",pfStabDate:"",pfOpex:"",floorplans:[]});
  }
  function saveStrat(){
    const s={...newStrat,id:genId()};
    const upd=[...strategies,s];setStrats(upd);persist(props,weekly,upd,meetNotes);
    setShowAddStrat(false);setNewStrat(blankStrat());
  }
  function updateStratStatus(id,status){
    const upd=strategies.map(s=>s.id===id?{...s,status}:s);
    setStrats(upd);persist(props,weekly,upd,meetNotes);
  }
  function deleteStrat(id){
    const upd=strategies.filter(s=>s.id!==id);
    setStrats(upd);persist(props,weekly,upd,meetNotes);
  }
  function saveNote(){
    const upd=[{...newNote,id:genId()},...meetNotes];
    setNotes(upd);persist(props,weekly,strategies,upd);
    setShowAddNote(false);setNewNote({date:new Date().toISOString().split("T")[0],text:"",propIds:[],stratIds:[]});
  }
  function deleteNote(id){
    const upd=meetNotes.filter(n=>n.id!==id);
    setNotes(upd);persist(props,weekly,strategies,upd);
  }
  function toggleNoteTag(field,id){
    const cur=newNote[field]||[];
    setNewNote({...newNote,[field]:cur.includes(id)?cur.filter(x=>x!==id):[...cur,id]});
  }
  function toggleFP(id){
    const a=newStrat.affectedFPs;
    setNewStrat({...newStrat,affectedFPs:a.includes(id)?a.filter(x=>x!==id):[...a,id]});
  }
  const propStrategies = (prop) => strategies.filter(s=>s.propId===String(prop.id)||s.propId==="all");
  const bePropObj=(bePropId?props.find(p=>String(p.id)===bePropId):props[0])||null;
  const beLatest=bePropObj?(weekly[bePropObj.id]||[]).sort((a,b)=>b.weekEnding.localeCompare(a.weekEnding))[0]:null;
  const beCurRent=beLatest?blendEff(bePropObj,beLatest.fpRents||{}):0;
  const beCurOpex=beLatest?(beLatest.opex||0):0;
  const beRequired=bePropObj?((bePropObj.debtService+beCurOpex)/(totalUnits(bePropObj)*(beOcc/100))):0;
  const beGap=beRequired-beCurRent;

  if(!loaded) return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",fontFamily:"sans-serif"}}>Loading...</div>;

  return (
    <div style={{fontFamily:"'Inter',sans-serif",background:"#f8fafc",minHeight:"100vh"}}>
      <div style={{background:"#0f172a",color:"#fff",padding:"16px 28px",display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
        <div>
          <div style={{fontSize:18,fontWeight:700}}>Lease-Up Stabilization Tracker</div>
          <div style={{fontSize:11,color:"#94a3b8",marginTop:2}}>Weekly Performance · Proforma vs. Actual · Strategy Impact</div>
        </div>
        <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
          {VIEWS.filter(v=>v!=="Weekly Entry").map(v=>(
            <button key={v} onClick={()=>setView(v)}
              style={{padding:"6px 12px",borderRadius:6,border:"none",cursor:"pointer",fontSize:11,fontWeight:600,
                background:view===v?"#3b82f6":"#1e293b",color:view===v?"#fff":"#94a3b8"}}>
              {v}
            </button>
          ))}
          {saving&&<span style={{color:"#64748b",fontSize:11,alignSelf:"center",marginLeft:6}}>Saving...</span>}
          <button onClick={()=>setShowExport(true)} style={{padding:"6px 14px",borderRadius:6,border:"none",cursor:"pointer",fontSize:11,fontWeight:700,background:"#10b981",color:"#fff",marginLeft:4}}>
            ↓ Export Data
          </button>
          <label style={{padding:"6px 14px",borderRadius:6,border:"none",cursor:"pointer",fontSize:11,fontWeight:700,background:"#f59e0b",color:"#fff",marginLeft:2}}>
            ↑ Import
            <input type="file" accept=".json" style={{display:"none"}} onChange={e=>{
              const file=e.target.files[0]; if(!file) return;
              const reader=new FileReader();
              reader.onload=ev=>{
                try {
                  const d=JSON.parse(ev.target.result);
                  if(d.properties){
                    if(d.properties) setProps(d.properties);
                    if(d.weekly) setWeekly(d.weekly);
                    if(d.strategies) setStrats(d.strategies);
                    if(d.meetNotes) setNotes(d.meetNotes);
                    persist(d.properties||props,d.weekly||weekly,d.strategies||strategies,d.meetNotes||meetNotes);
                    alert("Full backup imported successfully!");
                  } else if(d.weeklyEntry){
                    const we=d.weeklyEntry;
                    const matchProp=props.find(p=>p.name.toLowerCase()===we.propertyName.toLowerCase());
                    if(!matchProp){alert("Property '"+we.propertyName+"' not found.");return;}
                    const arr=[...(weekly[matchProp.id]||[])];
                    const fpRents={};
                    const fpLeased={};
                    if(we.floorplanRents){
                      we.floorplanRents.forEach(fr=>{
                        const mfp=matchProp.floorplans.find(f=>f.label.toLowerCase()===fr.label.toLowerCase());
                        if(mfp){
                          fpRents[mfp.id]=fr.rent||0;
                          if(fr.leased!=null) fpLeased[mfp.id]=fr.leased;
                        }
                      });
                    }
                    const entryObj={propId:matchProp.id,weekEnding:we.weekEnding,leasedUnits:we.leasedUnits||0,occupiedUnits:we.occupiedUnits||0,fpRents,fpLeased,newLeases:we.newLeases||0,renewals:we.renewals||0,moveOuts:we.moveOuts||0,concessions:we.concessions||0,opex:we.opex||0,notes:we.notes||""};
                    const idx=arr.findIndex(w=>w.weekEnding===entryObj.weekEnding);
                    if(idx>=0)arr[idx]=entryObj;else arr.push(entryObj);
                    const newWeekly={...weekly,[matchProp.id]:arr};
                    setWeekly(newWeekly);
                    persist(props,newWeekly,strategies,meetNotes);
                    alert("Week of "+we.weekEnding+" imported for "+matchProp.name+"!");
                  } else{alert("Unrecognized file format.");}
                } catch(err){alert("Invalid file.");}
              };
              reader.readAsText(file);
              e.target.value="";
            }}/>
          </label>
        </div>
      </div>

      <div style={{padding:"24px 28px",maxWidth:1300,margin:"0 auto"}}>

        {view==="Proforma"&&<ProformaView props={props} weekly={weekly}/>}
        {view==="Executive Report"&&<ExecReportView props={props} weekly={weekly} strategies={strategies} meetNotes={meetNotes}/>}

        {view==="Portfolio Overview"&&(
          <>
            {(()=>{
              const hasAnyData = props.some(p=>(weekly[p.id]||[]).length>0);
              if (!hasAnyData) return null;

              // Build per-property rows with per-floorplan vacancy detail
              const rows = props.map(prop=>{
                const u = totalUnits(prop);
                const m = calcMetrics(prop, weekly[prop.id]);
                const leased = m?.latest?.leasedUnits||0;
                const unleased = u - leased;
                const dsPerUnit = u>0 ? prop.debtService/u : 0;
                const vacancyCost = unleased * dsPerUnit;
                const fpRents = m?.latest?.fpRents||{};
                const fpLeased = m?.latest?.fpLeased||{};
                const hasFpLeasedData = Object.values(fpLeased).some(v=>v>0);
                // Per-floorplan breakdown
                const fpRows = prop.floorplans.map(f=>{
                  const fpLsd = hasFpLeasedData ? (fpLeased[f.id]||0) : null;
                  const fpUnleased = fpLsd!=null ? Math.max(0, f.units - fpLsd) : null;
                  const fpCost = fpUnleased!=null ? fpUnleased * dsPerUnit : null;
                  const eff = fpRents[f.id]||0;
                  return {f, fpLsd, fpUnleased, fpCost, eff};
                });
                return {prop, u, leased, unleased, dsPerUnit, vacancyCost, m, fpRows, hasFpLeasedData};
              });

              const totUnleased = rows.reduce((s,r)=>s+r.unleased,0);
              const totVacCost = rows.reduce((s,r)=>s+r.vacancyCost,0);
              const totUnits = rows.reduce((s,r)=>s+r.u,0);

              // Portfolio-level floorplan rollup: group by label across all properties
              const fpRollup = {};
              rows.forEach(({prop,fpRows,hasFpLeasedData,dsPerUnit})=>{
                fpRows.forEach(({f,fpLsd,fpUnleased})=>{
                  const key = f.label;
                  if (!fpRollup[key]) fpRollup[key] = {label:key, totalUnits:0, totalLeased:0, totalUnleased:0, totalCost:0, hasData:false};
                  fpRollup[key].totalUnits += f.units;
                  if (fpLsd!=null) {
                    fpRollup[key].totalLeased += fpLsd;
                    fpRollup[key].totalUnleased += fpUnleased;
                    fpRollup[key].totalCost += fpUnleased * dsPerUnit;
                    fpRollup[key].hasData = true;
                  }
                });
              });
              const rollupRows = Object.values(fpRollup).sort((a,b)=>b.totalUnleased-a.totalUnleased);

              return (
                <div style={{...S.card,marginBottom:24,border:"2px solid #e2e8f0"}}>
                  {/* Header */}
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16,flexWrap:"wrap",gap:10}}>
                    <div style={{display:"flex",alignItems:"center",gap:10}}>
                      <span style={{fontSize:18}}>🏠</span>
                      <div>
                        <div style={{fontWeight:700,fontSize:14,color:"#0f172a"}}>Vacancy Tracker</div>
                        <div style={{fontSize:11,color:"#94a3b8",marginTop:1}}>Unleased units by floorplan & carrying cost — as of latest weekly entry</div>
                      </div>
                    </div>
                    <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
                      {[
                        {l:"Total Unleased Units", v:totUnleased, color:totUnleased===0?"#16a34a":"#dc2626"},
                        {l:"Portfolio Leased", v:fmtPct(totUnits>0?((totUnits-totUnleased)/totUnits)*100:0), color:totUnleased===0?"#16a34a":"#0f172a"},
                        {l:"Monthly Vacancy Cost", v:fmtD(totVacCost), color:"#dc2626"},
                      ].map(k=>(
                        <div key={k.l} style={{textAlign:"right"}}>
                          <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase"}}>{k.l}</div>
                          <div style={{fontSize:20,fontWeight:700,color:k.color}}>{k.v}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Per-property rows */}
                  <div style={{display:"grid",gap:10,marginBottom:20}}>
                    {rows.map(({prop,u,leased,unleased,dsPerUnit,vacancyCost,m,fpRows,hasFpLeasedData})=>{
                      const leasePct = u>0?(leased/u)*100:0;
                      const barColor = leasePct>=prop.targetOccupancy?"#16a34a":leasePct>=80?"#f59e0b":"#3b82f6";
                      return (
                        <div key={prop.id} style={{background:"#f8fafc",borderRadius:10,padding:"14px 16px",border:"1px solid "+(unleased===0?"#bbf7d0":"#e2e8f0")}}>
                          {/* Property header row */}
                          <div style={{display:"grid",gridTemplateColumns:"220px 1fr auto",gap:16,alignItems:"start"}}>
                            <div>
                              <div style={{fontWeight:700,fontSize:13,color:"#0f172a",marginBottom:6}}>{prop.name}</div>
                              <div style={{background:"#e2e8f0",borderRadius:6,height:8,overflow:"hidden",marginBottom:4}}>
                                <div style={{width:Math.min(100,leasePct)+"%",background:barColor,height:"100%",borderRadius:6,transition:"width .3s"}}/>
                              </div>
                              <div style={{display:"flex",justifyContent:"space-between",fontSize:10,color:"#94a3b8"}}>
                                <span>{leased} leased / {u} total</span>
                                <span>Target {prop.targetOccupancy}%</span>
                              </div>
                            </div>

                            {/* Floorplan vacancy table */}
                            <div>
                              {!m ? (
                                <div style={{fontSize:11,color:"#94a3b8",fontStyle:"italic",paddingTop:4}}>No weekly data entered yet</div>
                              ) : (
                                <div style={{overflowX:"auto"}}>
                                  <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
                                    <thead>
                                      <tr style={{background:"#f1f5f9"}}>
                                        {["Floorplan","Total","Leased","Unleased","Eff. Rent","Monthly Cost"].map(h=>(
                                          <th key={h} style={{padding:"4px 8px",textAlign:h==="Floorplan"?"left":"center",color:"#64748b",fontWeight:700,fontSize:9,textTransform:"uppercase",whiteSpace:"nowrap",borderBottom:"1px solid #e2e8f0"}}>{h}</th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {fpRows.map(({f,fpLsd,fpUnleased,fpCost,eff})=>{
                                        const isFullyLeased = fpUnleased===0;
                                        const noFpData = fpLsd==null;
                                        return (
                                          <tr key={f.id} style={{borderBottom:"1px solid #f1f5f9",background:isFullyLeased?"#f0fdf4":fpUnleased>0?"#fff5f5":"transparent"}}>
                                            <td style={{padding:"5px 8px",fontWeight:700,color:"#0f172a"}}>{f.label}</td>
                                            <td style={{padding:"5px 8px",textAlign:"center",color:"#64748b"}}>{f.units}</td>
                                            <td style={{padding:"5px 8px",textAlign:"center",fontWeight:600,color:noFpData?"#94a3b8":"#16a34a"}}>
                                              {noFpData?"—":fpLsd}
                                            </td>
                                            <td style={{padding:"5px 8px",textAlign:"center"}}>
                                              {noFpData ? (
                                                <span style={{color:"#94a3b8"}}>—</span>
                                              ) : fpUnleased===0 ? (
                                                <span style={{color:"#16a34a",fontWeight:700}}>✓ 0</span>
                                              ) : (
                                                <span style={{background:"#fee2e2",color:"#991b1b",fontWeight:700,padding:"1px 7px",borderRadius:10,fontSize:10}}>{fpUnleased}</span>
                                              )}
                                            </td>
                                            <td style={{padding:"5px 8px",textAlign:"center",color:eff>0?"#0f172a":"#94a3b8",fontWeight:eff>0?600:400}}>
                                              {eff>0?fmtD(eff):"—"}
                                            </td>
                                            <td style={{padding:"5px 8px",textAlign:"center",fontWeight:600,color:noFpData?"#94a3b8":fpUnleased===0?"#16a34a":"#dc2626"}}>
                                              {noFpData?"—":fpUnleased===0?"$0":fmtD(fpCost)}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                      {/* Totals row */}
                                      <tr style={{background:"#f0f9ff",fontWeight:700,borderTop:"2px solid #e2e8f0"}}>
                                        <td style={{padding:"5px 8px",color:"#1e40af"}}>Total</td>
                                        <td style={{padding:"5px 8px",textAlign:"center",color:"#1e40af"}}>{u}</td>
                                        <td style={{padding:"5px 8px",textAlign:"center",color:"#16a34a"}}>{leased}</td>
                                        <td style={{padding:"5px 8px",textAlign:"center"}}>
                                          {unleased===0
                                            ? <span style={{color:"#16a34a"}}>✓ 0</span>
                                            : <span style={{background:"#fee2e2",color:"#991b1b",fontWeight:700,padding:"1px 7px",borderRadius:10,fontSize:10}}>{unleased}</span>}
                                        </td>
                                        <td style={{padding:"5px 8px",textAlign:"center",color:"#1e40af"}}>{m?fmtD(m.effRent):"—"}</td>
                                        <td style={{padding:"5px 8px",textAlign:"center",color:unleased===0?"#16a34a":"#dc2626"}}>{unleased===0?"$0":fmtD(vacancyCost)}</td>
                                      </tr>
                                    </tbody>
                                  </table>
                                  {!hasFpLeasedData&&(
                                    <div style={{fontSize:10,color:"#f59e0b",marginTop:5,fontWeight:600}}>
                                      ⚠ Enter per-floorplan leased units in Weekly Entry to see floorplan-level vacancy detail
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Carrying cost summary */}
                            <div style={{textAlign:"right",minWidth:140}}>
                              {/* % Leased badge — always visible */}
                              <div style={{
                                display:"inline-flex",alignItems:"center",gap:6,
                                background:leasePct>=prop.targetOccupancy?"#dcfce7":leasePct>=80?"#fef3c7":"#dbeafe",
                                border:"1px solid "+(leasePct>=prop.targetOccupancy?"#86efac":leasePct>=80?"#fde68a":"#93c5fd"),
                                borderRadius:20,padding:"3px 12px",marginBottom:8,
                              }}>
                                <div style={{
                                  width:28,height:28,borderRadius:"50%",
                                  background:`conic-gradient(${leasePct>=prop.targetOccupancy?"#16a34a":leasePct>=80?"#f59e0b":"#3b82f6"} ${Math.min(100,leasePct)*3.6}deg, #e2e8f0 0deg)`,
                                  display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,
                                }}>
                                  <div style={{width:18,height:18,borderRadius:"50%",background:leasePct>=prop.targetOccupancy?"#dcfce7":leasePct>=80?"#fef3c7":"#dbeafe"}}/>
                                </div>
                                <div style={{textAlign:"left"}}>
                                  <div style={{fontWeight:800,fontSize:15,color:leasePct>=prop.targetOccupancy?"#166534":leasePct>=80?"#92400e":"#1e40af",lineHeight:1}}>{fmtPct(leasePct)}</div>
                                  <div style={{fontSize:9,color:"#94a3b8",fontWeight:600,textTransform:"uppercase"}}>leased</div>
                                </div>
                              </div>
                              {unleased===0 ? (
                                <div style={{background:"#dcfce7",borderRadius:8,padding:"8px 14px",textAlign:"center"}}>
                                  <div style={{fontWeight:700,fontSize:13,color:"#166534"}}>✓ Fully Leased</div>
                                </div>
                              ) : (
                                <div style={{background:"#fff",borderRadius:8,padding:"8px 14px",border:"1px solid #fca5a5",textAlign:"center"}}>
                                  <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:2}}>Unleased</div>
                                  <div style={{fontWeight:700,fontSize:24,color:"#dc2626"}}>{unleased}</div>
                                  <div style={{borderTop:"1px solid #f1f5f9",marginTop:8,paddingTop:8}}>
                                    <div style={{fontSize:9,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:2}}>Monthly Carrying Cost</div>
                                    <div style={{fontWeight:700,fontSize:14,color:"#dc2626"}}>{fmtD(vacancyCost)}</div>
                                    <div style={{fontSize:9,color:"#94a3b8",marginTop:1}}>{fmtD(dsPerUnit)}/unit × {unleased}</div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>


                </div>
              );
            })()}

            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:16,marginBottom:24}}>
              {[
                {label:"Total Portfolio Units",value:props.reduce((s,p)=>s+totalUnits(p),0).toLocaleString()},
                {label:"Avg Leased %",value:(()=>{const v=props.map(p=>{const m=calcMetrics(p,weekly[p.id]);return m?m.leasePct:null;}).filter(x=>x!=null);return v.length?fmtPct(v.reduce((a,b)=>a+b,0)/v.length):"—";})()},
                {label:"Portfolio I/O Coverage",value:(()=>{let tN=0,tD=0;props.forEach(p=>{const m=calcMetrics(p,weekly[p.id]);if(m){tN+=m.noi;tD+=p.debtService;}});return tD>0?(tN/tD).toFixed(2)+"x":"—";})()},
                {label:"Properties Covering I/O",value:(()=>{const c=props.filter(p=>{const m=calcMetrics(p,weekly[p.id]);return m&&m.dscr>=1.0;}).length;return c+" / "+props.length;})()},
              ].map(k=>(
                <div key={k.label} style={{background:"#fff",borderRadius:10,padding:"18px 20px",boxShadow:"0 1px 3px rgba(0,0,0,.08)"}}>
                  <div style={{fontSize:11,color:"#64748b",fontWeight:600,textTransform:"uppercase",letterSpacing:.5}}>{k.label}</div>
                  <div style={{fontSize:26,fontWeight:700,color:"#0f172a",marginTop:6}}>{k.value}</div>
                </div>
              ))}
            </div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontWeight:700,fontSize:16}}>Active Lease-Up Properties</div>
              <button onClick={()=>setShowAddProp(true)} style={{background:"#3b82f6",color:"#fff",border:"none",borderRadius:6,padding:"7px 16px",fontSize:12,fontWeight:600,cursor:"pointer"}}>+ Add Property</button>
            </div>
            {editProp&&(
              <div style={{...S.card,marginBottom:20,border:"2px solid #f59e0b"}}>
                <div style={{fontWeight:700,marginBottom:4,fontSize:15}}>Edit — {editProp.name}</div>
                <div style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr",gap:12,marginBottom:16}}>
                  {[["name","Property Name","text"],["debtService","Monthly I/O Payment ($)","number"],["targetOccupancy","Stabilization Occupancy Target (%)","number"]].map(([k,lbl,type])=>(
                    <div key={k}><div style={S.lbl}>{lbl}</div><input type={type} value={editProp[k]} onChange={e=>setEditProp({...editProp,[k]:e.target.value})} style={S.inp}/></div>
                  ))}
                </div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:16}}>
                  {[["pfOccupancy","Proforma Occupancy (%)","number"],["pfStabDate","Proforma Stabilization Date","date"],["pfOpex","Proforma Monthly OpEx ($)","number"]].map(([k,lbl,type])=>(
                    <div key={k}><div style={S.lbl}>{lbl}</div><input type={type} value={editProp[k]} onChange={e=>setEditProp({...editProp,[k]:e.target.value})} style={S.inp}/></div>
                  ))}
                </div>
                <FPEditor floorplans={editProp.floorplans} onChange={fps=>setEditProp({...editProp,floorplans:fps})}/>
                <div style={{display:"flex",gap:8,marginTop:16}}>
                  <button onClick={saveEdit} style={{background:"#f59e0b",color:"#fff",border:"none",borderRadius:6,padding:"9px 22px",fontSize:13,fontWeight:700,cursor:"pointer"}}>Save Changes</button>
                  <button onClick={()=>setEditProp(null)} style={{background:"#f1f5f9",color:"#475569",border:"none",borderRadius:6,padding:"9px 16px",fontSize:13,cursor:"pointer"}}>Cancel</button>
                </div>
              </div>
            )}
            {showAddProp&&(
              <div style={{...S.card,marginBottom:20}}>
                <div style={{fontWeight:700,marginBottom:14,fontSize:15}}>New Property</div>
                <div style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr",gap:12,marginBottom:16}}>
                  {[["name","Property Name","text"],["debtService","Monthly I/O Payment ($)","number"],["targetOccupancy","Stabilization Occupancy Target (%)","number"]].map(([k,lbl,type])=>(
                    <div key={k}><div style={S.lbl}>{lbl}</div><input type={type} value={newProp[k]} onChange={e=>setNewProp({...newProp,[k]:e.target.value})} style={S.inp}/></div>
                  ))}
                </div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:16}}>
                  {[["pfOccupancy","Proforma Occupancy (%)","number"],["pfStabDate","Proforma Stabilization Date","date"],["pfOpex","Proforma Monthly OpEx ($)","number"]].map(([k,lbl,type])=>(
                    <div key={k}><div style={S.lbl}>{lbl}</div><input type={type} value={newProp[k]} onChange={e=>setNewProp({...newProp,[k]:e.target.value})} style={S.inp}/></div>
                  ))}
                </div>
                <FPEditor floorplans={newProp.floorplans} onChange={fps=>setNewProp({...newProp,floorplans:fps})}/>
                <div style={{display:"flex",gap:8,marginTop:16}}>
                  <button onClick={addProperty} style={{background:"#0f172a",color:"#fff",border:"none",borderRadius:6,padding:"9px 22px",fontSize:13,fontWeight:600,cursor:"pointer"}}>Save Property</button>
                  <button onClick={()=>setShowAddProp(false)} style={{background:"#f1f5f9",color:"#475569",border:"none",borderRadius:6,padding:"9px 16px",fontSize:13,cursor:"pointer"}}>Cancel</button>
                </div>
              </div>
            )}
            <div style={{display:"grid",gap:6}}>
              {props.map(prop=>{
                const m=calcMetrics(prop,weekly[prop.id]),u=totalUnits(prop),barW=m?Math.min(100,m.leasePct):0;
                const activeStrats=propStrategies(prop).filter(s=>s.status==="active");
                const pfCov=pfDSCR(prop);
                const isOpen=expandedProp===prop.id;
                return (
                  <div key={prop.id} style={{...S.card,padding:0,overflow:"hidden"}}>
                    {/* Collapsed header row — always visible */}
                    <div
                      onClick={()=>setExpandedProp(isOpen?null:prop.id)}
                      style={{display:"flex",alignItems:"center",gap:14,padding:"13px 18px",cursor:"pointer",
                        background:isOpen?"#f8fafc":"#fff",borderBottom:isOpen?"1px solid #f1f5f9":"none"}}>
                      {/* Chevron */}
                      <span style={{fontSize:11,color:"#94a3b8",flexShrink:0,transition:"transform .15s",
                        display:"inline-block",transform:isOpen?"rotate(90deg)":"rotate(0deg)"}}>▶</span>
                      {/* Name + badge */}
                      <div style={{fontWeight:700,fontSize:14,color:"#0f172a",minWidth:160,flexShrink:0}}>{prop.name}</div>
                      {/* Progress bar */}
                      <div style={{flex:1,minWidth:80}}>
                        <div style={{background:"#e2e8f0",borderRadius:6,height:7,overflow:"hidden"}}>
                          <div style={{width:barW+"%",background:barW>=prop.targetOccupancy?"#16a34a":barW>=80?"#f59e0b":"#3b82f6",height:"100%",borderRadius:6,transition:"width .3s"}}/>
                        </div>
                      </div>
                      {/* Leased % */}
                      <div style={{fontWeight:700,fontSize:13,color:m&&m.leasePct>=prop.targetOccupancy?"#16a34a":"#0f172a",minWidth:52,textAlign:"right",flexShrink:0}}>
                        {m?fmtPct(m.leasePct):"—"}
                      </div>
                      <div style={{fontSize:11,color:"#94a3b8",flexShrink:0}}>{m?m.latest.leasedUnits+"/"+u:"—"} units</div>
                      {/* Key stats */}
                      <div style={{display:"flex",gap:16,flexShrink:0}}>
                        {[
                          {l:"I/O",v:m?m.dscr.toFixed(2)+"x":"—",c:m?(m.dscr>=1?"#16a34a":m.dscr>=0.85?"#f59e0b":"#dc2626"):"#94a3b8"},
                          {l:"I/O Gap",v:m?fmtD(m.dsGap):"—",c:m?(m.dsGap>=0?"#16a34a":"#dc2626"):"#94a3b8"},
                          {l:"Eff. Rent",v:m?fmtD(m.effRent):"—",c:"#0f172a"},
                        ].map(s=>(
                          <div key={s.l} style={{textAlign:"right"}}>
                            <div style={{fontSize:9,color:"#94a3b8",fontWeight:600,textTransform:"uppercase"}}>{s.l}</div>
                            <div style={{fontSize:12,fontWeight:700,color:s.c}}>{s.v}</div>
                          </div>
                        ))}
                      </div>
                      {/* Status badge */}
                      <div style={{flexShrink:0}}><SBadge dscr={m?m.dscr:null}/></div>
                      {/* Action buttons — stop propagation so they don't toggle accordion */}
                      <div style={{display:"flex",gap:6,flexShrink:0}} onClick={e=>e.stopPropagation()}>
                        <button onClick={()=>openEdit(prop)} style={{background:"#fef3c7",border:"none",borderRadius:6,padding:"5px 10px",fontSize:11,cursor:"pointer",color:"#92400e",fontWeight:600}}>✎ Edit</button>
                        <button onClick={()=>{setSelProp(prop);setView("Property Detail");}} style={{background:"#f1f5f9",border:"none",borderRadius:6,padding:"5px 10px",fontSize:11,cursor:"pointer",color:"#475569",fontWeight:600}}>Detail →</button>
                        <button onClick={()=>openEntry(prop)} style={{background:"#0f172a",color:"#fff",border:"none",borderRadius:6,padding:"5px 12px",fontSize:11,cursor:"pointer",fontWeight:600}}>Enter Week</button>
                      </div>
                    </div>

                    {/* Expanded detail panel */}
                    {isOpen&&(
                      <div style={{padding:"18px 20px"}}>
                        <div style={{fontSize:12,color:"#64748b",marginBottom:14}}>
                          {u} units · {prop.floorplans.length} floorplans · I/O: {fmtD(prop.debtService)}/mo · Blended UW: {fmtD(blendUW(prop))} · PF I/O Cov: <span style={{fontWeight:700,color:pfCov>=1?"#16a34a":"#dc2626"}}>{pfCov.toFixed(2)}x</span>
                          {activeStrats.length>0&&<span style={{marginLeft:8,background:"#fef3c7",color:"#92400e",padding:"1px 8px",borderRadius:8,fontSize:11,fontWeight:700}}>{activeStrats.length} active {activeStrats.length===1?"strategy":"strategies"}</span>}
                        </div>
                        <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:10,marginBottom:16}}>
                          {[
                            {l:"Leased %",v:m?fmtPct(m.leasePct):"—",hi:m&&m.leasePct>=prop.targetOccupancy},
                            {l:"Occupied %",v:m?fmtPct(m.occPct):"—"},
                            {l:"Blended Rent",v:m?fmtD(m.effRent):"—"},
                            {l:"Rent vs PF",v:m?(m.rentVariance>=0?"+":"")+fmtD(m.rentVariance):"—",warn:m&&m.rentVariance<0},
                            {l:"I/O Coverage",v:m?m.dscr.toFixed(2)+"x":"—",hi:m&&m.dscr>=1.0,warn:m&&m.dscr<1.0},
                            {l:"I/O Gap/Mo",v:m?fmtD(m.dsGap):"—",warn:m&&m.dsGap<0},
                          ].map(c=>(
                            <div key={c.l} style={{textAlign:"center",background:"#f8fafc",borderRadius:8,padding:"10px 4px"}}>
                              <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase"}}>{c.l}</div>
                              <div style={{fontSize:15,fontWeight:700,marginTop:4,color:c.hi?"#16a34a":c.warn?"#dc2626":"#0f172a"}}>{c.v}</div>
                            </div>
                          ))}
                        </div>
                        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,alignItems:"start"}}>
                          <FPTable prop={prop} effRents={m?.latest?.fpRents} showVar={!!m}/>
                          <div>
                            <div style={{fontSize:11,color:"#64748b",display:"flex",justifyContent:"space-between",marginBottom:4}}>
                              <span>Leased Progress</span>
                              <span>{m?m.latest.leasedUnits+" / "+u+" · "+m.unitsToStab+" to go"+(m.weeksToStab?" · ~"+m.weeksToStab+" wks":""):"No data"}</span>
                            </div>
                            <div style={{background:"#e2e8f0",borderRadius:8,height:12,overflow:"hidden",marginBottom:4}}>
                              <div style={{width:barW+"%",background:barW>=prop.targetOccupancy?"#16a34a":barW>=80?"#f59e0b":"#3b82f6",height:"100%",borderRadius:8}}/>
                            </div>
                            <div style={{textAlign:"right",fontSize:10,color:"#94a3b8",marginBottom:12}}>Target: {prop.targetOccupancy}%</div>
                            {m&&(
                              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                                {[{l:"New Leases",v:m.latest.newLeases},{l:"Move-Outs",v:m.latest.moveOuts},{l:"Net Absorption",v:(m.latest.newLeases-m.latest.moveOuts)>=0?"+"+(m.latest.newLeases-m.latest.moveOuts):(m.latest.newLeases-m.latest.moveOuts)},{l:"Proj. Stab.",v:m.projStabDate||"Insufficient data"}].map(c=>(
                                  <div key={c.l} style={{background:"#f8fafc",borderRadius:6,padding:"8px 10px"}}>
                                    <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase"}}>{c.l}</div>
                                    <div style={{fontSize:13,fontWeight:700,color:"#0f172a",marginTop:2}}>{c.v}</div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {view==="Property Detail"&&(
          <div>
            <div style={{display:"flex",gap:10,marginBottom:20,alignItems:"center"}}>
              <button onClick={()=>setView("Portfolio Overview")} style={{background:"#f1f5f9",border:"none",borderRadius:6,padding:"7px 14px",fontSize:12,cursor:"pointer",fontWeight:600}}>← Back</button>
              <div style={{fontWeight:700,fontSize:18,color:"#0f172a"}}>{selProp?selProp.name:"Select a property"}</div>
            </div>
            {!selProp&&(<div style={{display:"grid",gap:10}}>{props.map(p=>(
              <button key={p.id} onClick={()=>setSelProp(p)} style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:10,padding:"16px 20px",cursor:"pointer",textAlign:"left",fontWeight:600,fontSize:15}}>
                {p.name} <span style={{color:"#94a3b8",fontWeight:400,fontSize:12}}>({p.floorplans.length} floorplans · {totalUnits(p)} units)</span>
              </button>
            ))}</div>)}
            {selProp&&(()=>{
              const prop=selProp;
              const allWd=(weekly[prop.id]||[]).sort((a,b)=>b.weekEnding.localeCompare(a.weekEnding));
              const sortedAsc=(weekly[prop.id]||[]).sort((a,b)=>a.weekEnding.localeCompare(b.weekEnding));
              const weeks=allWd.map(w=>w.weekEnding);
              const selWk=detailWeek[prop.id]||weeks[0]||"";
              const selWkData=allWd.find(w=>w.weekEnding===selWk)||null;
              const selWkIdx=allWd.findIndex(w=>w.weekEnding===selWk);
              const prevWkData=selWkIdx>=0&&selWkIdx<allWd.length-1?allWd[selWkIdx+1]:null;
              const u=totalUnits(prop);
              const chartData=sortedAsc.map(w=>{
                const eff=blendEff(prop,w.fpRents||{}),noi=calcNOI(prop,w);
                const row={week:w.weekEnding.slice(5),leasePct:+((w.leasedUnits/u)*100).toFixed(1),effRent:+eff.toFixed(0),uwRent:+blendUW(prop).toFixed(0),dscr:+(noi/prop.debtService).toFixed(2)};
                prop.floorplans.forEach(f=>{row["eff_"+f.id]=(w.fpRents||{})[f.id]||0;});
                return row;
              });
              const pStrats=propStrategies(prop);
              return (
                <div>
                  {weeks.length > 0 && (
                    <div style={{...S.card,marginBottom:20,background:"#f0f9ff",border:"1px solid #bfdbfe"}}>
                      <div style={{display:"flex",alignItems:"center",gap:16,flexWrap:"wrap"}}>
                        <div style={{fontSize:12,fontWeight:700,color:"#1e40af"}}>📅 View Week Snapshot:</div>
                        <WeekSelector weeks={[...weeks].reverse()} value={selWk} onChange={w=>setDetailWeek(dw=>({...dw,[prop.id]:w}))}/>
                        {selWk!==weeks[0]&&<span style={{fontSize:11,color:"#7c3aed",fontWeight:700,background:"#f5f3ff",padding:"3px 10px",borderRadius:8}}>Historical view</span>}
                        {selWk===weeks[0]&&<span style={{fontSize:11,color:"#166534",fontWeight:700,background:"#f0fdf4",padding:"3px 10px",borderRadius:8}}>Latest week</span>}
                      </div>
                    </div>
                  )}
                  {selWkData && (
                    <div style={{marginBottom:24}}>
                      <WeekSnapshot prop={prop} weekData={selWkData} prevWeekData={prevWkData} isHistorical={selWk!==weeks[0]}/>
                    </div>
                  )}
                  <div style={{display:"grid",gridTemplateColumns:"300px 1fr",gap:20,marginBottom:20}}>
                    <div style={S.card}>
                      <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Floorplan UW Schedule</div>
                      <FPTable prop={prop} effRents={sortedAsc.length?(sortedAsc[sortedAsc.length-1].fpRents||{}):null} showVar={sortedAsc.length>0}/>
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
                      <div style={S.card}>
                        <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Leased % Over Time</div>
                        <ResponsiveContainer width="100%" height={180}>
                          <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                            <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis domain={[0,100]} tick={{fontSize:10}}/>
                            <Tooltip/><StratAreas strats={pStrats} chartData={chartData}/>
                            <ReferenceLine y={prop.targetOccupancy} stroke="#16a34a" strokeDasharray="4 4" label={{value:"Target",fontSize:9}}/>
                            <Line type="monotone" dataKey="leasePct" stroke="#3b82f6" strokeWidth={2} dot={{r:3}} name="Leased %"/>
                          </LineChart>
                        </ResponsiveContainer>
                        <StratLegend strats={pStrats}/>
                      </div>
                      <div style={S.card}>
                        <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>I/O Coverage Over Time</div>
                        <ResponsiveContainer width="100%" height={180}>
                          <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                            <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis domain={[0,2]} tick={{fontSize:10}}/>
                            <Tooltip/><StratAreas strats={pStrats} chartData={chartData}/>
                            <ReferenceLine y={1.0} stroke="#dc2626" strokeDasharray="4 4" label={{value:"1.0x",fontSize:9}}/>
                            <Line type="monotone" dataKey="dscr" stroke="#8b5cf6" strokeWidth={2} dot={{r:3}} name="I/O Coverage"/>
                          </LineChart>
                        </ResponsiveContainer>
                        <StratLegend strats={pStrats}/>
                      </div>
                    </div>
                  </div>
                  <div style={{...S.card,marginBottom:20}}>
                    <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Blended Effective Rent vs. Proforma (UW)</div>
                    <ResponsiveContainer width="100%" height={150}>
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                        <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/>
                        <Tooltip/><Legend iconSize={10} wrapperStyle={{fontSize:11}}/>
                        <StratAreas strats={pStrats} chartData={chartData}/>
                        <Line type="monotone" dataKey="effRent" stroke="#3b82f6" strokeWidth={2} name="Blended Eff. Rent" dot={{r:2}}/>
                        <Line type="monotone" dataKey="uwRent" stroke="#f59e0b" strokeDasharray="5 5" strokeWidth={1.5} name="Proforma UW Rent" dot={false}/>
                      </LineChart>
                    </ResponsiveContainer>
                    <StratLegend strats={pStrats}/>
                  </div>
                  {sortedAsc.length>0&&(
                    <div style={{...S.card,overflowX:"auto"}}>
                      <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Weekly Log</div>
                      <table style={{width:"100%",borderCollapse:"collapse",fontSize:11,minWidth:700}}>
                        <thead><tr style={{background:"#f8fafc"}}>
                          {["Week","Leased","Occ.","Blended Rent","vs PF","New","M-Out","Conc.","OpEx","NOI","I/O Cov.","Notes"].map(h=>(
                            <th key={h} style={{padding:"6px 8px",textAlign:"left",color:"#64748b",fontWeight:600,fontSize:10,borderBottom:"1px solid #e2e8f0",whiteSpace:"nowrap"}}>{h}</th>
                          ))}
                        </tr></thead>
                        <tbody>
                          {[...sortedAsc].reverse().map((w,i)=>{
                            const eff=blendEff(prop,w.fpRents||{}),noi=calcNOI(prop,w),dscr=noi/prop.debtService,v=eff-blendUW(prop);
                            const isSelected=w.weekEnding===selWk;
                            return (
                              <tr key={i} onClick={()=>setDetailWeek(dw=>({...dw,[prop.id]:w.weekEnding}))}
                                style={{borderBottom:"1px solid #f1f5f9",cursor:"pointer",background:isSelected?"#f5f3ff":"transparent"}}>
                                <td style={{padding:"6px 8px",fontWeight:700,whiteSpace:"nowrap",color:isSelected?"#7c3aed":"#0f172a"}}>{w.weekEnding}{isSelected&&" ◀"}</td>
                                <td style={{padding:"6px 8px"}}>{w.leasedUnits} ({fmtPct(w.leasedUnits/u*100)})</td>
                                <td style={{padding:"6px 8px"}}>{w.occupiedUnits} ({fmtPct(w.occupiedUnits/u*100)})</td>
                                <td style={{padding:"6px 8px",fontWeight:600}}>{fmtD(eff)}</td>
                                <td style={{padding:"6px 8px",fontWeight:600,color:v>=0?"#16a34a":"#dc2626"}}>{eff>0?(v>=0?"+":"")+fmtD(v):"—"}</td>
                                <td style={{padding:"6px 8px"}}>{w.newLeases}</td><td style={{padding:"6px 8px"}}>{w.moveOuts}</td>
                                <td style={{padding:"6px 8px"}}>{fmtD(w.concessions)}</td><td style={{padding:"6px 8px"}}>{fmtD(w.opex)}</td>
                                <td style={{padding:"6px 8px",fontWeight:600,color:noi>=prop.debtService?"#16a34a":"#dc2626"}}>{fmtD(noi)}</td>
                                <td style={{padding:"6px 8px",fontWeight:600,color:dscr>=1.0?"#16a34a":"#dc2626"}}>{dscr.toFixed(2)}x</td>
                                <td style={{padding:"6px 8px",color:"#94a3b8"}}>{w.notes||"—"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      <div style={{fontSize:11,color:"#94a3b8",marginTop:8}}>💡 Click any row to load that week's snapshot above.</div>
                    </div>
                  )}

                  {/* Decision Timeline */}
                  {(()=>{
                    const propNotes = meetNotes.filter(n=>
                      (n.propIds||[]).includes(String(prop.id)) || (n.propIds||[]).length===0
                    ).sort((a,b)=>b.date.localeCompare(a.date));
                    if (!propNotes.length) return null;
                    return (
                      <div style={{...S.card,marginTop:16}}>
                        <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:16}}>
                          📋 Decision Timeline
                        </div>
                        <div style={{position:"relative"}}>
                          {/* Vertical line */}
                          <div style={{position:"absolute",left:9,top:6,bottom:6,width:2,background:"#e2e8f0",zIndex:0}}/>
                          <div style={{display:"grid",gap:12}}>
                            {propNotes.map((n,i)=>{
                              const taggedStrats = strategies.filter(s=>(n.stratIds||[]).includes(s.id));
                              const isPortfolioWide = (n.propIds||[]).length===0;
                              const isPropSpecific = (n.propIds||[]).includes(String(prop.id));
                              return (
                                <div key={n.id} style={{display:"flex",gap:14,alignItems:"flex-start",position:"relative",zIndex:1}}>
                                  {/* Timeline dot */}
                                  <div style={{
                                    width:20,height:20,borderRadius:"50%",flexShrink:0,marginTop:1,
                                    background:isPropSpecific?"#3b82f6":"#e2e8f0",
                                    border:"2px solid "+(isPropSpecific?"#1d4ed8":"#94a3b8"),
                                    display:"flex",alignItems:"center",justifyContent:"center"
                                  }}>
                                    <div style={{width:7,height:7,borderRadius:"50%",background:isPropSpecific?"#fff":"#94a3b8"}}/>
                                  </div>
                                  {/* Note content */}
                                  <div style={{flex:1,background:isPropSpecific?"#f0f9ff":"#f8fafc",borderRadius:8,padding:"10px 14px",
                                    border:"1px solid "+(isPropSpecific?"#bfdbfe":"#f1f5f9")}}>
                                    <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:5,flexWrap:"wrap"}}>
                                      <span style={{fontWeight:700,fontSize:12,color:"#1e40af"}}>{n.date}</span>
                                      {isPortfolioWide&&<span style={{background:"#f1f5f9",color:"#64748b",fontSize:9,fontWeight:700,padding:"1px 7px",borderRadius:8,textTransform:"uppercase"}}>Portfolio</span>}
                                      {taggedStrats.map(s=>{
                                        const cat=STRAT_CATS[s.category]||{bg:"#f1f5f9",color:"#64748b"};
                                        return (
                                          <span key={s.id} style={{background:cat.bg,color:cat.color,fontSize:9,fontWeight:700,padding:"1px 7px",borderRadius:8}}>
                                            ↗ {s.title.length>22?s.title.slice(0,22)+"…":s.title}
                                          </span>
                                        );
                                      })}
                                    </div>
                                    <div style={{fontSize:12,lineHeight:1.7,color:"#1e293b"}}>{n.text}</div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                        <div style={{fontSize:10,color:"#94a3b8",marginTop:12}}>
                          Filled circles = tagged to this property · hollow circles = portfolio-wide notes
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
          </div>
        )}

        {view==="Weekly Entry"&&entry&&selProp&&(
          <div style={{maxWidth:820}}>
            <div style={{display:"flex",gap:10,marginBottom:20,alignItems:"center"}}>
              <button onClick={()=>setView("Portfolio Overview")} style={{background:"#f1f5f9",border:"none",borderRadius:6,padding:"7px 14px",fontSize:12,cursor:"pointer",fontWeight:600}}>← Cancel</button>
              <div style={{fontWeight:700,fontSize:18}}>Weekly Entry — {selProp.name}</div>
            </div>
            <div style={S.card}>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:14,marginBottom:22}}>
                {[["weekEnding","Week Ending","date"],["leasedUnits","Leased Units","number"],["occupiedUnits","Occupied Units","number"]].map(([k,lbl,type])=>(
                  <div key={k}><div style={S.lbl}>{lbl}</div>
                    <input type={type} value={entry[k]} onChange={e=>setEntry({...entry,[k]:type==="number"?+e.target.value:e.target.value})} style={{...S.inp,fontSize:14,padding:"9px 11px"}}/>
                  </div>
                ))}
              </div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase"}}>Effective Rent by Floorplan</div>
                <input placeholder="Filter floorplan..." value={fpFilter} onChange={e=>setFpFilter(e.target.value)} style={{padding:"6px 10px",borderRadius:6,border:"1px solid #cbd5e1",fontSize:12,width:180}}/>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:8,marginBottom:6}}>
                {["FP","Total Units","Units Leased","Available","UW / PF Rent","Eff. Rent","vs. Proforma"].map(h=><div key={h} style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",textAlign:"center"}}>{h}</div>)}
              </div>
              <div style={{overflowY:"auto",maxHeight:360,marginBottom:20,border:"1px solid #e2e8f0",borderRadius:8}}>
                {selProp.floorplans.filter(f=>!fpFilter||f.label.toLowerCase().includes(fpFilter.toLowerCase())).map((f,i)=>{
                  const eff=(entry.fpRents||{})[f.id]||0;
                  const lsd=(entry.fpLeased||{})[f.id]||0;
                  const avail=Math.max(0,f.units-lsd);
                  const v=eff>0?eff-f.uwRent:null;
                  return (
                    <div key={f.id} style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:8,alignItems:"center",padding:"8px 12px",background:i%2===0?"#f8fafc":"#fff",borderBottom:"1px solid #f1f5f9"}}>
                      <div style={{fontWeight:700,fontSize:13}}>{f.label}</div>
                      <div style={{textAlign:"center",fontSize:12,color:"#64748b"}}>{f.units}</div>
                      <input type="number" value={lsd} min={0} max={f.units}
                        onChange={e=>{const v=Math.min(f.units,Math.max(0,+e.target.value));setEntry({...entry,fpLeased:{...(entry.fpLeased||{}),[f.id]:v}});}}
                        style={{padding:"6px 8px",borderRadius:5,border:"1px solid #cbd5e1",fontSize:13,fontWeight:700,textAlign:"center",width:"100%",boxSizing:"border-box"}}/>
                      <div style={{textAlign:"center",fontWeight:700,fontSize:13,color:avail===0?"#16a34a":avail<=2?"#f59e0b":"#dc2626"}}>{avail}</div>
                      <div style={{textAlign:"center",fontSize:12,fontWeight:600,color:"#92400e"}}>{fmtD(f.uwRent)}</div>
                      <input type="number" value={eff} onChange={e=>setEntry({...entry,fpRents:{...entry.fpRents,[f.id]:+e.target.value}})}
                        style={{padding:"6px 8px",borderRadius:5,border:"1px solid #cbd5e1",fontSize:13,fontWeight:700,textAlign:"center",width:"100%",boxSizing:"border-box"}}/>
                      <div style={{textAlign:"center",fontWeight:700,fontSize:12,color:v==null?"#94a3b8":v>=0?"#16a34a":"#dc2626"}}>
                        {v!=null?(v>=0?"+":"")+fmtD(v):"—"}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>Leasing Activity & Financials</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:12,marginBottom:16}}>
                {[["newLeases","New Leases"],["renewals","Renewals"],["moveOuts","Move-Outs"],["concessions","Concessions ($)"],["opex","OpEx ($)"]].map(([k,lbl])=>(
                  <div key={k}><div style={S.lbl}>{lbl}</div><input type="number" value={entry[k]} onChange={e=>setEntry({...entry,[k]:+e.target.value})} style={{...S.inp,padding:"9px 11px",fontSize:14}}/></div>
                ))}
              </div>
              <div style={{marginBottom:16}}><div style={S.lbl}>Notes</div><textarea value={entry.notes} onChange={e=>setEntry({...entry,notes:e.target.value})} rows={2} style={{...S.inp,resize:"vertical",fontSize:13,padding:"9px 11px"}}/></div>
              {entry.occupiedUnits>0&&Object.values(entry.fpRents||{}).some(v=>v>0)&&(
                <div style={{background:"#f0fdf4",border:"1px solid #bbf7d0",borderRadius:8,padding:14,marginBottom:16}}>
                  <div style={{fontWeight:700,fontSize:12,color:"#166534",marginBottom:10}}>LIVE PREVIEW</div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:8}}>
                    {(()=>{
                      const u=totalUnits(selProp),eff=blendEff(selProp,entry.fpRents||{});
                      const noi=eff*u*(entry.occupiedUnits/u)-(entry.opex||0)-(entry.concessions||0);
                      const dscr=noi/selProp.debtService,uwB=blendUW(selProp);
                      return [{l:"Blended Rent",v:fmtD(eff)},{l:"vs. Proforma",v:(eff-uwB>=0?"+":"")+fmtD(eff-uwB),w:eff<uwB},{l:"Est. NOI",v:fmtD(noi)},{l:"I/O Coverage",v:dscr.toFixed(2)+"x",w:dscr<1},{l:"I/O Gap",v:fmtD(noi-selProp.debtService),w:(noi-selProp.debtService)<0}]
                        .map(c=><div key={c.l} style={{textAlign:"center"}}><div style={{fontSize:10,color:"#166534",fontWeight:600}}>{c.l}</div><div style={{fontSize:16,fontWeight:700,color:c.w?"#dc2626":"#0f172a"}}>{c.v}</div></div>);
                    })()}
                  </div>
                </div>
              )}
              <button onClick={submitEntry} style={{background:"#0f172a",color:"#fff",border:"none",borderRadius:8,padding:"11px 28px",fontSize:14,fontWeight:700,cursor:"pointer"}}>Save Week →</button>
            </div>
          </div>
        )}

        {view==="Strategy Board"&&(
          <div>
            <div style={{fontWeight:700,fontSize:18,marginBottom:20}}>Strategy Board</div>
            <div style={{marginBottom:20}}>
              <div style={{fontWeight:700,fontSize:12,color:"#64748b",textTransform:"uppercase",marginBottom:10}}>🎯 Goal #1 Pulse</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat("+props.length+",1fr)",gap:12}}>
                {props.map(prop=>{
                  const m=calcMetrics(prop,weekly[prop.id]),u=totalUnits(prop);
                  const needNOI=m?Math.max(0,prop.debtService-m.noi):null;
                  const needRent=m&&m.occPct>0?needNOI/(u*(m.occPct/100)):null;
                  return (
                    <div key={prop.id} style={{...S.card,borderLeft:"4px solid "+(m?m.dscr>=1.0?"#16a34a":m.dscr>=0.85?"#f59e0b":"#dc2626":"#e2e8f0"),padding:"16px 18px"}}>
                      <div style={{fontWeight:700,fontSize:14,marginBottom:8}}>{prop.name}</div>
                      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
                        {[
                          {l:"I/O Coverage",v:m?m.dscr.toFixed(2)+"x":"—",c:m?(m.dscr>=1.0?"#16a34a":m.dscr>=0.85?"#f59e0b":"#dc2626"):"#94a3b8"},
                          {l:"I/O Gap/Mo",v:m?fmtD(m.dsGap):"—",c:m?(m.dsGap>=0?"#16a34a":"#dc2626"):"#94a3b8"},
                          {l:"Blended Rent",v:m?fmtD(m.effRent):"—",c:"#0f172a"},
                          {l:"Leased %",v:m?fmtPct(m.leasePct):"—",c:m&&m.leasePct>=prop.targetOccupancy?"#16a34a":"#0f172a"},
                        ].map(c=>(
                          <div key={c.l} style={{background:"#f8fafc",borderRadius:6,padding:"8px 10px",textAlign:"center"}}>
                            <div style={{fontSize:9,color:"#94a3b8",fontWeight:600,textTransform:"uppercase"}}>{c.l}</div>
                            <div style={{fontSize:15,fontWeight:700,color:c.c,marginTop:2}}>{c.v}</div>
                          </div>
                        ))}
                      </div>
                      {m&&m.dsGap<0&&(
                        <div style={{background:"#fff7ed",border:"1px solid #fed7aa",borderRadius:6,padding:"8px 10px",fontSize:11}}>
                          <div style={{fontWeight:700,color:"#9a3412",marginBottom:3}}>To reach 1.0x I/O:</div>
                          <div style={{color:"#c2410c"}}>+{fmtD(Math.abs(m.dsGap))} additional NOI needed</div>
                          {needRent&&<div style={{color:"#c2410c"}}>+{fmtD(needRent)}/unit at current occupancy</div>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div style={{...S.card,marginBottom:20}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:showBE?14:0,cursor:"pointer"}} onClick={()=>setShowBE(!showBE)}>
                <div style={{fontWeight:700,fontSize:13}}>▶ Break-Even Calculator</div>
                <span style={{fontSize:12,color:"#64748b"}}>{showBE?"Hide":"Show"}</span>
              </div>
              {showBE&&(
                <div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 2fr 1fr",gap:20,alignItems:"center"}}>
                    <div><div style={S.lbl}>Property</div>
                      <select value={bePropId} onChange={e=>setBePropId(e.target.value)} style={S.inp}>
                        {props.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <div style={{...S.lbl,marginBottom:4}}>Target Occupancy: {beOcc}%</div>
                      <input type="range" min={50} max={100} value={beOcc} onChange={e=>setBeOcc(+e.target.value)} style={{width:"100%",accentColor:"#3b82f6"}}/>
                    </div>
                    <div><div style={S.lbl}>Latest OpEx</div><div style={{fontSize:13,color:"#64748b",padding:"9px 0"}}>{beCurOpex>0?fmtD(beCurOpex)+"/mo":"No data"}</div></div>
                  </div>
                  {bePropObj&&(
                    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12,marginTop:16}}>
                      {[
                        {l:"Required Rent",v:fmtD(beRequired),color:"#1d4ed8"},
                        {l:"Current Rent",v:beCurRent>0?fmtD(beCurRent):"No data",color:"#0f172a"},
                        {l:"Rent Gap",v:beCurRent>0?(beGap>=0?"+":"")+fmtD(beGap):"—",color:beCurRent>0?(beGap<=0?"#16a34a":"#dc2626"):"#94a3b8"},
                        {l:"Proforma Rent",v:fmtD(blendUW(bePropObj)),color:"#92400e"},
                      ].map(c=>(
                        <div key={c.l} style={{background:"#f8fafc",borderRadius:8,padding:"14px 16px",textAlign:"center"}}>
                          <div style={{fontSize:10,color:"#94a3b8",fontWeight:600,textTransform:"uppercase",marginBottom:4}}>{c.l}</div>
                          <div style={{fontSize:22,fontWeight:700,color:c.color}}>{c.v}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <ConcessionsSandbox props={props} weekly={weekly}/>
            <div style={{...S.card,marginBottom:20}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
                <div style={{fontWeight:700,fontSize:13}}>📝 Meeting Notes & Decisions</div>
                <button onClick={()=>setShowAddNote(!showAddNote)} style={{background:"#f1f5f9",color:"#475569",border:"none",borderRadius:6,padding:"6px 14px",fontSize:12,fontWeight:600,cursor:"pointer"}}>+ Add Note</button>
              </div>
              {showAddNote&&(
                <div style={{background:"#f8fafc",borderRadius:8,padding:16,marginBottom:14,border:"1px solid #e2e8f0"}}>
                  <div style={{display:"grid",gridTemplateColumns:"160px 1fr",gap:12,marginBottom:12,alignItems:"start"}}>
                    <div><div style={S.lbl}>Meeting Date</div><input type="date" value={newNote.date} onChange={e=>setNewNote({...newNote,date:e.target.value})} style={S.inp}/></div>
                    <div><div style={S.lbl}>Notes & Decisions</div><textarea value={newNote.text} onChange={e=>setNewNote({...newNote,text:e.target.value})} rows={3} placeholder="e.g. Agreed to drop B1 asking rent by $50. Deploy 1-month free concession on C1..." style={{...S.inp,resize:"vertical"}}/></div>
                  </div>
                  {/* Property tags */}
                  <div style={{marginBottom:10}}>
                    <div style={{...S.lbl,marginBottom:6}}>Tag Properties (optional)</div>
                    <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                      {props.map(p=>{
                        const sel=(newNote.propIds||[]).includes(String(p.id));
                        return (
                          <label key={p.id} style={{display:"flex",alignItems:"center",gap:5,cursor:"pointer",fontSize:12,fontWeight:600,
                            background:sel?"#dbeafe":"#fff",border:"1px solid "+(sel?"#3b82f6":"#e2e8f0"),
                            borderRadius:6,padding:"4px 10px",userSelect:"none"}}>
                            <input type="checkbox" checked={sel} onChange={()=>toggleNoteTag("propIds",String(p.id))} style={{marginRight:2}}/>
                            {p.name}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  {/* Strategy links */}
                  {strategies.length>0&&(
                    <div style={{marginBottom:12}}>
                      <div style={{...S.lbl,marginBottom:6}}>Link to Strategies (optional)</div>
                      <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                        {strategies.map(s=>{
                          const sel=(newNote.stratIds||[]).includes(s.id);
                          const cat=STRAT_CATS[s.category]||{bg:"#f1f5f9",color:"#64748b"};
                          return (
                            <label key={s.id} style={{display:"flex",alignItems:"center",gap:5,cursor:"pointer",fontSize:11,fontWeight:600,
                              background:sel?cat.bg:"#fff",border:"1px solid "+(sel?cat.color:"#e2e8f0"),
                              borderRadius:6,padding:"4px 10px",userSelect:"none",color:sel?cat.color:"#475569"}}>
                              <input type="checkbox" checked={sel} onChange={()=>toggleNoteTag("stratIds",s.id)} style={{marginRight:2}}/>
                              {s.title.length>28?s.title.slice(0,28)+"…":s.title}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div style={{display:"flex",gap:8}}>
                    <button onClick={saveNote} style={{background:"#0f172a",color:"#fff",border:"none",borderRadius:6,padding:"7px 18px",fontSize:12,fontWeight:600,cursor:"pointer"}}>Save Note</button>
                    <button onClick={()=>setShowAddNote(false)} style={{background:"#f1f5f9",color:"#475569",border:"none",borderRadius:6,padding:"7px 14px",fontSize:12,cursor:"pointer"}}>Cancel</button>
                  </div>
                </div>
              )}
              {meetNotes.length===0&&!showAddNote&&<div style={{color:"#94a3b8",fontSize:13}}>No meeting notes yet.</div>}
              <div style={{display:"grid",gap:8,maxHeight:400,overflowY:"auto"}}>
                {meetNotes.map(n=>{
                  const taggedProps=props.filter(p=>(n.propIds||[]).includes(String(p.id)));
                  const taggedStrats=strategies.filter(s=>(n.stratIds||[]).includes(s.id));
                  const isPortfolio=(n.propIds||[]).length===0;
                  return (
                    <div key={n.id} style={{background:"#f8fafc",borderRadius:8,padding:"12px 14px",border:"1px solid #f1f5f9"}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10}}>
                        <div style={{flex:1}}>
                          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6,flexWrap:"wrap"}}>
                            <span style={{fontWeight:700,fontSize:12,color:"#1e40af",whiteSpace:"nowrap"}}>{n.date}</span>
                            {isPortfolio
                              ? <span style={{background:"#f1f5f9",color:"#475569",fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:10}}>Portfolio-Wide</span>
                              : taggedProps.map(p=>(
                                <span key={p.id} style={{background:"#dbeafe",color:"#1e40af",fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:10}}>{p.name}</span>
                              ))
                            }
                            {taggedStrats.map(s=>{
                              const cat=STRAT_CATS[s.category]||{bg:"#f1f5f9",color:"#64748b"};
                              return <span key={s.id} style={{background:cat.bg,color:cat.color,fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:10}}>↗ {s.title.length>20?s.title.slice(0,20)+"…":s.title}</span>;
                            })}
                          </div>
                          <div style={{fontSize:13,lineHeight:1.6,color:"#1e293b"}}>{n.text}</div>
                        </div>
                        <button onClick={()=>deleteNote(n.id)} style={{background:"none",border:"none",color:"#94a3b8",cursor:"pointer",fontSize:16,padding:"0 4px",flexShrink:0}}>✕</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
                <div style={{fontWeight:700,fontSize:13}}>📈 Strategy Log</div>
                <button onClick={()=>setShowAddStrat(!showAddStrat)} style={{background:"#0f172a",color:"#fff",border:"none",borderRadius:6,padding:"8px 18px",fontSize:12,fontWeight:600,cursor:"pointer"}}>+ Log Strategy</button>
              </div>
              {showAddStrat&&(
                <div style={{...S.card,marginBottom:20,border:"2px solid #3b82f6"}}>
                  <div style={{fontWeight:700,fontSize:14,marginBottom:16,color:"#1e40af"}}>Log New Strategy</div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:16}}>
                    <div><div style={S.lbl}>Property</div>
                      <select value={newStrat.propId} onChange={e=>setNewStrat({...newStrat,propId:e.target.value,affectedFPs:[]})} style={S.inp}>
                        <option value="all">Portfolio-Wide</option>
                        {props.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                    <div><div style={S.lbl}>Category</div>
                      <select value={newStrat.category} onChange={e=>setNewStrat({...newStrat,category:e.target.value})} style={S.inp}>
                        {Object.entries(STRAT_CATS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
                      </select>
                    </div>
                    <div><div style={S.lbl}>Week Deployed</div><input type="date" value={newStrat.weekDeployed} onChange={e=>setNewStrat({...newStrat,weekDeployed:e.target.value})} style={S.inp}/></div>
                  </div>
                  <div style={{marginBottom:12}}><div style={S.lbl}>Strategy Title</div><input value={newStrat.title} onChange={e=>setNewStrat({...newStrat,title:e.target.value})} placeholder="e.g. 1 Month Free on B1 — 13-month lease" style={S.inp}/></div>
                  <div style={{marginBottom:16}}><div style={S.lbl}>Description & Rationale</div><textarea value={newStrat.description} onChange={e=>setNewStrat({...newStrat,description:e.target.value})} rows={2} style={{...S.inp,resize:"vertical"}}/></div>
                  {newStrat.propId!=="all"&&(()=>{
                    const p=props.find(x=>String(x.id)===String(newStrat.propId));
                    if(!p) return null;
                    return (
                      <div style={{marginBottom:16}}>
                        <div style={S.lbl}>Affected Floorplans (optional)</div>
                        <div style={{display:"flex",flexWrap:"wrap",gap:8,background:"#f8fafc",borderRadius:8,padding:10,maxHeight:120,overflowY:"auto"}}>
                          {p.floorplans.map(f=>(
                            <label key={f.id} style={{display:"flex",alignItems:"center",gap:4,cursor:"pointer",fontSize:12,fontWeight:600,
                              background:newStrat.affectedFPs.includes(f.id)?"#dbeafe":"#fff",
                              border:"1px solid "+(newStrat.affectedFPs.includes(f.id)?"#3b82f6":"#e2e8f0"),
                              borderRadius:6,padding:"4px 10px"}}>
                              <input type="checkbox" checked={newStrat.affectedFPs.includes(f.id)} onChange={()=>toggleFP(f.id)} style={{marginRight:4}}/>
                              {f.label}
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginBottom:16}}>
                    <div><div style={S.lbl}>Success Metric</div>
                      <select value={newStrat.targetMetric} onChange={e=>setNewStrat({...newStrat,targetMetric:e.target.value})} style={S.inp}>
                        {TGT_METRICS.map(m=><option key={m.v} value={m.v}>{m.l}</option>)}
                      </select>
                    </div>
                    <div><div style={S.lbl}>Target Value</div><input type="number" value={newStrat.targetValue} onChange={e=>setNewStrat({...newStrat,targetValue:e.target.value})} placeholder="e.g. 1.0 or 90" style={S.inp}/></div>
                    <div><div style={S.lbl}>Timeframe (weeks)</div><input type="number" value={newStrat.targetWeeks} onChange={e=>setNewStrat({...newStrat,targetWeeks:e.target.value})} placeholder="e.g. 6" style={S.inp}/></div>
                  </div>
                  <div style={{display:"flex",gap:8}}>
                    <button onClick={saveStrat} disabled={!newStrat.title} style={{background:newStrat.title?"#0f172a":"#94a3b8",color:"#fff",border:"none",borderRadius:6,padding:"9px 22px",fontSize:13,fontWeight:600,cursor:newStrat.title?"pointer":"not-allowed"}}>Save Strategy</button>
                    <button onClick={()=>setShowAddStrat(false)} style={{background:"#f1f5f9",color:"#475569",border:"none",borderRadius:6,padding:"9px 16px",fontSize:13,cursor:"pointer"}}>Cancel</button>
                  </div>
                </div>
              )}
              {strategies.length===0&&!showAddStrat&&(
                <div style={{...S.card,textAlign:"center",color:"#94a3b8",padding:"40px 20px"}}>
                  <div style={{fontSize:32,marginBottom:10}}>📊</div>
                  <div style={{fontWeight:600,fontSize:14}}>No strategies logged yet</div>
                </div>
              )}
              <div style={{display:"grid",gap:14}}>
                {strategies.map(strat=>{
                  const prop=props.find(p=>String(p.id)===String(strat.propId));
                  const wd=prop?weekly[prop.id]:null;
                  const impact=prop?getImpact(strat,prop,wd||[]):null;
                  const tgtResult=evalTarget(strat,impact);
                  const cat=STRAT_CATS[strat.category]||{label:"Other",color:"#475569",bg:"#f1f5f9"};
                  const ss=STATUS_STYLE[strat.status]||STATUS_STYLE.active;
                  const afpStr=(strat.affectedFPs||[]).length>0?strat.affectedFPs.join(", "):"All floorplans";
                  const tgtLabel=TGT_METRICS.find(m=>m.v===strat.targetMetric)?.l||strat.targetMetric;
                  return (
                    <div key={strat.id} style={{...S.card,borderLeft:"4px solid "+cat.color}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                        <div>
                          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6,flexWrap:"wrap"}}>
                            <span style={{fontWeight:700,fontSize:15}}>{strat.title}</span>
                            <CatBadge cat={strat.category}/>
                            <span style={{...S.bGray,background:ss.bg,color:ss.color,textTransform:"capitalize"}}>{strat.status}</span>
                            {tgtResult&&<TgtBadge r={tgtResult}/>}
                          </div>
                          <div style={{fontSize:12,color:"#64748b"}}>
                            {prop?prop.name:"Portfolio-Wide"} · Deployed: {strat.weekDeployed} · FPs: {afpStr}
                            {impact&&<span> · {impact.wks} wks of data</span>}
                          </div>
                        </div>
                        <button onClick={()=>deleteStrat(strat.id)} style={{background:"none",border:"none",color:"#94a3b8",cursor:"pointer",fontSize:18,flexShrink:0}}>✕</button>
                      </div>
                      {strat.description&&<div style={{fontSize:13,color:"#475569",marginBottom:12,fontStyle:"italic",lineHeight:1.5}}>{strat.description}</div>}
                      <div style={{background:"#f0f9ff",borderRadius:6,padding:"8px 12px",marginBottom:12,fontSize:12}}>
                        <span style={{fontWeight:700,color:"#1e40af"}}>Target: </span>
                        <span>{tgtLabel} ≥ {strat.targetValue}{strat.targetWeeks?" within "+strat.targetWeeks+" weeks":""}</span>
                      </div>
                      {impact?(
                        <div>
                          <div style={{fontSize:11,fontWeight:700,color:"#64748b",textTransform:"uppercase",marginBottom:6}}>Pre / Post Impact — {impact.blWk} → {impact.cuWk}</div>
                          <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
                            <thead><tr style={{background:"#f8fafc"}}>{["Metric","Before","After","Delta"].map(h=>(
                              <th key={h} style={{padding:"6px 10px",textAlign:h==="Metric"?"left":"right",color:"#64748b",fontWeight:600,fontSize:10,borderBottom:"1px solid #e2e8f0",textTransform:"uppercase"}}>{h}</th>
                            ))}</tr></thead>
                            <tbody>
                              <ImpactRow label="Leased %" b={impact.leased.b} a={impact.leased.a} fmt={fmtPct} higherIsBetter={true}/>
                              <ImpactRow label="Blended Rent" b={impact.effRent.b} a={impact.effRent.a} fmt={fmtD} higherIsBetter={true}/>
                              <ImpactRow label="Net Absorption" b={impact.absorption.b} a={impact.absorption.a} fmt={n=>""+Math.round(n)} higherIsBetter={true}/>
                              <ImpactRow label="I/O Coverage" b={impact.dscr.b} a={impact.dscr.a} fmt={n=>n.toFixed(2)+"x"} higherIsBetter={true}/>
                              <ImpactRow label="I/O Gap / Mo" b={impact.ioGap.b} a={impact.ioGap.a} fmt={fmtD} higherIsBetter={true}/>
                            </tbody>
                          </table>
                        </div>
                      ):(
                        <div style={{background:"#f8fafc",borderRadius:6,padding:"10px 14px",fontSize:12,color:"#94a3b8"}}>Impact will populate once weekly data exists at and after the deployment date.</div>
                      )}
                      <div style={{display:"flex",gap:8,marginTop:12,flexWrap:"wrap"}}>
                        <span style={{fontSize:11,color:"#94a3b8",alignSelf:"center"}}>Update status:</span>
                        {STRAT_STATUSES.filter(s=>s!==strat.status).map(s=>(
                          <button key={s} onClick={()=>updateStratStatus(strat.id,s)}
                            style={{background:STATUS_STYLE[s].bg,color:STATUS_STYLE[s].color,border:"none",borderRadius:6,padding:"5px 12px",fontSize:11,fontWeight:700,cursor:"pointer",textTransform:"capitalize"}}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {view==="Trend Analysis"&&(
          <div>
            <div style={{fontWeight:700,fontSize:18,marginBottom:20}}>Portfolio Trend Analysis</div>
            {props.map(prop=>{
              const data=(weekly[prop.id]||[]).sort((a,b)=>a.weekEnding.localeCompare(b.weekEnding));
              const u=totalUnits(prop);
              if(!data.length) return <div key={prop.id} style={{...S.card,marginBottom:14,color:"#94a3b8",fontSize:13}}><b style={{color:"#0f172a"}}>{prop.name}</b> — No weekly data yet.</div>;
              const cd=data.map(w=>({week:w.weekEnding.slice(5),netAbs:w.newLeases-w.moveOuts,blendedEff:+blendEff(prop,w.fpRents||{}).toFixed(0),blendedUW:+blendUW(prop).toFixed(0),...Object.fromEntries(prop.floorplans.map(f=>["eff_"+f.id,(w.fpRents||{})[f.id]||0]))}));
              const pStrats=propStrategies(prop);
              return (
                <div key={prop.id} style={{...S.card,marginBottom:16}}>
                  <div style={{fontWeight:700,fontSize:15,marginBottom:14}}>{prop.name}</div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20,marginBottom:20}}>
                    <div>
                      <div style={{fontSize:11,color:"#64748b",fontWeight:600,marginBottom:8,textTransform:"uppercase"}}>Net Absorption / Week</div>
                      <ResponsiveContainer width="100%" height={150}>
                        <BarChart data={cd}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                          <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/>
                          <Tooltip/><ReferenceLine y={0} stroke="#64748b"/>
                          <StratAreas strats={pStrats} chartData={cd}/>
                          <Bar dataKey="netAbs" name="Net Absorption" fill="#3b82f6" radius={[3,3,0,0]}/>
                        </BarChart>
                      </ResponsiveContainer>
                      <StratLegend strats={pStrats}/>
                    </div>
                    <div>
                      <div style={{fontSize:11,color:"#64748b",fontWeight:600,marginBottom:8,textTransform:"uppercase"}}>Blended Rent vs. Proforma</div>
                      <ResponsiveContainer width="100%" height={150}>
                        <LineChart data={cd}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                          <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/>
                          <Tooltip/><Legend iconSize={9} wrapperStyle={{fontSize:10}}/>
                          <StratAreas strats={pStrats} chartData={cd}/>
                          <Line type="monotone" dataKey="blendedEff" stroke="#3b82f6" strokeWidth={2} name="Blended Eff." dot={{r:2}}/>
                          <Line type="monotone" dataKey="blendedUW" stroke="#f59e0b" strokeDasharray="5 5" strokeWidth={1.5} name="Proforma UW" dot={false}/>
                        </LineChart>
                      </ResponsiveContainer>
                      <StratLegend strats={pStrats}/>
                    </div>
                  </div>
                  <div>
                    <div style={{fontSize:11,color:"#64748b",fontWeight:600,marginBottom:8,textTransform:"uppercase"}}>Effective Rent by Floorplan Over Time</div>
                    <ResponsiveContainer width="100%" height={200}>
                      <LineChart data={cd}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                        <XAxis dataKey="week" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/>
                        <Tooltip/><Legend iconSize={9} wrapperStyle={{fontSize:10}}/>
                        <StratAreas strats={pStrats} chartData={cd}/>
                        {prop.floorplans.map((f,i)=><Line key={f.id} type="monotone" dataKey={"eff_"+f.id} stroke={FP_COLORS[i%FP_COLORS.length]} strokeWidth={1.5} name={f.label} dot={false}/>)}
                      </LineChart>
                    </ResponsiveContainer>
                    <StratLegend strats={pStrats}/>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── EXPORT MODAL ── */}
      {showExport&&(()=>{
        const payload = JSON.stringify({exportedAt:new Date().toISOString(),properties:props,weekly,strategies,meetNotes},null,2);
        return (
          <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.55)",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
            <div style={{background:"#fff",borderRadius:14,width:"100%",maxWidth:680,boxShadow:"0 20px 60px rgba(0,0,0,.3)",overflow:"hidden"}}>
              <div style={{background:"#0f172a",padding:"18px 24px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div>
                  <div style={{fontWeight:700,fontSize:15,color:"#fff"}}>Export Data</div>
                  <div style={{fontSize:11,color:"#94a3b8",marginTop:2}}>Copy this JSON and save it as a <code style={{color:"#7dd3fc"}}>.json</code> file to back up your tracker data.</div>
                </div>
                <button onClick={()=>{setShowExport(false);setCopied(false);}} style={{background:"#1e293b",border:"none",borderRadius:6,padding:"6px 12px",color:"#94a3b8",cursor:"pointer",fontSize:18,lineHeight:1}}>✕</button>
              </div>
              <div style={{padding:"14px 24px",background:"#f0f9ff",borderBottom:"1px solid #bfdbfe",fontSize:12,color:"#1e40af",lineHeight:1.6}}>
                <strong>How to save:</strong> Click <strong>Copy to Clipboard</strong> → open Notepad / TextEdit / VS Code → paste → save as <code>lease-up-backup-{new Date().toISOString().slice(0,10)}.json</code>
              </div>
              <div style={{padding:"16px 24px"}}>
                <textarea readOnly value={payload} onFocus={e=>e.target.select()}
                  style={{width:"100%",height:280,fontFamily:"monospace",fontSize:11,padding:"10px 12px",borderRadius:8,border:"1px solid #e2e8f0",background:"#f8fafc",color:"#334155",resize:"none",boxSizing:"border-box",lineHeight:1.5}}/>
              </div>
              <div style={{padding:"0 24px 20px",display:"flex",gap:10,justifyContent:"flex-end"}}>
                <button onClick={()=>{setShowExport(false);setCopied(false);}} style={{background:"#f1f5f9",border:"none",borderRadius:8,padding:"9px 20px",fontSize:13,cursor:"pointer",color:"#475569",fontWeight:600}}>Close</button>
                <button onClick={()=>{
                  navigator.clipboard.writeText(payload)
                    .then(()=>{setCopied(true);setTimeout(()=>setCopied(false),3000);})
                    .catch(()=>{const ta=document.querySelector("textarea[readonly]");if(ta){ta.select();document.execCommand("copy");setCopied(true);setTimeout(()=>setCopied(false),3000);}});
                }} style={{background:copied?"#16a34a":"#10b981",border:"none",borderRadius:8,padding:"9px 22px",fontSize:13,fontWeight:700,cursor:"pointer",color:"#fff",minWidth:160,transition:"background .2s"}}>
                  {copied?"✓ Copied!":"Copy to Clipboard"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
