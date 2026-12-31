import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,r as i}from"./router-R23cRp9W.js";import{n as a,r as o,t as s}from"./use-url-state-iZ0FpBeq.js";import{n as c,t as l}from"./use-unsaved-changes-guard-_EI_fh3z.js";import{n as u,t as d}from"./RouterProvider-CcPGylII.js";function f(){let{state:e,setSearch:t,setSort:n,setPage:r,setFilter:i}=o({prefix:`runs`});return(0,_.jsxs)(`div`,{className:`flex flex-col gap-density-2 text-sm`,children:[(0,_.jsx)(`input`,{"aria-label":`Search runs`,className:`rounded-md border border-input bg-background px-2 py-1`,value:e.search,onChange:e=>t(e.target.value)}),(0,_.jsxs)(`div`,{className:`flex gap-density-2`,children:[(0,_.jsx)(`button`,{type:`button`,onClick:()=>n({key:`started`,dir:`desc`}),children:`Sort by started (newest)`}),(0,_.jsx)(`button`,{type:`button`,onClick:()=>i(`status`,[`failed`,`timeout`]),children:`Filter failed`}),(0,_.jsx)(`button`,{type:`button`,onClick:()=>r(e.page+1),children:`Next page`})]}),(0,_.jsx)(`pre`,{className:`text-xs`,children:JSON.stringify(e)})]})}function p(){let[e,t]=a(`tab`,{defaultValue:`overview`});return(0,_.jsxs)(`div`,{className:`mt-density-3 text-sm`,children:[`Tab: `,e,` `,(0,_.jsx)(`button`,{type:`button`,onClick:()=>t(`history`),children:`Go to history`})]})}function m({children:e}){let t=i(`/runs`);return(0,_.jsxs)(d,{adapter:t,children:[e,(0,_.jsxs)(`p`,{className:`mt-density-3 font-mono text-xs text-muted-foreground`,"data-testid":`url`,children:[t.pathname,t.search]})]})}function h(){let[e,t]=(0,g.useState)(``),{confirmNavigation:n}=c(e!==``,{message:`Discard this draft?`,confirm:()=>!0});return(0,_.jsxs)(`div`,{className:`flex flex-col gap-density-2 text-sm`,children:[(0,_.jsx)(`textarea`,{"aria-label":`Draft`,className:`rounded-md border border-input bg-background px-2 py-1`,value:e,onChange:e=>t(e.target.value)}),(0,_.jsx)(`button`,{type:`button`,onClick:()=>{n()&&t(``)},children:`Cancel`}),(0,_.jsx)(`p`,{children:e?`Unsaved changes: reloading now shows the browser prompt.`:`Clean: nothing is guarded.`})]})}var g,_,v,y,b,x,S,C,w;function T(){return(T=e((()=>{g=t(),u(),r(),l(),s(),_=n(),{expect:v,userEvent:y,within:b}=__STORYBOOK_MODULE_TEST__,x={title:`Hooks/URL state`,parameters:{layout:`padded`,docs:{description:{component:"`useUrlState` and `useUrlTableState` keep list state in the query string through the RouterAdapter, so it survives reloads and can be shared. `useUnsavedChangesGuard` adds the browser's leave-page prompt while a form is dirty."}}}},S={render:()=>(0,_.jsxs)(m,{children:[(0,_.jsx)(f,{}),(0,_.jsx)(p,{})]}),play:async({canvasElement:e})=>{let t=b(e);await y.type(t.getByLabelText(`Search runs`),`oom`),await y.click(t.getByRole(`button`,{name:`Filter failed`})),await y.click(t.getByRole(`button`,{name:`Go to history`})),await v(t.getByTestId(`url`)).toHaveTextContent(`/runs?runs.q=oom&runs.f.status=failed&runs.f.status=timeout&tab=history`)}},C={render:()=>(0,_.jsx)(h,{}),play:async({canvasElement:e})=>{let t=b(e);await v(t.getByText(/Clean/)).toBeInTheDocument(),await y.type(t.getByLabelText(`Draft`),`hello`),await v(t.getByText(/Unsaved changes/)).toBeInTheDocument()}},w=[`TableState`,`UnsavedChangesGuard`],S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  render: () => <Host>
      <TableStateDemo />
      <TabState />
    </Host>,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText("Search runs"), "oom");
    await userEvent.click(canvas.getByRole("button", {
      name: "Filter failed"
    }));
    await userEvent.click(canvas.getByRole("button", {
      name: "Go to history"
    }));
    await expect(canvas.getByTestId("url")).toHaveTextContent("/runs?runs.q=oom&runs.f.status=failed&runs.f.status=timeout&tab=history");
  }
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  render: () => <GuardedForm />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Clean/)).toBeInTheDocument();
    await userEvent.type(canvas.getByLabelText("Draft"), "hello");
    await expect(canvas.getByText(/Unsaved changes/)).toBeInTheDocument();
  }
}`,...C.parameters?.docs?.source}}}})))()}T();export{S as TableState,C as UnsavedChangesGuard,w as __namedExportsOrder,x as default};