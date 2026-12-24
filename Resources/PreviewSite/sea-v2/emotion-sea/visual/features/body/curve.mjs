// The chart consumes supplied history; no samples or thresholds are invented.
export function curveGeometry(curve,hours){
 const rows=(curve?.samples??[]).filter(row=>Number.isFinite(Date.parse(row.at))&&Number.isFinite(row.missing)&&Number.isFinite(row.anxiety));
 const until=Number.isFinite(Date.parse(curve?.until))?Date.parse(curve.until):Math.max(...rows.map(row=>Date.parse(row.at)));
 const samples=rows.filter(row=>Date.parse(row.at)>=until-Number(hours)*3600000&&Date.parse(row.at)<=until).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 if(!samples.length)return {samples,missing:'',anxiety:'',threshold:null,events:[]};
 const max=Math.max(1,...samples.flatMap(row=>[row.missing,row.anxiety]),Number.isFinite(curve.threshold)?curve.threshold:0),start=until-Number(hours)*3600000;
 const x=row=>5+(Date.parse(row.at)-start)/(Number(hours)*3600000)*390,y=value=>95-value/max*85;
 const path=key=>samples.map((row,index)=>(index?'L':'M')+x(row).toFixed(2)+' '+y(row[key]).toFixed(2)).join(' ');
 return {samples,missing:path('missing'),anxiety:path('anxiety'),threshold:Number.isFinite(curve.threshold)?y(curve.threshold):null,events:samples.filter(row=>row.userSpoke===true).map(row=>({x:x(row),y:y(row.missing)}))};
}
