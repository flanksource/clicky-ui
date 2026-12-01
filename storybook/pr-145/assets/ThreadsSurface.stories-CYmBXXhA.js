import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{Go as r,ii as i,n as a,qo as o}from"./icons-BhyAPf9y.js";import{n as s,t as c}from"./utils-DLaO06-s.js";import{n as l,t as u}from"./button-CLtlb14M.js";import{i as d,t as f}from"./loading-DGvF0cjn.js";import{n as p,r as m}from"./QueryClientProvider-b6YDq6fV.js";import{n as h,t as g}from"./queryClient-lXfmqi15.js";import{n as _,t as v}from"./useMutation-BhSzItgK.js";import{n as y,t as b}from"./useQuery-B6YeEONc.js";import{n as x,t as ee}from"./SplitPane-BVasSA6z.js";import{n as S,t as C}from"./InlineError-CWe_8DPN.js";import{i as w,r as T,t as E}from"./threads-ccOpv6A7.js";import{c as D,i as O,n as te,r as ne,s as re,t as ie}from"./JvmProvider-BsAS76pF.js";import{d as ae,f as oe,h as k,l as se,p as ce,s as le,u as ue}from"./LockOwnerButton-BaBLSAVA.js";import{n as de,t as fe}from"./DeadlockCallout-BSXj4YV-.js";import{n as pe,t as me}from"./ThreadDetail-4XOOK5Dh.js";import{n as he,t as ge}from"./ThreadTree-CduWSG55.js";function A(e,t){let n=URL.createObjectURL(new Blob([t],{type:`text/plain;charset=utf-8`})),r=document.createElement(`a`);r.href=n,r.download=e,r.click(),URL.revokeObjectURL(n)}function j({threadCount:e,sampledMs:t,updatedAt:n,paused:a,onTogglePause:s,refreshing:c,onRefresh:l,actions:d}){return(0,M.jsxs)(`div`,{className:`flex flex-wrap items-center gap-2 text-xs text-muted-foreground`,children:[(0,M.jsxs)(`span`,{children:[e,` threads · CPU sampled over `,t,` ms`,n?` · updated ${new Date(n).toLocaleTimeString()}`:``]}),(0,M.jsxs)(`div`,{className:`ml-auto flex flex-wrap items-center gap-1`,children:[d,(0,M.jsxs)(u,{type:`button`,size:`xs`,variant:`outline`,onClick:s,children:[a?(0,M.jsx)(o,{}):(0,M.jsx)(r,{}),a?`Resume`:`Pause`]}),(0,M.jsxs)(u,{type:`button`,size:`xs`,variant:`outline`,loading:c,onClick:l,children:[(0,M.jsx)(i,{}),` Refresh`]})]})]})}var M;function N(){return(N=e((()=>{l(),a(),M=n();try{j.displayName=`ThreadsToolbar`,j.__docgenInfo={description:`Snapshot summary with Pause/Resume of the polling and a manual Refresh.`,displayName:`ThreadsToolbar`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,methods:[],props:{threadCount:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`threadCount`,required:!0,tags:{},type:{name:`number`}},sampledMs:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:`Window the CPU figures were measured over.`,name:`sampledMs`,required:!0,tags:{},type:{name:`number`}},updatedAt:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:`When the snapshot arrived (ms since epoch); 0 or absent before the first one.`,name:`updatedAt`,required:!1,tags:{},type:{name:`number`}},paused:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`paused`,required:!0,tags:{},type:{name:`boolean`}},onTogglePause:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`onTogglePause`,required:!0,tags:{},type:{name:`() => void`}},refreshing:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`refreshing`,required:!0,tags:{},type:{name:`boolean`}},onRefresh:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`onRefresh`,required:!0,tags:{},type:{name:`() => void`}},actions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:`Host buttons, shown before Pause and Refresh.`,name:`actions`,required:!1,tags:{},type:{name:`ReactNode`}}},tags:{}}}catch{}})))()}function _e({threadId:e,snapshotThread:t,cpuTimeEnabled:n,onSelectThread:r,canDownload:i=!0,renderDetailExtra:a,renderStack:o,frameActions:s}){let{client:c,keys:l,scope:u}=O(),d=y({queryKey:l.threadStack(e),queryFn:({signal:t})=>c.threadStack(e,{signal:t})}),f=_({mutationFn:()=>c.threadDump(),onSuccess:e=>A(`jvm-threads-${u.replace(/[^\w.-]+/g,`_`)}.txt`,e)}),p=d.data;return(0,I.jsx)(me,{threadId:e,thread:p?.thread??t,inSnapshot:t!==void 0,cpuTimeEnabled:n,stack:p,stackError:d.error,refreshing:d.isFetching,onRefresh:()=>void d.refetch(),onSelectThread:r,dumpPending:f.isPending,dumpError:f.error,...i&&p?{onDownloadStack:()=>A(ce(p.thread),p.text)}:{},...i?{onDownloadDump:()=>f.mutate()}:{},...p&&a?{extra:a(p)}:{},...o?{renderStack:o}:{},...s?{frameActions:s}:{}})}function P({state:e,onStateChange:t,canDownload:n,pollMs:r=R,rowExtra:i,getSearchText:a,renderDetailExtra:o,renderStack:s,frameActions:l,toolbarActions:u,className:d}){if(s&&l)throw Error(`ThreadsSurface takes renderStack or frameActions, not both: renderStack replaces the stack that frameActions decorates`);let{client:p,keys:m}=O(),[h,g]=(0,F.useState)(!1),_=y({queryKey:m.threads,queryFn:({signal:e})=>p.threads({sampleMs:L},{signal:e}),refetchInterval:!h&&r,refetchIntervalInBackground:!1}),v=ue(e.thread),b=(0,F.useMemo)(()=>se(e.states),[e.states]),x=n=>t({...e,thread:String(n)}),S=n=>{let r=new Set(b);r.delete(n)||r.add(n),t(k(e,`states`,oe(r)))};if(_.isPending)return(0,I.jsx)(f,{});if(!_.data)return(0,I.jsx)(C,{title:`Threads unavailable`,error:_.error});let{threads:w,deadlocked:T,cpuTimeEnabled:E,sampledMs:D}=_.data;return(0,I.jsxs)(`section`,{className:c(`flex h-full min-h-0 flex-col gap-2 p-3`,d),children:[(0,I.jsx)(fe,{deadlocked:T,threads:w,onSelect:x}),(0,I.jsx)(j,{threadCount:w.length,sampledMs:D,updatedAt:_.dataUpdatedAt,paused:h,onTogglePause:()=>g(!h),refreshing:_.isFetching,onRefresh:()=>void _.refetch(),actions:u}),_.error?(0,I.jsx)(C,{title:`Thread snapshot refresh failed`,error:_.error}):null,(0,I.jsx)(ee,{className:`flex min-h-0 flex-1 rounded-md border border-border`,defaultSplit:38,minLeft:22,minRight:30,left:(0,I.jsx)(ge,{threads:w,cpuTimeEnabled:E,selectedId:v,onSelect:x,query:e.q??``,onQueryChange:n=>t(k(e,`q`,n)),sort:ae(e.sort),onSortChange:n=>t(k(e,`sort`,n===`cpu`?``:n)),states:b,onToggleState:S,onClear:()=>t(k(k(e,`q`,``),`states`,``)),...i?{rowExtra:i}:{},...a?{getSearchText:a}:{}}),right:(0,I.jsx)(`div`,{className:`h-full min-h-0 overflow-auto bg-muted/10`,children:v===null?(0,I.jsx)(`p`,{className:`p-4 text-xs text-muted-foreground`,children:`Select a thread to read its stack.`}):(0,I.jsx)(_e,{threadId:v,snapshotThread:w.find(e=>e.id===v),cpuTimeEnabled:E,onSelectThread:x,...n===void 0?{}:{canDownload:n},...o?{renderDetailExtra:o}:{},...s?{renderStack:s}:{},...l?{frameActions:l}:{}},v)})})]})}var F,I,L,R;function z(){return(z=e((()=>{F=t(),v(),b(),d(),x(),s(),S(),le(),de(),pe(),he(),N(),ne(),I=n(),L=200,R=5e3;try{P.displayName=`ThreadsSurface`,P.__docgenInfo={description:`Every live thread of the JVM in scope, grouped by name family with CPU, state
and lock contention; polls a fresh snapshot (pausable), flags deadlocks, and
shows the selected thread's stack with repeated recursion folded.`,displayName:`ThreadsSurface`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,methods:[],props:{state:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:``,name:`state`,required:!0,tags:{},type:{name:`ThreadsViewState`}},onStateChange:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:``,name:`onStateChange`,required:!0,tags:{},type:{name:`(next: ThreadsViewState) => void`}},canDownload:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`The host lets this operator download stacks and the full dump. Default true.`,name:`canDownload`,required:!1,tags:{},type:{name:`boolean`}},pollMs:{defaultValue:{value:`5000`},declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Time between snapshot refreshes while not paused. Default 5000.`,name:`pollMs`,required:!1,tags:{},type:{name:`number`}},rowExtra:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host content under a thread's own lines in the tree, e.g. a finding summary.`,name:`rowExtra`,required:!1,tags:{},type:{name:`(thread: JvmThread) => ReactNode`}},getSearchText:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host text the tree filter also matches for a thread.`,name:`getSearchText`,required:!1,tags:{},type:{name:`(thread: JvmThread) => string`}},renderDetailExtra:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host content between the selected thread's facts and its stack.`,name:`renderDetailExtra`,required:!1,tags:{},type:{name:`(stack: JvmThreadStack) => ReactNode`}},toolbarActions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host buttons in the toolbar, before Pause and Refresh.`,name:`toolbarActions`,required:!1,tags:{},type:{name:`ReactNode`}},renderStack:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Replaces the default folded stack trace.`,name:`renderStack`,required:!1,tags:{},type:{name:`(stack: JvmThreadStack) => ReactNode`}},frameActions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:"Trailing action on each row of the default folded stack trace, e.g. a link to the frame's class source. Throws when given together with `renderStack`, which replaces that trace.",name:`frameActions`,required:!1,tags:{},type:{name:`StackFrameActions`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}})))()}function ve({initial:e,recursion:t=!1,...n}){let[r]=(0,B.useState)(()=>{let e=re(),n=E.find(e=>e.id===21);return!t||!n?e:{...e,threadStack:async t=>t===21?{thread:n,text:w(n,150),frames:[]}:e.threadStack(t)}}),[i]=(0,B.useState)(()=>new g({defaultOptions:{queries:{retry:!1}}})),[a,o]=(0,B.useState)(e);return(0,V.jsx)(p,{client:i,children:(0,V.jsx)(ie,{client:r,scope:`story`,children:(0,V.jsx)(`div`,{className:`h-[680px]`,children:(0,V.jsx)(P,{state:a,onStateChange:o,...n})})})})}var B,V,H,U,W,G,K,q,J,Y,X,Z,Q,ye;function $(){return($=e((()=>{B=t(),h(),m(),D(),T(),te(),z(),V=n(),{expect:H,userEvent:U,within:W}=__STORYBOOK_MODULE_TEST__,G={title:`JVM/ThreadsSurface`,component:ve,parameters:{layout:`fullscreen`},args:{initial:{}}},K={play:async({canvasElement:e})=>{let t=W(e);await H(await t.findByRole(`alert`)).toHaveTextContent(`Deadlock`),await H(t.getByText(`Select a thread to read its stack.`)).toBeInTheDocument()}},q={args:{initial:{thread:`22`}},play:async({canvasElement:e})=>{let t=W(e);await H(await t.findByRole(`heading`,{name:`http-nio-8080-exec-2`})).toBeInTheDocument(),await U.click(W(t.getByRole(`alert`)).getByRole(`button`,{name:`http-nio-8080-exec-3`})),await H(await t.findByRole(`heading`,{name:`http-nio-8080-exec-3`})).toBeInTheDocument()}},J={args:{initial:{thread:`21`},recursion:!0},play:async({canvasElement:e})=>{await H(await W(e).findByText(/block repeats 150× on this stack/)).toBeInTheDocument()}},Y={args:{initial:{states:`BLOCKED`,sort:`name`}}},X={args:{initial:{thread:`21`},rowExtra:e=>e.cpuPercent!==null&&e.cpuPercent>10?(0,V.jsx)(`span`,{children:`hot thread`}):null,toolbarActions:(0,V.jsx)(`button`,{type:`button`,className:`rounded border border-border px-2 text-[11px]`,children:`Analyze`}),renderDetailExtra:e=>(0,V.jsxs)(`p`,{className:`rounded border border-border bg-muted/30 p-2`,children:[`Host analysis of `,e.thread.name]})}},Z={args:{initial:{thread:`22`},frameActions:e=>e.kind===`frame`?(0,V.jsx)(`button`,{type:`button`,"aria-label":`Open ${e.functionName}`,className:`rounded border border-border px-1.5 text-[10px]`,children:`Source`}):null},play:async({canvasElement:e})=>{await H((await W(e).findAllByRole(`button`,{name:/^Open /})).length).toBeGreaterThan(0)}},Q={args:{initial:{thread:`21`},canDownload:!1}},ye=[`Overview`,`DeadlockedThreadSelected`,`RecursionFolded`,`FilteredToBlocked`,`HostSlots`,`FrameActions`,`WithoutDownloads`],K.parameters={...K.parameters,docs:{...K.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Deadlock");
    await expect(canvas.getByText("Select a thread to read its stack.")).toBeInTheDocument();
  }
}`,...K.parameters?.docs?.source}}},q.parameters={...q.parameters,docs:{...q.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      thread: "22"
    }
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("heading", {
      name: "http-nio-8080-exec-2"
    })).toBeInTheDocument();
    await userEvent.click(within(canvas.getByRole("alert")).getByRole("button", {
      name: "http-nio-8080-exec-3"
    }));
    await expect(await canvas.findByRole("heading", {
      name: "http-nio-8080-exec-3"
    })).toBeInTheDocument();
  }
}`,...q.parameters?.docs?.source}}},J.parameters={...J.parameters,docs:{...J.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      thread: "21"
    },
    recursion: true
  },
  play: async ({
    canvasElement
  }) => {
    await expect(await within(canvasElement).findByText(/block repeats 150× on this stack/)).toBeInTheDocument();
  }
}`,...J.parameters?.docs?.source}}},Y.parameters={...Y.parameters,docs:{...Y.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      states: "BLOCKED",
      sort: "name"
    }
  }
}`,...Y.parameters?.docs?.source}}},X.parameters={...X.parameters,docs:{...X.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      thread: "21"
    },
    rowExtra: thread => thread.cpuPercent !== null && thread.cpuPercent > 10 ? <span>hot thread</span> : null,
    toolbarActions: <button type="button" className="rounded border border-border px-2 text-[11px]">Analyze</button>,
    renderDetailExtra: stack => <p className="rounded border border-border bg-muted/30 p-2">Host analysis of {stack.thread.name}</p>
  }
}`,...X.parameters?.docs?.source}}},Z.parameters={...Z.parameters,docs:{...Z.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      thread: "22"
    },
    frameActions: frame => frame.kind === "frame" ? <button type="button" aria-label={\`Open \${frame.functionName}\`} className="rounded border border-border px-1.5 text-[10px]">
          Source
        </button> : null
  },
  play: async ({
    canvasElement
  }) => {
    await expect((await within(canvasElement).findAllByRole("button", {
      name: /^Open /
    })).length).toBeGreaterThan(0);
  }
}`,...Z.parameters?.docs?.source}}},Q.parameters={...Q.parameters,docs:{...Q.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      thread: "21"
    },
    canDownload: false
  }
}`,...Q.parameters?.docs?.source}}}})))()}$();export{q as DeadlockedThreadSelected,Y as FilteredToBlocked,Z as FrameActions,X as HostSlots,K as Overview,J as RecursionFolded,Q as WithoutDownloads,ye as __namedExportsOrder,G as default};