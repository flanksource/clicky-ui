import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,t as r}from"./Problems-lMF7aNJ3.js";var i,a,o,s,c,l,u,d,f,p,m,h,g,_,v,y;function b(){return(b=e((()=>{n(),i=t(),{expect:a,fn:o,userEvent:s,within:c}=__STORYBOOK_MODULE_TEST__,l=[{severity:`error`,message:`Date of birth is in the future`,source:`intake`,rule:`dob`,location:{kind:`jsonpath`,jsonPath:`$.records[10].dateOfBirth`,document:`members.json`}},{severity:`warning`,message:"Unknown property `colour`",source:`schema`,rule:`additionalProperties`,location:{kind:`file`,file:`config/products.yaml`,line:14,column:3}},{severity:`error`,message:`Name is required`,source:`intake`,rule:`required`,location:{kind:`jsonpath`,jsonPath:`$.records[2].name`,document:`members.json`}},{severity:`info`,message:`Only the first 500 records were checked`,source:`intake`}],u={dob:`"dateOfBirth": "2031-04-02"`,required:`"name": ""`,additionalProperties:`14 |   colour: blue`},d=e=>{let t=u[e.rule??``];return t&&(0,i.jsx)(`pre`,{className:`overflow-x-auto border-l border-border bg-muted/20 px-2 py-1 font-mono`,children:t})},f={title:`Data/Lint/Problems`,component:r,args:{problems:l,onOpen:o(),onOpenDocument:o()}},p={},m={args:{collapsible:!0,groupByDocument:!0,renderDetail:d},play:async({canvasElement:e})=>{let t=c(e),n=t.getByRole(`button`,{name:/^Problems/});await a(e.querySelector(`[data-problem-row]`)).toBeNull(),await s.click(n),await s.click(t.getByRole(`button`,{name:/Date of birth/})),await a(t.getByText(u.dob)).toBeVisible()}},h={args:{collapsible:!0,defaultOpen:!0,title:`Lint`,renderDetail:d}},g={args:{collapsible:!0,problems:[]}},_={args:{groupByDocument:!0},play:async({canvasElement:e})=>{let t=c(e);await s.click(t.getByRole(`button`,{name:/Name is required/})),await a(e.querySelector(`[data-problem-json-path]`)).toHaveTextContent(`$.records[2].name`)}},v={args:{problems:[]}},y=[`Flat`,`Collapsible`,`CollapsibleExpanded`,`CollapsibleClean`,`GroupedByDocument`,`Empty`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    collapsible: true,
    groupByDocument: true,
    renderDetail
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const summary = canvas.getByRole("button", {
      name: /^Problems/
    });
    await expect(canvasElement.querySelector("[data-problem-row]")).toBeNull();
    await userEvent.click(summary);
    await userEvent.click(canvas.getByRole("button", {
      name: /Date of birth/
    }));
    await expect(canvas.getByText(DETAILS.dob!)).toBeVisible();
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    collapsible: true,
    defaultOpen: true,
    title: "Lint",
    renderDetail
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    collapsible: true,
    problems: []
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    groupByDocument: true
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", {
      name: /Name is required/
    }));
    await expect(canvasElement.querySelector("[data-problem-json-path]")).toHaveTextContent("$.records[2].name");
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    problems: []
  }
}`,...v.parameters?.docs?.source}}}})))()}b();export{m as Collapsible,g as CollapsibleClean,h as CollapsibleExpanded,v as Empty,p as Flat,_ as GroupedByDocument,y as __namedExportsOrder,f as default};