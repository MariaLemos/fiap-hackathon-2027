// Emit only reviewed structural diagnostics when axe finds violations.
// Never log HTML, accessible names, CSS selectors containing data, or fixture values.
const ids=new Set(['task-category-selector','task-difficulty-selector','task-date-toggle','task-time-toggle','task-repeat-toggle','task-customize','task-save-submit','group-template-customize','task-quick-form','group-template-editor']);
const tags=new Set(['button','span','div','input','a','label','main','section','h1','h2','h3','p','img','svg','select','textarea']);
const impacts=new Set(['minor','moderate','serious','critical']);
export function reportSafeAxe(violations){
 if(!violations.length)return;
 const details=violations.map(v=>({rule:/^[a-z0-9-]{1,64}$/.test(v.id)?v.id:'unknown',impact:impacts.has(v.impact)?v.impact:'unknown',count:v.nodes.length,nodes:v.nodes.map(node=>{
  const html=typeof node.html==='string'?node.html:'',tag=html.match(/^<([a-z][a-z0-9-]{0,30})\b/i)?.[1]?.toLowerCase();
  const candidates=[html.match(/data-testid=["']([^"']+)["']/)?.[1],...node.target.flatMap(target=>typeof target==='string'?[target.match(/data-testid=["']([^"']+)["']/)?.[1]]:[])];
  const testID=candidates.find(id=>ids.has(id));
  return {tag:tags.has(tag)?tag:'unknown',...(testID?{testID}:{})};
 })}));
 throw new Error('Axe violations (safe metadata): '+JSON.stringify(details));
}
