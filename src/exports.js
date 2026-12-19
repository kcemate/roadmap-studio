/* ============ EXPORTS: PNG, PowerPoint, presentation ============
   The PowerPoint deck is built on two slide masters (title and content) with a title placeholder, a footer, and a
   slide number. One palette and one type scale apply to every slide: title 28 pt, body 14 pt, caption 10 pt. */
const PPT_W=13.333, PPT_H=7.5;
const PPT_TYPE={title:28,body:14,caption:10,metric:24,hero:44};
const PPT_COLOR={ink:'1D1D1F',muted:'5D6168',grey1:'C9CDD4',grey2:'EEF0F3',grey3:'F7F8FA',hair:'E5E7EB',white:'FFFFFF',
  savings:'188038',savingsDark:'0E5A27',savingsLight:'A8D5B5',savingsBg:'E6F4EA',
  avoidance:'2563EB',avoidanceDark:'1E3A8A',avoidanceLight:'A9C1F5',avoidanceBg:'EFF6FF',
  risk:'B45309',riskLight:'FDF1E4',danger:'B91C1C',dangerLight:'FEF2F2',slate:'33415C',slateLight:'E8ECF2'};
const PPT_STAGE_COLORS={realized:{Savings:PPT_COLOR.savingsDark,Avoidance:PPT_COLOR.avoidanceDark},approved:{Savings:PPT_COLOR.savings,Avoidance:PPT_COLOR.avoidance},proposed:{Savings:PPT_COLOR.savingsLight,Avoidance:PPT_COLOR.avoidanceLight}};
const PPT_STATUS_PILL=STATUS_PILL;
const PPT_PRESET_LABELS={board:'Board / C-Suite Brief',steerco:'Executive SteerCo',full:'Operating Review'};
let PPT_EXPORT_CONTEXT=null,PPT_SLIDES=[];

function pptFont(){ return S.brand?.font||'Arial'; }
function pptAccent(){ return (S.brand?.accent||'#1D1D1F').slice(1).toUpperCase(); }
function pptLogoMetrics(){
  const logo=S.brand?.logo; if(!logo)return null;
  const aspect=S.brand?.logoAspect||1,h=.42,w=Math.min(2.2,h*aspect);
  return{logo,aspect,h,w};
}
function pptTitleWidth(){
  const m=pptLogoMetrics();
  return m?PPT_W-1.0-m.w-.3:PPT_W-1.0;
}
function exportReportingDate(){ const value=reportingDate(); return value instanceof Date&&!isNaN(value)?value:todayUtc(); }
function exportScenarioName(){
  const active=S.scenarios.find(s=>s.id===S.activeScenarioId);
  return active?.name||WORKING_PLAN_NAME;
}
/* One file-naming rule: "<project> — <view> — <as-of date>.<ext>"; project files keep "<project>.roadmap.json". */
function exportFileName(kind,ext){
  const base=String(S.fileName||DEFAULT_PROJECT_NAME).replace(/[\\/:*?"<>|\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,120)||DEFAULT_PROJECT_NAME;
  return kind==='project'?`${base}.${ext}`:`${base} — ${kind} — ${isoDate(exportReportingDate())}.${ext}`;
}
function exportGroupingLabel(){ return S.roadmapGroup==='owner'?'Owner':'Structure'; }
function exportPrefs(){
  const raw=S.exportPrefs&&typeof S.exportPrefs==='object'?S.exportPrefs:{};
  const base=typeof sanitizeExportPrefs==='function'?sanitizeExportPrefs(raw):raw;
  S.exportPrefs={
    scope:base.scope==='current'?'current':'full',
    includeRegister:base.includeRegister===true,
    applyFilters:base.applyFilters===true,
    sinceReview:base.sinceReview!==false,
    preset:['board','steerco','full'].includes(base.preset)?base.preset:'full',
    deckSubtitle:String(base.deckSubtitle??raw.deckSubtitle??'').slice(0,140),
    deckAuthor:String(base.deckAuthor??raw.deckAuthor??'').slice(0,100),
    deckOrg:String(base.deckOrg??raw.deckOrg??'').slice(0,100),
    deckConfidential:String(base.deckConfidential??raw.deckConfidential??'').slice(0,100),
    hideToolFooter:base.hideToolFooter===true,
    sortContribution:base.sortContribution==='value'?'value':'structure'
  };
  return S.exportPrefs;
}
function exportScopeValue(override){
  if(override==='current'||override==='full')return override;
  const control=$('pptScope');
  return control?.value==='current'||S.exportScope==='current'?'current':'full';
}
const REPORT_TABS=['exec','rollup','proj','stack','road','register'];
function exportViewLabel(tab=S.tab){
  return LABELS[REPORT_TABS.includes(tab)?(tab==='proj'?'projection':tab==='stack'?'contribution':tab):'road'];
}
function filterSummary(){
  const f=S.filters,parts=[];
  if(f.pillarId)parts.push(`Pillar: ${pillarOf(f.pillarId)?.name||'—'}`);
  if(f.owner)parts.push(`Owner: ${f.owner}`);
  if(f.status)parts.push(`Status: ${f.status}`);
  if(f.valueType)parts.push(f.valueType);
  if(f.q)parts.push(`Search: “${f.q}”`);
  return parts.join(' · ');
}
function exportFiltered(){ return exportPrefs().applyFilters&&filtersActive(); }
function buildExportContext(scope){
  const filtered=exportFiltered(),prefs=exportPrefs();
  return{
    scope,
    preset:prefs.preset,
    presetLabel:PPT_PRESET_LABELS[prefs.preset]||PPT_PRESET_LABELS.full,
    scopeLabel:scope==='current'?`Current view: ${exportViewLabel()}`:`Full deck (${PPT_PRESET_LABELS[prefs.preset]||'Operating Review'})`,
    project:S.fileName||DEFAULT_PROJECT_NAME,
    scenario:exportScenarioName(),
    asOf:exportReportingDate(),
    baseline:S.baseline&&S.showBaseline!==false?'Baseline comparison on':S.baseline?'Baseline comparison off':'No baseline',
    weighting:S.weightConfidence===false?'Unweighted':'Confidence-weighted',
    grouping:exportGroupingLabel(),
    filterLabel:filtered?`Filtered · ${filterSummary()}`:'',
    subtitle:prefs.deckSubtitle.trim(),
    author:prefs.deckAuthor.trim(),
    org:prefs.deckOrg.trim(),
    confidential:prefs.deckConfidential.trim(),
    hideToolFooter:prefs.hideToolFooter,
    sortContribution:prefs.sortContribution,
    version:APP_VERSION
  };
}
function exportContext(){ return PPT_EXPORT_CONTEXT||buildExportContext(exportScopeValue()); }

/* ---------- safe wrappers for cross-file executive intelligence helpers ---------- */
function pptHealthSummary(items=S.items,asOf=exportReportingDate()){
  if(typeof portfolioHealthSummary==='function')return portfolioHealthSummary(items,asOf);
  const t=portfolioTotals(items,asOf),byStatus={};
  STATUSES.forEach(st=>{byStatus[st]={count:0,totalCount:0,value:0,realized:0};});
  let recurringValue=0,oneTimeValue=0,annualizedRunRate=0;
  items.forEach(it=>{
    const st=normStatus(it.status),entry=byStatus[st],included=isIncludedInTotals(it);
    const val=included?itemValue(it):0,real=totalRealizedItemValue(it,asOf);
    entry.totalCount++;entry.realized+=real;
    if(included){entry.count++;entry.value+=val;if(it.benefitKind==='recurring'){recurringValue+=val;annualizedRunRate+=typeof annualizedValue==='function'?annualizedValue(it):0;}else oneTimeValue+=val;}
  });
  const atRisk=byStatus['At Risk'],blocked=byStatus['Blocked'],onHold=byStatus['On Hold'];
  return{totalCount:items.length,includedCount:t.Count,byStatus,
    atRiskCount:atRisk.count,atRiskValue:atRisk.value,blockedCount:blocked.count,blockedValue:blocked.value,
    onHoldCount:onHold.count,onHoldValue:onHold.value,exposureCount:atRisk.count+blocked.count,exposureValue:atRisk.value+blocked.value,
    expectedValue:t.Expected,cost:t.Cost,net:t.Net,roi:t.Cost>0?t.Net/t.Cost:null,recurringValue,oneTimeValue,annualizedRunRate};
}
function pptFiscalPhasing(items=S.items){
  if(typeof fiscalYearPhasing==='function')return fiscalYearPhasing(items,S.fyStart);
  return [];
}
function pptExceptionGroups(){
  if(typeof workspaceExceptionGroups==='function')return workspaceExceptionGroups();
  return null;
}
function fmtRoiRatio(roi){
  if(roi==null||!Number.isFinite(roi))return'—';
  const pct=roi*100;
  return Math.abs(pct)>=200?`${(roi+1).toFixed(1).replace(/\.0$/,'')}×`:`${fmtPct(pct)}`;
}
function pptBaselineDateMap(){
  const map=new Map();
  if(!S.baseline||!Array.isArray(S.baseline.items))return map;
  const fy=S.baseline.fyStart??S.fyStart;
  S.baseline.items.forEach(raw=>{
    const start=raw.start?parseAnyDate(raw.start,'start',fy):null;
    const end=raw.milestone?start:(raw.end?parseAnyDate(raw.end,'end',fy):null);
    map.set(raw.id,{start,end,status:normStatus(raw.status)});
  });
  return map;
}

/* ---------- export options (remembered per project) ---------- */
function ensureExportScopeControl(){
  if($('pptScope')||!$('pptBtn'))return;
  const select=document.createElement('select');
  select.id='pptScope'; select.className='fy-select'; select.setAttribute('aria-label','PowerPoint export scope');
  select.title='Choose whether PowerPoint exports this view or the full deck';
  select.innerHTML='<option value="full">Full deck</option><option value="current">Current view</option>';
  select.onchange=()=>{S.exportScope=select.value;exportPrefs().scope=select.value;scheduleSave();};
  $('pptBtn').before(select);
  const options=document.createElement('details');options.id='deckOptions';options.className='deck-options';
  options.innerHTML=`<summary aria-label="Deck options">Options</summary><div class="deck-options-panel" style="max-height:76vh;overflow-y:auto">
    <label>Audience <select id="exportPreset">
      <option value="board">Board / C-Suite Brief</option>
      <option value="steerco">Executive SteerCo</option>
      <option value="full">Operating Review (Full)</option>
    </select></label>
    <label>Pillars order <select id="exportSortContribution">
      <option value="structure">Structure order</option>
      <option value="value">Largest value first</option>
    </select></label>
    <label><input type="checkbox" id="exportApplyFilters"> Use Initiatives filters <small id="exportFilterSummary"></small></label>
    <label><input type="checkbox" id="exportIncludeRegister"> Include register appendix</label>
    <label><input type="checkbox" id="exportSinceReview"> Include “Since last review” when a baseline exists</label>
    <label><input type="checkbox" id="exportHideToolFooter"> Hide “Prepared with Roadmap Studio”</label>
    <hr><b>Cover &amp; Footer</b>
    <label>Subtitle <input type="text" id="exportDeckSubtitle" maxlength="140" placeholder="e.g. Q3 Board Review"></label>
    <label>Presenter <input type="text" id="exportDeckAuthor" maxlength="100" placeholder="Name or team"></label>
    <label>Org <input type="text" id="exportDeckOrg" maxlength="100" placeholder="Company or division"></label>
    <label>Notice <input type="text" id="exportDeckConfidential" maxlength="100" placeholder="e.g. Confidential — Leadership"></label>
    <hr><b>Brand</b>
    <label>Accent <input type="color" id="brandAccent" value="#1d1d1f"></label>
    <label>Font <select id="brandFont">${BRAND_FONTS.map(f=>`<option>${f}</option>`).join('')}</select></label>
    <label>Logo <input type="file" id="brandLogo" accept="image/png,image/jpeg"></label>
    <button type="button" class="btn btn-quiet" id="brandLogoClear">Remove logo</button>
    <small>The logo is embedded in the project file and the deck; it never leaves this device otherwise.</small></div>`;
  select.before(options);
  document.addEventListener('click',event=>{if(options.open&&!options.contains(event.target))options.open=false;});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&options.open){options.open=false;options.querySelector('summary').focus();}});
  const bindCheck=(id,key)=>{$(id).onchange=()=>{exportPrefs()[key]=$(id).checked;if(id==='exportIncludeRegister'&&$('registerAppendix'))$('registerAppendix').checked=$(id).checked;scheduleSave();};};
  bindCheck('exportApplyFilters','applyFilters');bindCheck('exportIncludeRegister','includeRegister');bindCheck('exportSinceReview','sinceReview');bindCheck('exportHideToolFooter','hideToolFooter');
  const bindVal=(id,key)=>{$(id).onchange=()=>{exportPrefs()[key]=$(id).value;scheduleSave();};};
  bindVal('exportPreset','preset');bindVal('exportSortContribution','sortContribution');
  bindVal('exportDeckSubtitle','deckSubtitle');bindVal('exportDeckAuthor','deckAuthor');bindVal('exportDeckOrg','deckOrg');bindVal('exportDeckConfidential','deckConfidential');
  if($('registerAppendix'))$('registerAppendix').onchange=()=>{exportPrefs().includeRegister=$('registerAppendix').checked;$('exportIncludeRegister').checked=$('registerAppendix').checked;scheduleSave();};
  $('brandAccent').onchange=()=>{pushUndo();S.brand={...S.brand,accent:$('brandAccent').value.toUpperCase()};scheduleSave();};
  $('brandFont').onchange=()=>{pushUndo();S.brand={...S.brand,font:$('brandFont').value};scheduleSave();};
  $('brandLogo').onchange=event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    if(!/^image\/(png|jpeg)$/.test(file.type)||file.size>MAX_LOGO_CHARS*.74)return showToast('Choose a PNG or JPEG logo under 290 KB.');
    const reader=new FileReader();reader.onload=()=>{const img=new Image();img.onload=()=>{pushUndo();S.brand={...S.brand,logo:reader.result,logoAspect:Math.min(9,Math.max(.2,img.naturalWidth/img.naturalHeight||1))};scheduleSave();showToast('Logo added to deck masters');};img.onerror=()=>showToast('That image could not be read.');img.src=reader.result;};
    reader.readAsDataURL(file);
  };
  $('brandLogoClear').onclick=()=>{if(!S.brand.logo)return;pushUndo();const {logo,logoAspect,...rest}=S.brand;S.brand=rest;scheduleSave();};
}
function syncExportControls(){
  const prefs=exportPrefs();
  if($('pptScope')&&document.activeElement!==$('pptScope')){$('pptScope').value=S.exportScope||prefs.scope;$('pptScope').title=`Full deck, or the current view only (${exportViewLabel()}${['struct','data'].includes(S.tab)?': editing tabs export the Roadmap':''})`;}
  if(!$('exportApplyFilters'))return;
  $('exportApplyFilters').checked=prefs.applyFilters;$('exportIncludeRegister').checked=prefs.includeRegister;$('exportSinceReview').checked=prefs.sinceReview;$('exportHideToolFooter').checked=prefs.hideToolFooter;
  if($('registerAppendix'))$('registerAppendix').checked=prefs.includeRegister;
  if($('exportPreset')&&document.activeElement!==$('exportPreset'))$('exportPreset').value=prefs.preset;
  if($('exportSortContribution')&&document.activeElement!==$('exportSortContribution'))$('exportSortContribution').value=prefs.sortContribution;
  [['exportDeckSubtitle','deckSubtitle'],['exportDeckAuthor','deckAuthor'],['exportDeckOrg','deckOrg'],['exportDeckConfidential','deckConfidential']].forEach(([id,key])=>{
    if($(id)&&document.activeElement!==$(id))$(id).value=prefs[key]||'';
  });
  $('exportFilterSummary').textContent=filtersActive()?`(${filteredItems().length} of ${S.items.length}: ${filterSummary()})`:'(no filters set)';
  $('brandAccent').value=(S.brand.accent||'#1D1D1F').toLowerCase();$('brandFont').value=pptFont();$('brandLogoClear').hidden=!S.brand.logo;
}
ensureExportScopeControl();

/* ---------- Roadmap PNG ---------- */
const PNG_MAX_SIDE=16000,PNG_MAX_AREA=120e6;
function exportRoadmapPng(){
  renderTimeline();
  const el=$('tlSvg'); if(!el){showToast('Add a pillar before exporting the roadmap.');return;}
  const xml=new XMLSerializer().serializeToString(el), img=new Image(), c=buildExportContext('current');
  const w=el.width.baseVal.value,header=92,h=el.height.baseVal.value+header;
  const s=Math.max(.1,Math.min(2,PNG_MAX_SIDE/w,PNG_MAX_SIDE/h,Math.sqrt(PNG_MAX_AREA/(w*h))));
  img.onerror=()=>showToast('The roadmap image could not be drawn.');
  img.onload=()=>{ const canvas=document.createElement('canvas');
    canvas.width=Math.floor(w*s); canvas.height=Math.floor(h*s); const x=canvas.getContext('2d');
    if(!x){showToast('This roadmap is too large for a PNG in this browser. Use PowerPoint instead.');return;}
    x.scale(s,s); x.fillStyle='#fbfbfd'; x.fillRect(0,0,w,header); x.fillStyle='#1d1d1f'; x.font='600 20px sans-serif';
    x.fillText(c.project,20,31); x.font='12px sans-serif'; x.fillStyle='#6e6e73';
    x.fillText(`${c.scenario}  ·  As of ${fmtDate(c.asOf)}  ·  Grouping: ${c.grouping}${s<2?`  ·  Scaled to ${Math.round(s*50)}% to fit image limits`:''}`,20,57);
    x.fillText(`Roadmap  ·  Roadmap Studio ${c.version}`,20,77); x.drawImage(img,0,header,w,h-header);
    canvas.toBlob(b=>{if(!b){showToast('This roadmap is too large for a PNG in this browser. Use PowerPoint instead.');return;}dl(b,exportFileName('Roadmap','png'));},'image/png'); };
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
}
$('pngBtn').onclick=exportRoadmapPng;

