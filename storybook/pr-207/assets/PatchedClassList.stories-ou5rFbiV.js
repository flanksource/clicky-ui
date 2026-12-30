import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{t as n,u as r}from"./classes-BFK0cEJ7.js";import{n as i,t as a}from"./PatchedClassList-Bu9hDmRo.js";var o,s,c,l,u,d,f,p,m,h,g;function _(){return(_=e((()=>{r(),i(),o=t(),{expect:s,fn:c,userEvent:l,within:u}=__STORYBOOK_MODULE_TEST__,d={title:`JVM/PatchedClassList`,component:a,decorators:[e=>(0,o.jsx)(`div`,{className:`w-80`,children:(0,o.jsx)(e,{})})],args:{onSelect:c(),patches:[{class:`com.example.orders.OrderService`,loader:n,patched:!0,leaseExpiresAt:18e11},{class:`com.example.orders.Ledger`,loader:n,patched:!0}]}},f={play:async({args:e,canvasElement:t})=>{await l.click(u(t).getByRole(`button`,{name:/com\.example\.orders\.Ledger/})),await s(e.onSelect).toHaveBeenCalledWith({name:`com.example.orders.Ledger`,loader:n})}},p={parameters:{docs:{description:{story:'A patch without a lease (absent, null, or the agent\'s `leaseExpiresAt: 0`) is marked "no lease": nothing will restore it automatically.'}}},args:{patches:[{class:`com.example.orders.Ledger`,loader:n,patched:!0,leaseExpiresAt:0}]},play:async({canvasElement:e})=>{await s(u(e).getByRole(`button`)).toHaveTextContent(`no lease`)}},m={args:{selected:{name:`com.example.orders.OrderService`,loader:n}}},h={args:{patches:[{class:`com.example.orders.Gone`,loader:n,patched:!0,error:`class is no longer loaded`}]}},g=[`Default`,`NoLease`,`ClassInView`,`StalePatch`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  play: async ({
    args,
    canvasElement
  }) => {
    await userEvent.click(within(canvasElement).getByRole("button", {
      name: /com\\.example\\.orders\\.Ledger/
    }));
    await expect(args.onSelect).toHaveBeenCalledWith({
      name: "com.example.orders.Ledger",
      loader: APP_LOADER
    });
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "A patch without a lease (absent, null, or the agent's \`leaseExpiresAt: 0\`) is marked \\"no lease\\": nothing will restore it automatically."
      }
    }
  },
  args: {
    patches: [{
      class: "com.example.orders.Ledger",
      loader: APP_LOADER,
      patched: true,
      leaseExpiresAt: 0
    }]
  },
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByRole("button")).toHaveTextContent("no lease");
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    selected: {
      name: "com.example.orders.OrderService",
      loader: APP_LOADER
    }
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    patches: [{
      class: "com.example.orders.Gone",
      loader: APP_LOADER,
      patched: true,
      error: "class is no longer loaded"
    }]
  }
}`,...h.parameters?.docs?.source}}}})))()}_();export{m as ClassInView,f as Default,p as NoLease,h as StalePatch,g as __namedExportsOrder,d as default};