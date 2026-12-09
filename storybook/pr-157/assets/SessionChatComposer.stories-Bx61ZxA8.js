import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./SessionChatComposer-B1VjPUZI.js";function a(){let[e,t]=(0,o.useState)(`default`);return(0,s.jsxs)(`div`,{className:`max-w-xl space-y-2`,children:[(0,s.jsxs)(`p`,{className:`text-xs text-muted-foreground`,children:[`Current mode:`,` `,(0,s.jsx)(`span`,{className:`font-mono`,"data-testid":`current-mode`,children:e})]}),(0,s.jsx)(i,{status:`idle`,capabilities:f,onSubmit:l(),permissionMode:e,permissionModes:p,onPermissionModeChange:t})]})}var o,s,c,l,u,d,f,p,m,h,g,_,v,y,b,x,S;function C(){return(C=e((()=>{o=t(),r(),s=n(),{expect:c,fn:l,userEvent:u,within:d}=__STORYBOOK_MODULE_TEST__,f={interrupt:!0,steer:!1,followUp:!0,resume:!0,setPermissionMode:!0},p=[`default`,`acceptEdits`,`plan`,`auto`],m={title:`AI/SessionChatComposer`,component:i,tags:[`autodocs`],args:{status:`idle`,capabilities:f,onSubmit:l()},parameters:{docs:{description:{component:"The follow-up composer shown under a session transcript. When the host supplies `permissionMode`/`permissionModes`, it renders a compact permission-mode picker in the prompt toolbar, ahead of any host-supplied toolbar content."}}}},h={},g={args:{status:`running`,capabilities:{...f,steer:!0}},play:async({canvasElement:e})=>{await c(d(e).getByRole(`button`,{name:`Send`})).toHaveAttribute(`data-delivery`,`steer`)}},_={args:{status:`running`},play:async({canvasElement:e})=>{await c(d(e).getByRole(`button`,{name:`Send`})).toHaveAttribute(`data-delivery`,`queue`)}},v={args:{disabledReason:`Loading session…`},play:async({canvasElement:e})=>{let t=d(e).getByPlaceholderText(`Loading session…`);await c(t).toBeDisabled()}},y={render:()=>(0,s.jsx)(a,{}),play:async({canvasElement:e})=>{let t=d(e);await c(t.getByRole(`button`,{name:`Permission mode: Manual`})).toBeInTheDocument(),await u.click(t.getByRole(`button`,{name:`Permission mode: Manual`})),await u.click(await d(document.body).findByRole(`menuitem`,{name:/^Auto/})),await c(t.getByRole(`button`,{name:`Permission mode: Auto`})).toBeInTheDocument(),await c(t.getByTestId(`current-mode`)).toHaveTextContent(`auto`)}},b={args:{permissionMode:`acceptEdits`,permissionModes:p},play:async({canvasElement:e})=>{let t=d(e);await c(t.getByRole(`button`,{name:`Permission mode: Accept edits`})).toBeDisabled()}},x={args:{permissionMode:`plan`,permissionModes:p,onPermissionModeChange:l(),toolbar:(0,s.jsx)(`span`,{className:`text-xs text-muted-foreground`,children:`Claude Sonnet`})},play:async({canvasElement:e})=>{let t=d(e);await c(t.getByRole(`button`,{name:`Permission mode: Plan`})).toBeInTheDocument(),await c(t.getByText(`Claude Sonnet`)).toBeInTheDocument()}},S=[`Default`,`SteeringRunningTurn`,`QueueingFollowUp`,`DisabledWithReason`,`WithPermissionModePicker`,`ReadOnlyPicker`,`PickerAlongsideHostToolbar`],h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    status: "running",
    capabilities: {
      ...CAPABILITIES,
      steer: true
    }
  },
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByRole("button", {
      name: "Send"
    })).toHaveAttribute("data-delivery", "steer");
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    status: "running"
  },
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByRole("button", {
      name: "Send"
    })).toHaveAttribute("data-delivery", "queue");
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    disabledReason: "Loading session…"
  },
  play: async ({
    canvasElement
  }) => {
    const textbox = within(canvasElement).getByPlaceholderText("Loading session…");
    await expect(textbox).toBeDisabled();
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  render: () => <InteractivePickerStory />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", {
      name: "Permission mode: Manual"
    })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", {
      name: "Permission mode: Manual"
    }));
    await userEvent.click(await within(document.body).findByRole("menuitem", {
      name: /^Auto/
    }));
    await expect(canvas.getByRole("button", {
      name: "Permission mode: Auto"
    })).toBeInTheDocument();
    await expect(canvas.getByTestId("current-mode")).toHaveTextContent("auto");
  }
}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    permissionMode: "acceptEdits",
    permissionModes: PERMISSION_MODES
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", {
      name: "Permission mode: Accept edits"
    })).toBeDisabled();
  }
}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  args: {
    permissionMode: "plan",
    permissionModes: PERMISSION_MODES,
    onPermissionModeChange: fn(),
    toolbar: <span className="text-xs text-muted-foreground">Claude Sonnet</span>
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", {
      name: "Permission mode: Plan"
    })).toBeInTheDocument();
    await expect(canvas.getByText("Claude Sonnet")).toBeInTheDocument();
  }
}`,...x.parameters?.docs?.source}}}})))()}C();export{h as Default,v as DisabledWithReason,x as PickerAlongsideHostToolbar,_ as QueueingFollowUp,b as ReadOnlyPicker,g as SteeringRunningTurn,y as WithPermissionModePicker,S as __namedExportsOrder,m as default};