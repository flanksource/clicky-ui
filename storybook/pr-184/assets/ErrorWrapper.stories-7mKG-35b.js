import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./ErrorWrapper-D-fxjeoY.js";function a(){throw f}function o(){let[e,t]=(0,s.useState)(`/broken`);return(0,c.jsxs)(`div`,{className:`flex h-96 flex-col border border-border`,children:[(0,c.jsxs)(`nav`,{className:`flex gap-density-2 border-b border-border p-density-2 text-sm`,children:[(0,c.jsx)(`button`,{type:`button`,onClick:()=>t(`/broken`),children:`Broken page`}),(0,c.jsx)(`button`,{type:`button`,onClick:()=>t(`/healthy`),children:`Healthy page`})]}),(0,c.jsx)(`div`,{className:`min-h-0 flex-1 overflow-auto`,children:(0,c.jsx)(i,{variant:`inline`,resetKeys:[e],children:e===`/broken`?(0,c.jsx)(a,{}):(0,c.jsx)(`p`,{className:`p-density-4`,children:`The healthy page rendered.`})})})]})}var s,c,l,u,d,f,p,m,h,g;function _(){return(_=e((()=>{s=t(),r(),c=n(),{expect:l,userEvent:u,within:d}=__STORYBOOK_MODULE_TEST__,f=Error(`The dashboard request failed with HTTP 502`,{cause:`upstream service unavailable`}),f.stack=`Error: The dashboard request failed with HTTP 502
    at loadDashboard (src/pages/Dashboard.tsx:84:15)
    at Dashboard (src/pages/Dashboard.tsx:27:3)`,p={title:`Components/ErrorWrapper`,component:i,tags:[`autodocs`],parameters:{layout:`fullscreen`,docs:{description:{component:`Full-page React error boundary with normalized diagnostics and a support-ready copy action.`}}},argTypes:{children:{control:!1},onError:{control:!1}}},m={parameters:{layout:`padded`,docs:{description:{story:'`variant="inline"` fills the region it sits in and keeps the surrounding chrome usable. `resetKeys` resets the boundary when a key changes after a crash — here the route, so navigating away recovers.'}}},render:()=>(0,c.jsx)(o,{}),play:async({canvasElement:e})=>{let t=d(e);await l(t.getByRole(`alert`)).toBeInTheDocument(),await u.click(t.getByRole(`button`,{name:`Healthy page`})),await l(t.getByText(`The healthy page rendered.`)).toBeInTheDocument()}},h={render:()=>(0,c.jsx)(i,{children:(0,c.jsx)(a,{})}),play:async({canvasElement:e})=>{let t=d(e);await l(t.getByRole(`alert`)).toBeInTheDocument(),await l(t.getByRole(`heading`,{name:`Something went wrong`})).toBeInTheDocument()}},g=[`InlineWithResetKeys`,`Default`],m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  parameters: {
    layout: "padded",
    docs: {
      description: {
        story: "\`variant=\\"inline\\"\` fills the region it sits in and keeps the surrounding chrome usable. \`resetKeys\` resets the boundary when a key changes after a crash — here the route, so navigating away recovers."
      }
    }
  },
  render: () => <RouteDemo />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", {
      name: "Healthy page"
    }));
    await expect(canvas.getByText("The healthy page rendered.")).toBeInTheDocument();
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  render: () => <ErrorWrapper>
      <BrokenDashboard />
    </ErrorWrapper>,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toBeInTheDocument();
    await expect(canvas.getByRole("heading", {
      name: "Something went wrong"
    })).toBeInTheDocument();
  }
}`,...h.parameters?.docs?.source}}}})))()}_();export{h as Default,m as InlineWithResetKeys,g as __namedExportsOrder,p as default};