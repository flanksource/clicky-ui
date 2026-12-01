import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,t as r}from"./ErrorWrapper-CfqJau_L.js";function i(){throw c}var a,o,s,c,l,u,d;function f(){return(f=e((()=>{n(),a=t(),{expect:o,within:s}=__STORYBOOK_MODULE_TEST__,c=Error(`The dashboard request failed with HTTP 502`,{cause:`upstream service unavailable`}),c.stack=`Error: The dashboard request failed with HTTP 502
    at loadDashboard (src/pages/Dashboard.tsx:84:15)
    at Dashboard (src/pages/Dashboard.tsx:27:3)`,l={title:`Components/ErrorWrapper`,component:r,tags:[`autodocs`],parameters:{layout:`fullscreen`,docs:{description:{component:`Full-page React error boundary with normalized diagnostics and a support-ready copy action.`}}},argTypes:{children:{control:!1},onError:{control:!1}}},u={render:()=>(0,a.jsx)(r,{children:(0,a.jsx)(i,{})}),play:async({canvasElement:e})=>{let t=s(e);await o(t.getByRole(`alert`)).toBeInTheDocument(),await o(t.getByRole(`heading`,{name:`Something went wrong`})).toBeInTheDocument()}},d=[`Default`],u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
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
}`,...u.parameters?.docs?.source}}}})))()}f();export{u as Default,d as __namedExportsOrder,l as default};