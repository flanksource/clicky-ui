import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{Ou as r,ac as i,n as a,sc as o,xi as s}from"./icons-BQ7jqd-k.js";import{n as c,t as l}from"./utils-DLaO06-s.js";import{n as u,t as d}from"./button-C3KSLvnR.js";import{r as f,t as p}from"./Icon-Cmq9vEKd.js";import{n as m,t as ee}from"./Tabs-DtLkdd2Z.js";import{n as h,t as g}from"./Switch-Cg492Q2O.js";import{n as _,t as te}from"./select-nEFzdIwj.js";import{i as ne,n as v,s as re}from"./format-DOFky1Xx.js";import{n as ie,t as ae}from"./ConfirmDialog-D8lHQo1t.js";import{a as oe,i as se,o as ce,r as le}from"./utils-BFwnDmFJ.js";import{n as ue,t as de}from"./StackDumpView-Bc58hY-_.js";import{n as fe,t as y}from"./MetricTile-B3G-eUMn.js";import{t as b}from"./metric-tone-CjtXHsS4.js";import{_ as pe,c as me,g as he,h as ge,i as x,m as _e,o as S,p as C,r as ve,u as ye,v as be}from"./fixtures-DZucR9Lw.js";import{a as w,c as xe,f as Se,i as T,l as Ce,o as we,s as Te}from"./process-tree-C1ayS5e2.js";import{n as Ee,t as E}from"./ProcessFacetTable-5-nUp-uL.js";import{n as De}from"./stack-checkpoints-DxoYstPs.js";import{i as Oe,n as ke,r as D,t as Ae}from"./ProcessTraceTree-DfmkiFCL.js";function je(e){let t=N[e];if(!t)throw Error(`unknown stack transport "${e}"; expected one of ${Object.keys(N).join(`, `)}`);return t}function O({title:e,actions:t,children:n}){let r=(0,M.jsx)(`div`,{className:`text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`,children:e});return(0,M.jsxs)(`section`,{children:[t?(0,M.jsxs)(`div`,{className:`mb-1.5 flex items-center justify-between gap-2`,children:[r,t]}):(0,M.jsx)(`div`,{className:`mb-1.5`,children:r}),n]})}function k({label:e,value:t,wide:n}){return(0,M.jsxs)(`div`,{className:`rounded-lg border border-border bg-muted/50 px-2.5 py-density-2 ${n?`col-span-2`:``}`,children:[(0,M.jsx)(`div`,{className:`text-[10px] uppercase tracking-wide text-muted-foreground`,children:e}),(0,M.jsx)(`div`,{className:`mt-0.5 break-all text-xs font-medium text-foreground`,children:t})]})}function Me({node:e}){return(0,M.jsxs)(`div`,{className:`min-w-0`,children:[(0,M.jsxs)(`div`,{className:`flex items-center gap-density-2`,children:[(0,M.jsx)(p,{icon:e.isRoot?s:o,className:`shrink-0 text-2xl text-blue-600`}),(0,M.jsx)(`h2`,{className:`break-words text-lg font-bold text-foreground`,children:se(e)})]}),(0,M.jsxs)(`div`,{className:`mt-1 flex flex-wrap items-center gap-density-2 text-xs text-muted-foreground`,children:[(0,M.jsxs)(`span`,{className:`font-mono`,children:[`pid `,e.pid]}),e.ppid?(0,M.jsxs)(`span`,{className:`font-mono`,children:[`ppid `,e.ppid]}):null,(0,M.jsxs)(`span`,{className:`inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 ${oe(e.status)}`,children:[(0,M.jsx)(p,{icon:ce(e.status)}),e.status]})]})]})}function Ne({transports:e,hasStack:t,collecting:n,onCollect:a}){return(0,M.jsx)(`div`,{className:`flex items-center gap-density-1`,"data-stack-actions":``,children:e.map(e=>{let o=je(e.transport);return(0,M.jsxs)(d,{size:`sm`,variant:e.destructive?`destructive`:t?`outline`:`default`,disabled:n,title:o.title,onClick:()=>a(e),children:[(0,M.jsx)(p,{icon:n?i:r,className:n?`mr-1 animate-spin`:`mr-1`}),o.label(t)]},e.transport)})})}function Pe({node:e,stacks:t,onCollectStack:n,collecting:r,collectError:i}){let[a,o]=(0,j.useState)(null),[s,c]=(0,j.useState)(null),l=(0,j.useMemo)(()=>De(t,e.key),[t,e.key]),u=e.stackTransports??[],d=!!n&&u.length>0;if(l.length===0&&!d)return null;let f=l.find(e=>e.checkpointId===s)??l[l.length-1],p=d?(0,M.jsx)(Ne,{transports:u,hasStack:!!f,collecting:!!r,onCollect:t=>t.destructive?o(t):void n?.(e.key,t.transport)}):null,m=a?je(a.transport):null;return(0,M.jsxs)(O,{title:`Stack`,children:[i&&(0,M.jsx)(`div`,{className:`mb-2 whitespace-pre-wrap text-xs text-red-700 dark:text-red-400`,role:`alert`,children:i}),f?(0,M.jsxs)(`div`,{className:`space-y-density-1`,children:[l.length>1&&(0,M.jsx)(`div`,{className:`max-w-md`,children:(0,M.jsx)(te,{"aria-label":`Stack checkpoint`,value:f.checkpointId,onChange:e=>c(e.target.value),options:[...l].reverse().map(e=>({value:e.checkpointId,label:[w(e.takenAt),e.reason,e.transport,e.failed?`failed`:``].filter(Boolean).join(` · `)}))})}),(0,M.jsx)(de,{records:f.records,...p?{headerActions:p}:{}},`${e.key}:${f.checkpointId}`)]}):(0,M.jsxs)(`div`,{className:`flex items-center justify-between gap-3`,children:[(0,M.jsx)(`div`,{className:`text-xs text-muted-foreground`,children:r?`Collecting stack trace...`:`No stack trace collected yet.`}),p]}),(0,M.jsx)(ae,{open:a!==null,title:`${m?.label(!1)??``}?`,warning:m?.warning?.(e.pid)??`Collecting this stack over ${a?.transport??``} terminates pid ${e.pid}.`,message:`The stack is shown here once the dump arrives. Use a non-destructive transport to look without killing.`,confirmLabel:m?.label(!1)??`Collect`,variant:`destructive`,onCancel:()=>o(null),onConfirm:()=>{let t=a;o(null),t&&n?.(e.key,t.transport)}})]})}function Fe({node:e,nodes:t,samples:n,links:r,includeChildren:i,onIncludeChildren:a,...o}){let s=Te(e),c=t.some(t=>t.parentKey===e.key),l=c&&i,u=l?Se(t,n,e.key):Ce(n,e.key),d=l?{cpu:u.cpu.at(-1)??null,rss:u.rss.at(-1)??0,peakCpu:u.cpu.length>0?Math.max(...u.cpu):null,peakRss:u.rss.length>0?Math.max(...u.rss):0}:{cpu:e.cpuPercent??null,rss:e.rssBytes,peakCpu:e.peakCpuPercent??null,peakRss:e.peakRssBytes},f=ge(n,e.key),p={read:f.read[f.read.length-1],write:f.write[f.write.length-1]};return(0,M.jsxs)(`div`,{className:`space-y-density-3`,children:[r,(0,M.jsx)(O,{title:`Command`,children:(0,M.jsx)(`pre`,{className:`whitespace-pre-wrap break-all rounded bg-blue-50 p-2 font-mono text-xs text-foreground dark:bg-blue-500/10`,children:e.command})}),(0,M.jsx)(O,{title:`Process`,children:(0,M.jsxs)(`div`,{className:`grid grid-cols-2 gap-density-2 text-sm`,children:[(0,M.jsx)(k,{label:`Cwd`,value:e.cwd||`Unavailable`,wide:!0}),(0,M.jsx)(k,{label:`Started`,value:w(e.startedAt)}),(0,M.jsx)(k,{label:`Exited`,value:s?w(e.exitedAt??e.lastSeenAt):`running`}),(0,M.jsx)(k,{label:`Lifetime`,value:`${ne(xe(e))}${s?``:` so far`}`})]})}),(0,M.jsxs)(O,{title:`Resources`,actions:c?(0,M.jsx)(g,{label:`Include children`,checked:i,onChange:a,className:`text-xs text-muted-foreground`}):void 0,children:[(0,M.jsxs)(`div`,{className:`grid grid-cols-2 gap-density-1 sm:grid-cols-4`,children:[(0,M.jsx)(y,{label:`CPU`,value:T(d.cpu),barPct:Math.min(100,d.cpu??0),tone:b(d.cpu??0)}),(0,M.jsx)(y,{label:`RSS`,value:v(d.rss)}),(0,M.jsx)(y,{label:`Peak CPU`,value:T(d.peakCpu),tone:b(d.peakCpu??0)}),(0,M.jsx)(y,{label:`Peak RSS`,value:v(d.peakRss)}),p.read!==void 0&&(0,M.jsx)(y,{label:`Disk read`,value:v(p.read)}),p.write!==void 0&&(0,M.jsx)(y,{label:`Disk write`,value:v(p.write)})]}),(0,M.jsxs)(`div`,{className:`mt-2 grid grid-cols-2 gap-density-2`,children:[(0,M.jsx)(D,{label:`CPU %`,values:u.cpu,format:e=>`${e.toFixed(1)}%`}),(0,M.jsx)(D,{label:`RSS`,values:u.rss,format:v}),f.read.length>0&&(0,M.jsx)(D,{label:`Disk read`,values:f.read,format:v}),f.write.length>0&&(0,M.jsx)(D,{label:`Disk write`,values:f.write,format:v})]})]}),(0,M.jsx)(Pe,{node:e,...o},e.key)]})}function Ie({node:e,samples:t,facet:n}){let{label:r}=C[n];return(0,M.jsxs)(`div`,{className:`space-y-density-3`,children:[(0,M.jsx)(D,{label:r,values:he(t,e.key,n),format:String}),(0,M.jsx)(E,{facet:n,reading:be(t,e.key,n)})]})}function A({node:e,samples:t,nodes:n=P,stacks:r=Le,links:i,onCollectStack:a,collecting:o,collectError:c,className:u}){let[d,f]=(0,j.useState)(`overview`),[m,h]=(0,j.useState)(!1);if(!e)return(0,M.jsx)(`div`,{className:`flex h-full items-center justify-center text-sm text-muted-foreground`,children:(0,M.jsxs)(`div`,{className:`text-center`,children:[(0,M.jsx)(p,{icon:s,className:`mb-2 block text-4xl`}),`Select a process to view its trace`]})});let g=[{id:`overview`,label:`Overview`},...e.environment||e.environmentError?[{id:`env`,label:`Environment`}]:[],..._e(t).map(e=>({id:e,label:C[e].label}))],_=g.some(e=>e.id===d)?d:`overview`;return(0,M.jsxs)(`div`,{className:l(`h-full space-y-density-3 overflow-y-auto p-density-4`,u),"data-process-detail":e.key,children:[(0,M.jsx)(Me,{node:e}),g.length>1&&(0,M.jsx)(ee,{tabs:g,value:_,onChange:e=>f(e)}),_===`overview`?(0,M.jsx)(Fe,{node:e,nodes:n,samples:t,stacks:r,links:i,includeChildren:m,onIncludeChildren:h,...a?{onCollectStack:a}:{},...o===void 0?{}:{collecting:o},...c?{collectError:c}:{}}):_===`env`?(0,M.jsx)(E,{facet:`env`,...e.environment?{environment:e.environment}:{},...e.environmentError?{error:e.environmentError}:{}}):(0,M.jsx)(Ie,{node:e,samples:t,facet:_},`${e.key}:${_}`)]})}var j,M,N,Le,P;function F(){return(F=e((()=>{j=t(),u(),_(),h(),a(),m(),re(),c(),ie(),fe(),ue(),le(),f(),pe(),we(),Ee(),Oe(),M=n(),N={inprocess:{label:e=>e?`Refresh stack trace`:`Collect stack trace`,title:`Take a fresh observation and dump the goroutine stacks`},native:{label:()=>`Native sample`,title:`Sample the process's native threads without interrupting it`},pprof:{label:()=>`Collect via pprof`,title:`Read the goroutine profile from the process's pprof endpoint`},gops:{label:()=>`Collect via gops`,title:`Read the goroutine stacks from the process's gops agent`},sigquit:{label:()=>`Dump goroutines & kill`,title:`Send SIGQUIT: the process prints every goroutine's stack and exits`,warning:e=>`This sends SIGQUIT to pid ${e}. The process prints every goroutine's stack and exits.`}},Le=[],P=[];try{A.displayName=`ProcessTraceDetail`,A.__docgenInfo={description:`Everything the trace knows about one process: its command and lifetime,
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
process, so it asks for confirmation first.`,name:`onCollectStack`,required:!1,tags:{},type:{name:`(key: string, transport: string) => void | Promise<void>`}},collecting:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:`A collection is in flight: collect buttons are disabled.`,name:`collecting`,required:!1,tags:{},type:{name:`boolean`}},collectError:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:`Why the last collection failed.`,name:`collectError`,required:!1,tags:{},type:{name:`string`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/traces/ProcessTraceDetail.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}})))()}var I,L,R,z,B,V,H,U,W,G,K,q,J,Y,X,Z,Q,$,Re;function ze(){return(ze=e((()=>{I=t(),ve(),F(),ke(),L=n(),{expect:R,userEvent:z,within:B}=__STORYBOOK_MODULE_TEST__,V=e=>x.find(t=>t.key===e),H={title:`Data/Traces/ProcessTraceDetail`,component:A,args:{node:V(`101:100`),samples:me,stacks:ye},decorators:[e=>(0,L.jsx)(`div`,{className:`h-[640px] max-w-3xl overflow-hidden rounded-md border border-border`,children:(0,L.jsx)(e,{})})],parameters:{docs:{description:{component:"One process of a `process_tree` trace: command, lifetime, resource tiles and CPU/RSS/disk sparklines from `process_samples`, and its stack from the `stacks` kind with a chooser across the checkpoints that dumped it and collect buttons for the transports the node offers (a destructive one, sigquit, asks first). Tabs for open files, sockets, ports and connections appear when the samples carry that facet and show the latest stored list with its count over time; the Environment tab reads the node."}}}},U={args:{onCollectStack:async()=>{}},play:async({canvasElement:e})=>{let t=B(e);await R(t.getByText(`Native sample`)).toBeInTheDocument(),await R(t.getByText(`Dump goroutines & kill`)).toBeInTheDocument()}},W={args:{node:V(`100:1`),onCollectStack:async()=>{}},play:async({canvasElement:e})=>{let t=B(e);await z.selectOptions(t.getByRole(`combobox`,{name:`Stack checkpoint`}),`ckpt-periodic`),await R(t.queryByText(`g22`)).not.toBeInTheDocument()}},G={args:{onCollectStack:async()=>{},collecting:!0}},K={args:{onCollectStack:async()=>{},collectError:`session not found: the run has ended`}},q={args:{node:V(`102:101`),samples:[]},play:async({canvasElement:e})=>{await R(B(e).getByText(`the process exited before a stack could be read`)).toBeInTheDocument()}},J={args:{node:V(`300:299`),samples:[],stacks:[]}},Y={args:{links:(0,L.jsxs)(`section`,{children:[(0,L.jsx)(`div`,{className:`mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`,children:`Step`}),(0,L.jsx)(`a`,{href:`#step`,className:`text-sm text-primary hover:underline`,children:`go test ./pkg/...`})]})}},X={args:{samples:S},play:async({canvasElement:e})=>{let t=B(e);await R(t.getByRole(`img`,{name:`Disk read over time`})).toBeInTheDocument(),await z.click(t.getByRole(`tab`,{name:`Open files`})),await R(await t.findByText(`/work/repo/pkg`)).toBeInTheDocument()}},Z={args:{node:V(`100:1`)},play:async({canvasElement:e})=>{let t=B(e);await z.click(t.getByRole(`tab`,{name:`Environment`})),await R(await t.findByText(`GOFLAGS`)).toBeInTheDocument()}},Q={args:{node:null,samples:[]}},$={decorators:[],render:e=>{let[t,n]=(0,I.useState)(`101:100`);return(0,L.jsxs)(`div`,{className:`flex h-[640px] overflow-hidden rounded-md border border-border`,children:[(0,L.jsx)(`div`,{className:`w-1/2 overflow-auto border-r border-border`,children:(0,L.jsx)(Ae,{nodes:x,samples:S,selectedKey:t,onSelect:n})}),(0,L.jsx)(`div`,{className:`min-w-0 flex-1`,children:(0,L.jsx)(A,{...e,node:x.find(e=>e.key===t)??null,nodes:x,samples:S,onCollectStack:async()=>{}})})]})}},Re=[`BusyChildWithNativeSample`,`RootWithCheckpointChooser`,`Collecting`,`CollectFailed`,`ExitedWithFailedDump`,`WithoutSamples`,`WithStepLink`,`WithDiskAndFacets`,`EnvironmentTab`,`NothingSelected`,`BesideTheTree`],U.parameters={...U.parameters,docs:{...U.parameters?.docs,source:{originalSource:`{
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
}`,...$.parameters?.docs?.source}}}})))()}ze();export{$ as BesideTheTree,U as BusyChildWithNativeSample,K as CollectFailed,G as Collecting,Z as EnvironmentTab,q as ExitedWithFailedDump,Q as NothingSelected,W as RootWithCheckpointChooser,X as WithDiskAndFacets,Y as WithStepLink,J as WithoutSamples,Re as __namedExportsOrder,H as default};