/* ---------- text and shape helpers ---------- */
// +6% cross-OS font-metric safety factor so Windows/Mac PowerPoint renders without clipping or unexpected line breaks.
function pptTextWidthIn(value,fontPt,bold=false){ return measureTextPx(value,fontPt*96/72,bold?700:400,pptFont())/96*1.06; }
function pptBoundText(value,widthIn,fontPt,bold=false){const text=String(value||''),limit=Math.max(0,widthIn)*.97;if(pptTextWidthIn(text,fontPt,bold)<=limit)return text;let lo=0,hi=text.length;while(lo<hi){const mid=Math.ceil((lo+hi)/2),candidate=`${text.slice(0,mid).trimEnd()}…`;if(pptTextWidthIn(candidate,fontPt,bold)<=limit)lo=mid;else hi=mid-1;}return `${text.slice(0,lo).trimEnd()}…`;}
function pptWrapText(value,width,font=PPT_TYPE.body,maxLines=2,bold=false){
  const words=String(value||'').split(/\s+/).filter(Boolean),lines=[];let line='';
  while(words.length){const word=words.shift(),next=line?`${line} ${word}`:word;
    if(pptTextWidthIn(next,font,bold)<=width*.96){line=next;continue;}
    if(line){lines.push(line);line='';words.unshift(word);}else{lines.push(pptBoundText(word,width,font,bold));}
    if(lines.length===maxLines-1&&words.length){lines.push(pptBoundText(words.join(' '),width,font,bold));return lines.join('\n');}
  }
  if(line)lines.push(line);return lines.slice(0,maxLines).join('\n');
}
function pptText(slide,text,x,y,w,h,font=PPT_TYPE.body,extra={}){
  slide.addText(String(text),{x,y,w,h,fontFace:pptFont(),fontSize:font,color:PPT_COLOR.ink,margin:0,breakLine:false,wrap:false,valign:'mid',...extra});
}
function addPptSafeLine(slide,x1,y1,x2,y2,color,width=1,opts={}){
  const dx=x2-x1, dy=y2-y1;
  const shape={x:Math.min(x1,x2),y:Math.min(y1,y2),w:Math.abs(dx),h:Math.abs(dy),line:{color,width,transparency:opts.transparency||0}};
  if(opts.objectName)shape.objectName=opts.objectName;
  if(opts.dashType)shape.line.dashType=opts.dashType;
  if(shape.w>0&&shape.h>0&&dx*dy<0)shape.flipV=true;
  slide.addShape('line',shape);
}
function pptBalancedPages(items,max=2){
  const pages=Math.max(1,Math.ceil(items.length/max)),size=Math.floor(items.length/pages),extra=items.length%pages,out=[];let offset=0;
  for(let i=0;i<pages;i++){const count=size+(i<extra?1:0);out.push(items.slice(offset,offset+count));offset+=count;}return out;
}
/* Slide notes separate concise executive talking points from full audit/reference details. */
function pptTalkingPoints(slide,points){
  const list=(Array.isArray(points)?points:[points]).filter(Boolean).map(String);
  if(list.length)(slide.__rsTalking||(slide.__rsTalking=[])).push(...list);
}
function pptNote(slide,text){ (slide.__rsNotes||(slide.__rsNotes=[])).push(String(text)); }
function pptFlushNotes(slides){
  slides.forEach(slide=>{
    const blocks=[];
    if(slide.__rsTalking?.length)blocks.push(`PRESENTER TALKING POINTS\n${slide.__rsTalking.map(p=>`• ${p}`).join('\n')}`);
    if(slide.__rsNotes?.length)blocks.push(`AUDIT & REFERENCE DETAILS\n${slide.__rsNotes.join('\n\n')}`);
    if(blocks.length)slide.addNotes(blocks.join('\n\n'));
  });
}
function pptItemNotes(slide,items){
  if(!items.length)return;
  pptNote(slide,items.map(it=>`${it.name}\n${normValueType(it.valueType)} ${fmtMoney(itemValue(it))||'$0'}; ${exclusionLabel(it)||'Included'}; ${approvalLabel(approvalStatus(it))}; ${normStatus(it.status)}; Owner: ${it.owner||'Unassigned'}${parseConfidence(it.confidence)<100?`; Confidence ${fmtPct(parseConfidence(it.confidence))}`:''}${(parseMoney(it.cost)||0)>0?`; Cost ${fmtMoney(parseMoney(it.cost))}`:''}\n${it.milestone?`Milestone ${it.start?fmtDate(it.start):'unscheduled'}`:fmtDateRange(it.start,it.end)}; Realized ${fmtMoney(Math.max(0,totalRealizedItemValue(it,exportReportingDate())))||'$0'}${it.nextStep?`\nNext step: ${it.nextStep}`:''}${it.decisionNeeded?`\nDecision needed: ${it.decisionNeeded}`:''}${it.notes?`\nNotes: ${it.notes}`:''}`).join('\n\n'));
}
function pptAddFullNameNotes(slide,entries){const names=[...new Set(entries.filter(Boolean).map(String))];if(names.length)pptNote(slide,`Full names\n${names.join('\n')}`);}
function pptFinancialTotals(items){ return portfolioTotals(items); }
function pptFiscalBands(axis,X){ const bands=[]; let fy=fqOf(axis.quarters[0],S.fyStart).fy, start=axis.quarters[0];
  axis.quarters.forEach((q,i)=>{ const qFy=fqOf(q,S.fyStart).fy; if(qFy!==fy){ bands.push({fy,start,end:q}); fy=qFy; start=q; }
    if(i===axis.quarters.length-1)bands.push({fy,start,end:axis.end}); });
  return bands.map(b=>({...b,x:X(b.start),w:X(b.end)-X(b.start)})); }
function pptPillarAxis(items){ const dated=items.filter(i=>i.start), asOf=exportReportingDate();
  let min=asOf.getTime(),max=asOf.getTime();dated.forEach(i=>{const s=i.start.getTime(),e=(i.end||i.start).getTime();if(s<min)min=s;if(e>max)max=e;});
  const start=dated.length?quarterStart(new Date(min),S.fyStart):fyStartOf(asOf,S.fyStart);
  let end=dated.length?nextQuarter(quarterStart(new Date(max),S.fyStart)):nextQuarter(start);
  const quarters=[];for(let q=start;q<end||quarters.length<4;q=nextQuarter(q))quarters.push(q);
  end=nextQuarter(quarters[quarters.length-1]);return{start,end,quarters,todayU:asOf}; }
function pptMoneyFormat(step,max){
  const [unit,suffix]=max>=1e9?[1e9,'B']:max>=1e6?[1e6,'M']:max>=1e3?[1e3,'K']:[1,''];
  const scaled=step/unit,decimals=Number.isInteger(Math.round(scaled*1e6)/1e6)?0:Number.isInteger(Math.round(scaled*10*1e6)/1e6)?1:2;
  const commas=unit===1e9?',,,':unit===1e6?',,':unit===1e3?',':'';
  return`$#,##0${decimals?'.'+'0'.repeat(decimals):''}${commas}${suffix?`"${suffix}"`:''}`;
}

/* ---------- masters ---------- */
function definePptMasters(pptx,c){
  const font=pptFont(),accent=pptAccent(),m=pptLogoMetrics();
  const footer=[c.confidential,c.org,c.project,c.scenario,`As of ${fmtDate(c.asOf)}`,c.filterLabel].filter(Boolean).join('  ·  ');
  const titleW=pptTitleWidth();
  const logoObjects=m?[{image:{data:m.logo,x:PPT_W-.5-m.w,y:.30,w:m.w,h:m.h}}]:[];
  // Slide masters intentionally use lines/text/placeholders only (no filled rectangles).
  pptx.defineSlideMaster({title:'RS_CONTENT',background:{color:'FFFFFF'},margin:[.5,.5,.5,.5],
    objects:[...logoObjects,
      {line:{x:.5,y:6.98,w:PPT_W-1,h:0,line:{color:accent==='1D1D1F'?PPT_COLOR.hair:accent,width:accent==='1D1D1F'?.75:1.25}}},
      {text:{text:pptBoundText(footer,10.9,PPT_TYPE.caption),options:{x:.5,y:7.04,w:11.1,h:.26,fontFace:font,fontSize:PPT_TYPE.caption,color:PPT_COLOR.muted,valign:'middle',margin:0}}},
      {placeholder:{options:{name:'slide-title',type:'title',x:.5,y:.38,w:titleW,h:.88,fontFace:font,fontSize:PPT_TYPE.title,bold:true,color:PPT_COLOR.ink,valign:'top',margin:0,align:'left'},text:''}}],
    slideNumber:{x:12.33,y:7.04,w:.5,h:.26,fontFace:font,fontSize:PPT_TYPE.caption,color:PPT_COLOR.muted,align:'right'}});
  pptx.defineSlideMaster({title:'RS_TITLE',background:{color:'FFFFFF'},margin:[.5,.5,.5,.5],
    objects:m?[{image:{data:m.logo,x:1.1,y:.9,w:Math.min(3,.7*m.aspect),h:.7}}]:[]});
}
function pptSlide(pptx,master='RS_CONTENT'){ const slide=pptx.addSlide({masterName:master}); PPT_SLIDES.push(slide); return slide; }
function pptKicker(slide,label){
  const accent=pptAccent(),color=accent==='1D1D1F'?PPT_COLOR.muted:accent;
  pptText(slide,String(label||'').toUpperCase(),.5,.16,pptTitleWidth(),.20,PPT_TYPE.caption,{bold:true,color,charSpacing:1.2,objectName:'slide-kicker'});
}
// Titles are action titles wrapped to the actual title placeholder width (accounting for any uploaded logo).
function pptTitle(slide,text){
  const wrapW=Math.max(4,pptTitleWidth()-.15);
  slide.addText(pptWrapText(text,wrapW,PPT_TYPE.title,2,true),{placeholder:'slide-title',objectName:'slide-title',fontFace:pptFont(),fontSize:PPT_TYPE.title,bold:true,color:PPT_COLOR.ink});
}
function addPptContext(slide,section,pageLabel='',overrides={}){
  const c={...exportContext(),...overrides};
  if(pageLabel)pptText(slide,pageLabel,9.3,6.68,3.53,.24,PPT_TYPE.caption,{color:PPT_COLOR.muted,align:'right',objectName:'page-label'});
  if(c.weighted)pptText(slide,c.weighting,.5,6.68,4,.24,PPT_TYPE.caption,{color:PPT_COLOR.muted,objectName:'weighting-label'});
  pptNote(slide,[c.project,section,[c.scenario,c.scopeLabel,pageLabel].filter(Boolean).join('  ·  '),`As of ${fmtDate(c.asOf)}`,c.baseline,c.weighted?c.weighting:'Values are not confidence-weighted',`Grouping: ${c.grouping}`,c.filterLabel,`Roadmap Studio ${c.version}`].filter(Boolean).join('\n'));
}
function pptLegend(slide,entries,y=6.68,x=.5,gap=.36){
  let cx=x;entries.forEach(([color,label,kind])=>{
    if(kind==='line')addPptSafeLine(slide,cx,y+.12,cx+.28,y+.12,color,1.5,{dashType:'dash'});
    else if(kind==='diamond')slide.addShape('diamond',{x:cx+.01,y:y+.04,w:.14,h:.15,fill:{color},line:{color}});
    else slide.addShape('rect',{x:cx,y:y+.05,w:.15,h:.13,fill:{color},line:{color}});
    const textOffset=kind==='line'?.34:.21;
    const w=pptTextWidthIn(label,PPT_TYPE.caption)+.08;
    pptText(slide,label,cx+textOffset,y,w,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted});
    cx+=textOffset+w+gap;
  });
}

/* ---------- action titles (data-driven, with guards) ---------- */
function summaryTitle(t,gs){
  if(!t.Total)return gs.set?`No opportunity identified yet toward the ${fmtMoneyShort(gs.goal)} goal`:'No opportunity identified yet';
  if(!gs.set)return`${fmtMoneyShort(t.Total)} identified opportunity across ${countLabel(t.FinancialCount,'initiative')}; ${fmtMoneyShort(t.Realized)} realized`;
  if(t.Approved>=gs.goal)return`Active work alone covers the ${fmtMoneyShort(gs.goal)} goal (${fmtPct(gs.activePct)}); ${fmtMoneyShort(t.Total)} identified opportunity`;
  if(t.Total>=gs.goal)return`Active work covers ${fmtPct(gs.activePct)} of the ${fmtMoneyShort(gs.goal)} goal; ${fmtMoneyShort(gs.proposedNeeded)} of the opportunity depends on Proposed`;
  return goalHeadline(gs);
}

/* ---------- 1. boardroom title slide ---------- */
function addPptTitleSlide(pptx){
  const c=exportContext(),slide=pptSlide(pptx,'RS_TITLE'),accent=pptAccent();
  const t=portfolioTotals(),gs=goalStatus(t),h=pptHealthSummary();
  slide.addShape('rect',{x:.55,y:.85,w:.08,h:5.8,fill:{color:accent},line:{color:accent},objectName:'cover-accent-bar'});
  const topTag=[c.org,c.presetLabel].filter(Boolean).join('  ·  ').toUpperCase();
  if(topTag)pptText(slide,pptBoundText(topTag,11.2,11,true),1.1,1.88,11.2,.28,11,{bold:true,color:accent==='1D1D1F'?PPT_COLOR.muted:accent,charSpacing:1.2,objectName:'cover-kicker'});
  pptText(slide,pptWrapText(c.project,11.2,40,2,true),1.1,2.22,11.2,1.58,40,{bold:true,wrap:true,valign:'bottom',objectName:'deck-title'});
  if(c.subtitle){
    pptText(slide,pptBoundText(c.subtitle,11.2,20),1.1,3.92,11.2,.36,20,{color:PPT_COLOR.ink,objectName:'deck-forum'});
    pptText(slide,pptBoundText(`${c.scenario}  ·  As of ${fmtDate(c.asOf)}`,11.2,16),1.1,4.34,11.2,.34,16,{color:PPT_COLOR.muted,objectName:'deck-subtitle'});
  }else{
    pptText(slide,pptBoundText(`${c.scenario}  ·  As of ${fmtDate(c.asOf)}`,11.2,18),1.1,4.02,11.2,.4,18,{color:PPT_COLOR.muted,objectName:'deck-subtitle'});
  }
  const metaLine=[c.author?`Prepared by ${c.author}`:'',c.filterLabel].filter(Boolean).join('  ·  ');
  if(metaLine)pptText(slide,pptBoundText(metaLine,11.2,PPT_TYPE.body),1.1,4.78,11.2,.3,PPT_TYPE.body,{color:PPT_COLOR.muted});
  // Executive snapshot strip
  addPptSafeLine(slide,1.1,5.48,12.3,5.48,PPT_COLOR.hair,.75);
  const strip=[
    ['IDENTIFIED OPPORTUNITY',fmtMoneyShort(t.Total),gs.set?`${fmtGoalProgress(t.Total,gs.goal)} of ${fmtMoneyShort(gs.goal)} goal`:`${countLabel(t.FinancialCount,'initiative')}`],
    ['REALIZED TO DATE',fmtMoneyShort(t.Realized),t.Total?`${fmtPct(t.RealizedInPlan/t.Total*100)} of identified`:'—'],
    ['RISK EXPOSURE',h.exposureValue?fmtMoneyShort(h.exposureValue):'$0',h.exposureCount?`${countLabel(h.exposureCount,'initiative')} At Risk / Blocked`:'No items flagged'],
    ['DECISIONS NEEDED',String(decisionRows().length),decisionRows().length?'Requires leadership action':'No open escalations']
  ];
  strip.forEach(([label,val,sub],i)=>{
    const sx=1.1+i*2.82;
    pptText(slide,label,sx,5.60,2.7,.20,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted});
    pptText(slide,val,sx,5.82,2.7,.34,18,{bold:true,color:i===2&&h.exposureValue?PPT_COLOR.risk:i===1?PPT_COLOR.savingsDark:PPT_COLOR.ink});
    pptText(slide,pptBoundText(sub,2.7,PPT_TYPE.caption),sx,6.18,2.7,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted});
  });
  if(c.confidential)pptText(slide,pptBoundText(c.confidential,7.2,PPT_TYPE.caption,true),1.1,6.72,7.2,.28,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,objectName:'cover-confidential'});
  if(!c.hideToolFooter)pptText(slide,`Prepared with Roadmap Studio ${c.version}`,8.4,6.72,3.9,.28,PPT_TYPE.caption,{color:PPT_COLOR.muted,align:'right'});
  pptTalkingPoints(slide,[
    `${c.project} (${c.scenario}) as of ${fmtDate(c.asOf)}: ${fmtMoneyShort(t.Total)} identified opportunity with ${fmtMoneyShort(t.Realized)} realized.`,
    h.exposureCount?`${countLabel(h.exposureCount,'initiative')} (${fmtMoneyShort(h.exposureValue)}) are At Risk or Blocked; ${countLabel(decisionRows().length,'decision')} need leadership input today.`:'Portfolio delivery is broadly on track with zero At Risk or Blocked value.'
  ]);
  pptNote(slide,[c.project,c.subtitle,c.org,c.author?`Presenter: ${c.author}`:'',c.confidential,c.scenario,`As of ${fmtDate(c.asOf)}`,c.baseline,c.filterLabel,`Roadmap Studio ${c.version}`].filter(Boolean).join('\n'));
}

