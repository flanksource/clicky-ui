import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{i as r,t as i}from"./loading-DGvF0cjn.js";import{i as a,n as o,r as s}from"./QueryClientProvider-b6YDq6fV.js";import{n as c,t as l}from"./queryClient-lXfmqi15.js";import{n as u,t as d}from"./InlineError-CLVwGNoi.js";import{i as f,s as p}from"./patches-mPrIpuml.js";import{n as m,t as h}from"./PatchRegister-Bs8xlPQ7.js";import{a as g,c as _,i as v,n as y,o as b,r as x,s as S,t as C}from"./JvmProvider-BsAS76pF.js";import{i as w,n as T,r as E}from"./mutation-allowed-BK8QBYdq.js";function D(e){let[t,n]=(0,O.useState)(()=>Date.now());return(0,O.useEffect)(()=>{let t=setInterval(()=>n(Date.now()),e);return()=>clearInterval(t)},[e]),t}var O;function k(){return(k=e((()=>{O=t()})))()}function A(e,t){return{key:p(e),className:e.class,message:t instanceof Error?t.message:String(t)}}function j(){let{client:e,keys:t}=v(),n=a(),[r,i]=(0,M.useState)(),[o,s]=(0,M.useState)(),[c,l]=(0,M.useState)([]),u=(0,M.useCallback)(()=>Promise.all([n.invalidateQueries({queryKey:t.status}),n.invalidateQueries({queryKey:t.classSources})]),[n,t]),d=(0,M.useCallback)(t=>e.restoreClass({class:t.class,loader:t.loader}),[e]);return{busyKey:r,restoringAll:o,failures:c,restore:(0,M.useCallback)(async e=>{i(p(e)),l([]);try{await d(e)}catch(t){l([A(e,t)])}finally{i(void 0),await u()}},[d,u]),restoreAll:(0,M.useCallback)(async e=>{let t=[];l([]);try{for(let n of e){s(n.class);try{await d(n)}catch(e){t.push(A(n,e))}}}finally{s(void 0),l(t),await u()}},[d,u]),renew:(0,M.useCallback)(async r=>{i(p(r)),l([]);try{await e.renewClassLease({class:r.class,loader:r.loader,seconds:120})}catch(e){l([A(r,e)])}finally{i(void 0),await n.invalidateQueries({queryKey:t.status})}},[e,n,t])}}var M;function N(){return(N=e((()=>{M=t(),s(),f(),x()})))()}function P({canMutate:e=!0,requireConsent:t=!0,renderClassLink:n,emptyHint:r,className:a}){let o=b(),[s,c]=(0,F.useState)(!1),l=D(1e3),u=j(),f=g();if(f.isPending)return(0,I.jsx)(i,{});if(f.error)return(0,I.jsx)(d,{title:`Patch register unavailable`,error:f.error});let p={runtime:o.data?.allowMutation,permitted:e,consent:s,requireConsent:t};return(0,I.jsx)(h,{patches:f.data,now:l,canMutate:T(p),busyKey:u.busyKey,restoringAll:u.restoringAll,failures:u.failures,onRestore:e=>void u.restore(e),onRestoreAll:e=>void u.restoreAll(e),onRenew:e=>void u.renew(e),onRefresh:()=>void f.refetch(),refreshing:f.isFetching,...n?{renderClassLink:n}:{},...r?{emptyHint:r}:{},toolbar:(0,I.jsx)(E,{...p,label:`Allow patch changes`,onConsentChange:c}),className:a??`flex h-full min-h-0 flex-col gap-3 p-3`})}var F,I;function L(){return(L=e((()=>{F=t(),r(),u(),m(),k(),w(),x(),N(),I=n();try{P.displayName=`PatchesSurface`,P.__docgenInfo={description:`Every class the JVM runs modified bytecode for, with lease countdowns. A
lease expires on its own, so the register refetches every 10s with the status
it is read from; a patch with no lease is called out as one nothing will undo.`,displayName:`PatchesSurface`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/surfaces/PatchesSurface.tsx`,methods:[],props:{canMutate:{defaultValue:{value:`true`},declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/PatchesSurface.tsx`,name:`TypeLiteral`}],description:`The host lets this operator change the JVM. Default true.`,name:`canMutate`,required:!1,tags:{},type:{name:`boolean`}},requireConsent:{defaultValue:{value:`true`},declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/PatchesSurface.tsx`,name:`TypeLiteral`}],description:`Ask the operator to opt in before writes. Default true.`,name:`requireConsent`,required:!1,tags:{},type:{name:`boolean`}},renderClassLink:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/PatchesSurface.tsx`,name:`TypeLiteral`}],description:`Renders a class name, e.g. as a link to the host's class browser.`,name:`renderClassLink`,required:!1,tags:{},type:{name:`(patch: JvmPatch) => ReactNode`}},emptyHint:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/PatchesSurface.tsx`,name:`TypeLiteral`}],description:`Appended to the empty-register message.`,name:`emptyHint`,required:!1,tags:{},type:{name:`ReactNode`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/PatchesSurface.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}})))()}function R({status:e,patched:t}){let[n]=(0,z.useState)(()=>S({status:e,patched:t})),[r]=(0,z.useState)(()=>new l({defaultOptions:{queries:{retry:!1}}}));return(0,B.jsx)(o,{client:r,children:(0,B.jsx)(C,{client:n,scope:`story`,children:(0,B.jsx)(`div`,{className:`h-[420px]`,children:(0,B.jsx)(P,{emptyHint:`Patch a class from the class browser and it appears here.`})})})})}var z,B,V,H,U,W,G,K,q,J,Y,X;function Z(){return(Z=e((()=>{z=t(),c(),s(),_(),y(),L(),B=n(),{expect:V,userEvent:H,within:U}=__STORYBOOK_MODULE_TEST__,W={title:`JVM/PatchesSurface`,component:R,parameters:{layout:`fullscreen`},args:{status:{allowMutation:!0},patched:!0}},G={play:async({canvasElement:e})=>{await V(await U(e).findByText(`com.example.orders.OrderService`)).toBeInTheDocument()}},K={play:async({canvasElement:e})=>{let t=U(e),n=await t.findByRole(`button`,{name:`Restore com.example.orders.OrderService`});await V(n).toBeDisabled(),await H.click(t.getByRole(`checkbox`,{name:`Allow patch changes`})),await H.click(n),await V(await t.findByText(`This JVM is running its original bytecode.`)).toBeInTheDocument()}},q={args:{status:{allowMutation:!1}},play:async({canvasElement:e})=>{await V(await U(e).findByText(/Runtime changes are disabled/)).toBeInTheDocument()}},J={args:{patched:!1}},Y={args:{status:{allowMutation:!0,instrumentation:!1}},parameters:{docs:{description:{story:"The register comes from the `jvm.status` read. A JVM whose instrumentation is not attached reports no patches, so the register is empty and the agent is never asked for it (asking would attach the instrumentation)."}}},play:async({canvasElement:e})=>{await V(await U(e).findByText(`This JVM is running its original bytecode.`)).toBeInTheDocument()}},X=[`Register`,`RestoreAfterConsent`,`MutationsDisabled`,`Empty`,`NotInstrumented`],G.parameters={...G.parameters,docs:{...G.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    await expect(await within(canvasElement).findByText("com.example.orders.OrderService")).toBeInTheDocument();
  }
}`,...G.parameters?.docs?.source}}},K.parameters={...K.parameters,docs:{...K.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const restore = await canvas.findByRole("button", {
      name: "Restore com.example.orders.OrderService"
    });
    await expect(restore).toBeDisabled();
    await userEvent.click(canvas.getByRole("checkbox", {
      name: "Allow patch changes"
    }));
    await userEvent.click(restore);
    await expect(await canvas.findByText("This JVM is running its original bytecode.")).toBeInTheDocument();
  }
}`,...K.parameters?.docs?.source}}},q.parameters={...q.parameters,docs:{...q.parameters?.docs,source:{originalSource:`{
  args: {
    status: {
      allowMutation: false
    }
  },
  play: async ({
    canvasElement
  }) => {
    await expect(await within(canvasElement).findByText(/Runtime changes are disabled/)).toBeInTheDocument();
  }
}`,...q.parameters?.docs?.source}}},J.parameters={...J.parameters,docs:{...J.parameters?.docs,source:{originalSource:`{
  args: {
    patched: false
  }
}`,...J.parameters?.docs?.source}}},Y.parameters={...Y.parameters,docs:{...Y.parameters?.docs,source:{originalSource:`{
  args: {
    status: {
      allowMutation: true,
      instrumentation: false
    }
  },
  parameters: {
    docs: {
      description: {
        story: "The register comes from the \`jvm.status\` read. A JVM whose instrumentation is not attached reports no patches, so the register is empty and the agent is never asked for it (asking would attach the instrumentation)."
      }
    }
  },
  play: async ({
    canvasElement
  }) => {
    await expect(await within(canvasElement).findByText("This JVM is running its original bytecode.")).toBeInTheDocument();
  }
}`,...Y.parameters?.docs?.source}}}})))()}Z();export{J as Empty,q as MutationsDisabled,Y as NotInstrumented,G as Register,K as RestoreAfterConsent,X as __namedExportsOrder,W as default};