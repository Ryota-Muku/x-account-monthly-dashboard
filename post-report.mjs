import {esc,num,bars,donut} from './charts.mjs';
import {analysisContent,competitorContent} from './report-content.mjs';
export function postReportHTML(r){
 const t=r.postTotals;
 return `<div class="takeaways"><p><span>結果</span>取得した${r.postCount}投稿の累積成績。対象はCSV記載の投稿日 ${esc(r.start)}〜${esc(r.end)}。</p><p><span>注意</span>投稿別分析のみ。日別指標はXの50フォロワー制限で取得不可。期間内の活動合計・前期間比ではありません。</p><p><span>行動</span>${esc(r.nextAction)}</p></div>
 <div class="kpis">${[['取得投稿数',r.postCount],['投稿の累積表示',t.impressions],['投稿の累積保存',t.bookmarks],['投稿経由フォロー',t.follows]].map(([label,value])=>`<article class="kpi"><h3>${label}</h3><div class="value">${num(value)}</div><p class="micro">${label==='取得投稿数'?'返信等を含むCSV取得範囲':'取得時点・対象投稿の合計'}</p></article>`).join('')}</div>
 <nav class="report-jumps" aria-label="レポート内移動"><a href="#report-analysis">考察・投稿提案 ↓</a><a href="#report-competitors">同期間の競合 ↓</a></nav>
 <div class="chart-grid"><section class="chart-panel"><div class="chart-heading"><h3>保存上位5投稿</h3><select id="rankMetric" aria-label="投稿ランキングの指標"><option value="bookmarks">保存</option><option value="follows">フォロー</option><option value="impressions">表示</option></select></div><div id="rankChart">${bars(r.topPosts,'bookmarks','保存')}</div></section>
 <section class="chart-panel"><h3>取得投稿の反応の内訳</h3>${donut(t)}<p class="micro">取得投稿のいいね・保存・リポスト・返信の累積件数。人数ではありません。</p></section>
 <section class="chart-panel"><h3>日別の活動・前期間比較</h3><p>取得不可</p><p class="micro">日別表示・日別保存・アカウントのフォロー純増は不明。投稿の累積値から日別活動や増減率を作りません。</p></section></div>
 <div id="report-analysis">${analysisContent(r)}</div><div id="report-competitors">${competitorContent(r)||'<section class="editorial-section"><h2>同期間の競合</h2><p>この期間の採用条件を確認できた事例は未登録です。</p></section>'}</div>
 <details class="analysis-detail"><summary>取得範囲・集計条件・根拠</summary><p>${esc(r.sourceLimitations)}</p>${r.notes.map(n=>`<p>${esc(n)}</p>`).join('')}<p>日付だけのCSVは記載日を保持。投稿日時のJST変換は行っていません。全投稿の網羅・同経過時間での成績比較は保証しません。</p></details>`;
}
export function renderPostReport(r){
 document.getElementById('reportMeta').textContent=`${r.start} 〜 ${r.end} · 投稿別分析（部分取得） · ${r.postCount}投稿 · 取得 ${new Date(r.acquiredAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})} JST`;
 document.getElementById('publishedBody').innerHTML=postReportHTML(r);
 const select=document.getElementById('rankMetric');select.addEventListener('change',()=>{document.getElementById('rankChart').innerHTML=bars(r.topPosts,select.value,select.selectedOptions[0].textContent);});
}
