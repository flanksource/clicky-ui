import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{c as r,r as i,s as a}from"./fixtures-DZucR9Lw.js";import{n as o,t as s}from"./ProcessTraceTree-BnaM68Sa.js";function c({withSamples:e,showUsageBars:t=!1}){let[n,i]=(0,u.useState)(`101:100`);return(0,d.jsx)(`div`,{className:`max-w-3xl rounded-md border border-border`,children:(0,d.jsx)(s,{nodes:a,selectedKey:n,onSelect:i,showUsageBars:t,...e?{samples:r}:{}})})}function l({nodes:e}){let[t,n]=(0,u.useState)(!1),[i,a]=(0,u.useState)(null);return(0,d.jsxs)(`div`,{className:`max-w-3xl rounded-md border border-border`,children:[(0,d.jsxs)(`div`,{className:`flex gap-2 border-b border-border p-density-2 text-xs`,children:[(0,d.jsx)(`button`,{type:`button`,onClick:()=>a(!0),children:`Expand all`}),(0,d.jsx)(`button`,{type:`button`,onClick:()=>a(!1),children:`Collapse all`})]}),(0,d.jsx)(s,{nodes:e,samples:r,onSelect:()=>{},hideExited:t,onHideExitedChange:n,expandAll:i})]})}var u,d,f,p,m,h,g,_,v,y,b,x,S,C,w;function T(){return(T=e((()=>{u=t(),i(),o(),d=n(),{expect:f,userEvent:p,within:m}=__STORYBOOK_MODULE_TEST__,h={title:`Data/Traces/ProcessTraceTree`,component:s,parameters:{docs:{description:{component:"The process tree of a `process_tree` trace: a forest by `key` / `parentKey`, where a process whose parent was never recorded is a root. Exited processes are dimmed and show their lifetime and peak CPU/RSS; `process_samples` add a CPU sparkline per process. With `onHideExitedChange` a toolbar counts the processes and hides exited ones that have no live descendant; `loading` and `error` cover a trace that has not arrived."}}}},g={render:()=>(0,d.jsx)(c,{withSamples:!0,showUsageBars:!0}),play:async({canvasElement:e})=>{await f(m(e).getByLabelText(`CPU for pid 101: 88.2%`)).toBeInTheDocument()}},_={render:()=>(0,d.jsx)(c,{withSamples:!1}),play:async({canvasElement:e})=>{await f(m(e).getByText(`orphan`)).toBeInTheDocument()}},v={render:()=>(0,d.jsx)(c,{withSamples:!0}),play:async({canvasElement:e})=>{await f(m(e).getByRole(`img`,{name:`CPU % over 12 samples`})).toBeInTheDocument()}},y={render:()=>(0,d.jsx)(s,{nodes:[],onSelect:()=>{}})},b={render:()=>(0,d.jsx)(l,{nodes:a}),play:async({canvasElement:e})=>{let t=m(e);await f(t.getByText(`4 processes`)).toBeInTheDocument(),await p.click(t.getByLabelText(`Hide exited`)),await f(t.queryByText(`compile`)).not.toBeInTheDocument()}},x={render:()=>(0,d.jsx)(`div`,{className:`max-w-3xl rounded-md border border-border`,children:(0,d.jsx)(s,{nodes:a.map(e=>({...e,status:`exited`})),hideExited:!0,onHideExitedChange:()=>{},onSelect:()=>{}})}),play:async({canvasElement:e})=>{await f(m(e).getByText(`Every process has exited`)).toBeInTheDocument()}},S={render:()=>(0,d.jsx)(`div`,{className:`max-w-3xl rounded-md border border-border`,children:(0,d.jsx)(s,{nodes:[],loading:!0,onHideExitedChange:()=>{},onSelect:()=>{}})}),play:async({canvasElement:e})=>{await f(m(e).getByText(`Waiting for process trace…`)).toBeInTheDocument()}},C={render:()=>(0,d.jsx)(`div`,{className:`max-w-3xl rounded-md border border-border`,children:(0,d.jsx)(s,{nodes:[],error:`trace store unreachable: connection refused`,onSelect:()=>{}})})},w=[`WithUsageBars`,`Forest`,`WithCpuSparklines`,`Empty`,`HideExited`,`EveryProcessExited`,`WaitingForTrace`,`LoadError`],g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  render: () => <Selectable withSamples showUsageBars />,
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByLabelText("CPU for pid 101: 88.2%")).toBeInTheDocument();
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  render: () => <Selectable withSamples={false} />,
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByText("orphan")).toBeInTheDocument();
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  render: () => <Selectable withSamples />,
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByRole("img", {
      name: "CPU % over 12 samples"
    })).toBeInTheDocument();
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  render: () => <ProcessTraceTree nodes={[]} onSelect={() => {}} />
}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  render: () => <HideExitedToggle nodes={processNodeRows} />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("4 processes")).toBeInTheDocument();
    await userEvent.click(canvas.getByLabelText("Hide exited"));
    await expect(canvas.queryByText("compile")).not.toBeInTheDocument();
  }
}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  render: () => <div className="max-w-3xl rounded-md border border-border">
      <ProcessTraceTree nodes={processNodeRows.map(row => ({
      ...row,
      status: "exited"
    }))} hideExited onHideExitedChange={() => {}} onSelect={() => {}} />
    </div>,
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByText("Every process has exited")).toBeInTheDocument();
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  render: () => <div className="max-w-3xl rounded-md border border-border">
      <ProcessTraceTree nodes={[]} loading onHideExitedChange={() => {}} onSelect={() => {}} />
    </div>,
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByText("Waiting for process trace…")).toBeInTheDocument();
  }
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  render: () => <div className="max-w-3xl rounded-md border border-border">
      <ProcessTraceTree nodes={[]} error="trace store unreachable: connection refused" onSelect={() => {}} />
    </div>
}`,...C.parameters?.docs?.source}}}})))()}T();export{y as Empty,x as EveryProcessExited,_ as Forest,b as HideExited,C as LoadError,S as WaitingForTrace,v as WithCpuSparklines,g as WithUsageBars,w as __namedExportsOrder,h as default};