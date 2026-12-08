import {checkedAccount} from '../accounts.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {importCSV,mergeRows,shift} from '../analytics.mjs';
const [kind,start,end,dailyFile,postFile,notesFile,acquiredAt,accountArg]=process.argv.slice(2);
if(!['weekly','monthly'].includes(kind)||![start,end].every(v=>/^\d{4}-\d{2}-\d{2}$/.test(v||''))||start>end||!acquiredAt||!Number.isFinite(Date.parse(acquiredAt)))throw Error('Usage: node scripts/publish-report.mjs weekly|monthly START END DAILY.csv POSTS.csv NOTES.json ACQUIRED_AT_ISO [muku_sns|mukuax]');
const account=checkedAccount(accountArg);
const contentOnly=dailyFile==='--content-only';
const daily=contentOnly?{type:'daily',data:[]}:importCSV(fs.readFileSync(dailyFile,'utf8'),account), posts=importCSV(fs.readFileSync(postFile,'utf8'),account);
if(daily.type!=='daily'||posts.type!=='post')throw Error('Wrong CSV types');
const selected=x=>mergeRows([],x).filter(r=>r.date>=start&&r.date<=end);
const days=selected(daily.data), rows=selected(posts.data);
if(!days.length&&!contentOnly)throw Error('No daily rows in target period');
if(contentOnly&&!rows.length)throw Error('No post rows in target period');
const expectedDays=Math.round((Date.parse(end)-Date.parse(start))/86400000)+1;
const acquiredDay=new Date(Date.parse(acquiredAt)+9*3600000).toISOString().slice(0,10);
const keys=['impressions','engagements','bookmarks','follows','unfollows','profile','likes','replies','reposts'];
const sum=rs=>Object.fromEntries(keys.map(k=>[k,rs.length&&rs.every(r=>r[k]!=null)?rs.reduce((n,r)=>n+r[k],0):null]));
const totals=sum(days);
const postTotals=sum(rows);
const priorEnd=shift(start,-1);
const priorStart=kind==='monthly'?priorEnd.slice(0,7)+'-01':shift(start,-expectedDays);
const priorRows=mergeRows([],daily.data).filter(r=>r.date>=priorStart&&r.date<=priorEnd);
const priorExpected=Math.round((Date.parse(priorEnd)-Date.parse(priorStart))/86400000)+1;
const previous=priorRows.length===priorExpected?{start:priorStart,end:priorEnd,days:priorExpected,totals:sum(priorRows)}:null;
const dailySeries=Array.from({length:expectedDays},(_,i)=>{const date=shift(start,i),r=days.find(r=>r.date===date);return {date,...Object.fromEntries(keys.map(k=>[k,r?.[k]??null]))};});

const inputNotes=JSON.parse(fs.readFileSync(notesFile,'utf8'));
const notes=Array.isArray(inputNotes)?inputNotes:inputNotes.notes;
const nextAction=typeof inputNotes.nextAction==='string'?inputNotes.nextAction:'上位投稿の型を1本再現し、保存とフォローで検証する。';
if(!Array.isArray(notes)||!notes.every(n=>typeof n==='string'))throw Error('Notes must be string[]');
const calendarEnd=kind==='monthly'?new Date(Date.UTC(Number(start.slice(0,4)),Number(start.slice(5,7)),0)).toISOString().slice(0,10):end;
const ongoingMonth=kind==='monthly'&&end<calendarEnd;
const calendarExpectedDays=kind==='monthly'?Number(calendarEnd.slice(8)):expectedDays;
// Interim months use an explicitly labelled equal-day comparison, never a partial/full-month ratio.
const matchedEnd=shift(priorStart,expectedDays-1);
const matchedRows=mergeRows([],daily.data).filter(r=>r.date>=priorStart&&r.date<=matchedEnd);
const matchedComparison=ongoingMonth&&matchedEnd<=priorEnd&&matchedRows.length===expectedDays?{start:priorStart,end:matchedEnd,days:expectedDays,totals:sum(matchedRows)}:null;
const insights=inputNotes.insights??null;
if(insights){
 for(const k of ['observations','hypotheses','experiments']){
  if(!Array.isArray(insights[k])||!insights[k].every(x=>typeof x.title==='string'&&typeof x.detail==='string'&&(!x.sources||x.sources.every(u=>/^https:\/\/x\.com\/[A-Za-z0-9_]+\/status\/\d+$/.test(u)))))throw Error('Invalid insights '+k);
 }
}
const competitorResearch=inputNotes.competitorResearch??null;
if(competitorResearch){
 if(!Array.isArray(competitorResearch.examples)||!competitorResearch.examples.every(x=>/^https:\/\/x\.com\/[A-Za-z0-9_]+\/status\/\d+$/.test(x.url)&&x.date>=start&&x.date<=end&&typeof x.summary==='string'&&Number.isFinite(Date.parse(x.observedAt))&&['views','likes','bookmarks'].every(k=>x[k]==null||(Number.isFinite(x[k])&&x[k]>=0))))throw Error('Invalid competitor examples');
 if(new Set(competitorResearch.examples.map(x=>x.url)).size!==competitorResearch.examples.length)throw Error('Duplicate competitor URLs');
}
const id=`${account==='muku_sns'?'':account+'-'}${kind}-${start}`;
const result={id,kind,account,start,end,measurementBasis:contentOnly?'post-cohort':'daily-activity',contentOnly,postTotals:contentOnly?postTotals:null,sourceLimitations:contentOnly?(inputNotes.sourceLimitations||'日別指標未取得。投稿別CSVの取得範囲・取得時点の累積値。期間内活動・全投稿の網羅・同経過時間の比較は保証しません。'):null,calendarEnd,calendarExpectedDays,acquiredAt,days:days.length,expectedDays,provisional:ongoingMonth||end>=acquiredDay||days.length!==expectedDays,totals,previous,matchedComparison,dailySeries,nextAction,notes,insights,competitorResearch,postCount:rows.length,topPosts:rows.sort((a,b)=>(b.bookmarks??-1)-(a.bookmarks??-1)).slice(0,5).map(r=>({date:r.date,text:r.text.slice(0,220),url:r.url,impressions:r.impressions,bookmarks:r.bookmarks,follows:r.follows,likes:r.likes,replies:r.replies,reposts:r.reposts}))};
const dir=fileURLToPath(new URL('../reports/',import.meta.url));fs.mkdirSync(dir,{recursive:true});
const existingFile=path.join(dir,id+'.json');
if(contentOnly&&fs.existsSync(existingFile)){
 const existing=JSON.parse(fs.readFileSync(existingFile,'utf8'));
 if(!existing.contentOnly&&existing.days>0)throw Error('Preserve existing daily-activity report; refusing content-only downgrade');
}
const manifestPath=path.join(dir,'index.json');
let manifest=fs.existsSync(manifestPath)?JSON.parse(fs.readFileSync(manifestPath,'utf8')):[];
manifest=manifest.filter(r=>r.id!==id);manifest.push({id,account,kind,start,end,provisional:result.provisional});manifest.sort((a,b)=>b.start.localeCompare(a.start));
fs.writeFileSync(path.join(dir,id+'.json'),JSON.stringify(result,null,2)+'\n');fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({id,days:days.length,postCount:rows.length,provisional:result.provisional}));