/* ---------- appendix divider slide ---------- */
function addPptAppendixDividerSlide(pptx,title,subtitle){
  const slide=pptSlide(pptx,'RS_TITLE'),accent=pptAccent();
  slide.addShape('rect',{x:.55,y:.85,w:.08,h:5.8,fill:{color:accent},line:{color:accent},objectName:'appendix-accent-bar'});
  pptText(slide,'APPENDIX',1.1,2.45,11.2,.28,12,{bold:true,color:accent==='1D1D1F'?PPT_COLOR.muted:accent,charSpacing:1.6,objectName:'appendix-kicker'});
  pptText(slide,pptWrapText(title,11.2,36,2,true),1.1,2.80,11.2,1.15,36,{bold:true,wrap:true,valign:'top',objectName:'appendix-title'});
  if(subtitle)pptText(slide,pptWrapText(subtitle,10.5,16,2),1.1,3.98,10.5,.6,16,{color:PPT_COLOR.muted,wrap:true,valign:'top'});
  pptNote(slide,`${title}\n${subtitle||''}`);
}

/* ---------- 2. one-page summary (approved composition: two centered blocks above one continuous bar) ---------- */
const EXEC_LEGEND=[['realized','Realized'],['approved','Active remaining'],['proposed','Proposed remaining']];
function pptExecLegend(slide,x,y){
  let cx=x;EXEC_LEGEND.forEach(([stage,label])=>{
    ['Savings','Avoidance'].forEach((type,i)=>{const color=EXEC_COLORS[stage][type].slice(1).toUpperCase();slide.addShape('rect',{x:cx+i*.16,y:y+.06,w:.14,h:.12,fill:{color},line:{color}});});
    const lw=pptTextWidthIn(label,PPT_TYPE.caption)+.08;
    pptText(slide,label,cx+.38,y,lw,.24,PPT_TYPE.caption,{color:PPT_COLOR.muted});cx+=.38+lw+.34;});
  pptText(slide,'Green = Savings · Blue = Avoidance',cx,y,Math.max(2.2,12.8-cx),.24,PPT_TYPE.caption,{color:PPT_COLOR.muted});
}
function addPptExecutiveSummarySlide(pptx){
  const slide=pptSlide(pptx), data=executiveSummaryData(), t=data.totals, total=t.Total, gs=goalStatus(t), goal=gs.goal, stretchGoal=gs.stretch;
  const white='FFFFFF',h=pptHealthSummary();
  pptKicker(slide,'EXECUTIVE SUMMARY');
  addPptContext(slide,'Executive Summary');
  pptTitle(slide,summaryTitle(t,gs));
  const blockY=1.42, blockH=stretchGoal?1.82:1.66, blockW=5.0;
  const addGoalBlock=(x,fill,label,main,note,labelColor,kind,value)=>{
    slide.addShape('roundRect',{x,y:blockY,w:blockW,h:blockH,rectRadius:.08,fill:{color:fill},line:{color:fill},objectName:`summary-block:${kind}`});
    slide.addText(label,{x:x+.28,y:blockY+.16,w:blockW-.56,h:.26,fontFace:pptFont(),fontSize:16,bold:true,color:labelColor,align:'center',margin:0});
    slide.addText(main,{x:x+.28,y:blockY+.46,w:blockW-.56,h:.64,fontFace:pptFont(),fontSize:PPT_TYPE.hero,bold:true,color:white,align:'center',valign:'middle',margin:0,objectName:`summary-metric:${kind}`});
    slide.addText(note,{x:x+.28,y:blockY+(stretchGoal?1.14:1.18),w:blockW-.56,h:.26,fontFace:pptFont(),fontSize:stretchGoal?14:15,color:'F2F2F7',align:'center',margin:0});
    if(stretchGoal)pptText(slide,`${fmtGoalProgress(value,stretchGoal)} of stretch goal`,x+.28,blockY+1.45,blockW-.56,.24,14,{color:labelColor,align:'center',objectName:`executive-stretch-${kind}`});
  };
  addGoalBlock(1.25,PPT_COLOR.ink,'IDENTIFIED OPPORTUNITY',gs.set?fmtGoalProgress(total,goal):fmtMoneyShort(total),gs.set?`${fmtMoneyShort(total)} identified toward the goal`:'Identified · no goal set','D1D1D6','identified',total);
  addGoalBlock(7.08,PPT_COLOR.savingsDark,'REALIZED',gs.set?fmtGoalProgress(t.Realized,goal):fmtMoneyShort(t.Realized),gs.set?`${fmtMoneyShort(t.Realized)} realized to date`:'Realized to date','DDF4E5','realized',t.Realized);

  const barX=.76, barY=3.88, barW=11.82, barH=.64, axisMax=executiveMeasurementMax(total,goal,stretchGoal);
  const X=value=>barX+Math.max(0,Math.min(1,value/axisMax))*barW;
  // Same six-segment bar as the web tracker: Realized, Active remaining, Proposed remaining, each split Savings/Avoidance.
  slide.addShape('roundRect',{x:barX,y:barY,w:barW,h:barH,rectRadius:.08,fill:{color:PPT_COLOR.grey2},line:{color:PPT_COLOR.grey2},objectName:'executive-bar-track'});
  let cursor=0;const segments=[];
  data.segments.forEach(seg=>{const start=X(cursor),end=X(cursor+seg.value),shown=Math.min(seg.value,axisMax-cursor);cursor+=seg.value;if(end-start>.001)segments.push({start,end,seg,shown,color:EXEC_COLORS[seg.stage][seg.type].slice(1).toUpperCase(),name:`executive-segment:${seg.stage}:${seg.type}`});});
  // Only outer ends are rounded; inner junction patches stay proportional so narrow outer segments never lose their rounded corner.
  segments.forEach((s,index)=>{
    const width=Math.max(.01,s.end-s.start),first=index===0,last=index===segments.length-1&&Math.abs(s.end-(barX+barW))<.001,name=s.name;
    if(first||last){
      const patchW=Math.min(.24,width*.45);
      slide.addShape('roundRect',{x:s.start,y:barY,w:width,h:barH,rectRadius:.08,fill:{color:s.color},line:{color:s.color},objectName:name});
      if(first&&s.end<barX+barW&&patchW>.005)slide.addShape('rect',{x:s.end-patchW,y:barY,w:patchW,h:barH,fill:{color:s.color},line:{color:s.color,transparency:100}});
      if(last&&s.start>barX&&patchW>.005)slide.addShape('rect',{x:s.start,y:barY,w:patchW,h:barH,fill:{color:s.color},line:{color:s.color,transparency:100}});
    }else slide.addShape('rect',{x:s.start,y:barY,w:width,h:barH,fill:{color:s.color},line:{color:s.color,transparency:100},objectName:name});
  });
  const markerPositions=[...(gs.set&&goal<=axisMax?[X(goal)]:[]),...(stretchGoal?[X(stretchGoal)]:[])];
  let droppedSegmentLabel=false;
  const placeLabel=(label,start,end,size,y,h,opts,avoidMarkers=true)=>{
    const edges=[start,...(avoidMarkers?markerPositions:[]).filter(x=>x>start&&x<end).sort((a,b)=>a-b),end],spaces=edges.slice(1).map((r,i)=>({start:edges[i],width:r-edges[i]})),room=spaces.sort((a,b)=>b.width-a.width)[0];
    if(end-start>.001&&room.width>=pptTextWidthIn(label,size,true)+.16){pptText(slide,label,room.start+.08,y,room.width-.16,h,size,{bold:true,align:'center',...opts});return true;}
    return false;
  };
  segments.forEach(s=>{if(!placeLabel(`${s.seg.type} ${fmtMoneyShort(s.shown)}`,s.start,s.end,12,barY+.18,.28,{color:s.seg.stage==='proposed'?PPT_COLOR.ink:white,objectName:`executive-segment-label:${s.seg.stage}:${s.seg.type}`}))droppedSegmentLabel=true;});
  let stageCursor=0;
  ['realized','approved','proposed'].forEach(stage=>{
    const value=t.buckets[stage].Savings+t.buckets[stage].Avoidance,start=X(stageCursor),end=X(stageCursor+value),shown=Math.min(value,axisMax-stageCursor);stageCursor+=value;
    if(shown>0&&!placeLabel(`${EXEC_STAGE_NAMES[stage]} · ${fmtMoneyShort(shown)}`,start,end,14,3.46,.28,{color:PPT_COLOR.muted,objectName:`executive-stage-label:${stage}`},false))droppedSegmentLabel=true;
  });
  pptExecLegend(slide,.78,6.64);
  const targets=[];
  if(gs.set)targets.push({kind:'goal',value:goal,x:X(goal),color:PPT_COLOR.ink,label:goal>axisMax?'GOAL (OFF SCALE)':'GOAL'});
  if(stretchGoal)targets.push({kind:'stretch',value:stretchGoal,x:X(stretchGoal),color:PPT_COLOR.muted,label:'STRETCH GOAL'});
  targets.sort((a,b)=>a.x-b.x);
  targets.forEach(target=>{
    target.amount=fmtGoalMoney(target.value);
    target.w=Math.max(pptTextWidthIn(target.amount,16,true),pptTextWidthIn(target.label,14,true))+.16;
    target.labelX=Math.max(barX,Math.min(target.x-target.w,barX+barW-target.w));
  });
  if(targets.length>1&&targets[0].labelX+targets[0].w+.18>targets[1].labelX){
    targets[0].labelX=Math.max(barX,targets[1].labelX-targets[0].w-.18);
    if(targets[0].labelX+targets[0].w+.18>targets[1].labelX){
      targets[1].labelX=Math.min(barX+barW-targets[1].w,targets[0].labelX+targets[0].w+.18);
      if(targets[0].labelX+targets[0].w+.18>targets[1].labelX)targets[0].labelX=Math.max(barX,targets[1].labelX-targets[0].w-.18);
    }
  }
  targets.forEach(target=>{
    if(target.value<=axisMax){
      addPptSafeLine(slide,target.x,barY-.1,target.x,barY+barH+.06,target.color,1.7,{objectName:`executive-${target.kind}-marker`,...(target.kind==='stretch'?{dashType:'dash'}:{})});
      const anchor=Math.max(target.labelX+.04,Math.min(target.x,target.labelX+target.w-.04));
      addPptSafeLine(slide,target.x,barY+barH+.06,anchor,4.62,target.color,.75);
    }
    pptText(slide,target.amount,target.labelX,4.66,target.w,.27,16,{bold:true,color:target.color,align:'right',objectName:`executive-${target.kind}-amount`});
    pptText(slide,target.label,target.labelX,4.97,target.w,.24,14,{bold:true,color:target.color,align:'right',objectName:`executive-${target.kind}-label`});
  });
  const axisY=5.28;
  addPptSafeLine(slide,barX,axisY,barX+barW,axisY,PPT_COLOR.hair,.75,{objectName:'executive-axis'});
  for(let i=0;i<=4;i++){
    const value=axisMax*i/4,x=X(value),label=fmtGoalMoney(value),w=pptTextWidthIn(label,14)+.12;
    const labelX=Math.max(barX,Math.min(x-w/2,barX+barW-w));
    addPptSafeLine(slide,x,axisY-.05,x,axisY,PPT_COLOR.muted,.75,{objectName:`executive-axis-tick:${i}`});
    pptText(slide,label,labelX,axisY+.07,w,.24,14,{color:PPT_COLOR.muted,align:i===0?'left':i===4?'right':'center',objectName:`executive-axis-label:${i}`});
  }
  if(droppedSegmentLabel&&total>0){
    const rSum=t.buckets.realized.Savings+t.buckets.realized.Avoidance;
    const aSum=t.buckets.approved.Savings+t.buckets.approved.Avoidance;
    const pSum=t.buckets.proposed.Savings+t.buckets.proposed.Avoidance;
    const summaryLine=`Stage mix: Realized ${fmtMoneyShort(rSum)} · Active remaining ${fmtMoneyShort(aSum)} · Proposed remaining ${fmtMoneyShort(pSum)}`;
    pptText(slide,pptBoundText(summaryLine,7.6,PPT_TYPE.caption),.78,5.64,7.6,.18,PPT_TYPE.caption,{color:PPT_COLOR.muted,objectName:'summary-stage-fallback'});
  }
  if(stretchGoal&&total>stretchGoal)pptText(slide,`${fmtMoneyShort(total-stretchGoal)} beyond stretch goal`,8.5,5.64,4.08,.18,PPT_TYPE.caption,{color:PPT_COLOR.muted,align:'right',objectName:'summary-stretch-overflow'});
  pptText(slide,`Savings ${fmtMoneyShort(t.Savings)}`,.78,5.86,3.95,.36,PPT_TYPE.metric,{bold:true,color:PPT_COLOR.savings});
  pptText(slide,`${fmtMoneyShort(t.RealizedSavings)} realized savings`,.78,6.25,3.95,.28,PPT_TYPE.body,{color:PPT_COLOR.savingsDark});
  pptText(slide,`Avoidance ${fmtMoneyShort(t.Avoidance)}`,4.90,5.86,4.0,.36,PPT_TYPE.metric,{bold:true,color:PPT_COLOR.avoidance});
  pptText(slide,`${fmtMoneyShort(t.RealizedAvoidance)} realized avoidance`,4.90,6.25,4.0,.28,PPT_TYPE.body,{color:PPT_COLOR.avoidanceDark});
  const gapStr=goalGapText(gs),gapFont=pptTextWidthIn(gapStr,PPT_TYPE.metric,true)>3.5?20:PPT_TYPE.metric;
  pptText(slide,pptBoundText(gapStr,3.55,gapFont,true),9.0,5.86,3.58,.36,gapFont,{bold:true,align:'right',objectName:'summary-gap'});
  const outsidePlan=actualsOutsidePlanText(t);
  if(outsidePlan)pptText(slide,outsidePlan,9.0,6.25,3.58,.3,PPT_TYPE.caption,{color:PPT_COLOR.muted,align:'right',wrap:true});
  pptTalkingPoints(slide,[
    summaryTitle(t,gs),
    `Portfolio mix: ${fmtMoneyShort(t.Savings)} Savings (${fmtMoneyShort(t.RealizedSavings)} realized) and ${fmtMoneyShort(t.Avoidance)} Avoidance (${fmtMoneyShort(t.RealizedAvoidance)} realized).`,
    h.exposureCount?`Attention: ${fmtMoneyShort(h.exposureValue)} across ${countLabel(h.exposureCount,'initiative')} is At Risk or Blocked — see next slides for health & decision asks.`:'Execution health: zero initiatives currently At Risk or Blocked.'
  ]);
  pptNote(slide,`Goal: ${gs.set?fmtMoney(goal):'No goal set'}.${stretchGoal?` Stretch goal entered independently: ${fmtMoney(stretchGoal)}. Stretch percentages use this amount, with no automatic multiplier.`:''} Identified value is lifetime planned Savings plus Avoidance for included initiatives (Active and Proposed), unweighted; this is the one goal basis used on every slide. ${stretchGoal?`The bar stops at the entered stretch goal.${total>stretchGoal?` ${fmtMoney(total-stretchGoal)} of identified value is above the displayed scale.`:''}`:`The dollar scale matches the Executive Summary web tracker, from $0 to ${fmtGoalMoney(axisMax)}; the scale endpoint is not an additional goal.`}`);
  pptNote(slide,`Realized: ${fmtMoney(t.Realized)} (recorded actual dollars where entered, otherwise realization percentages or dated phases; never confidence-weighted). Cancelled initiatives contribute recorded actuals only. The bar matches the web tracker: each planned dollar appears once, as Realized, Active remaining, or Proposed remaining, each split Savings/Avoidance; realized value is capped at each included initiative's plan${outsidePlan?`; ${outsidePlan}`:''}.`);
}

