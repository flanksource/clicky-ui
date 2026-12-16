import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,yo as r}from"./icons-BQ7jqd-k.js";import{n as i,t as a}from"./MonacoProvider-CuasA_DE.js";import{c as o,i as s,n as c,o as l,r as u,t as d}from"./ExpressionPlayground-CmyWy1Yv.js";function f(){return new Worker(new URL(`/clicky-ui/storybook/pr-172/assets/editor.worker-BlfIGhym.js`,``+import.meta.url),{type:`module`})}async function p({source:e,input:t}){let n=performance.now(),r=Object.fromEntries((t??``).split(`
`).map(e=>e.split(`:`).map(e=>e.trim())).filter(([e,t])=>e&&t)),i=e.split(`+`).map(e=>e.trim()),a=i.find(e=>!(e in r));if(a)return{result:``,durationMs:performance.now()-n,error:{message:`"${a}" is not in the input`,line:1,column:e.indexOf(a)+1}};let o=i.reduce((e,t)=>e+Number(r[t]),0),s={subtotal:Number(r.subtotal??0),tax:Number(r.tax??0),sum:o};return{result:String(o),value:s,type:`number`,durationMs:performance.now()-n}}var m,h,g,_,v,y,b,x;function S(){return(S=e((()=>{n(),i(),l(),c(),s(),m=t(),h={id:`formula`,label:`Formula`,icon:r,section:`Formulas`,editorLanguage:`story-formula`,evalLanguage:`formula`,description:`A host formula language evaluated in the browser`,editorRows:3,evaluate:p,registerEditorLanguage:e=>{e.languages.getLanguages().some(e=>e.id===`story-formula`)||(e.languages.register({id:`story-formula`}),e.languages.setMonarchTokensProvider(`story-formula`,{tokenizer:{root:[[/\b(subtotal|tax|total)\b/,`variable`],[/\d+/,`number`],[/\+/,`operator`]]}}))}},g={id:`breakdown`,label:`Breakdown`,visible:e=>e.id===`formula`,render:({evaluator:e})=>{let t=e.response?.value;return t?(0,m.jsxs)(`dl`,{className:`grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 p-4 text-sm`,children:[(0,m.jsx)(`dt`,{className:`text-muted-foreground`,children:`Subtotal`}),(0,m.jsx)(`dd`,{children:t.subtotal}),(0,m.jsx)(`dt`,{className:`text-muted-foreground`,children:`Tax`}),(0,m.jsx)(`dd`,{children:t.tax}),(0,m.jsx)(`dt`,{className:`font-medium`,children:`Sum`}),(0,m.jsx)(`dd`,{className:`font-medium`,children:t.sum})]}):(0,m.jsx)(`p`,{className:`p-4 text-sm text-muted-foreground`,children:`Run the formula to see its breakdown.`})}},_={title:`Expressions/ExpressionPlayground extension`,component:d,tags:[`autodocs`,`browser`],parameters:{layout:`fullscreen`,docs:{description:{component:"A host language beside the packaged ones: `PlaygroundLanguage.evaluate` runs it, `registerEditorLanguage` teaches Monaco its syntax, `renderResult` replaces the Result body and `tabs` adds output tabs. The packaged CEL and Go template languages keep working unchanged."}}},decorators:[e=>(0,m.jsx)(a,{getWorker:f,children:(0,m.jsx)(`div`,{className:`h-[34rem]`,children:(0,m.jsx)(e,{})})})]},v={examples:[],spec:o,executionMode:`automatic`},y={args:{...v,languages:[h],defaultValue:{language:`formula`,source:`subtotal + tax`,input:`subtotal: 120
tax: 24`},renderResult:({evaluator:e,defaultResult:t})=>{let n=e.response?.value?.sum;return(0,m.jsxs)(`div`,{className:`flex h-full flex-col`,children:[n===void 0?null:(0,m.jsx)(`div`,{className:`border-b border-border px-4 py-3 text-2xl font-semibold tabular-nums`,children:n.toFixed(2)}),(0,m.jsx)(`div`,{className:`min-h-0 flex-1`,children:t})]})},tabs:[g]}},b={args:{...v,languages:[h,...u.slice(0,1)],evaluate:async({source:e})=>({result:`host evaluated: ${e}`,durationMs:1}),defaultValue:{language:`formula`,source:`subtotal + tax`,input:`subtotal: 120
tax: 24`},tabs:[g]}},x=[`HostLanguage`,`MixedWithPackagedLanguages`],y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    ...common,
    languages: [formula],
    defaultValue: {
      language: "formula",
      source: "subtotal + tax",
      input: "subtotal: 120\\ntax: 24"
    },
    renderResult: ({
      evaluator,
      defaultResult
    }) => {
      const sum = (evaluator.response?.value as {
        sum?: number;
      } | undefined)?.sum;
      return <div className="flex h-full flex-col">
          {sum !== undefined ? <div className="border-b border-border px-4 py-3 text-2xl font-semibold tabular-nums">{sum.toFixed(2)}</div> : null}
          <div className="min-h-0 flex-1">{defaultResult}</div>
        </div>;
    },
    tabs: [breakdownTab]
  }
}`,...y.parameters?.docs?.source},description:{story:`A host language with its own evaluator, result renderer and extra tab.`,...y.parameters?.docs?.description}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    ...common,
    languages: [formula, ...LANGUAGES.slice(0, 1)],
    evaluate: async ({
      source
    }) => ({
      result: \`host evaluated: \${source}\`,
      durationMs: 1
    }),
    defaultValue: {
      language: "formula",
      source: "subtotal + tax",
      input: "subtotal: 120\\ntax: 24"
    },
    tabs: [breakdownTab]
  }
}`,...b.parameters?.docs?.source},description:{story:`The host language next to the packaged CEL and Go template ones, each with its evaluator.`,...b.parameters?.docs?.description}}}})))()}S();export{y as HostLanguage,b as MixedWithPackagedLanguages,x as __namedExportsOrder,_ as default};