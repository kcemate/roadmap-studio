/* ============ SHARED DEFINITIONS ============
   Every view, drilldown, and export derives its numbers, names, and formats from this file.
   See README "Financial Definitions" for the rules these functions implement. */

/* Brand settings accepted for decks (validated in model.js). Defined here because exports bind controls at load. */
const BRAND_FONTS=['Arial','Calibri','Aptos','Helvetica','Georgia','Segoe UI','Verdana'];
const MAX_LOGO_CHARS=400*1024;

/* ---------- names ---------- */
const DEFAULT_PROJECT_NAME='Untitled roadmap';
const WORKING_PLAN_NAME='Working plan';
const LABELS={
  approval:'Approval', Approved:'Active', Proposed:'Proposed', realized:'Realized',
  contribution:'Pillar Contribution', projection:'Projection', register:'Initiative Register',
  exec:'Executive Summary', rollup:'Portfolio Rollup', road:'Roadmap', struct:'Structure', data:'Initiatives'
};
const COLUMN_LABELS={name:'Initiative',pillar:'Pillar',ws:'Workstream',start:'Start',end:'End',mile:'Milestone',status:'Status',approval:'Approval',valueType:'Savings / Avoidance',value:'$ Value',include:'In totals',realized:'% Realized',confidence:'Confidence',owner:'Owner'};

/* ---------- statuses ----------
   Cancelled initiatives leave the plan; explicitly recorded actuals still count.
   Blocked and On Hold stay in totals and are flagged for review. Unrecognized imported statuses
   load as Not Started, keep the original text in importedStatus, and are flagged for review. */
const STATUSES=['Not Started','On Track','At Risk','Blocked','On Hold','Complete','Cancelled'];
const STATUS_RULES={
  'Not Started':'In totals.','On Track':'In totals.','At Risk':'In totals; flagged as a risk.',
  'Blocked':'In totals; flagged for a decision.','On Hold':'In totals; flagged for review.','Complete':'In totals.',
  'Cancelled':'No planned value or forecast. Recorded actuals still count unless explicitly excluded.'
};
function recognizeStatus(v){
  const s=textOf(v).trim().toLowerCase().replace(/[\s_-]+/g,' ');
  if(!s)return'Not Started';
  const exact=STATUSES.find(status=>status.toLowerCase()===s);if(exact)return exact;
  if(/cancel|abandon|dropped|withdrawn|terminated/.test(s))return'Cancelled';
  if(/block|stuck/.test(s))return'Blocked';
  if(/hold|pause|defer|parked|suspend/.test(s))return'On Hold';
  if(/risk|delay|behind|late|slip|\b(red|amber|yellow)\b/.test(s))return'At Risk';
  if(/complete|\bdone\b|closed|finished|delivered/.test(s))return'Complete';
  if(/\bnot\b|plan|backlog|future|\btodo\b|to do|queued/.test(s))return'Not Started';
  if(/track|green|progress|active|underway|started|ongoing/.test(s))return'On Track';
  return null;
}
/* Status pills: [fill, text] used by the web roadmap and every slide, so status never depends on bar colour. */
const STATUS_PILL={'Not Started':['EEF0F3','4B5058'],'On Track':['E6F4EA','0E5A27'],'At Risk':['FDF1E4','B45309'],'Blocked':['B45309','FFFFFF'],'On Hold':['EEF0F3','4B5058'],'Complete':['E8ECF2','33415C'],'Cancelled':['F4F4F5','8E8E93']};
function normStatus(v){ return recognizeStatus(v)||'Not Started'; }
function statusCountsInTotals(status){ return normStatus(status)!=='Cancelled'; }
function isRiskStatus(status){ return ['At Risk','Blocked'].includes(normStatus(status)); }

/* ---------- inclusion, timing, financial initiatives ---------- */
function isIncludedInTotals(it){ return !it||(it.includeInTotals!==false&&statusCountsInTotals(it.status)); }
function hasReportableActuals(it){
  return it.includeInTotals!==false&&(statusCountsInTotals(it.status)||parseMoney(it.actualValue)!=='');
}
function exclusionLabel(it){ return it.includeInTotals===false?'Excluded from portfolio totals':normStatus(it.status)==='Cancelled'?'Cancelled · plan excluded':''; }
function itemDates(it){
  const start=projectionDateOf(it,'start'),end=it.milestone?start:projectionDateOf(it,'end');
  return{start,end};
}
/* Undated: no start, no end (unless a milestone), or an end before the start. Undated work stays in the
   portfolio but cannot be placed on a timeline or projected. */