/* ---------- 3. portfolio health, economics & risk (NEW senior leadership slide) ---------- */
function healthSlideTitle(t,h){
  if(!t.Total&&!h.includedCount)return'Portfolio Health: add initiatives to evaluate risk and economics';
  const expPct=t.Total?h.exposureValue/t.Total*100:0;
  if(h.exposureValue>0)return`${fmtMoneyShort(h.exposureValue)} (${fmtPct(expPct)}) is At Risk or Blocked; ${fmtMoneyShort(h.expectedValue)} confidence-weighted expected`;
  if(h.cost>0)return`Portfolio on track with zero risk exposure; ${fmtMoneyShort(h.net)} net benefit (${fmtRoiRatio(h.roi)} ROI)`;
  return`Portfolio on track across ${countLabel(h.includedCount,'initiative')}; ${fmtMoneyShort(h.expectedValue)} confidence-weighted expected`;
}
function addPptPortfolioHealthSlide(pptx){
  const slide=pptSlide(pptx),t=portfolioTotals(),h=pptHealthSummary(),fyRows=pptFiscalPhasing(),ex=pptExceptionGroups();
  pptKicker(slide,'PORTFOLIO HEALTH & ECONOMICS');
  addPptContext(slide,'Portfolio Health & Economics');
  pptTitle(slide,healthSlideTitle(t,h));

  // Helper to draw clean bordered boardroom cards
  const card=(x,y,w,ch,heading,badge,badgeColor)=>{
    slide.addShape('roundRect',{x,y,w,h:ch,rectRadius:.06,fill:{color:PPT_COLOR.white},line:{color:PPT_COLOR.hair,width:.75}});
    pptText(slide,heading.toUpperCase(),x+.18,y+.12,w-2.4,.22,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,charSpacing:.8});
    if(badge)pptText(slide,badge,x+w-2.35,y+.12,2.18,.22,PPT_TYPE.caption,{bold:true,color:badgeColor||PPT_COLOR.muted,align:'right'});
    addPptSafeLine(slide,x+.18,y+.38,x+w-.18,y+.38,PPT_COLOR.hair,.5);
  };

  // Top-Left: Execution Health (RAG)
  const expBadge=h.exposureValue>0?`${fmtMoneyShort(h.exposureValue)} exposed`:'0 risk exposure';
  card(.5,1.46,6.05,2.66,'Execution Health (RAG)',expBadge,h.exposureValue>0?PPT_COLOR.risk:PPT_COLOR.savingsDark);
  const ragStatuses=['On Track','Complete','At Risk','Blocked','On Hold','Not Started'];
  const maxStVal=Math.max(1,...ragStatuses.map(st=>h.byStatus[st]?.value||0));
  ragStatuses.forEach((st,i)=>{
    const row=h.byStatus[st]||{count:0,value:0},ry=1.94+i*.34;
    const [fill,ink]=PPT_STATUS_PILL[st]||PPT_STATUS_PILL['Not Started'];
    slide.addShape('roundRect',{x:.68,y:ry+.03,w:1.08,h:.22,rectRadius:.11,fill:{color:fill},line:{color:fill}});
    pptText(slide,st,.68,ry+.03,1.08,.22,PPT_TYPE.caption,{bold:true,color:ink,align:'center'});
    pptText(slide,String(row.count),1.82,ry,.38,.26,PPT_TYPE.caption,{bold:true,align:'right',color:PPT_COLOR.muted});
    const barTrackX=2.28,barTrackW=2.25;
    slide.addShape('roundRect',{x:barTrackX,y:ry+.07,w:barTrackW,h:.13,rectRadius:.04,fill:{color:PPT_COLOR.grey2},line:{transparency:100}});
    if(row.value>0){
      const bw=Math.max(.05,barTrackW*row.value/maxStVal);
      const barCol=st==='Blocked'||st==='At Risk'?PPT_COLOR.risk:st==='On Track'||st==='Complete'?PPT_COLOR.savings:PPT_COLOR.grey1;
      slide.addShape('roundRect',{x:barTrackX,y:ry+.07,w:bw,h:.13,rectRadius:.04,fill:{color:barCol},line:{color:barCol}});
    }
    pptText(slide,fmtMoneyShort(row.value),4.60,ry,.98,.26,PPT_TYPE.caption,{bold:true,align:'right',color:row.value>0?PPT_COLOR.ink:PPT_COLOR.muted});
    pptText(slide,t.Total?fmtPct(row.value/t.Total*100):'0%',5.62,ry,.75,.26,PPT_TYPE.caption,{align:'right',color:PPT_COLOR.muted});
  });

  // Top-Right: Economics & Value Quality
  card(6.75,1.46,6.08,2.66,'Economics & Value Quality',t.Total?`${fmtPct(h.expectedValue/t.Total*100)} avg conf`:'',PPT_COLOR.muted);
  const econ=[
    ['CONFIDENCE-WEIGHTED EXPECTED',fmtMoneyShort(h.expectedValue),t.Total?`${fmtPct(h.expectedValue/t.Total*100)} of ${fmtMoneyShort(t.Total)} gross identified`:'No identified value',PPT_COLOR.ink],
    ['NET BENEFIT & ROI',h.cost>0?fmtMoneyShort(h.net):fmtMoneyShort(t.Total),h.cost>0?`${fmtMoneyShort(h.cost)} cost · ${fmtRoiRatio(h.roi)} ROI`:'No implementation cost entered',h.cost>0&&h.net<0?PPT_COLOR.danger:PPT_COLOR.savingsDark],
    ['ANNUALIZED RECURRING RUN-RATE',h.annualizedRunRate>0?`${fmtMoneyShort(h.annualizedRunRate)}/yr`:'$0/yr',`Recurring ${fmtMoneyShort(h.recurringValue)} · One-time ${fmtMoneyShort(h.oneTimeValue)}`,PPT_COLOR.avoidanceDark],
    ['REALIZATION PACE',t.Total?fmtPct(t.RealizedInPlan/t.Total*100):'0%',`${fmtMoneyShort(t.Realized)} realized · ${fmtMoneyShort(t.Remaining)} remaining`,PPT_COLOR.savings]
  ];
  econ.forEach(([label,val,sub,col],idx)=>{
    const cx=6.93+(idx%2)*2.92,cy=1.96+Math.floor(idx/2)*1.04;
    if(idx===1||idx===3)addPptSafeLine(slide,cx-.12,cy,cx-.12,cy+.88,PPT_COLOR.hair,.5);
    if(idx>=2)addPptSafeLine(slide,cx,cy-.08,cx+2.72,cy-.08,PPT_COLOR.hair,.5);
    pptText(slide,label,cx,cy,2.76,.20,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted});
    pptText(slide,val,cx,cy+.24,2.76,.36,20,{bold:true,color:col});
    pptText(slide,pptBoundText(sub,2.76,PPT_TYPE.caption),cx,cy+.64,2.76,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted});
  });

  // Bottom-Left: In-Year Fiscal Phasing (FY)
  card(.5,4.28,7.75,2.24,'In-Year Fiscal Phasing (Planned Value)',fyRows.length?`${fyRows[0].label}–${fyRows.at(-1).label}`:'',PPT_COLOR.muted);
  if(!fyRows.length){
    pptText(slide,'Add start and end dates to initiatives to view fiscal-year P&L phasing.',.68,5.10,7.3,.35,PPT_TYPE.body,{color:PPT_COLOR.muted});
  }else{
    let shown=fyRows.slice(0,4);
    if(fyRows.length>4){
      const rest=fyRows.slice(4);
      shown.push({label:`${rest[0].label}+`,savings:rest.reduce((s,r)=>s+r.savings,0),avoidance:rest.reduce((s,r)=>s+r.avoidance,0),total:rest.reduce((s,r)=>s+r.total,0),realized:rest.reduce((s,r)=>s+r.realized,0),net:rest.reduce((s,r)=>s+r.net,0)});
    }
    const fCols=[['Fiscal Year',.68,1.15,'left'],['Savings',1.90,1.18,'right'],['Avoidance',3.14,1.18,'right'],['Total Planned',4.38,1.25,'right'],['Realized',5.68,1.12,'right'],['Net',6.86,1.20,'right']];
    fCols.forEach(([lbl,fx,fw,al])=>pptText(slide,lbl,fx,4.72,fw,.22,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,align:al}));
    addPptSafeLine(slide,.68,4.96,8.07,4.96,PPT_COLOR.hair,.5);
    const fyRowH=Math.min(.30,1.42/shown.length);
    shown.forEach((row,i)=>{
      const ry=5.00+i*fyRowH;
      if(i%2)slide.addShape('rect',{x:.68,y:ry,w:7.39,h:fyRowH,fill:{color:PPT_COLOR.grey3},line:{transparency:100}});
      pptText(slide,row.label,.68,ry,1.15,fyRowH,PPT_TYPE.caption,{bold:true});
      pptText(slide,fmtMoneyShort(row.savings),1.90,ry,1.18,fyRowH,PPT_TYPE.caption,{align:'right',color:PPT_COLOR.savingsDark});
      pptText(slide,fmtMoneyShort(row.avoidance),3.14,ry,1.18,fyRowH,PPT_TYPE.caption,{align:'right',color:PPT_COLOR.avoidanceDark});
      pptText(slide,fmtMoneyShort(row.total),4.38,ry,1.25,fyRowH,PPT_TYPE.caption,{bold:true,align:'right'});
      pptText(slide,fmtMoneyShort(row.realized),5.68,ry,1.12,fyRowH,PPT_TYPE.caption,{align:'right',color:PPT_COLOR.muted});
      pptText(slide,fmtMoneyShort(row.net),6.86,ry,1.20,fyRowH,PPT_TYPE.caption,{align:'right',color:row.net<0?PPT_COLOR.danger:PPT_COLOR.ink});
    });
  }

  // Bottom-Right: Governance & Forecast Credibility
  const overdueN=ex?ex.overdue.items.length:0,staleN=ex?ex.stale.items.length:0,missingN=ex?ex.missing.items.length:0,inconsN=ex?ex.consistency.items.length:0;
  const totalFlags=overdueN+staleN+missingN+inconsN+t.UndatedCount;
  card(8.45,4.28,4.38,2.24,'Governance & Credibility',totalFlags?`${totalFlags} flags`:'Clean',totalFlags?PPT_COLOR.risk:PPT_COLOR.savingsDark);
  const govRows=[
    ['Overdue initiatives',String(overdueN),overdueN>0],
    ['Stale actuals (>90d)',String(staleN),staleN>0],
    ['Undated portfolio value',`${t.UndatedCount} (${fmtMoneyShort(t.Undated)})`,t.UndatedCount>0],
    ['Missing inputs / owners',String(missingN),missingN>0],
    ['Open decisions / escalations',String(decisionRows().length),decisionRows().length>0]
  ];
  govRows.forEach(([lbl,val,warn],i)=>{
    const gy=4.74+i*.33;
    pptText(slide,lbl,8.63,gy,2.65,.26,PPT_TYPE.caption,{color:PPT_COLOR.ink});
    pptText(slide,val,11.30,gy,1.35,.26,PPT_TYPE.caption,{bold:true,align:'right',color:warn?PPT_COLOR.risk:PPT_COLOR.savingsDark});
    if(i<govRows.length-1)addPptSafeLine(slide,8.63,gy+.30,12.65,gy+.30,PPT_COLOR.hair,.4);
  });

  pptTalkingPoints(slide,[
    healthSlideTitle(t,h),
    `Value quality: ${fmtMoneyShort(h.expectedValue)} confidence-weighted expected; ${fmtMoneyShort(h.recurringValue)} recurring (${fmtMoneyShort(h.annualizedRunRate)}/yr run-rate) vs ${fmtMoneyShort(h.oneTimeValue)} one-time.`,
    totalFlags?`Governance check: ${overdueN} overdue, ${t.UndatedCount} undated (${fmtMoneyShort(t.Undated)}), ${staleN} stale actuals — close gaps before next steering committee.`:'Forecast hygiene is clean with zero overdue or stale actuals.'
  ]);
  pptNote(slide,`Execution health: On Track ${h.byStatus['On Track'].count} (${fmtMoney(h.byStatus['On Track'].value)}), Complete ${h.byStatus['Complete'].count} (${fmtMoney(h.byStatus['Complete'].value)}), At Risk ${h.atRiskCount} (${fmtMoney(h.atRiskValue)}), Blocked ${h.blockedCount} (${fmtMoney(h.blockedValue)}), On Hold ${h.onHoldCount} (${fmtMoney(h.onHoldValue)}), Not Started ${h.byStatus['Not Started'].count} (${fmtMoney(h.byStatus['Not Started'].value)}).\nEconomics: Gross ${fmtMoney(t.Total)}, Expected ${fmtMoney(h.expectedValue)}, Cost ${fmtMoney(h.cost)}, Net ${fmtMoney(h.net)}, Annualized recurring run-rate ${fmtMoney(h.annualizedRunRate)}.${fyRows.length?`\nFiscal phasing: ${fyRows.map(r=>`${r.label}: ${fmtMoney(r.total)} (Savings ${fmtMoney(r.savings)}, Avoidance ${fmtMoney(r.avoidance)}, Net ${fmtMoney(r.net)})`).join('; ')}`:''}`);
}

/* ---------- 4. decisions needed (promoted upfront, sorted by severity x value) ---------- */
function decisionRows(){
  const severity=st=>st==='Blocked'?0:st==='At Risk'?1:st==='On Hold'?2:3;
  const fallbackDecision=st=>st==='Blocked'?'Blocked: escalation or decision required':st==='On Hold'?'On Hold: confirm resume, descope, or cancel':'At Risk: confirm mitigation plan or schedule reset';
  return S.items
    .filter(it=>it.decisionNeeded||['Blocked','At Risk','On Hold'].includes(normStatus(it.status)))
    .map(it=>{const st=normStatus(it.status);return{it,status:st,rank:severity(st),value:isIncludedInTotals(it)?itemValue(it):0,rawValue:itemValue(it),decision:it.decisionNeeded||fallbackDecision(st)};})
    .sort((a,b)=>a.rank-b.rank||b.rawValue-a.rawValue);
}
function addPptDecisionsSlide(pptx){
  const rows=decisionRows();if(!rows.length)return;
  const totalValue=rows.reduce((s,r)=>s+r.value,0);
  const blockedN=rows.filter(r=>r.status==='Blocked').length,riskN=rows.filter(r=>r.status==='At Risk').length;
  pptBalancedPages(rows,7).forEach((page,pageIndex,pages)=>{
    const slide=pptSlide(pptx);
    pptKicker(slide,'EXECUTIVE DECISIONS');
    addPptContext(slide,'Decisions needed',pages.length>1?`Page ${pageIndex+1}/${pages.length}`:'');
    const breakdown=[blockedN?`${blockedN} blocked`:'',riskN?`${riskN} at risk`:''].filter(Boolean).join(', ');
    pptTitle(slide,pageIndex?`Decisions needed (${pageIndex+1}/${pages.length}): ${fmtMoneyShort(totalValue)} total at stake`:`${countLabel(rows.length,'decision')} needed, affecting ${fmtMoneyShort(totalValue)} of identified value${breakdown?` (${breakdown})`:''}`);
    [['Initiative / Pillar',.5,3.15,'left'],['Status',3.72,1.18,'left'],['Decision needed / Next step',4.98,4.72,'left'],['Owner',9.78,1.50,'left'],['Value',11.35,1.48,'right']].forEach(([label,x,w,al])=>
      pptText(slide,label,x,1.48,w,.24,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,align:al}));
    addPptSafeLine(slide,.5,1.76,12.83,1.76,PPT_COLOR.hair,.6);
    const rowH=.66;
    page.forEach((row,i)=>{
      const y=1.84+i*rowH,it=row.it,included=isIncludedInTotals(it),cost=parseMoney(it.cost)||0;
      const pillarName=pillarOf(it.pillarId)?.name||'';
      if(i%2)slide.addShape('rect',{x:.5,y:y-.02,w:12.33,h:rowH,fill:{color:PPT_COLOR.grey3},line:{transparency:100}});
      pptText(slide,pptWrapText(it.name||'Untitled initiative',3.1,PPT_TYPE.body,2,true),.5,y,3.15,.42,PPT_TYPE.body,{bold:true,wrap:true,valign:'top',color:included?PPT_COLOR.ink:PPT_COLOR.muted,objectName:`decision-initiative:${it.id}`});
      if(pillarName)pptText(slide,pptBoundText(pillarName,3.1,PPT_TYPE.caption),.5,y+.43,3.15,.18,PPT_TYPE.caption,{color:PPT_COLOR.muted});
      addPptStatusPill(slide,row.status,3.72,y+.04,`decision-status:${it.id}`);
      pptText(slide,pptWrapText(row.decision,4.66,PPT_TYPE.body,2),4.98,y,4.72,.42,PPT_TYPE.body,{wrap:true,valign:'top'});
      if(it.nextStep)pptText(slide,pptBoundText(`Next: ${it.nextStep}`,4.66,PPT_TYPE.caption),4.98,y+.43,4.72,.18,PPT_TYPE.caption,{color:PPT_COLOR.muted});
      pptText(slide,pptBoundText(it.owner||'Unassigned',1.46,PPT_TYPE.body),9.78,y,1.50,.28,PPT_TYPE.body,{valign:'top'});
      const valText=included?fmtMoneyShort(row.rawValue):`(${fmtMoneyShort(row.rawValue)})`;
      pptText(slide,valText,11.35,y,1.48,.28,PPT_TYPE.body,{bold:included,align:'right',valign:'top',color:included?PPT_COLOR.ink:PPT_COLOR.muted});
      if(cost>0)pptText(slide,`Cost ${fmtMoneyShort(cost)}`,11.35,y+.32,1.48,.20,PPT_TYPE.caption,{align:'right',color:PPT_COLOR.muted});
      addPptSafeLine(slide,.5,y+rowH-.02,12.83,y+rowH-.02,PPT_COLOR.hair,.4);
    });
    pptTalkingPoints(slide,[
      `Sorted by urgency (Blocked → At Risk → On Hold) and financial impact: ${countLabel(rows.length,'item')} affecting ${fmtMoneyShort(totalValue)}.`,
      `Top ask: "${page[0].it.name}" (${page[0].status}, ${fmtMoneyShort(page[0].rawValue)}) — ${page[0].decision}.`
    ]);
    pptItemNotes(slide,page.map(r=>r.it));
  });
}

