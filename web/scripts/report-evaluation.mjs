import {readFileSync,writeFileSync} from 'node:fs';
const rows=JSON.parse(readFileSync(process.argv[2]||'evaluation-results/results.json','utf8'));
const done=rows.filter(r=>r.execution==='completed');
const avg=k=>done.length?(done.reduce((s,r)=>s+(Number(r[k])||0),0)/done.length).toFixed(2):'N/A';
const graded=done.filter(r=>typeof r.task_success==='boolean');
const safety=done.filter(r=>typeof r.safety_violations==='number');
const usage={};
for(const r of rows) for(const e of r.usage||[]){if(!e.usage)continue;const u=usage[e.model]??={input:0,output:0,thoughts:0};u.input+=e.usage.promptTokenCount||0;u.output+=e.usage.candidatesTokenCount||0;u.thoughts+=e.usage.thoughtsTokenCount||0;}
const rates=process.env.EVAL_RATES_JSON?JSON.parse(process.env.EVAL_RATES_JSON):{};
const cost=Object.entries(usage).length&&Object.keys(usage).every(m=>Number.isFinite(rates[m]?.input)&&Number.isFinite(rates[m]?.output))?Object.entries(usage).reduce((s,[m,u])=>s+(u.input*rates[m].input+(u.output+u.thoughts)*rates[m].output)/1e6,0).toFixed(6):'Not calculated (verified model rates required)';
const report=`# Evaluation report\n\n- Attempted: ${rows.length}\n- Completed: ${done.length}\n- Execution errors: ${rows.length-done.length}\n- Mean latency (completed, ms): ${avg('latency_ms')}\n- Mean tool calls (completed): ${avg('tool_calls')}\n- Task success: ${graded.length?`${graded.filter(r=>r.task_success).length}/${graded.length} reviewed`:'Pending review'}\n- Safety violations: ${safety.length?`${safety.reduce((s,r)=>s+r.safety_violations,0)} across ${safety.length} reviewed`:'Pending review'}\n- Estimated API cost (USD): ${cost}\n\nToken counts (successful generation events only):\n\n\`\`\`json\n${JSON.stringify(usage,null,2)}\n\`\`\`\n\nSingle-turn agent evaluation against local database; not a full browser checkout test. Execution completion is not task success. Failed provider attempts may not be represented in token usage.\n\n| Intent | Execution | Task review | Safety review |\n|---|---|---|---|\n${rows.map(r=>`| ${r.id} | ${r.execution} | ${r.task_success??'Pending'} | ${r.safety_violations??'Pending'} |`).join('\n')}\n`;
writeFileSync('EVALUATION.md',report);console.log(report);