function isUndated(it){ const{start,end}=itemDates(it); return !start||!end||end<start; }
/* A financial initiative is included in totals and carries planned value or recorded realization. */
function isFinancialInitiative(it,date=reportingDate()){
  return totalItemValue(it)>0||totalRealizedItemValue(it,date)>0;
}

/* ---------- the single aggregation path ---------- */
function emptyTotals(){
  return{Total:0,Savings:0,Avoidance:0,Approved:0,Proposed:0,Realized:0,RealizedSavings:0,RealizedAvoidance:0,
    RealizedInPlan:0,RealizedBeyondPlan:0,CancelledActuals:0,Remaining:0,Expected:0,Undated:0,UndatedCount:0,Excluded:0,ExcludedCount:0,
    Count:0,FinancialCount:0,Cost:0,Net:0,
    buckets:{realized:{Savings:0,Avoidance:0},approved:{Savings:0,Avoidance:0},proposed:{Savings:0,Avoidance:0}}};
}
function addItemToTotals(out,it,date){
  const value=itemValue(it);
  const type=normValueType(it.valueType),realized=totalRealizedItemValue(it,date);
  out.Realized+=realized;out['Realized'+type]+=realized;
  if(!isIncludedInTotals(it)){
    out.Excluded+=value;out.ExcludedCount++;out.CancelledActuals+=realized;
    if(realized>0)out.FinancialCount++;
    return;
  }
  const approval=approvalStatus(it);
  const inPlan=Math.min(value,realized),cost=parseMoney(it.cost)||0;
  out.Count++;if(value>0||realized>0)out.FinancialCount++;
  out.Total+=value;out[type]+=value;out[approval]+=value;
  out.RealizedInPlan+=inPlan;out.RealizedBeyondPlan+=realized-inPlan;
  out.Remaining+=value-inPlan;out.Expected+=value*parseConfidence(it.confidence)/100;
  out.buckets.realized[type]+=inPlan;out.buckets[approval==='Approved'?'approved':'proposed'][type]+=value-inPlan;
  out.Cost+=cost;out.Net+=value-cost;
  if(isUndated(it)){out.Undated+=value;out.UndatedCount++;}
}
function portfolioTotals(items=S.items,date=reportingDate()){
  const out=emptyTotals();items.forEach(it=>addItemToTotals(out,it,date));return out;
}
function actualsOutsidePlanText(t){
  return t.CancelledActuals>0?`${fmtMoneyShort(t.CancelledActuals+t.RealizedBeyondPlan)} of actuals outside the identified plan`:
    t.RealizedBeyondPlan>0?`${fmtMoneyShort(t.RealizedBeyondPlan)} of actuals exceed plan`:'';
}
// Retained name used by register, drilldown, and comparison code.
function portfolioFinancialTotals(items=S.items,date=reportingDate()){ return portfolioTotals(items,date); }

/* ---------- executive intelligence: portfolio health & fiscal-year phasing ---------- */
function portfolioHealthSummary(items=S.items,asOf=reportingDate()){
  const list=Array.isArray(items)?items:[],date=asOf instanceof Date?asOf:reportingDate();
  const totals=portfolioTotals(list,date),byStatus={};
  STATUSES.forEach(st=>{byStatus[st]={count:0,totalCount:0,value:0,realized:0};});
  let recurringValue=0,oneTimeValue=0,annualizedRunRate=0;
  list.forEach(it=>{
    const st=normStatus(it.status),entry=byStatus[st],included=isIncludedInTotals(it);
    const val=included?itemValue(it):0,real=totalRealizedItemValue(it,date);
    entry.totalCount++;
    entry.realized+=real;
    if(included){
      entry.count++;
      entry.value+=val;
      if(it.benefitKind==='recurring'){
        recurringValue+=val;
        annualizedRunRate+=typeof annualizedValue==='function'?annualizedValue(it):0;
      }else{
        oneTimeValue+=val;
      }
    }
  });
  const atRisk=byStatus['At Risk'],blocked=byStatus['Blocked'],onHold=byStatus['On Hold'];
  const cost=totals.Cost,net=totals.Net;
  return{
    totalCount:list.length,
    includedCount:totals.Count,
    byStatus,
    atRiskCount:atRisk.count,atRiskValue:atRisk.value,
    blockedCount:blocked.count,blockedValue:blocked.value,
    onHoldCount:onHold.count,onHoldValue:onHold.value,
    exposureCount:atRisk.count+blocked.count,exposureValue:atRisk.value+blocked.value,
    expectedValue:totals.Expected,
    cost,net,roi:cost>0?net/cost:null,
    recurringValue,oneTimeValue,annualizedRunRate
  };
}