/* ---------- 5. since last review (promoted upfront when baseline exists) ---------- */
function addPptSinceReviewSlide(pptx){
  const d=sinceReviewData();if(!d)return;
  const slide=pptSlide(pptx);
  pptKicker(slide,'SINCE LAST REVIEW');
  addPptContext(slide,'Since last review');
  const validSaved=d.savedAt&&Number(d.savedAt)>0&&Number.isFinite(Number(d.savedAt));
  const when=validSaved?new Date(Number(d.savedAt)).toLocaleDateString('en-US',{dateStyle:'medium'}):'last baseline';
  const baseTotals=portfolioTotals(S.baseline?.items||[],exportReportingDate()),nowTotals=portfolioTotals(S.items,exportReportingDate());
  const realizedDelta=nowTotals.Realized-baseTotals.Realized;
  const escalations=d.statusChanged.filter(r=>['At Risk','Blocked','Cancelled'].includes(r.after)&&!['At Risk','Blocked','Cancelled'].includes(r.before)).length;
  pptTitle(slide,`Since ${when}: identified ${d.delta>=0?'+':''}${fmtMoneyShort(d.delta)}, realized ${realizedDelta>=0?'+':''}${fmtMoneyShort(realizedDelta)}; ${d.added.length} added, ${d.dropped.length} dropped, ${d.slipped.length} slipped`);

  // Executive delta banner
  const bannerY=1.42,bannerH=.56;
  slide.addShape('roundRect',{x:.5,y:bannerY,w:12.33,h:bannerH,rectRadius:.06,fill:{color:PPT_COLOR.grey3},line:{color:PPT_COLOR.hair,width:.5}});
  const kpis=[
    ['IDENTIFIED DELTA',`${d.delta>=0?'+':''}${fmtMoneyShort(d.delta)}`,`${fmtMoneyShort(d.before)} → ${fmtMoneyShort(d.after)}`,d.delta>=0?PPT_COLOR.savingsDark:PPT_COLOR.danger],
    ['REALIZED DELTA',`${realizedDelta>=0?'+':''}${fmtMoneyShort(realizedDelta)}`,`${fmtMoneyShort(baseTotals.Realized)} → ${fmtMoneyShort(nowTotals.Realized)}`,realizedDelta>0?PPT_COLOR.savingsDark:PPT_COLOR.muted],
    ['SCOPE & SCHEDULE',`+${d.added.length} / -${d.dropped.length} / ${d.slipped.length} slipped`,'Added · Dropped · Slipped',d.slipped.length?PPT_COLOR.risk:PPT_COLOR.ink],
    ['STATUS CHANGES',String(d.statusChanged.length),escalations?`${escalations} newly At Risk / Blocked`:'No new escalations',escalations?PPT_COLOR.risk:PPT_COLOR.savingsDark]
  ];
  kpis.forEach(([lbl,val,sub,col],i)=>{
    const kx=.66+i*3.06;
    if(i>0)addPptSafeLine(slide,kx-.14,bannerY+.08,kx-.14,bannerY+bannerH-.08,PPT_COLOR.hair,.5);
    pptText(slide,lbl,kx,bannerY+.06,2.85,.18,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted});
    pptText(slide,pptBoundText(val,1.65,13,true),kx,bannerY+.26,1.68,.24,13,{bold:true,color:col});
    pptText(slide,pptBoundText(sub,1.35,PPT_TYPE.caption),kx+1.66,bannerY+.28,1.32,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted,align:'right'});
  });

  // 5-column change movement grid (includes Status changed!)
  const cols=[
    ['Added',d.added,r=>`+${fmtMoneyShort(r.value)}`,()=>PPT_COLOR.savingsDark],
    ['Dropped',d.dropped,r=>`-${fmtMoneyShort(r.value)}`,()=>PPT_COLOR.danger],
    ['Value moved',d.valueMoved,r=>`${r.delta>=0?'+':''}${fmtMoneyShort(r.delta)}`,r=>r.delta>=0?PPT_COLOR.savingsDark:PPT_COLOR.danger],
    ['Dates slipped',d.slipped,r=>r.days!=null?`+${r.days}d`:'cleared',()=>PPT_COLOR.risk],
    ['Status changed',d.statusChanged,r=>`${r.before.slice(0,8)}→${r.after}`,r=>['At Risk','Blocked','Cancelled'].includes(r.after)?PPT_COLOR.risk:['On Track','Complete'].includes(r.after)?PPT_COLOR.savingsDark:PPT_COLOR.muted]
  ];
  const colW=2.34,gap=.155,headY=2.10,maxRows=7,rowH=.57;
  cols.forEach(([title,rows,detail,colorFn],i)=>{
    const x=.5+i*(colW+gap);
    pptText(slide,`${title} (${rows.length})`,x,headY,colW,.26,12,{bold:true});
    addPptSafeLine(slide,x,headY+.30,x+colW,headY+.30,PPT_COLOR.hair,.6);
    rows.slice(0,maxRows).forEach((row,j)=>{
      const y=headY+.38+j*rowH;
      const isStatus=i===4;
      pptText(slide,pptWrapText(row.item.name||'Untitled initiative',isStatus?colW:colW-.78,12,2),x,y,isStatus?colW:colW-.78,.34,12,{wrap:true,valign:'top'});
      if(isStatus){
        pptText(slide,pptBoundText(`${row.before} → ${row.after}`,colW,PPT_TYPE.caption,true),x,y+.34,colW,.18,PPT_TYPE.caption,{bold:true,color:colorFn(row)});
      }else{
        pptText(slide,detail(row),x+colW-.76,y,.76,.24,PPT_TYPE.caption,{bold:true,align:'right',color:colorFn(row),valign:'top'});
      }
      addPptSafeLine(slide,x,y+rowH-.04,x+colW,y+rowH-.04,PPT_COLOR.hair,.35);
    });
    if(rows.length>maxRows)pptText(slide,`+${rows.length-maxRows} more in notes`,x,headY+.38+maxRows*rowH,colW,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted});
    if(!rows.length)pptText(slide,'None',x,headY+.40,colW,.28,12,{color:PPT_COLOR.muted});
  });
  pptTalkingPoints(slide,[
    `Since ${when}, identified opportunity moved ${d.delta>=0?'+':''}${fmtMoneyShort(d.delta)} to ${fmtMoneyShort(d.after)} and realized value grew ${realizedDelta>=0?'+':''}${fmtMoneyShort(realizedDelta)}.`,
    d.slipped.length||escalations?`Key risks since last review: ${d.slipped.length} schedule slips and ${escalations} status escalations.`:'No schedule slips or status escalations since the last baseline.'
  ]);
  pptNote(slide,[`Compared with the baseline frozen ${when}. Identified value ${fmtMoney(d.before)} → ${fmtMoney(d.after)}. Realized value ${fmtMoney(baseTotals.Realized)} → ${fmtMoney(nowTotals.Realized)}.`,...cols.map(([title,rows,detail])=>`${title}: ${rows.length?rows.map(r=>`${r.item.name} (${detail(r)})`).join('; '):'none'}`)].join('\n'));
}

/* ---------- 6. bridge to goal (native, editable waterfall with transparent base & direct labels) ---------- */
function addPptBridgeSlide(pptx){
  const slide=pptSlide(pptx),t=portfolioTotals(),gs=goalStatus(t);
  pptKicker(slide,'BRIDGE TO GOAL');
  addPptContext(slide,'Bridge to goal');
  const realized=t.buckets.realized.Savings+t.buckets.realized.Avoidance,active=t.buckets.approved.Savings+t.buckets.approved.Avoidance,proposed=t.buckets.proposed.Savings+t.buckets.proposed.Avoidance;
  pptTitle(slide,!t.Total?'No value identified yet':gs.set?(gs.gap>0?`${fmtMoneyShort(active+proposed)} still to deliver and ${fmtMoneyShort(gs.gap)} not yet identified for the ${fmtMoneyShort(gs.goal)} goal`:`Identified value reaches ${fmtMoneyShort(t.Total)}, ${fmtMoneyShort(-gs.gap)} beyond the ${fmtMoneyShort(gs.goal)} goal; ${fmtMoneyShort(active+proposed)} still to deliver`):`${fmtMoneyShort(active+proposed)} of identified value still to deliver`);
  const labels=['Realized within plan','Active remaining','Proposed remaining','Identified'],base=[0,realized,realized+active,0],value=[realized,active,proposed,t.Total];
  if(gs.set&&gs.gap>0){labels.push('Gap to goal','Goal');base.push(t.Total,0);value.push(gs.gap,gs.goal);}
  else if(gs.set){labels.push('Goal');base.push(0);value.push(gs.goal);}
  // Match Savings/Avoidance semantics: Avoidance-only portfolios use blue; Savings/mixed portfolios use green.
  const avoidOnly=t.Savings===0&&t.Avoidance>0;
  const stageC=avoidOnly?[PPT_COLOR.avoidanceDark,PPT_COLOR.avoidance,PPT_COLOR.avoidanceLight]:[PPT_COLOR.savingsDark,PPT_COLOR.savings,PPT_COLOR.savingsLight];
  const colors=[...stageC,PPT_COLOR.ink,...(gs.set&&gs.gap>0?[PPT_COLOR.grey1]:[]),PPT_COLOR.muted];
  const axis=niceAxis(Math.max(t.Total,gs.goal||0)*1.08);
  const numFmt=pptMoneyFormat(axis.step,axis.max);
  const series=[{name:'Base',labels,values:base},...labels.map((label,i)=>({name:label,labels,values:labels.map((_,j)=>j===i?value[i]:0)}))];
  // 'transparent' emits native <a:noFill/> on Base; repairChartWorkbooks strips Base data labels and sets dark labels on light bars.
  slide.addChart(pptx.ChartType.bar,series,{x:.5,y:1.45,w:8.4,h:4.95,barDir:'col',barGrouping:'stacked',barGapWidthPct:55,
    chartColors:['transparent',...colors.slice(0,labels.length)],showLegend:false,showValue:true,dataLabelPosition:'ctr',
    dataLabelFormatCode:`${numFmt};-${numFmt};""`,dataLabelFontSize:PPT_TYPE.caption,dataLabelFontBold:true,dataLabelColor:PPT_COLOR.white,dataLabelFontFace:pptFont(),
    valAxisMinVal:0,valAxisMaxVal:axis.max,valAxisMajorUnit:axis.step,valAxisLabelFormatCode:numFmt,valAxisLabelFontSize:PPT_TYPE.caption,valAxisLabelColor:PPT_COLOR.muted,
    catAxisLabelFontSize:PPT_TYPE.caption,catAxisLabelColor:PPT_COLOR.ink,catAxisLineShow:false,valAxisLineShow:false,
    valGridLine:{color:PPT_COLOR.hair,size:.5},catGridLine:{style:'none'},fontFace:pptFont(),objectName:'bridge-chart',altText:'Bridge from realized value to the portfolio goal'});
  const rows=[['Realized within plan',realized,stageC[0]],['Active remaining',active,stageC[1]],['Proposed remaining',proposed,stageC[2]],['Identified',t.Total,PPT_COLOR.ink]];
  if(gs.set)rows.push([gs.gap>0?'Gap to goal':'Above goal',Math.abs(gs.gap),gs.gap>0?PPT_COLOR.grey1:PPT_COLOR.savings],['Goal',gs.goal,PPT_COLOR.muted]);
  let y=1.64;rows.forEach(([label,amount,color])=>{
    slide.addShape('rect',{x:9.22,y:y+.08,w:.16,h:.16,fill:{color},line:{color:PPT_COLOR.grey1,width:.5}});
    pptText(slide,pptBoundText(label,1.98,PPT_TYPE.body),9.48,y,2.00,.32,PPT_TYPE.body,{color:PPT_COLOR.ink});
    pptText(slide,fmtMoneyShort(amount),11.52,y,1.31,.32,PPT_TYPE.body,{bold:true,align:'right',objectName:`bridge-value:${label}`});
    y+=.46;
  });
  addPptSafeLine(slide,9.22,y+.04,12.83,y+.04,PPT_COLOR.hair,.5);y+=.16;
  pptText(slide,`Mix: ${fmtMoneyShort(t.Savings)} Savings · ${fmtMoneyShort(t.Avoidance)} Avoidance`,9.22,y,3.61,.24,PPT_TYPE.caption,{color:PPT_COLOR.muted});y+=.26;
  pptText(slide,`Confidence-weighted expected: ${fmtMoneyShort(t.Expected)}`,9.22,y,3.61,.24,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.ink});y+=.28;
  const outsidePlan=actualsOutsidePlanText(t);
  if(outsidePlan){pptText(slide,`Realized to date is ${fmtMoneyShort(t.Realized)}. ${outsidePlan}.`,9.22,y,3.61,.52,PPT_TYPE.caption,{color:PPT_COLOR.muted,wrap:true,valign:'top'});y+=.56;}
  if(!gs.set)pptText(slide,'No goal set: enter a portfolio goal to show the gap.',9.22,y,3.61,.45,PPT_TYPE.caption,{color:PPT_COLOR.muted,wrap:true,valign:'top'});
  pptTalkingPoints(slide,[
    `${fmtMoneyShort(realized)} is already realized within plan, with ${fmtMoneyShort(active)} in Active remaining work and ${fmtMoneyShort(proposed)} still in Proposed stage.`,
    gs.set?(gs.gap>0?`Closing the ${fmtMoneyShort(gs.gap)} gap requires identifying new initiatives or expanding existing scopes.`:`Portfolio covers the ${fmtMoneyShort(gs.goal)} goal by ${fmtMoneyShort(-gs.gap)}; focus shifts to converting Proposed work and protecting delivery.`):'Set a portfolio goal to measure coverage and gap.'
  ]);
  pptNote(slide,`Bridge on the headline basis: identified planned value (Active + Proposed, lifetime, unweighted). Realized ${fmtMoney(realized)} is capped at each initiative's plan; Active remaining ${fmtMoney(active)}; Proposed remaining ${fmtMoney(proposed)}; Identified ${fmtMoney(t.Total)}.${gs.set?` Goal ${fmtMoney(gs.goal)}; ${gs.gap>0?`gap ${fmtMoney(gs.gap)}`:`above goal by ${fmtMoney(-gs.gap)}`}.`:' No goal set.'} The chart is a native stacked column chart with a transparent base series, so values stay editable.`);
}

/* ---------- 7. timing: when each pillar's Active and Proposed work runs (no dollars on the time axis) ---------- */
function fmtCompactSpan(start,end){
  const f=d=>`${d.toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})} ${String(d.getUTCFullYear()).slice(2)}`;
  return `${f(start)}–${f(end)}`;
}
function addPptPortfolioRollupSlide(pptx){
  const data=portfolioRollupData(),pages=pptBalancedPages(data.groups||[],5),timeX=4.2,timeW=8.6,bodyY=2.0,groupH=.86;
  const span=data.axisEnd-data.axisStart,X=d=>timeX+Math.max(0,Math.min(1,(d-data.axisStart)/span))*timeW;
  const undated=data.items.filter(row=>!row.start),undatedVal=undated.reduce((s,r)=>s+r.value,0);
  const activeShare=data.totals.Total?data.totals.Approved/data.totals.Total*100:0;
  const asOf=exportReportingDate(),asOfInSpan=asOf>=data.axisStart&&asOf<=data.axisEnd;
  pages.forEach((groups,pageIndex)=>{
    const slide=pptSlide(pptx);
    pptKicker(slide,'PORTFOLIO TIMING');
    addPptContext(slide,'Portfolio Rollup',pages.length>1?`Timing ${pageIndex+1}/${pages.length}`:'');
    const title=pageIndex?`Portfolio Rollup: ${data.minYear}–${data.maxYear} timing (${pageIndex+1}/${pages.length})`
      :!data.items.length?'Portfolio Rollup: no initiatives to schedule'
      :`Portfolio Rollup: ${fmtPct(activeShare)} Active work spans ${data.minYear}–${data.maxYear}${undated.length?`; ${undated.length} undated (${fmtMoneyShort(undatedVal)})`:''}`;
    pptTitle(slide,title);
    if(!data.items.length){pptText(slide,'No included initiatives',.6,2.2,11,.5,PPT_TYPE.body,{color:PPT_COLOR.muted});return;}
    const bottom=bodyY+Math.max(1,groups.length)*groupH;
    data.years.forEach((year,i)=>{const x=X(year),nx=X(utc(year.getUTCFullYear()+1,year.getUTCMonth(),1));
      if(i%2)slide.addShape('rect',{x,y:1.62,w:nx-x,h:bottom-1.62,fill:{color:'F7F8FA'},line:{transparency:100}});
      addPptSafeLine(slide,x,1.62,x,bottom,PPT_COLOR.hair,.6);
      if(nx-x>.5)pptText(slide,data.fyName(year),x,1.64,nx-x,.26,PPT_TYPE.caption,{bold:true,align:'center',color:PPT_COLOR.muted});});
    if(asOfInSpan){
      const asOfX=X(asOf);addPptSafeLine(slide,asOfX,1.9,asOfX,bottom,PPT_COLOR.muted,.9,{dashType:'dash',objectName:'rollup-asof'});
      pptText(slide,`As of ${fmtDate(asOf)}`,Math.min(asOfX+.05,timeX+timeW-1.6),bottom+.04,1.6,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted});
    }else{
      pptText(slide,`As of ${fmtDate(asOf)} (outside chart span)`,timeX,bottom+.04,3.2,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted});
    }
    groups.forEach((group,i)=>{
      const y=bodyY+i*groupH;addPptSafeLine(slide,.5,y,12.83,y,PPT_COLOR.hair,.6);
      const riskCount=group.items.filter(r=>isRiskStatus(r.source.status)).length;
      const riskLabel=riskCount?` · ${riskCount} at risk`:'',riskW=riskCount?pptTextWidthIn(riskLabel,PPT_TYPE.caption,true)+.06:0;
      const pName=pptBoundText(group.p.name,3.55-riskW,PPT_TYPE.body,true);
      pptText(slide,pName,.5,y+.06,3.58-riskW,.3,PPT_TYPE.body,{bold:true,objectName:`rollup-pillar:${group.p.id}`});
      if(riskCount)pptText(slide,riskLabel,.5+Math.min(3.55-riskW,pptTextWidthIn(pName,PPT_TYPE.body,true)+.04),y+.10,riskW+.08,.22,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.risk});
      APPROVAL_STATES.forEach((approval,ai)=>{
        const b=group.summary[approval],ly=y+.38+ai*.22;
        const sx=b.start?X(b.start):0,ex=b.start?X(addDays(b.end,1)):0;
        const barLabel=b.start?`${b.scheduledCount} ${approvalLabel(approval).toLowerCase()} · ${fmtDate(b.start)} – ${fmtDate(b.end)}`:'';
        const fitsRight=b.start&&pptTextWidthIn(barLabel,PPT_TYPE.caption)+.2<timeX+timeW-ex;
        const stageCaption=`${approvalLabel(approval)} · ${b.count}${b.undatedCount?` (${b.undatedCount} undated)`:''}${b.start&&!fitsRight?` · ${fmtCompactSpan(b.start,b.end)}`:''}`;
        pptText(slide,pptBoundText(stageCaption,3.58,PPT_TYPE.caption),.5,ly-.02,3.6,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted});
        if(!b.start)return;
        const bw=Math.max(.08,ex-sx),color=approval==='Approved'?PPT_COLOR.ink:PPT_COLOR.grey1;
        slide.addShape('roundRect',{x:sx,y:ly+.01,w:bw,h:.16,rectRadius:.04,fill:{color},line:{color},objectName:`rollup-bar:${group.p.id}:${approval}`});
        if(fitsRight)pptText(slide,barLabel,ex+.08,ly-.03,timeX+timeW-ex-.08,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted});
      });
    });
    pptLegend(slide,[[PPT_COLOR.ink,'Active'],[PPT_COLOR.grey1,'Proposed'],[PPT_COLOR.muted,'As of','line']],6.68,4.2);
    pptAddFullNameNotes(slide,groups.map(g=>g.p.name));
    pptTalkingPoints(slide,[
      title,
      `Active work represents ${fmtMoneyShort(data.totals.Approved)} and Proposed work ${fmtMoneyShort(data.totals.Proposed)} across ${countLabel(data.groups.length,'pillar')}.`
    ]);
    pptNote(slide,`${countLabel(data.items.length,'included initiative')}; ${data.excludedCount} excluded.\nActive value: ${fmtMoney(data.totals.Approved)}\nProposed value: ${fmtMoney(data.totals.Proposed)}\nRealized: ${fmtMoney(data.totals.Realized)}\nBars span the earliest start to the latest end of scheduled initiatives in each pillar and stage; undated initiatives are counted beside each stage. Dollar values are on the Pillar Contribution slide, not on the time axis.`);
  });
}

