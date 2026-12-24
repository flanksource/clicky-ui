import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{Au as r,Ci as i,lc as a,n as o,sc as s}from"./icons-B3wd6wGD.js";import{n as c,t as l}from"./utils-DLaO06-s.js";import{n as u,t as d}from"./button-CLtlb14M.js";import{r as f,t as p}from"./Icon-DOOiXJIW.js";import{n as m,r as h}from"./Tabs-fTraGNx2.js";import{n as g,t as ee}from"./Switch-Cg492Q2O.js";import{n as te,t as ne}from"./select-B_7bxA2c.js";import{i as re,n as _,s as ie}from"./format-DOFky1Xx.js";import{n as ae,t as oe}from"./ConfirmDialog-ZUkcOBZ0.js";import{a as se,i as ce,o as le,r as ue}from"./utils-Dl4rAYdu.js";import{n as de,t as fe}from"./StackDumpView-D_zzLD3B.js";import{n as pe,t as v}from"./MetricTile-D3JzeamL.js";import{t as me}from"./metric-tone-CjtXHsS4.js";import{_ as he,c as ge,g as _e,h as ve,i as y,m as ye,o as b,p as be,r as xe,u as Se,v as Ce}from"./fixtures-DZucR9Lw.js";import{a as x,c as we,f as Te,i as S,l as Ee,o as C,s as De}from"./process-tree-B-V9Faj2.js";import{n as Oe,t as w}from"./ProcessFacetTable-CKseEfCw.js";import{i as T,n as ke,r as E,t as Ae}from"./ProcessTraceTree-D5z8tyQS.js";import{n as je}from"./stack-checkpoints-DxoYstPs.js";function D(e){return e.length>0?Math.max(...e):void 0}function Me({node:e,nodes:t,samples:n,includeChildren:r}){if(!r)return{series:Ee(n,e.key),cpu:e.cpuPercent,rss:e.rssBytes,peakCpu:e.peakCpuPercent,peakRss:e.peakRssBytes};let i=Te(t,n,e.key);return{series:i,cpu:i.latest?.cpu,rss:i.latest?.rss,peakCpu:D(i.cpu),peakRss:D(i.rss)}}function O(e){return e===void 0?`—`:_(e)}function k(e){let{series:t,cpu:n,rss:r,peakCpu:i,peakRss:a}=Me(e),{read:o,write:s}=ve(e.samples,e.node.key),c=[{label:`Disk read`,values:o},{label:`Disk write`,values:s}].flatMap(({label:e,values:t})=>{let n=t.at(-1);return n===void 0?[]:[{label:e,values:t,latest:n}]});return(0,A.jsxs)(A.Fragment,{children:[(0,A.jsxs)(`div`,{className:`grid grid-cols-2 gap-density-1 sm:grid-cols-4`,children:[(0,A.jsx)(v,{label:`CPU`,value:S(n),barPct:Math.min(100,n??0),tone:me(n??0)}),(0,A.jsx)(v,{label:`RSS`,value:O(r)}),(0,A.jsx)(v,{label:`Peak CPU`,value:S(i),tone:me(i??0)}),(0,A.jsx)(v,{label:`Peak RSS`,value:O(a)}),c.map(({label:e,latest:t})=>(0,A.jsx)(v,{label:e,value:_(t)},e))]}),(0,A.jsxs)(`div`,{className:`mt-2 grid grid-cols-2 gap-density-2`,children:[(0,A.jsx)(E,{label:`CPU %`,values:t.cpu,format:S}),(0,A.jsx)(E,{label:`RSS`,values:t.rss,format:_}),c.map(({label:e,values:t})=>(0,A.jsx)(E,{label:e,values:t,format:_},e))]})]})}var A;function j(){return(j=e((()=>{ie(),pe(),he(),C(),T(),A=n();try{k.displayName=`ProcessResourceMetrics`,k.__docgenInfo={description:``,displayName:`ProcessResourceMetrics`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/data/traces/ProcessResourceMetrics.tsx`,methods:[],props:{node:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessResourceMetrics.tsx`,name:`TypeLiteral`}],description:``,name:`node`,required:!0,tags:{},type:{name:`ProcessNodeRow`}},nodes:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessResourceMetrics.tsx`,name:`TypeLiteral`}],description:``,name:`nodes`,required:!0,tags:{},type:{name:`ProcessNodeRow[]`}},samples:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessResourceMetrics.tsx`,name:`TypeLiteral`}],description:``,name:`samples`,required:!0,tags:{},type:{name:`ProcessSampleRow[]`}},includeChildren:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessResourceMetrics.tsx`,name:`TypeLiteral`}],description:``,name:`includeChildren`,required:!0,tags:{},type:{name:`boolean`}}},tags:{}}}catch{}})))()}function Ne(e){let t=L[e];if(!t)throw Error(`unknown stack transport "${e}"; expected one of ${Object.keys(L).join(`, `)}`);return t}function M({title:e,actions:t,children:n}){let r=(0,I.jsx)(`div`,{className:`text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`,children:e});return(0,I.jsxs)(`section`,{children:[t?(0,I.jsxs)(`div`,{className:`mb-1.5 flex items-center justify-between gap-2`,children:[r,t]}):(0,I.jsx)(`div`,{className:`mb-1.5`,children:r}),n]})}function N({label:e,value:t,wide:n}){return(0,I.jsxs)(`div`,{className:`rounded-lg border border-border bg-muted/50 px-2.5 py-density-2 ${n?`col-span-2`:``}`,children:[(0,I.jsx)(`div`,{className:`text-[10px] uppercase tracking-wide text-muted-foreground`,children:e}),(0,I.jsx)(`div`,{className:`mt-0.5 break-all text-xs font-medium text-foreground`,children:t})]})}function Pe({node:e}){return(0,I.jsxs)(`div`,{className:`min-w-0`,children:[(0,I.jsxs)(`div`,{className:`flex items-center gap-density-2`,children:[(0,I.jsx)(p,{icon:e.isRoot?i:a,className:`shrink-0 text-2xl text-blue-600`}),(0,I.jsx)(`h2`,{className:`break-words text-lg font-bold text-foreground`,children:ce(e)})]}),(0,I.jsxs)(`div`,{className:`mt-1 flex flex-wrap items-center gap-density-2 text-xs text-muted-foreground`,children:[(0,I.jsxs)(`span`,{className:`font-mono`,children:[`pid `,e.pid]}),e.ppid?(0,I.jsxs)(`span`,{className:`font-mono`,children:[`ppid `,e.ppid]}):null,(0,I.jsxs)(`span`,{className:`inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 ${se(e.status)}`,children:[(0,I.jsx)(p,{icon:le(e.status)}),e.status]})]})]})}function Fe({transports:e,hasStack:t,collecting:n,onCollect:i}){return(0,I.jsx)(`div`,{className:`flex items-center gap-density-1`,"data-stack-actions":``,children:e.map(e=>{let a=Ne(e.transport);return(0,I.jsxs)(d,{size:`sm`,variant:e.destructive?`destructive`:t?`outline`:`default`,disabled:n,title:a.title,onClick:()=>i(e),children:[(0,I.jsx)(p,{icon:n?s:r,className:n?`mr-1 animate-spin`:`mr-1`}),a.label(t)]},e.transport)})})}function Ie({nodeKey:e,checkpoints:t,selected:n,onPick:r,buttons:i}){return(0,I.jsxs)(`div`,{className:`space-y-density-1`,children:[t.length>1&&(0,I.jsx)(`div`,{className:`max-w-md`,children:(0,I.jsx)(ne,{"aria-label":`Stack checkpoint`,value:n.checkpointId,onChange:e=>r(e.target.value),options:t.toReversed().map(e=>({value:e.checkpointId,label:[x(e.takenAt),e.reason,e.transport,e.failed?`failed`:``].filter(Boolean).join(` · `)}))})}),(0,I.jsx)(fe,{records:n.records,headerActions:i},`${e}:${n.checkpointId}`)]})}function Le({node:e,stacks:t,onCollectStack:n,collecting:r,collectError:i}){let[a,o]=(0,F.useState)(null),[s,c]=(0,F.useState)(null),l=(0,F.useMemo)(()=>je(t,e.key),[t,e.key]),u=e.stackTransports??[],d=n&&u.length>0;if(l.length===0&&!d)return null;let f=l.find(e=>e.checkpointId===s)??l.at(-1),p=d?(0,I.jsx)(Fe,{transports:u,hasStack:!!f,collecting:!!r,onCollect:t=>t.destructive?o(t):void n(e.key,t.transport)}):null,m=a?Ne(a.transport):null;return(0,I.jsxs)(M,{title:`Stack`,children:[i&&(0,I.jsx)(`div`,{className:`mb-2 whitespace-pre-wrap text-xs text-red-700 dark:text-red-400`,role:`alert`,children:i}),f?(0,I.jsx)(Ie,{nodeKey:e.key,checkpoints:l,selected:f,onPick:c,buttons:p}):(0,I.jsxs)(`div`,{className:`flex items-center justify-between gap-3`,children:[(0,I.jsx)(`div`,{className:`text-xs text-muted-foreground`,children:r?`Collecting stack trace...`:`No stack trace collected yet.`}),p]}),(0,I.jsx)(oe,{open:a!==null,title:`${m?.label(!1)??``}?`,warning:m?.warning?.(e.pid)??`Collecting this stack over ${a?.transport??``} terminates pid ${e.pid}.`,message:`The stack is shown here once the dump arrives. Use a non-destructive transport to look without killing.`,confirmLabel:m?.label(!1)??`Collect`,variant:`destructive`,onCancel:()=>o(null),onConfirm:()=>{let t=a;o(null),t&&n?.(e.key,t.transport)}})]})}function Re({node:e,nodes:t,samples:n,links:r,includeChildren:i,onIncludeChildren:a,...o}){let s=De(e),c=t.some(t=>t.parentKey===e.key);return(0,I.jsxs)(`div`,{className:`space-y-density-3`,children:[r,(0,I.jsx)(M,{title:`Command`,children:(0,I.jsx)(`pre`,{className:`whitespace-pre-wrap break-all rounded bg-blue-50 p-2 font-mono text-xs text-foreground dark:bg-blue-500/10`,children:e.command})}),(0,I.jsx)(M,{title:`Process`,children:(0,I.jsxs)(`div`,{className:`grid grid-cols-2 gap-density-2 text-sm`,children:[(0,I.jsx)(N,{label:`Cwd`,value:e.cwd||`Unavailable`,wide:!0}),(0,I.jsx)(N,{label:`Started`,value:x(e.startedAt)}),(0,I.jsx)(N,{label:`Exited`,value:s?x(e.exitedAt??e.lastSeenAt):`running`}),(0,I.jsx)(N,{label:`Lifetime`,value:`${re(we(e))}${s?``:` so far`}`})]})}),(0,I.jsx)(M,{title:`Resources`,actions:c?(0,I.jsx)(ee,{label:`Include children`,checked:i,onChange:a,className:`text-xs text-muted-foreground`}):void 0,children:(0,I.jsx)(k,{node:e,nodes:t,samples:n,includeChildren:c&&i})}),(0,I.jsx)(Le,{node:e,...o},e.key)]})}function ze({node:e,samples:t,facet:n}){let{label:r}=be[n];return(0,I.jsxs)(`div`,{className:`space-y-density-3`,children:[(0,I.jsx)(E,{label:r,values:_e(t,e.key,n),format:String}),(0,I.jsx)(w,{facet:n,reading:Ce(t,e.key,n)})]})}function Be({active:e,...t}){if(e===`overview`)return(0,I.jsx)(Re,{...t});let{node:n,samples:r}=t;return e===`env`?(0,I.jsx)(w,{facet:`env`,...n.environment?{environment:n.environment}:{},...n.environmentError?{error:n.environmentError}:{}}):(0,I.jsx)(ze,{node:n,samples:r,facet:e},`${n.key}:${e}`)}function P({node:e,samples:t,nodes:n=He,stacks:r=Ve,links:a,className:o,...s}){let[c,u]=(0,F.useState)(`overview`),[d,f]=(0,F.useState)(!1);if(!e)return(0,I.jsx)(`div`,{className:`flex h-full items-center justify-center text-sm text-muted-foreground`,children:(0,I.jsxs)(`div`,{className:`text-center`,children:[(0,I.jsx)(p,{icon:i,className:`mb-2 block text-4xl`}),`Select a process to view its trace`]})});let h=[{id:`overview`,label:`Overview`},...e.environment||e.environmentError?[{id:`env`,label:`Environment`}]:[],...ye(t).map(e=>({id:e,label:be[e].label}))],g=h.some(e=>e.id===c)?c:`overview`;return(0,I.jsxs)(`div`,{className:l(`h-full space-y-density-3 overflow-y-auto p-density-4`,o),"data-process-detail":e.key,children:[(0,I.jsx)(Pe,{node:e}),h.length>1&&(0,I.jsx)(m,{tabs:h,value:g,onChange:e=>u(e)}),(0,I.jsx)(Be,{active:g,node:e,nodes:n,samples:t,stacks:r,links:a,includeChildren:d,onIncludeChildren:f,...s})]})}var F,I,L,Ve,He;function Ue(){return(Ue=e((()=>{F=t(),u(),te(),g(),o(),h(),ie(),c(),ae(),de(),ue(),f(),he(),C(),Oe(),j(),T(),I=n(),L={inprocess:{label:e=>e?`Refresh stack trace`:`Collect stack trace`,title:`Take a fresh observation and dump the goroutine stacks`},native:{label:()=>`Native sample`,title:`Sample the process's native threads without interrupting it`},pprof:{label:()=>`Collect via pprof`,title:`Read the goroutine profile from the process's pprof endpoint`},gops:{label:()=>`Collect via gops`,title:`Read the goroutine stacks from the process's gops agent`},sigquit:{label:()=>`Dump goroutines & kill`,title:`Send SIGQUIT: the process prints every goroutine's stack and exits`,warning:e=>`This sends SIGQUIT to pid ${e}. The process prints every goroutine's stack and exits.`}},Ve=[],He=[];try{P.displayName=`ProcessTraceDetail`,P.__docgenInfo={description:`Everything the trace knows about one process: its command and lifetime,
resource usage (CPU, RSS, disk IO) and sparklines, and its stack with a
chooser across the checkpoints that dumped it and collect buttons for the
transports it offers. Tabs for open files, sockets, ports and connections
appear when the samples carry that facet, showing the latest stored list and
a count sparkline, and one for the environment when the node recorded it.
Props-only: the host supplies the selected row and the trace records.`,displayName:`ProcessTraceDetail`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,methods:[],props:{node:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:"The selected `process_tree` record; null renders the empty selection state.",name:`node`,required:!0,tags:{},type:{name:`ProcessNodeRow | null`}},samples:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:`\`process_samples\` records; those of other processes are ignored. They carry
the resource series, and the facet counts and lists: a facet tab is shown
only when the samples carry that facet's count, that is when the session
armed it.`,name:`samples`,required:!0,tags:{},type:{name:`ProcessSampleRow[]`}},nodes:{defaultValue:{value:`[]`},declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:`Every \`process_tree\` record of the trace. With it, a process that has
children offers to show its resources summed over itself and all its
descendants per sample, so the peak is the most the subtree used at once.`,name:`nodes`,required:!1,tags:{},type:{name:`ProcessNodeRow[]`}},stacks:{defaultValue:{value:`[]`},declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:"`stacks` records; those of other processes are ignored.",name:`stacks`,required:!1,tags:{},type:{name:`StackRecord[]`}},links:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:`Host content at the top of Overview, for example a link to the fixture step that started the process.`,name:`links`,required:!1,tags:{},type:{name:`ReactNode`}},onCollectStack:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:`Collects a stack for a process over one of its \`stackTransports\`. Without it
no collect buttons are shown. A destructive transport (sigquit) kills the
process, so it asks for confirmation first.`,name:`onCollectStack`,required:!1,tags:{},type:{name:`(key: string, transport: string) => void | Promise<void>`}},collecting:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:`A collection is in flight: collect buttons are disabled.`,name:`collecting`,required:!1,tags:{},type:{name:`boolean`}},collectError:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:`Why the last collection failed.`,name:`collectError`,required:!1,tags:{},type:{name:`string`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}})))()}var We,R,z,B,V,H,Ge,U,W,G,K,q,J,Y,X,Z,Q,$,Ke;function qe(){return(qe=e((()=>{We=t(),xe(),Ue(),ke(),R=n(),{expect:z,userEvent:B,within:V}=__STORYBOOK_MODULE_TEST__,H=e=>y.find(t=>t.key===e),Ge={title:`Data/Traces/ProcessTraceDetail`,component:P,args:{node:H(`101:100`),samples:ge,stacks:Se},decorators:[e=>(0,R.jsx)(`div`,{className:`h-[640px] max-w-3xl overflow-hidden rounded-md border border-border`,children:(0,R.jsx)(e,{})})],parameters:{docs:{description:{component:"One process of a `process_tree` trace: command, lifetime, resource tiles and CPU/RSS/disk sparklines from `process_samples`, and its stack from the `stacks` kind with a chooser across the checkpoints that dumped it and collect buttons for the transports the node offers (a destructive one, sigquit, asks first). Tabs for open files, sockets, ports and connections appear when the samples carry that facet and show the latest stored list with its count over time; the Environment tab reads the node."}}}},U={args:{onCollectStack:async()=>{}},play:async({canvasElement:e})=>{let t=V(e);await z(t.getByText(`Native sample`)).toBeInTheDocument(),await z(t.getByText(`Dump goroutines & kill`)).toBeInTheDocument()}},W={args:{node:H(`100:1`),onCollectStack:async()=>{}},play:async({canvasElement:e})=>{let t=V(e);await B.selectOptions(t.getByRole(`combobox`,{name:`Stack checkpoint`}),`ckpt-periodic`),await z(t.queryByText(`g22`)).not.toBeInTheDocument()}},G={args:{onCollectStack:async()=>{},collecting:!0}},K={args:{onCollectStack:async()=>{},collectError:`session not found: the run has ended`}},q={args:{node:H(`102:101`),samples:[]},play:async({canvasElement:e})=>{await z(V(e).getByText(`the process exited before a stack could be read`)).toBeInTheDocument()}},J={args:{node:H(`300:299`),samples:[],stacks:[]}},Y={args:{links:(0,R.jsxs)(`section`,{children:[(0,R.jsx)(`div`,{className:`mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`,children:`Step`}),(0,R.jsx)(`a`,{href:`#step`,className:`text-sm text-primary hover:underline`,children:`go test ./pkg/...`})]})}},X={args:{samples:b},play:async({canvasElement:e})=>{let t=V(e);await z(t.getByRole(`img`,{name:`Disk read over time`})).toBeInTheDocument(),await B.click(t.getByRole(`tab`,{name:`Open files`})),await z(await t.findByText(`/work/repo/pkg`)).toBeInTheDocument()}},Z={args:{node:H(`100:1`)},play:async({canvasElement:e})=>{let t=V(e);await B.click(t.getByRole(`tab`,{name:`Environment`})),await z(await t.findByText(`GOFLAGS`)).toBeInTheDocument()}},Q={args:{node:null,samples:[]}},$={decorators:[],render:e=>{let[t,n]=(0,We.useState)(`101:100`);return(0,R.jsxs)(`div`,{className:`flex h-[640px] overflow-hidden rounded-md border border-border`,children:[(0,R.jsx)(`div`,{className:`w-1/2 overflow-auto border-r border-border`,children:(0,R.jsx)(Ae,{nodes:y,samples:b,selectedKey:t,onSelect:n})}),(0,R.jsx)(`div`,{className:`min-w-0 flex-1`,children:(0,R.jsx)(P,{...e,node:y.find(e=>e.key===t)??null,nodes:y,samples:b,onCollectStack:async()=>{}})})]})}},Ke=[`BusyChildWithNativeSample`,`RootWithCheckpointChooser`,`Collecting`,`CollectFailed`,`ExitedWithFailedDump`,`WithoutSamples`,`WithStepLink`,`WithDiskAndFacets`,`EnvironmentTab`,`NothingSelected`,`BesideTheTree`],U.parameters={...U.parameters,docs:{...U.parameters?.docs,source:{originalSource:`{
  args: {
    onCollectStack: async () => {}
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Native sample")).toBeInTheDocument();
    await expect(canvas.getByText("Dump goroutines & kill")).toBeInTheDocument();
  }
}`,...U.parameters?.docs?.source}}},W.parameters={...W.parameters,docs:{...W.parameters?.docs,source:{originalSource:`{
  args: {
    node: byKey("100:1"),
    onCollectStack: async () => {}
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByRole("combobox", {
      name: "Stack checkpoint"
    }), "ckpt-periodic");
    await expect(canvas.queryByText("g22")).not.toBeInTheDocument();
  }
}`,...W.parameters?.docs?.source}}},G.parameters={...G.parameters,docs:{...G.parameters?.docs,source:{originalSource:`{
  args: {
    onCollectStack: async () => {},
    collecting: true
  }
}`,...G.parameters?.docs?.source}}},K.parameters={...K.parameters,docs:{...K.parameters?.docs,source:{originalSource:`{
  args: {
    onCollectStack: async () => {},
    collectError: "session not found: the run has ended"
  }
}`,...K.parameters?.docs?.source}}},q.parameters={...q.parameters,docs:{...q.parameters?.docs,source:{originalSource:`{
  args: {
    node: byKey("102:101"),
    samples: []
  },
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByText("the process exited before a stack could be read")).toBeInTheDocument();
  }
}`,...q.parameters?.docs?.source}}},J.parameters={...J.parameters,docs:{...J.parameters?.docs,source:{originalSource:`{
  args: {
    node: byKey("300:299"),
    samples: [],
    stacks: []
  }
}`,...J.parameters?.docs?.source}}},Y.parameters={...Y.parameters,docs:{...Y.parameters?.docs,source:{originalSource:`{
  args: {
    links: <section>
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Step</div>
        <a href="#step" className="text-sm text-primary hover:underline">
          go test ./pkg/...
        </a>
      </section>
  }
}`,...Y.parameters?.docs?.source}}},X.parameters={...X.parameters,docs:{...X.parameters?.docs,source:{originalSource:`{
  args: {
    samples: processFacetSampleRows
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("img", {
      name: "Disk read over time"
    })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", {
      name: "Open files"
    }));
    await expect(await canvas.findByText("/work/repo/pkg")).toBeInTheDocument();
  }
}`,...X.parameters?.docs?.source}}},Z.parameters={...Z.parameters,docs:{...Z.parameters?.docs,source:{originalSource:`{
  args: {
    node: byKey("100:1")
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("tab", {
      name: "Environment"
    }));
    await expect(await canvas.findByText("GOFLAGS")).toBeInTheDocument();
  }
}`,...Z.parameters?.docs?.source}}},Q.parameters={...Q.parameters,docs:{...Q.parameters?.docs,source:{originalSource:`{
  args: {
    node: null,
    samples: []
  }
}`,...Q.parameters?.docs?.source}}},$.parameters={...$.parameters,docs:{...$.parameters?.docs,source:{originalSource:`{
  decorators: [],
  render: args => {
    const [selectedKey, setSelectedKey] = useState<string | null>("101:100");
    return <div className="flex h-[640px] overflow-hidden rounded-md border border-border">
        <div className="w-1/2 overflow-auto border-r border-border">
          <ProcessTraceTree nodes={processDetailRows} samples={processFacetSampleRows} selectedKey={selectedKey} onSelect={setSelectedKey} />
        </div>
        <div className="min-w-0 flex-1">
          <ProcessTraceDetail {...args} node={processDetailRows.find(row => row.key === selectedKey) ?? null} nodes={processDetailRows} samples={processFacetSampleRows} onCollectStack={async () => {}} />
        </div>
      </div>;
  }
}`,...$.parameters?.docs?.source}}}})))()}qe();export{$ as BesideTheTree,U as BusyChildWithNativeSample,K as CollectFailed,G as Collecting,Z as EnvironmentTab,q as ExitedWithFailedDump,Q as NothingSelected,W as RootWithCheckpointChooser,X as WithDiskAndFacets,Y as WithStepLink,J as WithoutSamples,Ke as __namedExportsOrder,Ge as default};