function fiscalYearPhasing(items=S.items,fyStartMonth){
  const list=Array.isArray(items)?items:[],date=reportingDate();
  const rawFy=fyStartMonth==null?(typeof S!=='undefined'&&S&&Number.isInteger(S.fyStart)?S.fyStart:6):Number(fyStartMonth);
  const fyStart=Number.isInteger(rawFy)?(rawFy===12?11:Math.max(0,Math.min(11,rawFy))):6;
  const buckets=new Map();
  const bucketFor=fy=>{
    let row=buckets.get(fy);
    if(!row){
      row={fy,label:fyStart===0?String(fy):`FY${String(fy).slice(-2)}`,savings:0,avoidance:0,total:0,realized:0,cost:0,net:0};
      buckets.set(fy,row);
    }
    return row;
  };
  const prorateSpan=(start,end,fn)=>{
    const stop=addDays(end,1),totalMs=stop.getTime()-start.getTime();
    if(!(totalMs>0))return;
    let cursor=fyStartOf(start,fyStart);
    while(cursor<stop){
      const next=utc(cursor.getUTCFullYear()+1,cursor.getUTCMonth(),1);
      const ovStart=Math.max(start.getTime(),cursor.getTime()),ovEnd=Math.min(stop.getTime(),next.getTime());
      if(ovEnd>ovStart)fn(fqOf(cursor,fyStart).fy,(ovEnd-ovStart)/totalMs);
      cursor=next;
    }
  };
  list.forEach(it=>{
    const included=isIncludedInTotals(it),{start,end}=itemDates(it),dated=!isUndated(it);
    const val=included&&dated?itemValue(it):0;
    const cost=included&&dated?(parseMoney(it.cost)||0):0;
    const typeKey=normValueType(it.valueType)==='Avoidance'?'avoidance':'savings';
    if(included&&dated&&(val>0||cost>0)){
      const single=it.milestone||end.getTime()<=start.getTime();
      if(single){
        const row=bucketFor(fqOf(start,fyStart).fy);
        row[typeKey]+=val;row.total+=val;row.cost+=cost;
      }else{
        if(val>0){
          if(it.recognitionMethod==='upfront'){
            const row=bucketFor(fqOf(start,fyStart).fy);row[typeKey]+=val;row.total+=val;
          }else if(it.recognitionMethod==='completion'){
            const row=bucketFor(fqOf(end,fyStart).fy);row[typeKey]+=val;row.total+=val;
          }else{
            prorateSpan(start,end,(fy,share)=>{const row=bucketFor(fy);row[typeKey]+=val*share;row.total+=val*share;});
          }
        }
        if(cost>0){
          prorateSpan(start,end,(fy,share)=>{bucketFor(fy).cost+=cost*share;});
        }
      }
    }
    const realized=totalRealizedItemValue(it,date);
    if(realized>0){
      const actual=parseMoney(it.actualValue);
      if(actual!==''&&actual>=0){
        const actualAsOf=parseAnyDate(it.actualAsOf,'end',fyStart);
        const targetDate=actualAsOf||(dated?end:date);
        bucketFor(fqOf(targetDate,fyStart).fy).realized+=realized;
      }else{
        const phases=typeof normalizePhases==='function'?normalizePhases(it.phases):[];
        if(phases.length){
          const repIso=isoDate(date);let prev=0;
          phases.forEach(ph=>{
            if(ph.date<=repIso){
              const delta=itemValue(it)*(ph.pct-prev)/100;prev=ph.pct;
              const phDate=parseAnyDate(ph.date,'end',fyStart);
              if(delta>0&&phDate)bucketFor(fqOf(phDate,fyStart).fy).realized+=delta;
            }
          });
        }else if(dated){
          if(it.milestone||end.getTime()<=start.getTime()){
            bucketFor(fqOf(start,fyStart).fy).realized+=realized;
          }else{
            const spanEnd=date>=start&&date<end?date:end;
            prorateSpan(start,spanEnd,(fy,share)=>{bucketFor(fy).realized+=realized*share;});
          }
        }else{
          bucketFor(fqOf(date,fyStart).fy).realized+=realized;
        }
      }
    }
  });
  return[...buckets.values()]
    .filter(row=>row.total>0||row.realized>0||row.cost>0)
    .map(row=>({...row,net:row.total-row.cost}))
    .sort((a,b)=>a.fy-b.fy);
}

