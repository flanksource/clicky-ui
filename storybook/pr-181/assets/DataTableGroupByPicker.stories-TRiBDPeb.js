import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{r,t as i}from"./DataTableGroupingControls-Cvm6LXeH.js";function a({initial:e,minLevels:t,maxLevels:n}){let[r,a]=(0,o.useState)(e);return(0,s.jsxs)(`div`,{className:`flex flex-col gap-2`,children:[(0,s.jsx)(i,{options:d,value:r,onChange:a,...t===void 0?{}:{minLevels:t},...n===void 0?{}:{maxLevels:n}}),(0,s.jsx)(`output`,{"data-testid":`value`,className:`text-xs text-muted-foreground`,children:r.join(` > `)})]})}var o,s,c,l,u,d,f,p,m,h,g;function _(){return(_=e((()=>{o=t(),r(),s=n(),{expect:c,userEvent:l,within:u}=__STORYBOOK_MODULE_TEST__,d=[{value:`status`,label:`Status`},{value:`ledger`,label:`Ledger`},{value:`year`,label:`Year`},{value:`workflow`,label:`Workflow`}],f={title:`Data/DataTableGroupByPicker`,component:i,tags:[`autodocs`],parameters:{docs:{description:{component:"An ordered multi-level group-by picker. The host owns the `string[]` (outermost level first). Each level has up/down/remove buttons named after its field, and the add control offers only the fields not yet used."}}},args:{options:d,value:[],onChange:()=>{}}},p={render:()=>(0,s.jsx)(a,{initial:[`status`]}),play:async({canvasElement:e})=>{let t=u(e),n=()=>t.getByTestId(`value`);await l.selectOptions(t.getByRole(`combobox`,{name:`Add group level`}),`ledger`),await l.selectOptions(t.getByRole(`combobox`,{name:`Add group level`}),`year`),await c(n()).toHaveTextContent(`status > ledger > year`),await l.click(t.getByRole(`button`,{name:`Move Year up`})),await c(n()).toHaveTextContent(`status > year > ledger`),await l.click(t.getByRole(`button`,{name:`Move Status down`})),await c(n()).toHaveTextContent(`year > status > ledger`),await l.click(t.getByRole(`button`,{name:`Remove Status from grouping`})),await c(n()).toHaveTextContent(`year > ledger`)}},m={render:()=>(0,s.jsx)(a,{initial:[`status`,`ledger`]}),parameters:{docs:{description:{story:`Every control is a real button: Tab to a level's button and press Enter or Space.`}}},play:async({canvasElement:e})=>{let t=u(e);t.getByRole(`button`,{name:`Move Status down`}).focus(),await l.keyboard(`{Enter}`),await c(t.getByTestId(`value`)).toHaveTextContent(`ledger > status`)}},h={render:()=>(0,s.jsx)(a,{initial:[`status`],minLevels:1,maxLevels:2}),play:async({canvasElement:e})=>{let t=u(e);await c(t.getByRole(`button`,{name:`Remove Status from grouping`})).toBeDisabled(),await l.selectOptions(t.getByRole(`combobox`,{name:`Add group level`}),`year`),await c(t.queryByRole(`combobox`,{name:`Add group level`})).toBeNull()}},g=[`ChooseReorderRemove`,`Keyboard`,`MinAndMaxLevels`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  render: () => <Demo initial={["status"]} />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const value = () => canvas.getByTestId("value");
    await userEvent.selectOptions(canvas.getByRole("combobox", {
      name: "Add group level"
    }), "ledger");
    await userEvent.selectOptions(canvas.getByRole("combobox", {
      name: "Add group level"
    }), "year");
    await expect(value()).toHaveTextContent("status > ledger > year");
    await userEvent.click(canvas.getByRole("button", {
      name: "Move Year up"
    }));
    await expect(value()).toHaveTextContent("status > year > ledger");
    await userEvent.click(canvas.getByRole("button", {
      name: "Move Status down"
    }));
    await expect(value()).toHaveTextContent("year > status > ledger");
    await userEvent.click(canvas.getByRole("button", {
      name: "Remove Status from grouping"
    }));
    await expect(value()).toHaveTextContent("year > ledger");
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  render: () => <Demo initial={["status", "ledger"]} />,
  parameters: {
    docs: {
      description: {
        story: "Every control is a real button: Tab to a level's button and press Enter or Space."
      }
    }
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("button", {
      name: "Move Status down"
    }).focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByTestId("value")).toHaveTextContent("ledger > status");
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  render: () => <Demo initial={["status"]} minLevels={1} maxLevels={2} />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", {
      name: "Remove Status from grouping"
    })).toBeDisabled();
    await userEvent.selectOptions(canvas.getByRole("combobox", {
      name: "Add group level"
    }), "year");
    await expect(canvas.queryByRole("combobox", {
      name: "Add group level"
    })).toBeNull();
  }
}`,...h.parameters?.docs?.source}}}})))()}_();export{p as ChooseReorderRemove,m as Keyboard,h as MinAndMaxLevels,g as __namedExportsOrder,f as default};