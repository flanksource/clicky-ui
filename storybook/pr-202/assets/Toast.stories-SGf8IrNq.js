import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,t as r}from"./button-C3KSLvnR.js";import{a as i,i as a,n as o,t as s}from"./Toast-C9_QGzyJ.js";function c(){let{toast:e}=i();return(0,u.jsxs)(`div`,{style:{display:`flex`,gap:`0.5rem`,flexWrap:`wrap`},children:[(0,u.jsx)(r,{variant:`secondary`,onClick:()=>e(`Comment posted`),children:`Neutral`}),(0,u.jsx)(r,{variant:`secondary`,onClick:()=>e({message:`Approved — review submitted`,tone:`success`}),children:`Success`}),(0,u.jsx)(r,{variant:`secondary`,onClick:()=>e({message:`Cannot merge — resolve blockers first`,tone:`danger`}),children:`Danger`}),(0,u.jsx)(r,{variant:`secondary`,onClick:()=>e({message:`Merge queued`,tone:`info`,durationMs:0}),children:`Sticky (manual dismiss)`})]})}function l(){let{toast:e,track:t}=i();return(0,u.jsx)(r,{onClick:()=>void t({pending:`Posting to 5200 Groceries…`,request:()=>new Promise(e=>{setTimeout(e,600,{status:`success`,value:`5200 Groceries`})}),success:t=>({message:`Posted to ${t}`,tone:`success`,action:{label:`Undo`,onClick:()=>e(`Back in review`)}})}),children:`Post line`})}var u,d,f,p,m,h,g,_,v,y;function b(){return(b=e((()=>{o(),a(),n(),u=t(),{expect:d,userEvent:f,waitFor:p,within:m}=__STORYBOOK_MODULE_TEST__,h={title:`Overlay/Toast`,component:s,tags:[`autodocs`],parameters:{docs:{description:{component:"Imperative toast notifications (the Gavel `PRDetail` confirmation toast). Wrap a subtree in `<ToastProvider>` and call `useToast().toast(...)`. Auto-dismisses."}}}},g={render:()=>(0,u.jsx)(s,{children:(0,u.jsx)(c,{})})},_={render:()=>(0,u.jsx)(s,{children:(0,u.jsx)(l,{})}),play:async({canvasElement:e,step:t})=>{let n=m(document.body);await t(`the pending toast turns into the result`,async()=>{await f.click(m(e).getByRole(`button`,{name:`Post line`})),await d(await n.findByText(`Posting to 5200 Groceries…`)).toBeInTheDocument(),await d(await n.findByText(`Posted to 5200 Groceries`)).toBeInTheDocument(),await d(n.queryByText(`Posting to 5200 Groceries…`)).not.toBeInTheDocument()}),await t(`its action runs and closes it`,async()=>{await f.click(n.getByRole(`button`,{name:`Undo`})),await d(n.queryByText(`Posted to 5200 Groceries`)).not.toBeInTheDocument(),await d(n.getByText(`Back in review`)).toBeInTheDocument()})}},v={render:()=>(0,u.jsx)(s,{durationMs:800,children:(0,u.jsx)(c,{})}),play:async({canvasElement:e,step:t})=>{let n=m(e);await t(`clicking a trigger shows a toast`,async()=>{await f.click(n.getByRole(`button`,{name:`Success`})),await p(()=>d(m(document.body).getByText(`Approved — review submitted`)).toBeInTheDocument())}),await t(`toast auto-dismisses after its duration`,async()=>{await p(()=>d(m(document.body).queryByText(`Approved — review submitted`)).not.toBeInTheDocument(),{timeout:3e3})})}},y=[`Default`,`TracksARequest`,`AppearsAndAutoDismisses`],g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  render: () => <ToastProvider>
      <Triggers />
    </ToastProvider>
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  render: () => <ToastProvider>
      <PostLine />
    </ToastProvider>,
  play: async ({
    canvasElement,
    step
  }) => {
    const body = within(document.body);
    await step("the pending toast turns into the result", async () => {
      await userEvent.click(within(canvasElement).getByRole("button", {
        name: "Post line"
      }));
      await expect(await body.findByText("Posting to 5200 Groceries…")).toBeInTheDocument();
      await expect(await body.findByText("Posted to 5200 Groceries")).toBeInTheDocument();
      await expect(body.queryByText("Posting to 5200 Groceries…")).not.toBeInTheDocument();
    });
    await step("its action runs and closes it", async () => {
      await userEvent.click(body.getByRole("button", {
        name: "Undo"
      }));
      await expect(body.queryByText("Posted to 5200 Groceries")).not.toBeInTheDocument();
      await expect(body.getByText("Back in review")).toBeInTheDocument();
    });
  }
}`,..._.parameters?.docs?.source},description:{story:"`track` runs a request behind one toast: pending, then its result with something to do about it.",..._.parameters?.docs?.description}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  render: () => <ToastProvider durationMs={800}>
      <Triggers />
    </ToastProvider>,
  play: async ({
    canvasElement,
    step
  }) => {
    const canvas = within(canvasElement);
    await step("clicking a trigger shows a toast", async () => {
      await userEvent.click(canvas.getByRole("button", {
        name: "Success"
      }));
      // Toast renders in a portal on document.body, not inside canvasElement.
      await waitFor(() => expect(within(document.body).getByText("Approved — review submitted")).toBeInTheDocument());
    });
    await step("toast auto-dismisses after its duration", async () => {
      await waitFor(() => expect(within(document.body).queryByText("Approved — review submitted")).not.toBeInTheDocument(), {
        timeout: 3000
      });
    });
  }
}`,...v.parameters?.docs?.source}}}})))()}b();export{v as AppearsAndAutoDismisses,g as Default,_ as TracksARequest,y as __namedExportsOrder,h as default};