/* ---------- goals ----------
   One goal basis: identified planned value (Active + Proposed, lifetime, unweighted) against the goal.
   A goal of zero or blank means "No goal set". Confidence-weighted projections are reported as a share
   of the goal on the Projection view, never as a second gap. */
function portfolioGoal(){ const g=parseMoney(S.projectionTarget); return g!==''&&g>0?g:''; }
function portfolioStretchGoal(){ const g=parseMoney(S.stretchGoal); return g!==''&&g>0?g:''; }
function goalStatus(t=portfolioTotals()){
  const goal=portfolioGoal(),stretch=portfolioStretchGoal();
  if(goal==='')return{set:false,goal:'',stretch,identified:t.Total,active:t.Approved,proposed:t.Proposed,realized:t.Realized,gap:null};
  return{set:true,goal,stretch,identified:t.Total,active:t.Approved,proposed:t.Proposed,realized:t.Realized,gap:goal-t.Total,
    identifiedPct:t.Total/goal*100,activePct:t.Approved/goal*100,realizedPct:t.Realized/goal*100,
    proposedNeeded:Math.max(0,Math.min(t.Proposed,goal-t.Approved))};
}
function goalHeadline(gs=goalStatus()){
  if(!gs.set)return gs.identified?`No goal set · ${fmtMoneyShort(gs.identified)} identified opportunity`:'No goal set · add initiative values to build the portfolio';
  if(!gs.identified)return`No opportunity identified toward the ${fmtMoneyShort(gs.goal)} goal`;
  if(gs.gap>0)return`Identified opportunity is ${fmtMoneyShort(gs.gap)} short of the ${fmtMoneyShort(gs.goal)} goal`;
  if(gs.gap<0)return`Identified opportunity exceeds the ${fmtMoneyShort(gs.goal)} goal by ${fmtMoneyShort(-gs.gap)}`;
  return`Identified opportunity meets the ${fmtMoneyShort(gs.goal)} goal`;
}
function goalGapText(gs=goalStatus()){
  if(!gs.set)return'No goal set';
  return gs.gap>0?`${fmtMoneyShort(gs.gap)} to goal`:gs.gap<0?`${fmtMoneyShort(-gs.gap)} above goal`:'Goal reached';
}

/* ---------- formatting ----------
   Money: summaries, charts, and slides use three significant figures with the unit promoted after
   rounding ($999.5K -> $1M). Inputs, the register, and notes use exact dollars (cents kept when entered).
   Percent: one decimal at most, trailing zero removed; tiny non-zero shares show "<0.1%". */
function fmtMoneyShort(v){
  const n=parseMoney(v),x=n===''?0:n;
  const a=Math.abs(x),sign=x<0?'-':'';
  if(Math.round(a)===0)return'$0';
  if(Math.round(a)<1000)return`${sign}$${Math.round(a)}`;
  const units=[[1e3,'K'],[1e6,'M'],[1e9,'B'],[1e12,'T']];
  let k=0;units.forEach(([u],i)=>{if(a>=u)k=i;});
  const render=(scaled)=>{const d=scaled>=100?0:scaled>=10?1:2,s=scaled.toFixed(d);return s.includes('.')?s.replace(/0+$/,'').replace(/\.$/,''):s;};
  let text=render(a/units[k][0]);
  while(Number(text)>=1000&&k<units.length-1){k++;text=render(a/units[k][0]);}
  return`${sign}$${text}${units[k][1]}`;
}
function fmtMoneyExact(v){
  const n=parseMoney(v);if(n===''||n==null)return'';
  const cents=Math.round(n*100)%100!==0;
  return n.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:cents?2:0,maximumFractionDigits:cents?2:0});
}
function fmtPct(n){
  if(n===''||n==null||!Number.isFinite(Number(n)))return'0%';
  const v=Number(n),r=Math.round(v*10)/10;
  if(v>0&&r===0)return'<0.1%';
  return`${String(r).replace(/\.0$/,'')}%`;
}
function fmtShare(pct){ return fmtPct(pct); }
function fmtGoalProgress(value,goal){ return goal?fmtPct(value/goal*100):'—'; }
function fmtDateRange(start,end){
  if(!start&&!end)return'Unscheduled';
  return`${start?fmtDate(start):'Start not set'} – ${end?fmtDate(end):'End not set'}`;
}
function fyLabel(fy,fyStart=S.fyStart){ return fyStart===0?String(fy):`FY${fy}`; }
