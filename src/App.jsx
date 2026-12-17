import { useState, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, ComposedChart, Area, Line
} from "recharts";
import { RAW_ADS, RAW_IG, IG_FOLLOWERS, IG_FOLLOWERS_AS_OF, IG_DATA_RANGE, REFRESH_DATE, DATA_RANGE } from "./data.js";

// ── THEME ─────────────────────────────────────────────────────────────────────
const C = {
  bg:"#080b10", surface:"#0f1318", card:"#141920", border:"#1c2333",
  cyan:"#00d4ff", purple:"#8b5cf6", green:"#10b981", red:"#f43f5e",
  yellow:"#fbbf24", orange:"#fb923c", text:"#e2e8f0", muted:"#64748b",
  dim:"#1e2a3a",
};

// ── HELPERS ───────────────────────────────────────────────────────────────────
const f0 = n => n == null ? "–" : Number(n).toLocaleString("en-US", {maximumFractionDigits:0});
const fB = n => n == null ? "–" : `฿${f0(n)}`;
const fP = n => n == null ? "–" : `${(n * 100).toFixed(1)}%`;
const ds = d => d.slice(5);
const CONV = 0.018;
const est = lc => Math.round((lc || 0) * CONV);

function scoreRow({ctr=0, cpc=999, spend=0}) {
  if (spend === 0) return {label:"Inactive", color:C.muted, rank:-1};
  if (ctr >= 0.05 && cpc < 2)  return {label:"🔥 Scale",    color:C.green,  rank:3};
  if (ctr >= 0.03 && cpc < 4)  return {label:"✅ Optimise", color:C.cyan,   rank:2};
  if (ctr < 0.015 || cpc > 6)  return {label:"🛑 Pause",    color:C.red,    rank:0};
  return {label:"⚠️ Watch", color:C.yellow, rank:1};
}

// ── SUBCOMPONENTS ─────────────────────────────────────────────────────────────
const Card = ({children, style}) => (
  <div style={{background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:18, ...style}}>
    {children}
  </div>
);

const Pill = ({label, color}) => (
  <span style={{background:`${color}20`, color, border:`1px solid ${color}40`, borderRadius:20,
    padding:"2px 10px", fontSize:11, fontWeight:700, whiteSpace:"nowrap"}}>
    {label}
  </span>
);

const KPI = ({label, value, sub, color, alert}) => (
  <Card style={{position:"relative", overflow:"hidden",
    ...(alert ? {border:`1px solid ${C.yellow}50`, background:`${C.yellow}08`} : {})}}>
    {alert && <div style={{position:"absolute", top:10, right:10, fontSize:14}}>⚠️</div>}
    <div style={{fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:1, marginBottom:6}}>{label}</div>
    <div style={{fontSize:24, fontWeight:800, color:color||C.text, letterSpacing:-0.5, fontVariantNumeric:"tabular-nums"}}>{value}</div>
    {sub && <div style={{fontSize:10, color:C.muted, marginTop:3}}>{sub}</div>}
  </Card>
);

const SH = ({icon, title, sub}) => (
  <div style={{display:"flex", alignItems:"baseline", gap:8, marginBottom:14}}>
    <span style={{fontSize:16}}>{icon}</span>
    <span style={{fontSize:14, fontWeight:700, color:C.text}}>{title}</span>
    {sub && <span style={{fontSize:10, color:C.muted}}>{sub}</span>}
  </div>
);

const TT = props => (
  <Tooltip contentStyle={{background:C.surface, border:`1px solid ${C.border}`,
    borderRadius:8, fontSize:11, color:C.text}} {...props}/>
);

const AlertBanner = ({color, icon, title, items}) => (
  <div style={{background:`${color}12`, border:`1px solid ${color}35`, borderRadius:10,
    padding:"12px 16px", marginBottom:10}}>
    <div style={{fontSize:11, fontWeight:700, color, marginBottom:8}}>{icon} {title}</div>
    <div style={{display:"flex", flexWrap:"wrap", gap:6}}>
      {items.map(c => <Pill key={c.campaign} label={c.campaign} color={color}/>)}
    </div>
  </div>
);