/* ---------- 8. projection (native, editable line chart with clean as-of cutoff, drivers & FY phasing) ---------- */
function projectionChartSeries(end){
  const data=projectionPoints(end),baseline=S.showBaseline!==false?baselineProjectionPoints(end):null;
  if(!data.items.length)return{data,baseline,labels:[],series:[]};
  const months=[];let cursor=utc(data.axis.start.getUTCFullYear(),data.axis.start.getUTCMonth()+1,0);
  const monthly=(end-data.axis.start)/MS_DAY<=5.5*366;
  const minTailDays=monthly?15:45;
  while(cursor<end){months.push(cursor);cursor=monthly?utc(cursor.getUTCFullYear(),cursor.getUTCMonth()+2,0):utc(cursor.getUTCFullYear(),cursor.getUTCMonth()+4,0);}
  // Avoid distorting category-axis slope when end falls just days after the previous calendar boundary.
  if(!months.length||(end-months.at(-1))/MS_DAY>=minTailDays)months.push(end);
  else months[months.length-1]=end;
  const asOf=exportReportingDate();
  const series=projectionSeries(data.items,months),labels=months.map(d=>`${d.toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})} ${String(d.getUTCFullYear()).slice(2)}`);
  const out=[{name:'Savings + Avoidance',labels,values:months.map((_,i)=>series.Savings[i]+series.Avoidance[i]),color:PPT_COLOR.avoidance,width:2.75},
    {name:'Savings only',labels,values:series.Savings.slice(),color:PPT_COLOR.savings,width:2.25}];
  if(S.projectionShowRealized!==false){
    // Stop the realized curve cleanly after the reporting date instead of flatlining it across future years.
    const asOfEnd=addDays(asOf,monthly?31:92);
    let lastRealIdx=-1;
    months.forEach((m,i)=>{if(m<=asOfEnd)lastRealIdx=i;});
    const realizedVals=months.map((m,i)=>i<=lastRealIdx||lastRealIdx<0?series.Realized[i]:null);
    out.push({name:'Realized to date',labels,values:realizedVals,lastValue:series.Realized.at(-1),color:'70757D',width:1.5,dash:true});
  }
  if(baseline?.items?.length){const b=projectionSeries(baseline.items,months);out.push({name:'Baseline',labels,values:months.map((_,i)=>b.Savings[i]+b.Avoidance[i]),color:'905C43',width:1.5,dash:true});}
  return{data,baseline,labels,series:out,months};
}
function addPptProjectionSlide(pptx){
  const slide=pptSlide(pptx),end=selectedProjectionEnd(),chart=projectionChartSeries(end),data=chart.data,totals=projectionTotalsAt(data.items,end),gs=goalStatus(),run=data.run;
  pptKicker(slide,'VALUE PROJECTION');
  addPptContext(slide,'Projection','',{weighted:true});
  const weighted=S.weightConfidence!==false?' (confidence-weighted)':'';
  const baseFinal=chart.baseline?.points?.length?chart.baseline.points.at(-1).Combined:null;
  const baseDelta=baseFinal!=null?totals.Combined-baseFinal:null;
  const titleText=!data.items.length?'Projection: no dated financial initiatives'
    :`${fmtMoneyShort(totals.Combined)} projected by ${fmtDate(end)}${weighted}${gs.set?`, ${fmtGoalProgress(totals.Combined,gs.goal)} of the ${fmtMoneyShort(gs.goal)} goal`:''}`;
  pptTitle(slide,titleText);
  pptTalkingPoints(slide,[
    titleText,
    `Savings contributes ${fmtMoneyShort(totals.Savings)} and Avoidance adds ${fmtMoneyShort(totals.Avoidance)}; ${fmtMoneyShort(totals.Realized)} realized through ${fmtDate(exportReportingDate())}.`,
    baseDelta!=null?`Trajectory is ${baseDelta>=0?'+':''}${fmtMoneyShort(baseDelta)} vs baseline at ${fmtDate(end)}.`:'Freeze a baseline to track trajectory variance across reviews.'
  ]);
  pptNote(slide,`Projection through ${fmtDate(end)}${weighted}\nSavings ${fmtMoney(totals.Savings)}\nAvoidance ${fmtMoney(totals.Avoidance)}\nRealized ${fmtMoney(totals.Realized)}\nExpected (planned × confidence, all dated work) ${fmtMoney(run.expected)}\nAnnualized recurring run-rate ${fmtMoney(run.annualized)}\n${baseFinal!=null?`Baseline ${fmtMoney(baseFinal)}; change ${fmtMoney(baseDelta)}`:'No baseline'}\nGoal comparisons use identified value on the summary; this slide reports the projection as a share of the goal. Undated work cannot be projected. Actuals are never confidence-weighted.`);
  if(!data.items.length){pptText(slide,'Add dates and values to initiatives to project value over time.',.6,2.2,11,.5,PPT_TYPE.body,{color:PPT_COLOR.muted});return;}
  let dataMax=0;chart.series.forEach(s=>s.values.forEach(v=>{if(v!=null&&v>dataMax)dataMax=v;}));
  const showGoal=gs.set&&gs.goal<=Math.max(dataMax,1)*1.8;
  const axis=niceAxis(Math.max(dataMax,showGoal?gs.goal:0)*1.04);
  const series=[...chart.series];if(showGoal)series.push({name:'Goal',labels:chart.labels,values:chart.labels.map(()=>gs.goal),color:PPT_COLOR.ink,width:1.25,dash:true});
  const common={valAxisMinVal:0,valAxisMaxVal:axis.max,valAxisMajorUnit:axis.step,valAxisLabelFormatCode:pptMoneyFormat(axis.step,axis.max),valAxisLabelFontSize:PPT_TYPE.caption,valAxisLabelColor:PPT_COLOR.muted,
    catAxisLabelFontSize:PPT_TYPE.caption,catAxisLabelColor:PPT_COLOR.muted,catAxisLabelFrequency:Math.max(1,Math.ceil(chart.labels.length/10)),valGridLine:{color:PPT_COLOR.hair,size:.5},catGridLine:{style:'none'},
    showLegend:false,lineDataSymbol:'none',fontFace:pptFont()};
  // Preserve distinct per-series line widths and dash patterns in one native combo chart part.
  const groups=series.map(s=>({type:pptx.ChartType.line,data:[{name:s.name,labels:s.labels,values:s.values}],options:{chartColors:[s.color],lineSize:s.width||2,...(s.dash?{lineDash:'dash'}:{})}}));
  slide.addChart(groups,{x:.5,y:1.45,w:8.95,h:4.95,...common,objectName:'projection-chart',altText:'Projected Savings and Avoidance over time'});
  // Right panel: series KPIs, baseline delta, Top 3 Drivers, and In-Year FY phasing strip
  let y=1.50;
  series.forEach(s=>{
    const displayVal=s.lastValue!=null?s.lastValue:s.values.at(-1);
    addPptSafeLine(slide,9.65,y+.12,9.96,y+.12,s.color,s.width||2,{dashType:s.dash?'dash':undefined});
    pptText(slide,pptBoundText(s.name,1.8,12),10.04,y,1.82,.24,12,{color:s.color==='70757D'?PPT_COLOR.muted:s.color,objectName:`projection-label:${s.name}`});
    pptText(slide,fmtMoneyShort(displayVal),11.88,y,.95,.24,14,{bold:true,align:'right',color:s.color==='70757D'?PPT_COLOR.muted:s.color,objectName:`projection-value:${s.name}`});
    y+=.34;
    if(s.name==='Baseline'&&baseDelta!=null){
      pptText(slide,`${baseDelta>=0?'+':''}${fmtMoneyShort(baseDelta)} vs baseline`,10.04,y-.04,2.78,.20,PPT_TYPE.caption,{bold:true,color:baseDelta>=0?PPT_COLOR.savingsDark:PPT_COLOR.danger});
      y+=.22;
    }
  });
  if(gs.set&&!showGoal){pptText(slide,`Goal ${fmtMoneyShort(gs.goal)} is above chart scale`,9.65,y+.02,3.18,.24,PPT_TYPE.caption,{color:PPT_COLOR.muted});y+=.28;}
  const drivers=typeof projectionDrivers==='function'?projectionDrivers(data.items,end):[];
  if(drivers.length&&y<4.85){
    addPptSafeLine(slide,9.65,y+.06,12.83,y+.06,PPT_COLOR.hair,.5);y+=.16;
    pptText(slide,'TOP VALUE DRIVERS',9.65,y,3.18,.20,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,charSpacing:.6});y+=.24;
    drivers.slice(0,3).forEach(d=>{
      pptText(slide,pptBoundText(d.item.name,2.18,PPT_TYPE.caption,true),9.65,y,2.20,.22,PPT_TYPE.caption,{bold:true});
      pptText(slide,fmtMoneyShort(d.value),11.88,y,.95,.22,PPT_TYPE.caption,{bold:true,align:'right',color:d.type==='Avoidance'?PPT_COLOR.avoidanceDark:PPT_COLOR.savingsDark});
      y+=.26;
    });
  }
  const fyRows=pptFiscalPhasing();
  if(fyRows.length&&y<5.75){
    addPptSafeLine(slide,9.65,y+.06,12.83,y+.06,PPT_COLOR.hair,.5);y+=.16;
    pptText(slide,'IN-YEAR PHASING (PLANNED)',9.65,y,3.18,.20,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,charSpacing:.6});y+=.24;
    const shownFy=fyRows.slice(0,4);
    const cellW=3.18/shownFy.length;
    shownFy.forEach((r,i)=>{
      const fx=9.65+i*cellW;
      pptText(slide,r.label,fx,y,cellW-.04,.18,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted});
      pptText(slide,fmtMoneyShort(r.total),fx,y+.20,cellW-.04,.22,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.ink});
    });
  }
  pptText(slide,`Avoidance adds ${fmtMoneyShort(totals.Avoidance)} · Realized stops at as of ${fmtDate(exportReportingDate())}`,5.0,6.68,7.83,.24,PPT_TYPE.caption,{color:PPT_COLOR.muted,align:'right'});
}

/* ---------- 9. pillar contribution (native, editable stacked bars + unified scale + total row) ---------- */
function contributionTitle(rows,total,sortedByValue){
  const live=rows.filter(r=>r.Combined>0);if(!live.length)return'Pillar Contribution: no financial values';
  const ranked=[...live].sort((a,b)=>b.Combined-a.Combined),top=ranked[0],share=top.Combined/total*100;
  if(live.length===1)return`All identified value sits in ${top.p.name}`;
  if(sortedByValue&&ranked.length>=3){
    const top3Share=(ranked[0].Combined+ranked[1].Combined+ranked[2].Combined)/total*100;
    return`Top 3 pillars drive ${fmtPct(top3Share)} of identified value; ${top.p.name} leads (${fmtPct(share)})`;
  }
  if(share>=1.5*100/live.length)return`${top.p.name} carries ${fmtPct(share)} of identified value`;
  return`Value is spread across ${live.length} pillars; the largest, ${top.p.name}, holds ${fmtPct(share)}`;
}
function addPptStackedSlide(pptx){
  const sortByValue=exportPrefs().sortContribution==='value';
  const baseRows=stackedPillarRows().filter(r=>r.Combined>0||r.Realized>0);
  const rows=sortByValue?[...baseRows].sort((a,b)=>b.Combined-a.Combined):baseRows;
  const total=rows.reduce((s,r)=>s+r.Combined,0),savingsTotal=rows.reduce((s,r)=>s+r.Savings,0);
  const hasAvoidance=rows.some(r=>r.Avoidance>0);
  // Neutral/slate stage shades when Avoidance is present so green never misrepresents Avoidance dollars.
  const barColors=hasAvoidance?[PPT_COLOR.ink,PPT_COLOR.muted,PPT_COLOR.grey1]:[PPT_COLOR.savingsDark,PPT_COLOR.savings,PPT_COLOR.savingsLight];
  // Shared x-axis maximum across all paginated pages so bar lengths remain visually comparable.
  const sharedAxis=niceAxis(Math.max(...rows.map(r=>r.Combined),1)*1.04);
  const pages=pptBalancedPages(rows,10);
  pages.forEach((page,pageIndex)=>{
    const slide=pptSlide(pptx);
    pptKicker(slide,'PILLAR CONTRIBUTION');
    addPptContext(slide,'Pillar Contribution',pages.length>1?`Pillars ${pageIndex+1}/${pages.length}`:'');
    const title=pageIndex?`Pillar Contribution: ${fmtMoneyShort(total)} total across ${rows.length} pillars (${pageIndex+1}/${pages.length})`:contributionTitle(rows,total,sortByValue);
    pptTitle(slide,title);
    pptTalkingPoints(slide,[
      title,
      `Savings accounts for ${fmtMoneyShort(savingsTotal)} (${fmtPct(total?savingsTotal/total*100:0)}) of the ${fmtMoneyShort(total)} combined portfolio.`
    ]);
    pptNote(slide,`Pillar Contribution\nBars show each pillar's identified value split into Realized, Active remaining, and Proposed remaining (the same basis as the summary). Dollar values and percentage shares are separate columns. ${sortByValue?'Pillars are sorted largest-first (Pareto view).':'Pillars keep structure order on every slide.'}`);
    if(!page.length){pptText(slide,'Add Savings or Avoidance values to see pillar contribution.',.6,2.2,11,.5,PPT_TYPE.body,{color:PPT_COLOR.muted});return;}
    const names=page.map(r=>pptBoundText(r.p.name,2.4,PPT_TYPE.caption));
    const stage=(key)=>page.map(r=>r.totals.buckets[key].Savings+r.totals.buckets[key].Avoidance);
    const h=Math.min(4.85,.44*page.length+.62);
    slide.addChart(pptx.ChartType.bar,[{name:'Realized',labels:names,values:stage('realized')},{name:'Active remaining',labels:names,values:stage('approved')},{name:'Proposed remaining',labels:names,values:stage('proposed')}],
      {x:.5,y:1.45,w:6.05,h,barDir:'bar',barGrouping:'stacked',barGapWidthPct:45,catAxisOrientation:'maxMin',chartColors:barColors,
        valAxisMinVal:0,valAxisMaxVal:sharedAxis.max,valAxisMajorUnit:sharedAxis.step,valAxisLabelFormatCode:pptMoneyFormat(sharedAxis.step,sharedAxis.max),valAxisLabelFontSize:PPT_TYPE.caption,valAxisLabelColor:PPT_COLOR.muted,
        catAxisLabelFontSize:PPT_TYPE.caption,catAxisLabelColor:PPT_COLOR.ink,valGridLine:{color:PPT_COLOR.hair,size:.5},catGridLine:{style:'none'},showLegend:false,fontFace:pptFont(),objectName:'contribution-chart',altText:'Identified value by pillar'});
    pptLegend(slide,[[barColors[0],'Realized'],[barColors[1],'Active remaining'],[barColors[2],'Proposed remaining']],Math.min(6.48,1.52+h),.5,.32);
    // Rebalanced right-hand table with generous column widths and a Total row on the final page.
    const col={name:6.72,s:8.82,sp:9.92,c:10.78,cp:11.96},headY=1.48,showTotal=pageIndex===pages.length-1;
    const availH=showTotal?4.35:4.72,rowH=Math.min(.44,availH/page.length);
    pptText(slide,'Pillar',col.name,headY,2.04,.26,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted});
    [[col.s,1.04,'Savings $'],[col.sp,.82,'Share'],[col.c,1.12,'Total $'],[col.cp,.87,'Share']].forEach(([x,w,label])=>pptText(slide,label,x,headY,w,.26,PPT_TYPE.caption,{bold:true,align:'right',color:PPT_COLOR.muted}));
    addPptSafeLine(slide,col.name,headY+.30,12.83,headY+.30,PPT_COLOR.hair,.6);
    page.forEach((row,i)=>{const y=headY+.36+i*rowH;
      if(i%2)slide.addShape('rect',{x:col.name,y,w:12.83-col.name,h:rowH,fill:{color:PPT_COLOR.grey3},line:{transparency:100}});
      pptText(slide,pptBoundText(row.p.name,2.02,PPT_TYPE.body,true),col.name,y,2.04,rowH,PPT_TYPE.body,{bold:true,objectName:`contribution-pillar:${row.p.id}`});
      pptText(slide,fmtMoneyShort(row.Savings),col.s,y,1.04,rowH,PPT_TYPE.body,{align:'right',objectName:`contribution-dollar:savings:${row.p.id}`});
      pptText(slide,fmtPct(savingsTotal?row.Savings/savingsTotal*100:0),col.sp,y,.82,rowH,PPT_TYPE.body,{align:'right',color:PPT_COLOR.muted,objectName:`contribution-share:savings:${row.p.id}`});
      pptText(slide,fmtMoneyShort(row.Combined),col.c,y,1.12,rowH,PPT_TYPE.body,{align:'right',bold:true,objectName:`contribution-dollar:combined:${row.p.id}`});
      pptText(slide,fmtPct(total?row.Combined/total*100:0),col.cp,y,.87,rowH,PPT_TYPE.body,{align:'right',objectName:`contribution-share:combined:${row.p.id}`});
      addPptSafeLine(slide,col.name,y+rowH,12.83,y+rowH,PPT_COLOR.hair,.4);});
    if(showTotal){
      const ty=headY+.36+page.length*rowH+.04;
      addPptSafeLine(slide,col.name,ty,12.83,ty,PPT_COLOR.ink,.8);
      pptText(slide,'Total',col.name,ty+.04,2.04,.32,PPT_TYPE.body,{bold:true});
      pptText(slide,fmtMoneyShort(savingsTotal),col.s,ty+.04,1.04,.32,PPT_TYPE.body,{bold:true,align:'right'});
      pptText(slide,savingsTotal?'100%':'0%',col.sp,ty+.04,.82,.32,PPT_TYPE.body,{bold:true,align:'right',color:PPT_COLOR.muted});
      pptText(slide,fmtMoneyShort(total),col.c,ty+.04,1.12,.32,PPT_TYPE.body,{bold:true,align:'right'});
      pptText(slide,total?'100%':'0%',col.cp,ty+.04,.87,.32,PPT_TYPE.body,{bold:true,align:'right'});
    }
    pptAddFullNameNotes(slide,page.map(r=>r.p.name));
  });
}

