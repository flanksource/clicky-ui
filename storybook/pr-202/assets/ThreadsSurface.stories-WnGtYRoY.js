import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,r as i}from"./QueryClientProvider-b6YDq6fV.js";import{n as a,t as o}from"./queryClient-lXfmqi15.js";import{n as s,t as c}from"./useMutation-BhSzItgK.js";import{n as l,t as u}from"./useQuery-B6YeEONc.js";import{Yo as d,Zo as f,n as p,oi as m}from"./icons-B3wd6wGD.js";import{n as h,t as ee}from"./utils-DLaO06-s.js";import{n as g,t as _}from"./button-C3KSLvnR.js";import{i as v,t as te}from"./loading-CD61S6R0.js";import{n as y,t as ne}from"./SplitPane-BVasSA6z.js";import{n as b,t as x}from"./InlineError-CVe-nAap.js";import{i as S,r as C,t as w}from"./threads-ccOpv6A7.js";import{c as T,i as E,n as re,r as ie,s as ae,t as oe}from"./JvmProvider-BsAS76pF.js";import{d as se,f as ce,h as D,l as le,p as ue,s as de,u as fe}from"./LockOwnerButton-7KzYpxnr.js";import{n as pe,t as me}from"./DeadlockCallout-B4I9TFcp.js";import{n as he,t as O}from"./ThreadDetail-ChP_5w-p.js";import{n as ge,t as _e}from"./ThreadTree-DZA7KTdG.js";function k(e,t){let n=URL.createObjectURL(new Blob([t],{type:`text/plain;charset=utf-8`})),r=document.createElement(`a`);r.href=n,r.download=e,r.click(),URL.revokeObjectURL(n)}function A({threadCount:e,sampledMs:t,updatedAt:n,paused:r,onTogglePause:i,refreshing:a,onRefresh:o,actions:s}){return(0,j.jsxs)(`div`,{className:`flex flex-wrap items-center gap-2 text-xs text-muted-foreground`,children:[(0,j.jsxs)(`span`,{children:[e,` threads · CPU sampled over `,t,` ms`,n?` · updated ${new Date(n).toLocaleTimeString()}`:``]}),(0,j.jsxs)(`div`,{className:`ml-auto flex flex-wrap items-center gap-1`,children:[s,(0,j.jsxs)(_,{type:`button`,size:`xs`,variant:`outline`,onClick:i,children:[r?(0,j.jsx)(f,{}):(0,j.jsx)(d,{}),r?`Resume`:`Pause`]}),(0,j.jsxs)(_,{type:`button`,size:`xs`,variant:`outline`,loading:a,onClick:o,children:[(0,j.jsx)(m,{}),` Refresh`]})]})]})}var j;function M(){return(M=e((()=>{g(),p(),j=n();try{A.displayName=`ThreadsToolbar`,A.__docgenInfo={description:`Snapshot summary with Pause/Resume of the polling and a manual Refresh.`,displayName:`ThreadsToolbar`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,methods:[],props:{threadCount:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`threadCount`,required:!0,tags:{},type:{name:`number`}},sampledMs:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:`Window the CPU figures were measured over.`,name:`sampledMs`,required:!0,tags:{},type:{name:`number`}},updatedAt:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:`When the snapshot arrived (ms since epoch); 0 or absent before the first one.`,name:`updatedAt`,required:!1,tags:{},type:{name:`number`}},paused:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`paused`,required:!0,tags:{},type:{name:`boolean`}},onTogglePause:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`onTogglePause`,required:!0,tags:{},type:{name:`() => void`}},refreshing:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`refreshing`,required:!0,tags:{},type:{name:`boolean`}},onRefresh:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`onRefresh`,required:!0,tags:{},type:{name:`() => void`}},actions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:`Host buttons, shown before Pause and Refresh.`,name:`actions`,required:!1,tags:{},type:{name:`ReactNode`}}},tags:{}}}catch{}})))()}function ve({threadId:e,snapshotThread:t,cpuTimeEnabled:n,onSelectThread:r,canDownload:i=!0,renderDetailExtra:a,renderStack:o,frameActions:c}){let{client:u,keys:d,scope:f}=E(),p=l({queryKey:d.threadStack(e),queryFn:({signal:t})=>u.threadStack(e,{signal:t})}),m=s({mutationFn:()=>u.threadDump(),onSuccess:e=>k(`jvm-threads-${f.replace(/[^\w.-]+/g,`_`)}.txt`,e)}),h=p.data;return(0,F.jsx)(O,{threadId:e,thread:h?.thread??t,inSnapshot:t!==void 0,cpuTimeEnabled:n,stack:h,stackError:p.error,refreshing:p.isFetching,onRefresh:()=>void p.refetch(),onSelectThread:r,dumpPending:m.isPending,dumpError:m.error,...i&&h?{onDownloadStack:()=>k(ue(h.thread),h.text)}:{},...i?{onDownloadDump:()=>m.mutate()}:{},...h&&a?{extra:a(h)}:{},...o?{renderStack:o}:{},...c?{frameActions:c}:{}})}function N({state:e,onStateChange:t,canDownload:n,pollMs:r=L,rowExtra:i,getSearchText:a,renderDetailExtra:o,renderStack:s,frameActions:c,toolbarActions:u,className:d}){if(s&&c)throw Error(`ThreadsSurface takes renderStack or frameActions, not both: renderStack replaces the stack that frameActions decorates`);let{client:f,keys:p}=E(),[m,h]=(0,P.useState)(!1),g=l({queryKey:p.threads,queryFn:({signal:e})=>f.threads({sampleMs:I},{signal:e}),refetchInterval:!m&&r,refetchIntervalInBackground:!1}),_=fe(e.thread),v=(0,P.useMemo)(()=>le(e.states),[e.states]),y=n=>t({...e,thread:String(n)}),b=n=>{let r=new Set(v);r.delete(n)||r.add(n),t(D(e,`states`,ce(r)))};if(g.isPending)return(0,F.jsx)(te,{});if(!g.data)return(0,F.jsx)(x,{title:`Threads unavailable`,error:g.error});let{threads:S,deadlocked:C,cpuTimeEnabled:w,sampledMs:T}=g.data;return(0,F.jsxs)(`section`,{className:ee(`flex h-full min-h-0 flex-col gap-2 p-3`,d),children:[(0,F.jsx)(me,{deadlocked:C,threads:S,onSelect:y}),(0,F.jsx)(A,{threadCount:S.length,sampledMs:T,updatedAt:g.dataUpdatedAt,paused:m,onTogglePause:()=>h(!m),refreshing:g.isFetching,onRefresh:()=>void g.refetch(),actions:u}),g.error?(0,F.jsx)(x,{title:`Thread snapshot refresh failed`,error:g.error}):null,(0,F.jsx)(ne,{className:`flex min-h-0 flex-1 rounded-md border border-border`,defaultSplit:38,minLeft:22,minRight:30,left:(0,F.jsx)(_e,{threads:S,cpuTimeEnabled:w,selectedId:_,onSelect:y,query:e.q??``,onQueryChange:n=>t(D(e,`q`,n)),sort:se(e.sort),onSortChange:n=>t(D(e,`sort`,n===`cpu`?``:n)),states:v,onToggleState:b,onClear:()=>t(D(D(e,`q`,``),`states`,``)),...i?{rowExtra:i}:{},...a?{getSearchText:a}:{}}),right:(0,F.jsx)(`div`,{className:`h-full min-h-0 overflow-auto bg-muted/10`,children:_===null?(0,F.jsx)(`p`,{className:`p-4 text-xs text-muted-foreground`,children:`Select a thread to read its stack.`}):(0,F.jsx)(ve,{threadId:_,snapshotThread:S.find(e=>e.id===_),cpuTimeEnabled:w,onSelectThread:y,...n===void 0?{}:{canDownload:n},...o?{renderDetailExtra:o}:{},...s?{renderStack:s}:{},...c?{frameActions:c}:{}},_)})})]})}var P,F,I,L;function R(){return(R=e((()=>{P=t(),c(),u(),v(),y(),h(),b(),de(),pe(),he(),ge(),M(),ie(),F=n(),I=200,L=5e3;try{N.displayName=`ThreadsSurface`,N.__docgenInfo={description:`Every live thread of the JVM in scope, grouped by name family with CPU, state
and lock contention; polls a fresh snapshot (pausable), flags deadlocks, and
shows the selected thread's stack with repeated recursion folded.`,displayName:`ThreadsSurface`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,methods:[],props:{state:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:``,name:`state`,required:!0,tags:{},type:{name:`ThreadsViewState`}},onStateChange:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:``,name:`onStateChange`,required:!0,tags:{},type:{name:`(next: ThreadsViewState) => void`}},canDownload:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`The host lets this operator download stacks and the full dump. Default true.`,name:`canDownload`,required:!1,tags:{},type:{name:`boolean`}},pollMs:{defaultValue:{value:`5000`},declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Time between snapshot refreshes while not paused. Default 5000.`,name:`pollMs`,required:!1,tags:{},type:{name:`number`}},rowExtra:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host content under a thread's own lines in the tree, e.g. a finding summary.`,name:`rowExtra`,required:!1,tags:{},type:{name:`(thread: JvmThread) => ReactNode`}},getSearchText:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host text the tree filter also matches for a thread.`,name:`getSearchText`,required:!1,tags:{},type:{name:`(thread: JvmThread) => string`}},renderDetailExtra:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host content between the selected thread's facts and its stack.`,name:`renderDetailExtra`,required:!1,tags:{},type:{name:`(stack: JvmThreadStack) => ReactNode`}},toolbarActions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host buttons in the toolbar, before Pause and Refresh.`,name:`toolbarActions`,required:!1,tags:{},type:{name:`ReactNode`}},renderStack:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Replaces the default folded stack trace.`,name:`renderStack`,required:!1,tags:{},type:{name:`(stack: JvmThreadStack) => ReactNode`}},frameActions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:"Trailing action on each row of the default folded stack trace, e.g. a link to the frame's class source. Throws when given together with `renderStack`, which replaces that trace.",name:`frameActions`,required:!1,tags:{},type:{name:`StackFrameActions`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}})))()}function ye({initial:e,recursion:t=!1,...n}){let[i]=(0,z.useState)(()=>{let e=ae(),n=w.find(e=>e.id===21);return!t||!n?e:{...e,threadStack:async t=>t===21?{thread:n,text:S(n,150),frames:[]}:e.threadStack(t)}}),[a]=(0,z.useState)(()=>new o({defaultOptions:{queries:{retry:!1}}})),[s,c]=(0,z.useState)(e);return(0,B.jsx)(r,{client:a,children:(0,B.jsx)(oe,{client:i,scope:`story`,children:(0,B.jsx)(`div`,{className:`h-[680px]`,children:(0,B.jsx)(N,{state:s,onStateChange:c,...n})})})})}var z,B,V,H,U,W,G,K,q,J,Y,X,Z,Q;function $(){return($=e((()=>{z=t(),a(),i(),T(),C(),re(),R(),B=n(),{expect:V,userEvent:H,within:U}=__STORYBOOK_MODULE_TEST__,W={title:`JVM/ThreadsSurface`,component:ye,parameters:{layout:`fullscreen`},args:{initial:{}}},G={play:async({canvasElement:e})=>{let t=U(e);await V(await t.findByRole(`alert`)).toHaveTextContent(`Deadlock`),await V(t.getByText(`Select a thread to read its stack.`)).toBeInTheDocument()}},K={args:{initial:{thread:`22`}},play:async({canvasElement:e})=>{let t=U(e);await V(await t.findByRole(`heading`,{name:`http-nio-8080-exec-2`})).toBeInTheDocument(),await H.click(U(t.getByRole(`alert`)).getByRole(`button`,{name:`http-nio-8080-exec-3`})),await V(await t.findByRole(`heading`,{name:`http-nio-8080-exec-3`})).toBeInTheDocument()}},q={args:{initial:{thread:`21`},recursion:!0},play:async({canvasElement:e})=>{await V(await U(e).findByText(/block repeats 150× on this stack/)).toBeInTheDocument()}},J={args:{initial:{states:`BLOCKED`,sort:`name`}}},Y={args:{initial:{thread:`21`},rowExtra:e=>e.cpuPercent!==null&&e.cpuPercent>10?(0,B.jsx)(`span`,{children:`hot thread`}):null,toolbarActions:(0,B.jsx)(`button`,{type:`button`,className:`rounded border border-border px-2 text-[11px]`,children:`Analyze`}),renderDetailExtra:e=>(0,B.jsxs)(`p`,{className:`rounded border border-border bg-muted/30 p-2`,children:[`Host analysis of `,e.thread.name]})}},X={args:{initial:{thread:`22`},frameActions:e=>e.kind===`frame`?(0,B.jsx)(`button`,{type:`button`,"aria-label":`Open ${e.functionName}`,className:`rounded border border-border px-1.5 text-[10px]`,children:`Source`}):null},play:async({canvasElement:e})=>{await V((await U(e).findAllByRole(`button`,{name:/^Open /})).length).toBeGreaterThan(0)}},Z={args:{initial:{thread:`21`},canDownload:!1}},Q=[`Overview`,`DeadlockedThreadSelected`,`RecursionFolded`,`FilteredToBlocked`,`HostSlots`,`FrameActions`,`WithoutDownloads`],G.parameters={...G.parameters,docs:{...G.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Deadlock");
    await expect(canvas.getByText("Select a thread to read its stack.")).toBeInTheDocument();
  }
}`,...G.parameters?.docs?.source}}},K.parameters={...K.parameters,docs:{...K.parameters?.docs,source:{originalSource:`{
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
}`,...K.parameters?.docs?.source}}},q.parameters={...q.parameters,docs:{...q.parameters?.docs,source:{originalSource:`{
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
}`,...q.parameters?.docs?.source}}},J.parameters={...J.parameters,docs:{...J.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      states: "BLOCKED",
      sort: "name"
    }
  }
}`,...J.parameters?.docs?.source}}},Y.parameters={...Y.parameters,docs:{...Y.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      thread: "21"
    },
    rowExtra: thread => thread.cpuPercent !== null && thread.cpuPercent > 10 ? <span>hot thread</span> : null,
    toolbarActions: <button type="button" className="rounded border border-border px-2 text-[11px]">Analyze</button>,
    renderDetailExtra: stack => <p className="rounded border border-border bg-muted/30 p-2">Host analysis of {stack.thread.name}</p>
  }
}`,...Y.parameters?.docs?.source}}},X.parameters={...X.parameters,docs:{...X.parameters?.docs,source:{originalSource:`{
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
}`,...X.parameters?.docs?.source}}},Z.parameters={...Z.parameters,docs:{...Z.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      thread: "21"
    },
    canDownload: false
  }
}`,...Z.parameters?.docs?.source}}}})))()}$();export{K as DeadlockedThreadSelected,J as FilteredToBlocked,X as FrameActions,Y as HostSlots,G as Overview,q as RecursionFolded,Z as WithoutDownloads,Q as __namedExportsOrder,W as default};