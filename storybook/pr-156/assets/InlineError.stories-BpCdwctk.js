import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,t as r}from"./InlineError-BisvBPSe.js";var i,a,o,s,c,l,u,d,f,p,m;function h(){return(h=e((()=>{n(),i=t(),{expect:a,within:o}=__STORYBOOK_MODULE_TEST__,s=Object.assign(Error(`request failed: 500 Internal Server Error`),{method:`POST`,url:`/api/v1/widgets`,status:500,responseBody:`{"error":"database connection refused","trace":"a1b2c3"}`}),c={title:`Clicky-RPC/InlineError`,component:r,tags:[`autodocs`],parameters:{docs:{description:{component:`Inline error card for a failed operation: a title + message, and an expandable 'More details' section that surfaces the request method/url/status and response body when the error object carries them (as the rpc api client's errors do).`}}},argTypes:{error:{control:!1}},args:{title:`Failed to load widgets`,error:s}},l={render:e=>(0,i.jsx)(`div`,{className:`max-w-lg`,children:(0,i.jsx)(r,{...e})})},u={args:{title:`Something went wrong`,error:Error(`network timeout after 30s`)},render:e=>(0,i.jsx)(`div`,{className:`max-w-lg`,children:(0,i.jsx)(r,{...e})})},d={args:{title:`Failed to load widgets`,error:s,onRetry:()=>{}},render:e=>(0,i.jsx)(`div`,{className:`max-w-lg`,children:(0,i.jsx)(r,{...e})}),play:async({canvasElement:e})=>{let t=o(e);await a(t.getByRole(`alert`)).toHaveTextContent(`Failed to load widgets`),await a(t.getByRole(`alert`)).not.toContainElement(t.getByRole(`button`,{name:`Retry`}))}},f={args:{title:`Failed to load widgets`,error:s,onRetry:()=>{},retrying:!0},render:e=>(0,i.jsx)(`div`,{className:`max-w-lg`,children:(0,i.jsx)(r,{...e})})},p={args:{title:`Could not preview this clone`,error:Error(`The target is missing required stored procedures.`),runNow:{onClick:()=>{}}},render:e=>(0,i.jsx)(`div`,{className:`max-w-lg`,children:(0,i.jsx)(r,{...e})})},m=[`WithRequestDetails`,`MessageOnly`,`WithRetry`,`Retrying`,`WithRecoveryAction`],l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  render: args => <div className="max-w-lg">
      <InlineError {...args} />
    </div>
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    title: "Something went wrong",
    error: new Error("network timeout after 30s")
  },
  render: args => <div className="max-w-lg">
      <InlineError {...args} />
    </div>
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    title: "Failed to load widgets",
    error: httpError,
    onRetry: () => {}
  },
  render: args => <div className="max-w-lg">
      <InlineError {...args} />
    </div>,
  play: async ({
    canvasElement
  }) => {
    // The title and message are the alert; Retry sits beside it, so its label changing is not announced again.
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("Failed to load widgets");
    await expect(canvas.getByRole("alert")).not.toContainElement(canvas.getByRole("button", {
      name: "Retry"
    }));
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    title: "Failed to load widgets",
    error: httpError,
    onRetry: () => {},
    retrying: true
  },
  render: args => <div className="max-w-lg">
      <InlineError {...args} />
    </div>
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    title: "Could not preview this clone",
    error: new Error("The target is missing required stored procedures."),
    runNow: {
      onClick: () => {}
    }
  },
  render: args => <div className="max-w-lg">
      <InlineError {...args} />
    </div>
}`,...p.parameters?.docs?.source}}}})))()}h();export{u as MessageOnly,f as Retrying,p as WithRecoveryAction,l as WithRequestDetails,d as WithRetry,m as __namedExportsOrder,c as default};