/* ---------- 10. scenario comparison (NEW optional slide when scenarios exist) ---------- */
function addPptScenarioComparisonSlide(pptx){
  if(!S.scenarios||!S.scenarios.length)return;
  const slide=pptSlide(pptx),asOf=exportReportingDate();
  pptKicker(slide,'SCENARIO COMPARISON');
  addPptContext(slide,'Scenario Comparison');
  const currentTotal=portfolioTotals(S.items,asOf);
  const entries=[
    {name:`${exportScenarioName()} (Current)`,isCurrent:true,items:S.items,goal:portfolioGoal()},
    ...S.scenarios.filter(sc=>sc.id!==S.activeScenarioId).slice(0,5).map(sc=>{
      const g=parseMoney(sc.payload?.projectionTarget);
      return{name:sc.name,isCurrent:false,items:sc.payload?.items||[],goal:g!==''&&g>0?g:''};
    })
  ].map(e=>{
    const t=portfolioTotals(e.items,asOf),h=pptHealthSummary(e.items,asOf);
    const gap=e.goal!==''?e.goal-t.Total:null;
    return{...e,t,h,gap,delta:t.Total-currentTotal.Total};
  });
  const vals=entries.map(e=>e.t.Total),minV=Math.min(...vals),maxV=Math.max(...vals);
  const title=`Comparing ${countLabel(entries.length,'scenario')}: identified opportunity ranges ${fmtMoneyShort(minV)} to ${fmtMoneyShort(maxV)}`;
  pptTitle(slide,title);
  const cols=[
    ['Scenario',.5,3.25,'left'],['Identified',3.82,1.35,'right'],['Realized',5.24,1.25,'right'],
    ['Goal Gap',6.56,1.50,'right'],['Expected (Wtd)',8.13,1.50,'right'],['Net Benefit',9.70,1.45,'right'],['vs Current',11.22,1.61,'right']
  ];
  cols.forEach(([lbl,x,w,al])=>pptText(slide,lbl,x,1.54,w,.26,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,align:al}));
  addPptSafeLine(slide,.5,1.84,12.83,1.84,PPT_COLOR.ink,.8);
  const rowH=.62;
  entries.forEach((e,i)=>{
    const y=1.92+i*rowH;
    slide.addShape('rect',{x:.5,y,w:12.33,h:rowH-.04,fill:{color:e.isCurrent?PPT_COLOR.grey2:i%2?PPT_COLOR.grey3:PPT_COLOR.white},line:{transparency:100}});
    pptText(slide,pptBoundText(e.name,3.20,PPT_TYPE.body,e.isCurrent),.58,y,3.17,rowH-.04,PPT_TYPE.body,{bold:e.isCurrent});
    pptText(slide,fmtMoneyShort(e.t.Total),3.82,y,1.35,rowH-.04,PPT_TYPE.body,{bold:true,align:'right'});
    pptText(slide,fmtMoneyShort(e.t.Realized),5.24,y,1.25,rowH-.04,PPT_TYPE.body,{align:'right',color:PPT_COLOR.savingsDark});
    const gapTxt=e.gap==null?'No goal':e.gap>0?`${fmtMoneyShort(e.gap)} short`:e.gap<0?`${fmtMoneyShort(-e.gap)} above`:'Goal reached';
    pptText(slide,gapTxt,6.56,y,1.50,rowH-.04,PPT_TYPE.body,{align:'right',color:e.gap!=null&&e.gap>0?PPT_COLOR.risk:PPT_COLOR.savingsDark});
    pptText(slide,fmtMoneyShort(e.h.expectedValue),8.13,y,1.50,rowH-.04,PPT_TYPE.body,{align:'right'});
    pptText(slide,fmtMoneyShort(e.h.net),9.70,y,1.45,rowH-.04,PPT_TYPE.body,{align:'right',color:e.h.net<0?PPT_COLOR.danger:PPT_COLOR.ink});
    const dTxt=e.isCurrent?'Baseline view':`${e.delta>=0?'+':''}${fmtMoneyShort(e.delta)}`;
    pptText(slide,dTxt,11.22,y,1.61,rowH-.04,PPT_TYPE.body,{bold:!e.isCurrent,align:'right',color:e.isCurrent?PPT_COLOR.muted:e.delta>=0?PPT_COLOR.savingsDark:PPT_COLOR.danger});
    addPptSafeLine(slide,.5,y+rowH-.04,12.83,y+rowH-.04,PPT_COLOR.hair,.4);
  });
  pptTalkingPoints(slide,[
    title,
    `Current plan (${exportScenarioName()}) delivers ${fmtMoneyShort(currentTotal.Total)} identified and ${fmtMoneyShort(entries[0].h.expectedValue)} confidence-weighted expected value.`
  ]);
  pptNote(slide,entries.map(e=>`${e.name}: Identified ${fmtMoney(e.t.Total)}, Realized ${fmtMoney(e.t.Realized)}, Expected ${fmtMoney(e.h.expectedValue)}, Net ${fmtMoney(e.h.net)}`).join('\n'));
}

/* ---------- 11. pillar roadmap pages: up to ten rows, workstream headers, owner, slippage, value column ---------- */
const ROADMAP_ROWS_PER_PAGE=10;
function pptRoadmapGroups(items=S.items){
  if(S.roadmapGroup!=='owner')return S.structure.map(p=>({p,items:items.filter(it=>it.pillarId===p.id),kind:'Pillar'}));
  const owners=[...new Set(items.map(it=>it.owner||'Unassigned'))].sort((a,b)=>a==='Unassigned'?1:b==='Unassigned'?-1:a.localeCompare(b));
  return owners.map((owner,index)=>{const id=`ppt-owner-${index}`,list=items.filter(it=>(it.owner||'Unassigned')===owner).map(it=>({...it,wsId:id}));
    return{p:{id:`owner:${owner}`,name:owner,workstreams:[{id,name:countLabel(list.length,'initiative')}]},items:list,kind:'Owner'};});
}
function pptRoadmapRows(p,items){
  const order=new Map((p.workstreams||[]).map((w,i)=>[w.id,i])),rows=[];
  const sorted=[...items].sort((a,b)=>(order.get(a.wsId)??1e9)-(order.get(b.wsId)??1e9)||(a.start||Infinity)-(b.start||Infinity));
  let current=null;
  sorted.forEach(it=>{
    if(it.wsId!==current){current=it.wsId;const ws=(p.workstreams||[]).find(w=>w.id===it.wsId);
      const wsItems=sorted.filter(x=>x.wsId===it.wsId),t=portfolioTotals(wsItems);rows.push({kind:'ws',name:ws?.name||'Unassigned',wsId:it.wsId,value:t.Total});}
    rows.push({kind:'item',it});
  });
  return rows;
}
function pptPaginateRoadmap(rows){
  const pages=[];let page=[],lastHeader=null;
  rows.forEach(row=>{
    if(row.kind==='ws')lastHeader=row;
    if(page.length>=ROADMAP_ROWS_PER_PAGE||(row.kind==='ws'&&page.length>=ROADMAP_ROWS_PER_PAGE-1)){pages.push(page);page=[];if(row.kind==='item'&&lastHeader)page.push({...lastHeader,continued:true});}
    page.push(row);
  });
  if(page.length||!pages.length)pages.push(page);
  return pages;
}
function pillarPageTitle(p,t,items){
  const risk=items.filter(it=>isRiskStatus(it.status)).length;
  if(!items.length)return`${p.name}: no initiatives yet`;
  if(!t.Total)return`${p.name}: ${countLabel(items.length,'initiative')}, no value entered`;
  return`${p.name}: ${fmtMoneyShort(t.Total)} identified, ${fmtMoneyShort(t.Realized)} realized${risk?`; ${risk} at risk or blocked`:''}`;
}
function addPptStatusPill(slide,status,x,y,objectName){
  const [fill,ink]=PPT_STATUS_PILL[status]||PPT_STATUS_PILL['Not Started'],w=pptTextWidthIn(status,PPT_TYPE.caption,true)+.18;
  slide.addShape('roundRect',{x,y,w,h:.22,rectRadius:.11,fill:{color:fill},line:{color:fill},objectName});
  pptText(slide,status,x,y,w,.22,PPT_TYPE.caption,{bold:true,color:ink,align:'center'});
  return w;
}
function addPptPillarSlide(pptx,p,idx,total,options={}){
  const allItems=options.items||S.items.filter(i=>i.pillarId===p.id),totals=portfolioTotals(allItems),axis=options.axis||pptPillarAxis(allItems);
  const baseDates=options.baseDates||pptBaselineDateMap(),isOwnerView=options.kind==='Owner';
  const pages=pptPaginateRoadmap(pptRoadmapRows(p,allItems)),nameX=.5,timeX=5.25,timeW=6.15,valueX=11.5,valueW=1.33,bodyY=1.92,rowH=.42;
  const X=d=>timeX+Math.max(0,Math.min(1,(d-axis.start)/(axis.end-axis.start)))*timeW;
  pages.forEach((rows,pageIndex)=>{
    const slide=pptSlide(pptx);
    pptKicker(slide,isOwnerView?'OWNER ROADMAP':'PILLAR ROADMAP');
    addPptContext(slide,'Roadmap',`${options.kind||'Pillar'} ${idx+1}/${total}${pages.length>1?` · Page ${pageIndex+1}/${pages.length}`:''}`);
    const pageTitle=pageIndex?`${p.name}: ${fmtMoneyShort(totals.Total)} identified (${pageIndex+1}/${pages.length})`:pillarPageTitle(p,totals,allItems);
    pptTitle(slide,pageTitle);
    const bottom=bodyY+Math.max(1,rows.length)*rowH;
    pptText(slide,'Initiative',nameX,1.60,2.2,.24,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted});
    pptText(slide,'Status',4.10,1.60,1.03,.24,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,align:'right'});
    pptText(slide,'Value',valueX,1.60,valueW,.24,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,align:'right'});
    pptFiscalBands(axis,X).forEach((band,i)=>{
      if(i%2)slide.addShape('rect',{x:band.x,y:1.38,w:band.w,h:bottom-1.38,fill:{color:'F7F8FA'},line:{transparency:100}});
      if(band.w>.5)pptText(slide,fyLabel(band.fy),band.x,1.38,band.w,.22,PPT_TYPE.caption,{bold:true,align:'center',color:PPT_COLOR.muted});
    });
    axis.quarters.forEach(q=>{const x=X(q),w=X(nextQuarter(q))-x;addPptSafeLine(slide,x,1.60,x,bottom,PPT_COLOR.hair,.5);
      if(w>.32)pptText(slide,`Q${fqOf(q,S.fyStart).q}`,x,1.61,w,.22,PPT_TYPE.caption,{color:PPT_COLOR.muted,align:'center'});});
    const asOfX=X(axis.todayU);addPptSafeLine(slide,asOfX,1.86,asOfX,bottom,PPT_COLOR.muted,.9,{dashType:'dash',objectName:'roadmap-asof'});
    const asOfLabel=`As of ${fmtDate(axis.todayU)}`,asOfW=pptTextWidthIn(asOfLabel,PPT_TYPE.caption)+.1;
    pptText(slide,asOfLabel,Math.max(timeX,Math.min(asOfX-asOfW/2,timeX+timeW-asOfW)),bottom+.03,asOfW,.21,PPT_TYPE.caption,{color:PPT_COLOR.muted,align:'center',objectName:'roadmap-asof-label'});
    if(!rows.length)pptText(slide,'No initiatives in this pillar',nameX,bodyY+.05,8,.3,PPT_TYPE.body,{color:PPT_COLOR.muted});
    rows.forEach((row,rowIndex)=>{
      const y=bodyY+rowIndex*rowH;
      if(row.kind==='ws'){
        slide.addShape('rect',{x:nameX,y:y+.03,w:12.33,h:rowH-.06,fill:{color:PPT_COLOR.grey2},line:{transparency:100}});
        pptText(slide,pptBoundText(`${row.name}${row.continued?' (continued)':''}`.toUpperCase(),timeX-nameX-.2,PPT_TYPE.caption,true),nameX+.1,y,timeX-nameX-.2,rowH,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,charSpacing:.5,objectName:`workstream-header:${row.wsId}`});
        if(!row.continued)pptText(slide,fmtMoneyShort(row.value),valueX,y,valueW,rowH,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.muted,align:'right'});
        return;
      }
      const it=row.it,status=normStatus(it.status),type=normValueType(it.valueType),value=itemValue(it);
      const realized=Math.max(0,totalRealizedItemValue(it,exportReportingDate()));
      const pillW=pptTextWidthIn(status,PPT_TYPE.caption,true)+.18,nameRoom=timeX-nameX-pillW-.24;
      const showOwner=!isOwnerView&&it.owner;
      const name=pptBoundText(it.name||'Untitled initiative',nameRoom,PPT_TYPE.body,true);
      pptText(slide,name,nameX,showOwner?y+.01:y,nameRoom,showOwner?.23:rowH,PPT_TYPE.body,{bold:true,objectName:`initiative-label:${it.id}`,color:status==='Cancelled'?PPT_COLOR.muted:PPT_COLOR.ink});
      if(showOwner)pptText(slide,pptBoundText(it.owner,nameRoom,PPT_TYPE.caption),nameX,y+.24,nameRoom,.16,PPT_TYPE.caption,{color:PPT_COLOR.muted});
      addPptStatusPill(slide,status,timeX-pillW-.12,y+(rowH-.22)/2,`initiative-status:${it.id}`);
      pptText(slide,isIncludedInTotals(it)?fmtMoneyShort(value):`(${fmtMoneyShort(value)})`,valueX,y,valueW,rowH,PPT_TYPE.body,{align:'right',color:isIncludedInTotals(it)?PPT_COLOR.ink:PPT_COLOR.muted,objectName:`initiative-value:${it.id}`});
      addPptSafeLine(slide,nameX,y+rowH,12.83,y+rowH,PPT_COLOR.hair,.4);
      if(!it.start){pptText(slide,'Undated',timeX+.08,y,1.4,rowH,PPT_TYPE.caption,{italic:true,color:PPT_COLOR.muted,objectName:`initiative-undated:${it.id}`});return;}
      const cancelled=status==='Cancelled';
      const [base,dark]=cancelled?[PPT_COLOR.grey1,PPT_COLOR.grey1]:type==='Avoidance'?[PPT_COLOR.avoidance,PPT_COLOR.avoidanceDark]:[PPT_COLOR.savings,PPT_COLOR.savingsDark];
      const by=y+(rowH-.2)/2;
      if(it.milestone){
        const mx=X(it.start);
        slide.addShape('diamond',{x:mx-.1,y:by-.01,w:.2,h:.22,fill:{color:dark},line:{color:isRiskStatus(status)?PPT_COLOR.risk:dark,width:isRiskStatus(status)?1.5:.5},objectName:`initiative-bar:${it.id}`});
        return;
      }
      const sx=X(it.start),ex=X(addDays(it.end||it.start,1)),bw=Math.max(.04,ex-sx),ratio=!cancelled&&value?Math.min(1,realized/value):0;
      slide.addShape('roundRect',{x:sx,y:by,w:bw,h:.2,rectRadius:.05,fill:{color:base},line:{color:isRiskStatus(status)?PPT_COLOR.risk:base,width:isRiskStatus(status)?1.25:.5},objectName:`initiative-bar:${it.id}`});
      if(ratio>0)slide.addShape('roundRect',{x:sx,y:by,w:Math.max(.04,bw*ratio),h:.2,rectRadius:.05,fill:{color:dark},line:{color:dark,width:.5},objectName:`initiative-realized:${it.id}`});
      // Overlay baseline slip indicator (+Nd) when end date moved past frozen baseline
      const bDate=baseDates.get(it.id);
      if(!cancelled&&bDate?.end&&it.end&&it.end>bDate.end){
        const slipDays=Math.round((it.end-bDate.end)/MS_DAY);
        if(slipDays>0){
          const bx=X(addDays(bDate.end,1));
          if(bx>=timeX&&bx<ex)addPptSafeLine(slide,bx,by-.03,bx,by+.23,PPT_COLOR.risk,1,{dashType:'dash'});
          const badge=`+${slipDays}d`,badgeW=pptTextWidthIn(badge,PPT_TYPE.caption,true)+.08;
          if(ex+badgeW+.08<=timeX+timeW)pptText(slide,badge,ex+.05,y,badgeW,rowH,PPT_TYPE.caption,{bold:true,color:PPT_COLOR.risk,objectName:`initiative-slip:${it.id}`});
        }
      }
    });
    // Legend sits cleanly on y=6.42 above pageLabel (y=6.68) so multi-page pillars never collide in any font.
    pptLegend(slide,[[PPT_COLOR.savings,'Savings planned'],[PPT_COLOR.savingsDark,'Savings realized'],[PPT_COLOR.avoidance,'Avoidance planned'],[PPT_COLOR.avoidanceDark,'Avoidance realized'],[PPT_COLOR.risk,'Amber outline = at risk or blocked'],['EEF0F3','Pill = status'],[PPT_COLOR.ink,'Milestone','diamond']],6.42,.5,.26);
    const items=rows.filter(r=>r.kind==='item').map(r=>r.it);
    pptTalkingPoints(slide,[
      pageTitle,
      items.filter(it=>isRiskStatus(it.status)).length?`Flagged on this page: ${items.filter(it=>isRiskStatus(it.status)).map(it=>`${it.name} (${normStatus(it.status)})`).join('; ')}.`:'All initiatives on this page are currently clear of risk flags.'
    ]);
    pptAddFullNameNotes(slide,[p.name,...rows.filter(r=>r.kind==='ws').map(r=>r.name)]);pptItemNotes(slide,items);
  });
}
function addPptRoadmapSlides(pptx){
  const allGroups=pptRoadmapGroups(),nonEmpty=allGroups.filter(g=>g.items.length);
  const groups=nonEmpty.length?nonEmpty:allGroups.slice(0,1);
  const axis=pptPillarAxis(S.items),baseDates=pptBaselineDateMap();
  groups.forEach((group,index)=>addPptPillarSlide(pptx,group.p,index,groups.length,{...group,axis,baseDates}));
}

