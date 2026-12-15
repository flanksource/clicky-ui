import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{i as r,n as i,r as a}from"./QueryClientProvider-b6YDq6fV.js";import{n as o,t as s}from"./queryClient-lXfmqi15.js";import{n as c,t as l}from"./useInfiniteQuery-B3rQOAr_.js";import{n as u,t as d}from"./useMutation-BhSzItgK.js";import{n as ee,t as f}from"./useQuery-B6YeEONc.js";import{Ca as te,n as p,xa as m}from"./icons-BQ7jqd-k.js";import{n as h,t as ne}from"./button-CVo4nGbY.js";import{i as g,t as re}from"./loading-DGvF0cjn.js";import{n as _,t as v}from"./Workspace-CqJ5iTGs.js";import{n as ie,t as y}from"./MonacoProvider-CuasA_DE.js";import{t as b,u as x}from"./classes-BFK0cEJ7.js";import{n as ae,t as oe}from"./ClassBrowser-2Dovf8YA.js";import{n as se,t as S}from"./InlineError-n3Us0syY.js";import{n as C,t as ce}from"./ClassDownloads-CmwV3pW0.js";import{n as w,t as le}from"./CompileDiagnosticsList-BFTFCPJy.js";import{i as ue}from"./source-lines-QR9I9I97.js";import{n as de,t as fe}from"./DecompiledSourceView-BVNP6i5S.js";import{a as pe,i as me,n as T,o as he,r as ge,t as _e}from"./MethodPicker-fb7moE5l.js";import{i as ve,n as E,r as D,t as ye}from"./PatchActions-Z1UfaBaW.js";import{n as O,t as k}from"./PatchedClassList-Bu9hDmRo.js";import{a as be,c as xe,i as Se,n as Ce,o as we,r as Te,s as Ee,t as A}from"./JvmProvider-BsAS76pF.js";import{i as De,n as Oe,r as ke}from"./mutation-allowed-BK8QBYdq.js";function j(e,t){let n={};for(let[r,i]of Object.entries({...e,...t}))i&&(n[r]=i);return n}function Ae(e){return e.platform===`true`}function je(e){return e.filter(e=>e.line>0).map(e=>({line:e.line,column:e.column,message:e.message,severity:e.kind===`ERROR`?`error`:`warning`}))}function Me(e){let t=Number(e);return Number.isInteger(t)&&t>0?t:0}function M({qualifiedName:e,state:t,onStateChange:n,canMutate:i,requireConsent:a,onTraceMethod:o,sourceActions:s}){let{client:c,keys:l}=Se(),d=r(),f=we(),te=ee({queryKey:l.classLoaders,queryFn:({signal:e})=>c.classLoaders({signal:e}),staleTime:6e4}),p=be(),m=t.loader??``,h=ee({queryKey:l.classSource(e,m||void 0),queryFn:({signal:t})=>c.classSource({class:e,...m?{loader:m}:{}},{signal:t})}),[g,_]=(0,P.useState)(!1),[v,ie]=(0,P.useState)(``),[y,b]=(0,P.useState)(null),[x,ae]=(0,P.useState)(900),[oe,se]=(0,P.useState)(!1),[C,w]=(0,P.useState)(null),[de,me]=(0,P.useState)(void 0),T=h.data,E=T?.loader??m,D={class:e,...E?{loader:E}:{}},O=(p.data??[]).some(t=>t.class===e&&t.loader===E&&t.patched),k={runtime:f.data?.allowMutation,permitted:i??!0,consent:oe,requireConsent:a??!0},xe=Oe(k),Ce=()=>{_(!1),b(null),w(null)},Te=()=>Promise.all([d.invalidateQueries({queryKey:l.classSources}),d.invalidateQueries({queryKey:l.status})]),Ee=u({mutationFn:e=>c.compileClass({...D,source:e}),onMutate:()=>w(null),onSuccess:(e,t)=>b({source:t,result:e}),onError:e=>w({title:`Compile failed`,error:e})}),A=u({mutationFn:async e=>{let t=await c.patchClass({...D,source:e,leaseSeconds:x});if(t.success&&t.applied===!1)throw Error(`The agent compiled the class but did not apply it.`);return t},onMutate:()=>w(null),onSuccess:async(e,t)=>{e.success?(b({source:t,result:{...e,applied:!0}}),_(!1),await Te()):b({source:t,result:e})},onError:e=>w({title:`Patch failed`,error:e})}),De=u({mutationFn:()=>c.restoreClass(D),onMutate:()=>w(null),onSuccess:async()=>{Ce(),await Te()},onError:e=>w({title:`Restore failed`,error:e})}),Ae=Ee.isPending?`compile`:A.isPending?`patch`:De.isPending?`restore`:null,M=T?.source??``,N=(0,P.useMemo)(()=>M.split(`
`).length,[M]),I=(0,P.useMemo)(()=>ge({className:e,method:t.method??``,line:Me(t.line),methods:T?.methods??[],sourceLineCount:N,sourceLineNumbers:T?.sourceLineNumbers??[]}),[e,t.method,t.line,T,N]),L=he(T?.methods??[],t.method??``),R=y&&y.source===v?y.result:null,Ne=R?.success===!0,z=(0,P.useMemo)(()=>je(R?.diagnostics??[]),[R]),B=(te.data??[]).some(e=>e.virtual&&(e.hash===m||e.hash===T?.loader))?`This is a group of loaders; pick the loader that defines the class.`:f.data?.instrumentation===!1?`This JVM has no instrumentation attached, so classes cannot be replaced.`:void 0,V;return h.isPending?V=(0,F.jsx)(re,{}):h.error?V=(0,F.jsx)(S,{title:`Decompiling failed`,error:h.error}):T&&(V=(0,F.jsx)(fe,{qualifiedName:e,source:T.source,sourceLineNumbers:T.sourceLineNumbers,mode:g?`edit`:`read`,draft:v,onDraftChange:ie,focusRange:I.range,highlightRow:I.highlightRow,markers:z,reveal:de,onSelectRow:e=>{let r=ue(T.sourceLineNumbers,e);n(j(t,{line:r>0?String(r):``}),{replace:!0})}})),(0,F.jsxs)(`div`,{className:`flex h-full min-w-0 flex-col gap-2 p-3`,children:[(0,F.jsxs)(`div`,{className:`flex flex-wrap items-end gap-2`,children:[(0,F.jsxs)(`label`,{className:`flex min-w-[12rem] max-w-xs flex-1 flex-col gap-1 text-xs`,children:[`Jump to method`,(0,F.jsx)(_e,{forClass:e,methods:T?.methods??[],value:t.method??``,disabled:g,onChange:e=>n(j(t,{method:e,line:``}),{replace:!0})})]}),o?(0,F.jsx)(ne,{size:`sm`,variant:`outline`,disabled:!L,title:L?void 0:`Pick a method first.`,onClick:()=>T&&L&&o({class:e,loader:T.loader,method:pe(L)}),children:`Trace method`}):null,(0,F.jsxs)(`span`,{className:`min-w-0 flex-1 truncate pb-1 text-right font-mono text-xs text-muted-foreground`,title:e,children:[e,O?` · patched`:``,T?` · ${T.decompiler}`:``]}),(0,F.jsx)(ce,{qualifiedName:e,source:g?v:T?.source,loadBytecode:()=>c.classBytecode(D)}),T?s?.(T):null,(0,F.jsx)(ye,{editing:g,dirty:g&&v!==M,compiledCurrent:Ne,patched:O,busy:Ae,leaseSeconds:x,onLeaseSecondsChange:ae,canEdit:T!==void 0&&B===void 0,editDisabledReason:B,mutationAllowed:xe,onEdit:()=>{ie(M),b(null),w(null),_(!0)},onCancel:Ce,onCompile:()=>Ee.mutate(v),onApply:()=>A.mutate(v),onRestore:()=>De.mutate()})]}),g||O?(0,F.jsx)(ke,{...k,label:`Allow replacing class bytecode`,onConsentChange:se}):null,I.note&&!g?(0,F.jsx)(`p`,{className:`text-xs text-muted-foreground`,children:I.note}):null,p.error?(0,F.jsx)(S,{title:`Patch register unavailable`,error:p.error}):null,(0,F.jsxs)(`div`,{className:`flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-border bg-muted/10`,children:[(0,F.jsx)(`div`,{className:`min-h-0 flex-1`,children:V}),(0,F.jsx)(le,{compilation:R,appliedMessage:`Patch applied. The original bytecode is restored in ${ve(x)}.`,onSelectDiagnostic:e=>me({row:e.line-1})}),C?(0,F.jsx)(S,{title:C.title,error:C.error}):null]})]})}function N({extraPanes:e=[],storageKey:t,className:n,renderClassBadge:r,...i}){let{client:a,keys:o}=Se(),{state:s,onStateChange:l}=i,u=ee({queryKey:o.classLoaders,queryFn:({signal:e})=>a.classLoaders({signal:e}),staleTime:6e4}),d=be(),f=s.loader??``,p={query:s.q??``,...f?{loader:f}:{},includePlatform:Ae(s),limit:I},h=c({queryKey:[...o.classes(p),`pages`],initialPageParam:0,queryFn:({pageParam:e,signal:t})=>a.classes({...p,offset:e},{signal:t}),getNextPageParam:e=>{let t=e.offset+e.classes.length;return e.classes.length>0&&t<e.total?t:void 0}}),ne=(0,P.useMemo)(()=>h.data?.pages.flatMap(e=>e.classes)??[],[h.data]),g=h.data?.pages[h.data.pages.length-1]?.total??0,re=s.class?{name:s.class,loader:s.loader??ne.find(e=>e.name===s.class)?.loader??``}:void 0,_=[{id:`classes`,label:`Classes`,icon:(0,F.jsx)(m,{className:`size-4`}),location:`left`,width:340,minWidth:260,maxWidth:640,contentClassName:`overflow-hidden`,content:(0,F.jsxs)(`div`,{className:`flex h-full min-h-0 flex-col gap-2 p-3`,children:[(0,F.jsx)(oe,{className:`min-h-0 flex-1`,loaders:u.data??[],loader:f,onLoaderChange:e=>l(j(s,{loader:e})),query:s.q??``,onQueryChange:e=>l(j(s,{q:e}),{replace:!0}),includePlatform:p.includePlatform??!1,onIncludePlatformChange:e=>l(j(s,{platform:e?`true`:``}),{replace:!0}),classes:ne,total:g,loading:h.isPending||u.isPending,error:h.error?(0,F.jsx)(S,{title:`Class listing failed`,error:h.error}):u.error?(0,F.jsx)(S,{title:`Class loaders unavailable`,error:u.error}):void 0,onLoadMore:h.hasNextPage?()=>void h.fetchNextPage():void 0,loadingMore:h.isFetchingNextPage,selected:re,onSelectClass:e=>l(j(s,{class:e.name,loader:e.loader,method:``,line:``})),renderClassBadge:r}),d.error?(0,F.jsx)(S,{title:`Patch register unavailable`,error:d.error}):(0,F.jsx)(k,{patches:d.data??[],selected:re,onSelect:e=>l(j(s,{class:e.name,loader:e.loader,method:``,line:``}))})]})},{id:`source`,label:s.class||`Source`,icon:(0,F.jsx)(te,{className:`size-4`}),location:`center`,collapsible:!1,contentClassName:`overflow-hidden`,content:s.class?(0,F.jsx)(M,{qualifiedName:s.class,...i},`${s.class}:${f}`):(0,F.jsx)(`p`,{className:`p-3 text-sm text-muted-foreground`,children:`Browse or filter the tree and pick a class to read its decompiled source, then edit and patch it.`})},...e];return(0,F.jsx)(v,{panes:_,...t?{storageKey:t}:{},className:n??`h-full rounded border border-border`})}var P,F,I;function L(){return(L=e((()=>{P=t(),l(),d(),f(),a(),h(),g(),_(),se(),p(),ae(),C(),w(),de(),T(),E(),O(),D(),me(),De(),Te(),F=n(),I=200;try{N.displayName=`ClassesSurface`,N.__docgenInfo={description:`Browse the loaded classes of the JVM in scope, read a class decompiled, and
(when allowed) edit it, compile a preview, replace it under a restore lease
and restore it. Replacing bytecode goes through the mutation gate.`,displayName:`ClassesSurface`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,methods:[],props:{state:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:``,name:`state`,required:!0,tags:{},type:{name:`ClassesSurfaceState`}},onStateChange:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:"`replace` marks a refinement of the same view (a filter, a method, a clicked line) rather than a navigation.",name:`onStateChange`,required:!0,tags:{},type:{name:`(next: ClassesSurfaceState, options?: { replace: boolean; } | undefined) => void`}},canMutate:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:`The host lets this operator replace class bytecode. Default true.`,name:`canMutate`,required:!1,tags:{},type:{name:`boolean`}},requireConsent:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:`Ask the operator to opt in before replacing or restoring bytecode. Default true.`,name:`requireConsent`,required:!1,tags:{},type:{name:`boolean`}},renderClassBadge:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:`Host decoration after a class's name in the tree, e.g. a "generated" badge.`,name:`renderClassBadge`,required:!1,tags:{},type:{name:`(ref: JvmClassRef) => ReactNode`}},onTraceMethod:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:`Adds a "Trace method" action; receives the class, its loader and the picked method's name and descriptor.`,name:`onTraceMethod`,required:!1,tags:{},type:{name:`(target: Required<JvmClassTarget>) => void`}},sourceActions:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:`Host actions in the source toolbar, e.g. links to related views.`,name:`sourceActions`,required:!1,tags:{},type:{name:`(source: JvmClassSource) => ReactNode`}},extraPanes:{defaultValue:{value:`[]`},declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:`Host panes added beside the browser and the source.`,name:`extraPanes`,required:!1,tags:{},type:{name:`WorkspacePaneSpec[]`}},storageKey:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:``,name:`storageKey`,required:!1,tags:{},type:{name:`string`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}try{ClassesSurfaceState.displayName=`ClassesSurfaceState`,ClassesSurfaceState.__docgenInfo={description:`URL-shaped selection the host persists (search params, router state, …).`,displayName:`ClassesSurfaceState`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/surfaces/ClassesSurface.tsx`,methods:[],props:{},tags:{}}}catch{}})))()}function R(){return new Worker(new URL(`/clicky-ui/storybook/pr-169/assets/editor.worker-BlfIGhym.js`,``+import.meta.url),{type:`module`})}function Ne({status:e,initial:t,patched:n,...r}){let[a]=(0,z.useState)(()=>Ee({status:e,patched:n})),[o]=(0,z.useState)(()=>new s({defaultOptions:{queries:{retry:!1}}})),[c,l]=(0,z.useState)(t);return(0,B.jsx)(i,{client:o,children:(0,B.jsx)(A,{client:a,scope:`story`,children:(0,B.jsx)(y,{getWorker:R,children:(0,B.jsx)(`div`,{className:`h-[680px]`,children:(0,B.jsx)(N,{state:c,onStateChange:l,...r})})})})})}var z,B,V,Pe,H,U,W,G,Fe,K,q,J,Y,X,Z,Q,$,Ie;function Le(){return(Le=e((()=>{z=t(),o(),a(),ie(),x(),xe(),L(),Ce(),B=n(),{expect:V,fn:Pe,userEvent:H,waitFor:U,within:W}=__STORYBOOK_MODULE_TEST__,G=`com.example.orders.OrderService`,Fe={title:`JVM/ClassesSurface`,component:Ne,parameters:{layout:`fullscreen`},args:{status:{allowMutation:!0},initial:{},patched:!0}},K={args:{initial:{q:`OrderService`}},play:async({canvasElement:e})=>{let t=W(e);await H.click(W(await t.findByRole(`treeitem`,{name:G})).getByText(`OrderService`)),await V(await t.findByText(/CFR 0\.152/)).toBeInTheDocument()}},q={args:{initial:{class:G,loader:b,method:`checkout(Ljava/lang/String;)D`}},play:async({canvasElement:e})=>{await V(await W(e).findByRole(`button`,{name:`Show 13 hidden lines above`})).toBeInTheDocument()}},J={args:{initial:{class:G,loader:b,line:`19`}},play:async({canvasElement:e})=>{await W(e).findByText(/CFR 0\.152/),await V(e.querySelector(`[data-row="16"]`)).toHaveAttribute(`data-highlighted`,`true`)}},Y={args:{initial:{class:G,loader:b,method:`checkout(Ljava/lang/String;)D`},onTraceMethod:Pe(),renderClassBadge:e=>(0,B.jsx)(`span`,{className:`rounded bg-sky-500/15 px-1 text-[10px] text-sky-700`,children:e.loader.slice(0,4)})},play:async({args:e,canvasElement:t})=>{let n=await W(t).findByRole(`button`,{name:`Trace method`});await U(()=>V(n).toBeEnabled()),await H.click(n),await V(e.onTraceMethod).toHaveBeenCalledWith({class:G,loader:b,method:`checkout(Ljava/lang/String;)D`})}},X={args:{initial:{class:G,loader:b}},play:async({canvasElement:e})=>{let t=W(e),n=await t.findByRole(`button`,{name:`Restore original`});await V(n).toBeDisabled(),await H.click(await t.findByRole(`checkbox`,{name:`Allow replacing class bytecode`})),await H.click(n),await U(()=>V(t.queryByRole(`button`,{name:`Restore original`})).toBeNull())}},Z={args:{status:{allowMutation:!1},initial:{class:G,loader:b}},play:async({canvasElement:e})=>{await V(await W(e).findByText(/Runtime changes are disabled/)).toBeInTheDocument()}},Q={args:{initial:{class:`com.example.Missing`,loader:b}},play:async({canvasElement:e})=>{await V(await W(e).findByText(`Decompiling failed`)).toBeInTheDocument()}},$={tags:[`browser`],args:{initial:{class:G,loader:b},patched:!1},play:async({canvasElement:e})=>{let t=W(e),n=await t.findByRole(`button`,{name:`Edit`});await U(()=>V(n).toBeEnabled()),await H.click(n),await U(()=>{if(!e.querySelector(`.view-lines`))throw Error(`the editor has not rendered its lines yet`);let t=e.querySelector(`textarea.inputarea`);if(!t)throw Error(`the editor has no input area`);t.focus(),V(document.activeElement).toBe(t)},{timeout:1e4}),await H.keyboard(`// patched{Enter}`);let r=t.getByRole(`button`,{name:`Compile preview`});await U(()=>V(r).toBeEnabled()),await H.click(r),await V(await t.findByText(/Compiles with 1 warning|Compiles cleanly/)).toBeInTheDocument(),await H.click(await t.findByRole(`checkbox`,{name:`Allow replacing class bytecode`})),await H.click(t.getByRole(`button`,{name:`Apply patch`})),await V(await t.findByText(/Patch applied/)).toBeInTheDocument()}},Ie=[`Browsing`,`FoldedToMethod`,`DeepLinkedLine`,`WithHostSlots`,`RestoringAPatch`,`MutationsDisabled`,`ClassNotLoaded`,`EditCompileAndApply`],K.parameters={...K.parameters,docs:{...K.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      q: "OrderService"
    }
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(within(await canvas.findByRole("treeitem", {
      name: CLASS
    })).getByText("OrderService"));
    await expect(await canvas.findByText(/CFR 0\\.152/)).toBeInTheDocument();
  }
}`,...K.parameters?.docs?.source}}},q.parameters={...q.parameters,docs:{...q.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      class: CLASS,
      loader: APP_LOADER,
      method: "checkout(Ljava/lang/String;)D"
    }
  },
  play: async ({
    canvasElement
  }) => {
    await expect(await within(canvasElement).findByRole("button", {
      name: "Show 13 hidden lines above"
    })).toBeInTheDocument();
  }
}`,...q.parameters?.docs?.source}}},J.parameters={...J.parameters,docs:{...J.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      class: CLASS,
      loader: APP_LOADER,
      line: "19"
    }
  },
  play: async ({
    canvasElement
  }) => {
    await within(canvasElement).findByText(/CFR 0\\.152/);
    await expect(canvasElement.querySelector('[data-row="16"]')).toHaveAttribute("data-highlighted", "true");
  }
}`,...J.parameters?.docs?.source}}},Y.parameters={...Y.parameters,docs:{...Y.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      class: CLASS,
      loader: APP_LOADER,
      method: "checkout(Ljava/lang/String;)D"
    },
    onTraceMethod: fn(),
    renderClassBadge: ref => <span className="rounded bg-sky-500/15 px-1 text-[10px] text-sky-700">{ref.loader.slice(0, 4)}</span>
  },
  play: async ({
    args,
    canvasElement
  }) => {
    const trace = await within(canvasElement).findByRole("button", {
      name: "Trace method"
    });
    await waitFor(() => expect(trace).toBeEnabled());
    await userEvent.click(trace);
    await expect(args.onTraceMethod).toHaveBeenCalledWith({
      class: CLASS,
      loader: APP_LOADER,
      method: "checkout(Ljava/lang/String;)D"
    });
  }
}`,...Y.parameters?.docs?.source}}},X.parameters={...X.parameters,docs:{...X.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      class: CLASS,
      loader: APP_LOADER
    }
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const restore = await canvas.findByRole("button", {
      name: "Restore original"
    });
    await expect(restore).toBeDisabled();
    await userEvent.click(await canvas.findByRole("checkbox", {
      name: "Allow replacing class bytecode"
    }));
    await userEvent.click(restore);
    await waitFor(() => expect(canvas.queryByRole("button", {
      name: "Restore original"
    })).toBeNull());
  }
}`,...X.parameters?.docs?.source}}},Z.parameters={...Z.parameters,docs:{...Z.parameters?.docs,source:{originalSource:`{
  args: {
    status: {
      allowMutation: false
    },
    initial: {
      class: CLASS,
      loader: APP_LOADER
    }
  },
  play: async ({
    canvasElement
  }) => {
    await expect(await within(canvasElement).findByText(/Runtime changes are disabled/)).toBeInTheDocument();
  }
}`,...Z.parameters?.docs?.source}}},Q.parameters={...Q.parameters,docs:{...Q.parameters?.docs,source:{originalSource:`{
  args: {
    initial: {
      class: "com.example.Missing",
      loader: APP_LOADER
    }
  },
  play: async ({
    canvasElement
  }) => {
    await expect(await within(canvasElement).findByText("Decompiling failed")).toBeInTheDocument();
  }
}`,...Q.parameters?.docs?.source}}},$.parameters={...$.parameters,docs:{...$.parameters?.docs,source:{originalSource:`{
  tags: ["browser"],
  args: {
    initial: {
      class: CLASS,
      loader: APP_LOADER
    },
    patched: false
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const edit = await canvas.findByRole("button", {
      name: "Edit"
    });
    await waitFor(() => expect(edit).toBeEnabled());
    await userEvent.click(edit);
    // Focus the editor's input only once its lines have rendered: a textarea that appears earlier belongs to an editor still mounting, and the typing is lost.
    await waitFor(() => {
      if (!canvasElement.querySelector(".view-lines")) throw new Error("the editor has not rendered its lines yet");
      const input = canvasElement.querySelector<HTMLTextAreaElement>("textarea.inputarea");
      if (!input) throw new Error("the editor has no input area");
      input.focus();
      expect(document.activeElement).toBe(input);
    }, {
      timeout: 10_000
    });
    await userEvent.keyboard("// patched{Enter}");
    // Compile stays disabled until the draft differs from the decompiled source.
    const compile = canvas.getByRole("button", {
      name: "Compile preview"
    });
    await waitFor(() => expect(compile).toBeEnabled());
    await userEvent.click(compile);
    await expect(await canvas.findByText(/Compiles with 1 warning|Compiles cleanly/)).toBeInTheDocument();
    await userEvent.click(await canvas.findByRole("checkbox", {
      name: "Allow replacing class bytecode"
    }));
    await userEvent.click(canvas.getByRole("button", {
      name: "Apply patch"
    }));
    await expect(await canvas.findByText(/Patch applied/)).toBeInTheDocument();
  }
}`,...$.parameters?.docs?.source}}}})))()}Le();export{K as Browsing,Q as ClassNotLoaded,J as DeepLinkedLine,$ as EditCompileAndApply,q as FoldedToMethod,Z as MutationsDisabled,X as RestoringAPatch,Y as WithHostSlots,Ie as __namedExportsOrder,Fe as default};