const ADVICE = [
  {flag:"🔥", title:"Scale: OVAL JP", color:C.green,
    why:"Apr 10–11: CTR 6.3% · CPC ฿1.57–1.76 — strongest emerging campaign this week",
    action:"Raise daily budget +50%. Matching Organic JP's CTR at lower CPC. Duplicate adset with 1% LAL from purchasers."},
  {flag:"🔥", title:"Scale: MN STD TH 2026", color:C.green,
    why:"Apr 11: CTR 3.3% · CPC ฿1.16 — very efficient Thai market entry",
    action:"Currently at ฿174/day — push to ฿300/day. Test new creative variants. Add video format."},
  {flag:"✅", title:"Optimise: TAIPEI TEA", color:C.cyan,
    why:"Apr 8–11 consistent: CTR 3.2–3.4% · CPC ฿1.80 — best TW campaign by far",
    action:"Scale to ฿300/day. Add Traditional Chinese copy variant to A/B test. This is your TW anchor."},
  {flag:"✅", title:"Optimise: Airplane HKG 2026", color:C.cyan,
    why:"Apr 10–11: CTR 2.8–3.5% · CPC ฿2.83–3.67 — HKG market recovering well",
    action:"Stable spend efficiency. Test new HKG-specific creative. Try DM objective alongside traffic."},
  {flag:"⚠️", title:"Watch: Organic JP — CPC spike", color:C.yellow,
    why:"Apr 10 CPC jumped to ฿5.66, Apr 11 partial ฿9.63 (was ฿1.30 avg all week)",
    action:"Monitor by evening BKK time. If CPC stays >฿4, reduce budget 20%. Possible audience saturation."},
  {flag:"🛑", title:"Pause: TW CONVERSION", color:C.red,
    why:"CTR 1.6–2.2% · CPC ฿3.35–5.45 — Taiwan audience ignores English copy",
    action:"Pause now. Redirect ฿100/day to TAIPEI TEA. Build new adset with 繁體中文 copy + DM objective."},
  {flag:"🛑", title:"Pause: ALTITUDE SALE", color:C.red,
    why:"CTR 0.85% · CPC ฿7.18 — worst efficiency in account, no link intent",
    action:"Pause immediately. Redistribute ฿86/day to OVAL JP which has 6%+ CTR."},
  {flag:"🛑", title:"Pause: OV Thailand 2026 V1 PROFILE", color:C.red,
    why:"CTR 0.51% · CPC ฿8.44 — profile objective not generating clicks",
    action:"Pause. If retrying TH audience, use traffic objective + new 2026 creative."},
  {flag:"🆕", title:"New: OVAL JP Retargeting", color:C.purple,
    why:"OVAL JP now at 6.3% CTR — a warm engaged audience exists, capture before they cool",
    action:"Retargeting adset: OVAL JP engagers 7D + LP visitors 14D · Same product creative · ฿150/day."},
  {flag:"🆕", title:"New: Taiwan TC Creative (from TAIPEI TEA)", color:C.purple,
    why:"TAIPEI TEA works visually but English copy limits TW conversion ceiling",
    action:"Duplicate TAIPEI TEA · Replace caption with 繁體中文 · DM objective · ฿200/day · Run parallel A/B."},
  {flag:"📸", title:"IG: Post a Reel today", color:C.yellow,
    why:"Apr 9 best day: 19,936 reach + 31 saves. Apr 10 dipped to 16,252 — need content to sustain momentum",
    action:"Post product demo Reel today. Saves trending up (27 on Apr 10). Pin best-performing post. 5–7x/week cadence."},
];