/* ---------- deck assembly (Pyramid Principle + Audience Presets) ---------- */
function addCurrentPptView(pptx){
  if(S.tab==='register')addPptInitiativeRegister(pptx);
  else if(S.tab==='exec')addPptExecutiveSummarySlide(pptx);
  else if(S.tab==='rollup')addPptPortfolioRollupSlide(pptx);
  else if(S.tab==='proj')addPptProjectionSlide(pptx);
  else if(S.tab==='stack')addPptStackedSlide(pptx);
  else addPptRoadmapSlides(pptx);
}
function addFullDeck(pptx){
  const prefs=exportPrefs(),preset=prefs.preset;
  // Executive front-half shared by all presets: Cover → Exec Summary → Health & Economics → Decisions → Since Last Review
  addPptTitleSlide(pptx);
  addPptExecutiveSummarySlide(pptx);
  addPptPortfolioHealthSlide(pptx);
  addPptDecisionsSlide(pptx);
  if(prefs.sinceReview)addPptSinceReviewSlide(pptx);
  if(preset==='board'){
    addPptBridgeSlide(pptx);
    addPptProjectionSlide(pptx);
    addPptPortfolioRollupSlide(pptx);
    return;
  }
  addPptBridgeSlide(pptx);
  addPptPortfolioRollupSlide(pptx);
  addPptProjectionSlide(pptx);
  addPptStackedSlide(pptx);
  addPptScenarioComparisonSlide(pptx);
  if(preset==='steerco'){
    addPptAppendixDividerSlide(pptx,'Appendix: Pillar Roadmaps','Initiative-level delivery schedules, status, and realized progress');
    addPptRoadmapSlides(pptx);
  }else{
    addPptRoadmapSlides(pptx);
  }
  if(prefs.includeRegister){
    addPptAppendixDividerSlide(pptx,'Appendix: Initiative Register','Complete portfolio register in exact dollars for finance & audit reference');
    addPptInitiativeRegister(pptx);
  }
}
/* Filtered exports run every slide on the filtered initiatives (and the filtered pillar & baseline). Goal comparisons
   are suppressed because a portfolio goal does not apply to a subset. State is restored afterwards. */
function withExportScope(run){
  if(!exportFiltered())return run();
  const saved={items:S.items,structure:S.structure,goal:S.projectionTarget,stretch:S.stretchGoal,baseline:S.baseline};
  const keep=new Set(filteredItems().map(it=>it.id));
  S.items=S.items.filter(it=>keep.has(it.id));
  if(S.filters.pillarId)S.structure=S.structure.filter(p=>p.id===S.filters.pillarId);
  if(S.baseline&&Array.isArray(S.baseline.items)){
    const f=S.filters,q=String(f.q||'').trim().toLowerCase();
    const matchBaseline=it=>{
      if(keep.has(it.id))return true;
      if(f.pillarId&&it.pillarId!==f.pillarId)return false;
      if(f.owner&&(it.owner||'')!==f.owner)return false;
      if(f.status&&normStatus(it.status)!==f.status)return false;
      if(f.valueType&&normValueType(it.valueType)!==f.valueType)return false;
      if(q&&!String(it.name||'').toLowerCase().includes(q)&&!String(it.owner||'').toLowerCase().includes(q))return false;
      return true;
    };
    S.baseline={...S.baseline,items:S.baseline.items.filter(matchBaseline)};
  }
  S.projectionTarget='';S.stretchGoal='';
  try{return run();}finally{S.items=saved.items;S.structure=saved.structure;S.projectionTarget=saved.goal;S.stretchGoal=saved.stretch;S.baseline=saved.baseline;}
}
/* OOXML post-write corrections (vendored PptxGenJS 4.0.1 remains unmodified):
   1. Remove [Content_Types].xml overrides for slideMaster parts PptxGenJS never writes.
   2. Name title placeholders "slide-title" (PptxGenJS ignores objectName on placeholders).
   3. Clean chart XML: suppress data labels on transparent "Base" waterfall series, switch data label ink to dark
      on light waterfall bars, strip empty <c:pt><c:v></c:v></c:pt> entries for halted series (Realized at as-of),
      and fix stray trailing apostrophes in embedded xlsx table ranges (ref="A1:C4'"). */
async function repairChartWorkbooks(buffer){
  const zip=await JSZip.loadAsync(buffer);
  const types=await zip.file('[Content_Types].xml').async('string');
  const cleaned=types.replace(/<Override\s+PartName="\/([^"]+)"[^>]*\/>/g,(tag,part)=>zip.file(part)?tag:'');
  if(cleaned!==types)zip.file('[Content_Types].xml',cleaned);
  for(const name of Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n))){
    const xml=await zip.file(name).async('string');
    const named=xml.replace(/(<p:cNvPr id="\d+" name=")[^"]*("><\/p:cNvPr><p:cNvSpPr\/><p:nvPr><p:ph\s+idx="\d+"\s+type="title")/g,'$1slide-title$2');
    if(named!==xml)zip.file(name,named);
  }
  for(const name of Object.keys(zip.files).filter(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n))){
    let xml=await zip.file(name).async('string'),orig=xml;
    // Strip empty cached points (halted Realized line after as-of) for strict OOXML compliance.
    xml=xml.replace(/<c:pt idx="\d+"><c:v><\/c:v><\/c:pt>/g,'');
    // For waterfall Base series, hide data labels; for light waterfall bars, use dark ink labels.
    xml=xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g,ser=>{
      if(/<c:v>Base<\/c:v>/.test(ser))return ser.replace(/<c:showVal val="1"\/>/g,'<c:showVal val="0"/>');
      if(/<c:v>(?:Proposed remaining|Gap to goal)<\/c:v>/.test(ser))return ser.replace(/(<c:dLbls>[\s\S]*?<a:srgbClr val=")FFFFFF("\/>[\s\S]*?<\/c:dLbls>)/,'$11D1D1F$2');
      return ser;
    });
    if(xml!==orig)zip.file(name,xml);
  }
  const books=Object.keys(zip.files).filter(name=>/^ppt\/embeddings\/[^/]+\.xlsx$/.test(name));
  for(const name of books){
    const book=await JSZip.loadAsync(await zip.file(name).async('arraybuffer'));
    for(const table of Object.keys(book.files).filter(n=>/^xl\/tables\/table\d+\.xml$/.test(n))){
      const xml=await book.file(table).async('string'),fixed=xml.replace(/ref="([A-Z]+\d+:[A-Z]+\d+)'"/g,'ref="$1"');
      if(fixed!==xml)book.file(table,fixed);
    }
    for(const sheet of Object.keys(book.files).filter(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n))){
      const xml=await book.file(sheet).async('string'),fixed=xml.replace(/<c r="([A-Z]+\d+)"><v><\/v><\/c>/g,'<c r="$1"/>');
      if(fixed!==xml)book.file(sheet,fixed);
    }
    zip.file(name,await book.generateAsync({type:'arraybuffer',compression:'DEFLATE'}));
  }
  return zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
}
let PPTX_LOADING=null;
function loadPptxRuntime(){
  if(typeof PptxGenJS==='function')return Promise.resolve();
  if(PPTX_LOADING)return PPTX_LOADING;
  const src=$('pptRuntime')?.content.querySelector('script')?.getAttribute('src')||'vendor/pptxgen.bundle.js';
  PPTX_LOADING=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=src;
    script.onload=()=>typeof PptxGenJS==='function'?resolve():reject(new Error('The PowerPoint writer did not initialize.'));
    script.onerror=()=>{PPTX_LOADING=null;script.remove();reject(new Error('The offline PowerPoint writer (vendor/pptxgen.bundle.js) could not be loaded. Keep the vendor folder next to index.html.'));};
    document.head.appendChild(script);
  });
  return PPTX_LOADING;
}
async function exportPowerPoint(scopeOverride){
  const btn=$('pptBtn'),scope=exportScopeValue(typeof scopeOverride==='string'?scopeOverride:null); btn.disabled=true;
  try{ await loadPptxRuntime(); }catch(error){ btn.disabled=false; showToast(error.message); return; }
  PPT_EXPORT_CONTEXT=buildExportContext(scope); PPT_SLIDES=[];
  try{ const pptx=new PptxGenJS(); pptx.layout='LAYOUT_WIDE'; pptx.theme={headFontFace:pptFont(),bodyFontFace:pptFont(),lang:'en-US'};
    pptx.author=PPT_EXPORT_CONTEXT.author||'Roadmap Studio';
    if(PPT_EXPORT_CONTEXT.org)pptx.company=PPT_EXPORT_CONTEXT.org;
    pptx.subject=`${PPT_EXPORT_CONTEXT.scopeLabel} · ${PPT_EXPORT_CONTEXT.scenario}`;
    pptx.title=S.fileName||DEFAULT_PROJECT_NAME;
    definePptMasters(pptx,PPT_EXPORT_CONTEXT);
    withExportScope(()=>{ if(scope==='current')addCurrentPptView(pptx); else addFullDeck(pptx); });
    pptFlushNotes(PPT_SLIDES);
    const blob=await repairChartWorkbooks(await pptx.write({outputType:'arraybuffer'})); dl(blob,exportFileName(scope==='current'?exportViewLabel():'Deck','pptx'));
  }catch(e){ console.error(e); showToast('PowerPoint export failed. '+(e?.message||'')); } finally{ PPT_EXPORT_CONTEXT=null;PPT_SLIDES=[];btn.disabled=false; } }
$('pptBtn').onclick=()=>exportPowerPoint();

/* ============ PRESENT (multi-view executive presentation mode) ============ */
const PRESENT_TABS=['exec','rollup','proj','stack','road'];
function presentationContextElement(){
  let el=$('presentationContext'); if(el)return el;
  el=document.createElement('div');el.id='presentationContext';el.className='presentation-context';el.setAttribute('role','status');
  Object.assign(el.style,{position:'fixed',top:'16px',left:'20px',right:'220px',zIndex:'61',display:'none',padding:'10px 14px',borderRadius:'8px',fontSize:'14px',fontWeight:'600',boxShadow:'0 3px 18px rgba(0,0,0,.1)'});
  document.body.appendChild(el);return el;
}
function updatePresentationContext(){
  const el=presentationContextElement(),c=buildExportContext('current'),dated=S.items.filter(it=>it.start),axis=pptPillarAxis(dated);
  const dark=!!S.dark;
  el.style.background=dark?'rgba(28,28,30,.94)':'rgba(251,251,253,.94)';
  el.style.color=dark?'#f5f5f7':'#1d1d1f';
  el.style.border=dark?'1px solid rgba(255,255,255,.14)':'1px solid rgba(0,0,0,.09)';
  const viewIdx=PRESENT_TABS.indexOf(S.tab),viewPos=viewIdx>=0?`${viewIdx+1}/${PRESENT_TABS.length} ${exportViewLabel(S.tab)}`:exportViewLabel(S.tab);
  el.textContent=`${viewPos} · ${c.project} · ${c.scenario} · As of ${fmtDate(c.asOf)} · ${c.baseline} · ${c.weighting} · Grouping: ${c.grouping}${S.tab==='road'?` · Timeline ${fmtDate(axis.start)} to ${fmtDate(addDays(axis.end,-1))}`:''}`;
  el.style.display=S.presenting?'block':'none';
}
function stepPresentationView(delta){
  if(!S.presenting)return;
  const idx=PRESENT_TABS.indexOf(S.tab);
  const next=PRESENT_TABS[((idx<0?0:idx)+delta+PRESENT_TABS.length)%PRESENT_TABS.length];
  setTab(next);
  updatePresentationContext();
}
$('presentBtn').onclick=()=>{ S.presenting=true; document.body.classList.add('presenting');
  document.body.classList.toggle('dark',S.dark);
  if(!PRESENT_TABS.includes(S.tab))setTab('road');
  const stage=document.querySelector('.stage');if(stage){stage.style.overflow='auto';stage.style.alignItems='flex-start';stage.style.justifyContent='flex-start';stage.style.paddingTop='64px';stage.style.height='100vh';stage.style.maxHeight='100vh';stage.style.minHeight='0';}
  updatePresentationContext();document.documentElement.requestFullscreen?.().catch(()=>{});if(S.tab==='road')renderTimeline();else renderAll(); };
$('exitPres').onclick=exitPres;
$('darkBtn').onclick=()=>{ S.dark=!S.dark; document.body.classList.toggle('dark',S.dark); $('darkBtn').textContent=S.dark?'Light':'Dark'; if(S.tab==='road')renderTimeline();else renderAll();updatePresentationContext(); };
function exitPres(){ S.presenting=false; document.body.classList.remove('presenting','dark');
  if(document.fullscreenElement)document.exitFullscreen?.(); const box=$('tlBox'),stage=document.querySelector('.stage');if(box){box.style.transform='';box.style.width='';}
  if(stage){stage.style.overflow='';stage.style.alignItems='';stage.style.justifyContent='';stage.style.paddingTop='';stage.style.height='';stage.style.maxHeight='';stage.style.minHeight='';}presentationContextElement().style.display='none';renderAll(); }
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&S.presenting)exitPres();});
document.addEventListener('keydown',e=>{if(!S.presenting)return;
  if(e.key==='Escape')exitPres();
  else if(e.key==='ArrowRight'&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||'')){e.preventDefault();stepPresentationView(1);}
  else if(e.key==='ArrowLeft'&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||'')){e.preventDefault();stepPresentationView(-1);}
  else if(e.key==='PageDown'||e.key==='PageUp'){e.preventDefault();const stage=document.querySelector('.stage'),direction=e.key==='PageDown'?1:-1;stage?.scrollBy({top:direction*stage.clientHeight*.82,behavior:'smooth'});}});
function fitPresentation(){ if(!S.presenting)return; const el=$('tlSvg'); if(!el)return;
  const w=el.width.baseVal.value,box=$('tlBox');box.style.transformOrigin='top left';box.style.transform='none';box.style.width=w+'px';updatePresentationContext(); }
