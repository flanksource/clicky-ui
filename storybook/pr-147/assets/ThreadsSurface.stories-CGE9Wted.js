import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{Yo as r,ii as i,n as a,qo as o}from"./icons-BQ7jqd-k.js";import{n as s,t as c}from"./utils-DLaO06-s.js";import{n as l,t as u}from"./button-C3KSLvnR.js";import{i as d,t as f}from"./loading-CD61S6R0.js";import{n as p,r as m}from"./QueryClientProvider-b6YDq6fV.js";import{n as h,t as g}from"./queryClient-lXfmqi15.js";import{n as _,t as v}from"./useMutation-BhSzItgK.js";import{n as y,t as b}from"./useQuery-B6YeEONc.js";import{n as x,t as ee}from"./SplitPane-BVasSA6z.js";import{t as S}from"./download-text-CM7KaOuc.js";import{n as C,t as w}from"./InlineError-CW9d1G8J.js";import{i as T,r as E,t as D}from"./threads-ccOpv6A7.js";import{c as te,i as O,n as ne,r as re,s as ie,t as ae}from"./JvmProvider-BsAS76pF.js";import{d as oe,f as se,h as k,l as ce,p as le,s as ue,u as de}from"./LockOwnerButton-7KzYpxnr.js";import{n as fe,t as pe}from"./DeadlockCallout-vd8uNXaJ.js";import{n as me,t as he}from"./ThreadDetail-Ce7HMiKp.js";import{n as ge,t as _e}from"./ThreadTree-BAZvm2Mk.js";function A({threadCount:e,sampledMs:t,updatedAt:n,paused:a,onTogglePause:s,refreshing:c,onRefresh:l,actions:d}){return(0,j.jsxs)(`div`,{className:`flex flex-wrap items-center gap-2 text-xs text-muted-foreground`,children:[(0,j.jsxs)(`span`,{children:[e,` threads · CPU sampled over `,t,` ms`,n?` · updated ${new Date(n).toLocaleTimeString()}`:``]}),(0,j.jsxs)(`div`,{className:`ml-auto flex flex-wrap items-center gap-1`,children:[d,(0,j.jsxs)(u,{type:`button`,size:`xs`,variant:`outline`,onClick:s,children:[a?(0,j.jsx)(r,{}):(0,j.jsx)(o,{}),a?`Resume`:`Pause`]}),(0,j.jsxs)(u,{type:`button`,size:`xs`,variant:`outline`,loading:c,onClick:l,children:[(0,j.jsx)(i,{}),` Refresh`]})]})]})}var j;function M(){return(M=e((()=>{l(),a(),j=n();try{A.displayName=`ThreadsToolbar`,A.__docgenInfo={description:`Snapshot summary with Pause/Resume of the polling and a manual Refresh.`,displayName:`ThreadsToolbar`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,methods:[],props:{threadCount:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`threadCount`,required:!0,tags:{},type:{name:`number`}},sampledMs:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:`Window the CPU figures were measured over.`,name:`sampledMs`,required:!0,tags:{},type:{name:`number`}},updatedAt:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:`When the snapshot arrived (ms since epoch); 0 or absent before the first one.`,name:`updatedAt`,required:!1,tags:{},type:{name:`number`}},paused:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`paused`,required:!0,tags:{},type:{name:`boolean`}},onTogglePause:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`onTogglePause`,required:!0,tags:{},type:{name:`() => void`}},refreshing:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`refreshing`,required:!0,tags:{},type:{name:`boolean`}},onRefresh:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:``,name:`onRefresh`,required:!0,tags:{},type:{name:`() => void`}},actions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/threads/ThreadsToolbar.tsx`,name:`TypeLiteral`}],description:`Host buttons, shown before Pause and Refresh.`,name:`actions`,required:!1,tags:{},type:{name:`ReactNode`}}},tags:{}}}catch{}})))()}function ve({threadId:e,snapshotThread:t,cpuTimeEnabled:n,onSelectThread:r,canDownload:i=!0,renderDetailExtra:a,renderStack:o,frameActions:s}){let{client:c,keys:l,scope:u}=O(),d=y({queryKey:l.threadStack(e),queryFn:({signal:t})=>c.threadStack(e,{signal:t})}),f=_({mutationFn:()=>c.threadDump(),onSuccess:e=>S(`jvm-threads-${u.replace(/[^\w.-]+/g,`_`)}.txt`,e)}),p=d.data;return(0,F.jsx)(he,{threadId:e,thread:p?.thread??t,inSnapshot:t!==void 0,cpuTimeEnabled:n,stack:p,stackError:d.error,refreshing:d.isFetching,onRefresh:()=>void d.refetch(),onSelectThread:r,dumpPending:f.isPending,dumpError:f.error,...i&&p?{onDownloadStack:()=>S(le(p.thread),p.text)}:{},...i?{onDownloadDump:()=>f.mutate()}:{},...p&&a?{extra:a(p)}:{},...o?{renderStack:o}:{},...s?{frameActions:s}:{}})}function N({state:e,onStateChange:t,canDownload:n,pollMs:r=L,rowExtra:i,getSearchText:a,renderDetailExtra:o,renderStack:s,frameActions:l,toolbarActions:u,className:d}){if(s&&l)throw Error(`ThreadsSurface takes renderStack or frameActions, not both: renderStack replaces the stack that frameActions decorates`);let{client:p,keys:m}=O(),[h,g]=(0,P.useState)(!1),_=y({queryKey:m.threads,queryFn:({signal:e})=>p.threads({sampleMs:I},{signal:e}),refetchInterval:!h&&r,refetchIntervalInBackground:!1}),v=de(e.thread),b=(0,P.useMemo)(()=>ce(e.states),[e.states]),x=n=>t({...e,thread:String(n)}),S=n=>{let r=new Set(b);r.delete(n)||r.add(n),t(k(e,`states`,se(r)))};if(_.isPending)return(0,F.jsx)(f,{});if(!_.data)return(0,F.jsx)(w,{title:`Threads unavailable`,error:_.error});let{threads:C,deadlocked:T,cpuTimeEnabled:E,sampledMs:D}=_.data;return(0,F.jsxs)(`section`,{className:c(`flex h-full min-h-0 flex-col gap-2 p-3`,d),children:[(0,F.jsx)(pe,{deadlocked:T,threads:C,onSelect:x}),(0,F.jsx)(A,{threadCount:C.length,sampledMs:D,updatedAt:_.dataUpdatedAt,paused:h,onTogglePause:()=>g(!h),refreshing:_.isFetching,onRefresh:()=>void _.refetch(),actions:u}),_.error?(0,F.jsx)(w,{title:`Thread snapshot refresh failed`,error:_.error}):null,(0,F.jsx)(ee,{className:`flex min-h-0 flex-1 rounded-md border border-border`,defaultSplit:38,minLeft:22,minRight:30,left:(0,F.jsx)(_e,{threads:C,cpuTimeEnabled:E,selectedId:v,onSelect:x,query:e.q??``,onQueryChange:n=>t(k(e,`q`,n)),sort:oe(e.sort),onSortChange:n=>t(k(e,`sort`,n===`cpu`?``:n)),states:b,onToggleState:S,onClear:()=>t(k(k(e,`q`,``),`states`,``)),...i?{rowExtra:i}:{},...a?{getSearchText:a}:{}}),right:(0,F.jsx)(`div`,{className:`h-full min-h-0 overflow-auto bg-muted/10`,children:v===null?(0,F.jsx)(`p`,{className:`p-4 text-xs text-muted-foreground`,children:`Select a thread to read its stack.`}):(0,F.jsx)(ve,{threadId:v,snapshotThread:C.find(e=>e.id===v),cpuTimeEnabled:E,onSelectThread:x,...n===void 0?{}:{canDownload:n},...o?{renderDetailExtra:o}:{},...s?{renderStack:s}:{},...l?{frameActions:l}:{}},v)})})]})}var P,F,I,L;function R(){return(R=e((()=>{P=t(),v(),b(),d(),x(),s(),C(),ue(),fe(),me(),ge(),M(),re(),F=n(),I=200,L=5e3;try{N.displayName=`ThreadsSurface`,N.__docgenInfo={description:`Every live thread of the JVM in scope, grouped by name family with CPU, state
and lock contention; polls a fresh snapshot (pausable), flags deadlocks, and
shows the selected thread's stack with repeated recursion folded.`,displayName:`ThreadsSurface`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,methods:[],props:{state:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:``,name:`state`,required:!0,tags:{},type:{name:`ThreadsViewState`}},onStateChange:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:``,name:`onStateChange`,required:!0,tags:{},type:{name:`(next: ThreadsViewState) => void`}},canDownload:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`The host lets this operator download stacks and the full dump. Default true.`,name:`canDownload`,required:!1,tags:{},type:{name:`boolean`}},pollMs:{defaultValue:{value:`5000`},declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Time between snapshot refreshes while not paused. Default 5000.`,name:`pollMs`,required:!1,tags:{},type:{name:`number`}},rowExtra:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host content under a thread's own lines in the tree, e.g. a finding summary.`,name:`rowExtra`,required:!1,tags:{},type:{name:`(thread: JvmThread) => ReactNode`}},getSearchText:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host text the tree filter also matches for a thread.`,name:`getSearchText`,required:!1,tags:{},type:{name:`(thread: JvmThread) => string`}},renderDetailExtra:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host content between the selected thread's facts and its stack.`,name:`renderDetailExtra`,required:!1,tags:{},type:{name:`(stack: JvmThreadStack) => ReactNode`}},toolbarActions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Host buttons in the toolbar, before Pause and Refresh.`,name:`toolbarActions`,required:!1,tags:{},type:{name:`ReactNode`}},renderStack:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:`Replaces the default folded stack trace.`,name:`renderStack`,required:!1,tags:{},type:{name:`(stack: JvmThreadStack) => ReactNode`}},frameActions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:"Trailing action on each row of the default folded stack trace, e.g. a link to the frame's class source. Throws when given together with `renderStack`, which replaces that trace.",name:`frameActions`,required:!1,tags:{},type:{name:`StackFrameActions`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ThreadsSurface.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}})))()}function ye({initial:e,recursion:t=!1,...n}){let[r]=(0,z.useState)(()=>{let e=ie(),n=D.find(e=>e.id===21);return!t||!n?e:{...e,threadStack:async t=>t===21?{thread:n,text:T(n,150),frames:[]}:e.threadStack(t)}}),[i]=(0,z.useState)(()=>new g({defaultOptions:{queries:{retry:!1}}})),[a,o]=(0,z.useState)(e);return(0,B.jsx)(p,{client:i,children:(0,B.jsx)(ae,{client:r,scope:`story`,children:(0,B.jsx)(`div`,{className:`h-[680px]`,children:(0,B.jsx)(N,{state:a,onStateChange:o,...n})})})})}var z,B,V,H,U,W,G,K,q,J,Y,X,Z,Q;function $(){return($=e((()=>{z=t(),h(),m(),te(),E(),ne(),R(),B=n(),{expect:V,userEvent:H,within:U}=__STORYBOOK_MODULE_TEST__,W={title:`JVM/ThreadsSurface`,component:ye,parameters:{layout:`fullscreen`},args:{initial:{}}},G={play:async({canvasElement:e})=>{let t=U(e);await V(await t.findByRole(`alert`)).toHaveTextContent(`Deadlock`),await V(t.getByText(`Select a thread to read its stack.`)).toBeInTheDocument()}},K={args:{initial:{thread:`22`}},play:async({canvasElement:e})=>{let t=U(e);await V(await t.findByRole(`heading`,{name:`http-nio-8080-exec-2`})).toBeInTheDocument(),await H.click(U(t.getByRole(`alert`)).getByRole(`button`,{name:`http-nio-8080-exec-3`})),await V(await t.findByRole(`heading`,{name:`http-nio-8080-exec-3`})).toBeInTheDocument()}},q={args:{initial:{thread:`21`},recursion:!0},play:async({canvasElement:e})=>{await V(await U(e).findByText(/block repeats 150× on this stack/)).toBeInTheDocument()}},J={args:{initial:{states:`BLOCKED`,sort:`name`}}},Y={args:{initial:{thread:`21`},rowExtra:e=>e.cpuPercent!==null&&e.cpuPercent>10?(0,B.jsx)(`span`,{children:`hot thread`}):null,toolbarActions:(0,B.jsx)(`button`,{type:`button`,className:`rounded border border-border px-2 text-[11px]`,children:`Analyze`}),renderDetailExtra:e=>(0,B.jsxs)(`p`,{className:`rounded border border-border bg-muted/30 p-2`,children:[`Host analysis of `,e.thread.name]})}},X={args:{initial:{thread:`22`},frameActions:e=>e.kind===`frame`?(0,B.jsx)(`button`,{type:`button`,"aria-label":`Open ${e.functionName}`,className:`rounded border border-border px-1.5 text-[10px]`,children:`Source`}):null},play:async({canvasElement:e})=>{await V((await U(e).findAllByRole(`button`,{name:/^Open /})).length).toBeGreaterThan(0)}},Z={args:{initial:{thread:`21`},canDownload:!1}},Q=[`Overview`,`DeadlockedThreadSelected`,`RecursionFolded`,`FilteredToBlocked`,`HostSlots`,`FrameActions`,`WithoutDownloads`],G.parameters={...G.parameters,docs:{...G.parameters?.docs,source:{originalSource:`{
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