// ── MAIN APP ──────────────────────────────────────────────────────────────────
export default function App() {
  const [tab, setTab]         = useState("overview");
  const [sortKey, setSortKey] = useState("spend");
  const [mobileMenu, setMobileMenu] = useState(false);

  const bagAds = RAW_ADS.filter(r => r.account === "BagTagBKK");
  const hlsAds = RAW_ADS.filter(r => r.account === "HLS");

  const daily = useMemo(() => {
    const map = {};
    bagAds.forEach(r => {
      if (!map[r.date]) map[r.date] = {date:r.date, spend:0, impressions:0, lc:0};
      map[r.date].spend       += r.spend;
      map[r.date].impressions += r.impressions;
      map[r.date].lc          += r.lc;
    });
    return Object.values(map)
      .sort((a,b) => a.date.localeCompare(b.date))
      .map(r => ({...r,
        ctr:r.impressions>0 ? r.lc/r.impressions : 0,
        cpc:r.lc>0 ? r.spend/r.lc : 0,
        buyers:est(r.lc),
        d:ds(r.date),
      }));
  }, []);

  const campaigns = useMemo(() => {
    const map = {};
    bagAds.forEach(r => {
      if (!map[r.campaign]) map[r.campaign] = {campaign:r.campaign, spend:0, impressions:0, lc:0};
      map[r.campaign].spend       += r.spend;
      map[r.campaign].impressions += r.impressions;
      map[r.campaign].lc          += r.lc;
    });
    return Object.values(map).map(r => {
      const ctr = r.impressions>0 ? r.lc/r.impressions : 0;
      const cpc = r.lc>0 ? r.spend/r.lc : 0;
      return {...r, ctr, cpc, buyers:est(r.lc), ...scoreRow({ctr,cpc,spend:r.spend})};
    }).sort((a,b) => b[sortKey] - a[sortKey]);
  }, [sortKey]);

  const totalSpend  = bagAds.reduce((s,r) => s+r.spend, 0);
  const totalLc     = bagAds.reduce((s,r) => s+r.lc, 0);
  const totalImp    = bagAds.reduce((s,r) => s+r.impressions, 0);
  const avgCTR      = totalImp>0 ? totalLc/totalImp : 0;
  const avgCPC      = totalLc>0 ? totalSpend/totalLc : 0;
  const totalBuyers = daily.reduce((s,r) => s+r.buyers, 0);
  const hlsSpend    = hlsAds.reduce((s,r) => s+r.spend, 0);
  const hlsLc       = hlsAds.reduce((s,r) => s+r.lc, 0);
  const igReach     = RAW_IG.reduce((s,r) => s+r.reach, 0);
  const igInter     = RAW_IG.reduce((s,r) => s+r.interactions, 0);

  const scaleList = campaigns.filter(c => c.rank===3);
  const pauseList = campaigns.filter(c => c.rank===0 && c.spend>0);
  const watchList = campaigns.filter(c => c.rank===1);

  const TABS = [
    {id:"overview",  label:"📊 Overview"},
    {id:"campaigns", label:"🎯 Campaigns"},
    {id:"instagram", label:"📸 Instagram"},
    {id:"advice",    label:"💡 Advice"},
  ];

  const gotoTab = (id) => { setTab(id); setMobileMenu(false); };

  return (
    <div style={{fontFamily:"'IBM Plex Mono', monospace", background:C.bg, minHeight:"100vh", color:C.text}}>

      {/* HEADER */}
      <div style={{background:C.surface, borderBottom:`1px solid ${C.border}`,
        padding:"14px 20px", display:"flex", alignItems:"center",
        justifyContent:"space-between", flexWrap:"wrap", gap:10, position:"sticky", top:0, zIndex:100}}>
        <div style={{display:"flex", alignItems:"center", gap:10}}>
          <div style={{width:36, height:36, borderRadius:10,
            background:`linear-gradient(135deg,${C.cyan},${C.purple})`,
            display:"flex", alignItems:"center", justifyContent:"center", fontSize:20}}>✈</div>
          <div>
            <div style={{fontWeight:800, fontSize:14, letterSpacing:1.5}}>BAGTAG COMMAND CENTER</div>
            <div style={{fontSize:9, color:C.muted}}>BagTagBKK · Happylifestation · Meta Ads</div>
          </div>
        </div>
        <div style={{display:"flex", gap:8, alignItems:"center", flexWrap:"wrap"}}>
          <div style={{fontSize:10, color:C.green, background:`${C.green}12`,
            border:`1px solid ${C.green}30`, borderRadius:6, padding:"4px 10px"}}>
            ● {REFRESH_DATE}
          </div>
          <div style={{fontSize:10, color:C.cyan, background:`${C.cyan}12`,
            border:`1px solid ${C.cyan}30`, borderRadius:6, padding:"4px 10px"}}>
            {DATA_RANGE}
          </div>
        </div>
      </div>

      {/* TABS — desktop */}
      <div style={{borderBottom:`1px solid ${C.border}`, display:"flex", paddingLeft:20,
        overflowX:"auto", background:C.surface}}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => gotoTab(t.id)}
            style={{background:"transparent", border:"none",
              borderBottom:`2px solid ${tab===t.id ? C.cyan : "transparent"}`,
              color:tab===t.id ? C.cyan : C.muted,
              padding:"11px 16px", fontSize:11, fontWeight:700,
              cursor:"pointer", letterSpacing:0.8, whiteSpace:"nowrap",
              transition:"color 0.2s"}}>
            {t.label}
          </button>
        ))}
      </div>

      {/* CONTENT */}
      <div style={{padding:"20px", maxWidth:1300, margin:"0 auto"}}>

        {/* ── OVERVIEW ── */}
        {tab === "overview" && <>
          <SH icon="✈" title="BagTagBKK — Ad Performance" sub={DATA_RANGE}/>

          <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:10, marginBottom:16}}>
            <KPI label="Total Spend"  value={fB(totalSpend)}   color={C.orange}/>
            <KPI label="Link Clicks"  value={f0(totalLc)}      color={C.cyan}/>
            <KPI label="Avg CTR"      value={fP(avgCTR)}       color={avgCTR>=0.04?C.green:avgCTR>=0.02?C.yellow:C.red} sub="link click-through"/>
            <KPI label="Avg CPC"      value={fB(avgCPC)}       color={avgCPC<3?C.green:avgCPC<6?C.yellow:C.red}/>
            <KPI label="Est. Buyers"  value={f0(totalBuyers)}  color={C.green} sub="@1.8% conv rate"/>
            <KPI label="Impressions"  value={f0(totalImp)}/>
          </div>

          {/* Today alert */}
          <div style={{background:`${C.yellow}12`, border:`1px solid ${C.yellow}40`,
            borderRadius:10, padding:"10px 16px", marginBottom:16,
            fontSize:11, color:C.yellow, lineHeight:1.6}}>
            ⚠️ <strong>ALERT Apr 11:</strong> Organic JP CPC spiked to ฿9.63 (avg was ฿1.30 all week). Monitor by 6pm BKK — if still above ฿4, reduce budget 20%.
          </div>

          <Card style={{marginBottom:14}}>
            <SH icon="📈" title="Daily Spend vs Estimated Buyers"/>
            <ResponsiveContainer width="100%" height={210}>
              <ComposedChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border}/>
                <XAxis dataKey="d" tick={{fill:C.muted,fontSize:10}}/>
                <YAxis yAxisId="l" tick={{fill:C.muted,fontSize:10}}/>
                <YAxis yAxisId="r" orientation="right" tick={{fill:C.muted,fontSize:10}}/>
                <TT formatter={(v,n) => n==="Spend ฿" ? fB(v) : f0(v)}/>
                <Legend wrapperStyle={{fontSize:10}}/>
                <Bar yAxisId="l" dataKey="spend" name="Spend ฿" fill={C.purple} opacity={0.85} radius={[4,4,0,0]}/>
                <Line yAxisId="r" dataKey="buyers" name="Est. Buyers" stroke={C.green} strokeWidth={2.5} dot={{r:4,fill:C.green}}/>
              </ComposedChart>
            </ResponsiveContainer>
          </Card>

          <Card style={{marginBottom:16}}>
            <SH icon="🎯" title="Daily Link CTR % vs CPC ฿"/>
            <ResponsiveContainer width="100%" height={190}>
              <ComposedChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border}/>
                <XAxis dataKey="d" tick={{fill:C.muted,fontSize:10}}/>
                <YAxis yAxisId="l" tickFormatter={v=>`${(v*100).toFixed(1)}%`} tick={{fill:C.muted,fontSize:10}}/>
                <YAxis yAxisId="r" orientation="right" tick={{fill:C.muted,fontSize:10}}/>
                <TT formatter={(v,n) => n==="CTR" ? fP(v) : fB(v)}/>
                <Legend wrapperStyle={{fontSize:10}}/>
                <Area yAxisId="l" dataKey="ctr" name="CTR" stroke={C.cyan} fill={`${C.cyan}15`} strokeWidth={2}/>
                <Line yAxisId="r" dataKey="cpc" name="CPC ฿" stroke={C.yellow} strokeWidth={2} dot={{r:3,fill:C.yellow}}/>
              </ComposedChart>
            </ResponsiveContainer>
          </Card>

          <SH icon="🌸" title="Happylifestation Summary" sub={`IG: ${IG_DATA_RANGE}`}/>
          <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:10}}>
            <KPI label="HLS Ad Spend"   value={fB(hlsSpend)}        color={C.purple}/>
            <KPI label="HLS Clicks"     value={f0(hlsLc)}/>
            <KPI label="HLS Est.Buyers" value={f0(est(hlsLc))}      color={C.green}/>
            <KPI label="IG Reach"       value={f0(igReach)}          color={C.cyan}/>
            <KPI label="IG Interactions"value={f0(igInter)}/>
            <KPI label="IG Followers"   value={f0(IG_FOLLOWERS)}     color={C.green} sub={`as of ${IG_FOLLOWERS_AS_OF}`}/>
          </div>
        </>}

        {/* ── CAMPAIGNS ── */}
        {tab === "campaigns" && <>
          {scaleList.length>0 && <AlertBanner color={C.green} icon="🔥" title="SCALE NOW — High CTR + Low CPC" items={scaleList}/>}
          {pauseList.length>0 && <AlertBanner color={C.red}   icon="🛑" title="PAUSE / REVIEW — Low CTR or High CPC" items={pauseList}/>}
          {watchList.length>0 && <AlertBanner color={C.yellow} icon="⚠️" title="MONITOR — Borderline performance" items={watchList}/>}

          <div style={{display:"flex", gap:6, marginBottom:12, flexWrap:"wrap", alignItems:"center"}}>
            <span style={{fontSize:10, color:C.muted}}>SORT BY:</span>
            {[["spend","Spend"],["lc","Clicks"],["ctr","CTR"],["cpc","CPC"],["buyers","Buyers"]].map(([k,l]) => (
              <button key={k} onClick={() => setSortKey(k)}
                style={{background:sortKey===k?C.cyan:"transparent",
                  color:sortKey===k?C.bg:C.muted,
                  border:`1px solid ${sortKey===k?C.cyan:C.border}`,
                  borderRadius:5, padding:"3px 10px", fontSize:10, fontWeight:700, cursor:"pointer"}}>
                {l}
              </button>
            ))}
          </div>

          <Card style={{overflow:"auto", marginBottom:16}}>
            <table style={{width:"100%", borderCollapse:"collapse", fontSize:11}}>
              <thead>
                <tr style={{borderBottom:`1px solid ${C.border}`}}>
                  {["Campaign","Spend","Impressions","Link Clicks","CTR","CPC","Est.Buyers","Status"].map(h => (
                    <th key={h} style={{textAlign:"left", padding:"8px 10px", color:C.muted, fontWeight:700, whiteSpace:"nowrap"}}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c,i) => (
                  <tr key={i} style={{borderBottom:`1px solid ${C.border}30`,
                    background:i%2 ? `${C.surface}80` : "transparent",
                    transition:"background 0.15s"}}>
                    <td style={{padding:"8px 10px", maxWidth:180, overflow:"hidden",
                      textOverflow:"ellipsis", whiteSpace:"nowrap", color:C.text}} title={c.campaign}>{c.campaign}</td>
                    <td style={{padding:"8px 10px", color:C.orange, fontWeight:700}}>{fB(c.spend)}</td>
                    <td style={{padding:"8px 10px", color:C.muted}}>{f0(c.impressions)}</td>
                    <td style={{padding:"8px 10px", color:C.cyan}}>{f0(c.lc)}</td>
                    <td style={{padding:"8px 10px", fontWeight:700,
                      color:c.ctr>=0.04?C.green:c.ctr>=0.02?C.yellow:C.red}}>{fP(c.ctr)}</td>
                    <td style={{padding:"8px 10px", fontWeight:700,
                      color:c.cpc<3?C.green:c.cpc<6?C.yellow:C.red}}>{fB(c.cpc)}</td>
                    <td style={{padding:"8px 10px", color:C.green}}>{c.buyers}</td>
                    <td style={{padding:"8px 10px"}}><Pill label={c.label} color={c.color}/></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card>
            <SH icon="💰" title="Top 10 Campaigns by Spend"/>
            <ResponsiveContainer width="100%" height={290}>
              <BarChart data={campaigns.slice(0,10)} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={C.border}/>
                <XAxis type="number" tick={{fill:C.muted,fontSize:10}}/>
                <YAxis dataKey="campaign" type="category" tick={{fill:C.muted,fontSize:9}} width={160}/>
                <TT formatter={v => fB(v)}/>
                <Bar dataKey="spend" fill={C.purple} radius={[0,4,4,0]} name="Spend ฿"/>
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </>}

        {/* ── INSTAGRAM ── */}
        {tab === "instagram" && <>
          <SH icon="📸" title="Happylifestation IG" sub={IG_DATA_RANGE}/>
          <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))", gap:10, marginBottom:16}}>
            <KPI label="Total Reach"       value={f0(igReach)}                                  color={C.cyan}/>
            <KPI label="Interactions"      value={f0(igInter)}                                  color={C.purple}/>
            <KPI label="Total Likes"       value={f0(RAW_IG.reduce((s,r)=>s+r.likes,0))}       color={C.red}/>
            <KPI label="Total Saves"       value={f0(RAW_IG.reduce((s,r)=>s+r.saves,0))}       color={C.yellow}/>
            <KPI label="Total Shares"      value={f0(RAW_IG.reduce((s,r)=>s+r.shares,0))}      color={C.green}/>
            <KPI label="New Followers"     value={f0(RAW_IG.reduce((s,r)=>s+(r.nf||0),0))}     color={C.cyan}/>
            <KPI label="Followers"         value={f0(IG_FOLLOWERS)}                             color={C.green} sub={`as of ${IG_FOLLOWERS_AS_OF}`}/>
          </div>

          <Card style={{marginBottom:14}}>
            <SH icon="📊" title="Daily Reach & Interactions"/>
            <ResponsiveContainer width="100%" height={210}>
              <ComposedChart data={RAW_IG}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border}/>
                <XAxis dataKey="d" tick={{fill:C.muted,fontSize:10}}/>
                <YAxis yAxisId="l" tick={{fill:C.muted,fontSize:10}}/>
                <YAxis yAxisId="r" orientation="right" tick={{fill:C.muted,fontSize:10}}/>
                <TT/><Legend wrapperStyle={{fontSize:10}}/>
                <Area yAxisId="l" dataKey="reach" name="Reach" stroke={C.cyan} fill={`${C.cyan}15`} strokeWidth={2}/>
                <Bar yAxisId="r" dataKey="interactions" name="Interactions" fill={C.purple} opacity={0.85} radius={[4,4,0,0]}/>
              </ComposedChart>
            </ResponsiveContainer>
          </Card>

          <Card>
            <SH icon="❤️" title="Daily Engagement Breakdown"/>
            <ResponsiveContainer width="100%" height={190}>
              <BarChart data={RAW_IG}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border}/>
                <XAxis dataKey="d" tick={{fill:C.muted,fontSize:10}}/>
                <YAxis tick={{fill:C.muted,fontSize:10}}/>
                <TT/><Legend wrapperStyle={{fontSize:10}}/>
                <Bar dataKey="likes"  stackId="a" fill={C.red}    name="Likes"/>
                <Bar dataKey="shares" stackId="a" fill={C.green}  name="Shares"/>
                <Bar dataKey="saves"  stackId="a" fill={C.yellow} name="Saves" radius={[4,4,0,0]}/>
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </>}

        {/* ── ADVICE ── */}
        {tab === "advice" && <>
          <SH icon="💡" title="Campaign Recommendations" sub={`Based on ${DATA_RANGE}`}/>
          {ADVICE.map((item,i) => (
            <Card key={i} style={{marginBottom:10, display:"flex", gap:14, alignItems:"flex-start"}}>
              <div style={{fontSize:22, flexShrink:0, paddingTop:2}}>{item.flag}</div>
              <div style={{flex:1}}>
                <div style={{fontWeight:700, color:item.color, fontSize:13, marginBottom:4}}>{item.title}</div>
                <div style={{fontSize:11, color:C.muted, marginBottom:6, lineHeight:1.7}}>{item.why}</div>
                <div style={{fontSize:11, color:C.text, lineHeight:1.7,
                  background:`${item.color}10`, border:`1px solid ${item.color}25`,
                  borderRadius:6, padding:"6px 10px"}}>→ {item.action}</div>
              </div>
            </Card>
          ))}
        </>}

      </div>

      {/* FOOTER */}
      <div style={{borderTop:`1px solid ${C.border}`, padding:"12px 20px",
        fontSize:9, color:C.muted, display:"flex", justifyContent:"space-between", flexWrap:"wrap", gap:8}}>
        <span>BagTag Command Center · Data via Windsor.ai MCP → Meta Ads API + Instagram Graph API</span>
        <span>Ask Claude to refresh · Next auto-refresh: tomorrow 01:00 BKK</span>
      </div>
    </div>
  );
}
