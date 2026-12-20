import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./JsonSchemaForm-ChZRv_dU.js";function a({schema:e=d,initial:t={}}){let[n,r]=(0,o.useState)(t);return(0,s.jsxs)(`div`,{className:`max-w-xl space-y-3`,children:[(0,s.jsx)(i,{schema:e,value:n,onChange:r,showPreferencesMenu:!1}),(0,s.jsx)(`pre`,{role:`status`,className:`text-xs`,children:JSON.stringify(n)})]})}var o,s,c,l,u,d,f,p,m,h,g,_;function v(){return(v=e((()=>{o=t(),r(),s=n(),{expect:c,fireEvent:l,within:u}=__STORYBOOK_MODULE_TEST__,d={properties:{dueDate:{title:`Due date`,oneOf:[{title:`Date answer`,oneOf:[{title:`Field Answer`,type:`object`,unevaluatedProperties:!1,required:[`type`,`fieldRef`],properties:{type:{title:`Type`,const:`field`},fieldRef:{title:`Field reference`,type:`object`,additionalProperties:!1,required:[`kind`,`name`],properties:{kind:{title:`Kind`,enum:[`policy`,`plan`]},name:{title:`Name`,type:`string`}}}}},{allOf:[{title:`Calculation Answer`,type:`object`,unevaluatedProperties:!1,required:[`type`,`calculation`],properties:{type:{title:`Type`,const:`calculation`},calculation:{title:`Calculation`,type:`string`}}}]}]},{title:`Open questions`,type:`object`,additionalProperties:!1,required:[`open`],properties:{open:{title:`Open`,type:`array`,items:{type:`string`}}}},{title:`Not applicable`,type:`object`,additionalProperties:!1,required:[`notApplicable`],properties:{notApplicable:{title:`Reason`,type:`string`}}}]}}},f=(e,t,n,r)=>({title:e,description:n,"x-icon":t,type:`object`,required:[`kind`],properties:{kind:{const:e},name:{title:`Name`,type:`string`},[r]:{title:r,type:`string`}}}),p={properties:{step:{title:`Step`,oneOf:[f(`exec`,`terminal`,`Run a script or executable and assert on its output.`,`script`),f(`query`,`database`,`Run a query profile against a connection.`,`connection`),f(`test`,`beaker`,`Run gavel test over packages.`,`focus`),f(`lint`,`list-checks`,`Run gavel lint over files.`,`linters`),f(`ai`,`robot-ai`,`Have an AI verifier grade the change against criteria.`,`prompt`),f(`browser`,`browser`,`Drive a browser over CDP.`,`session`),f(`pull_request`,`git-pr`,`Read or update a pull request.`,`url`),f(`form`,`form`,`Ask a person to fill a form while the run waits.`,`title`)]}}},m={title:`JsonSchemaForm/Union`,component:a},h={play:async({canvasElement:e})=>{let t=u(e),n=t.getByRole(`radiogroup`,{name:`Due date format`});await c(u(n).getAllByRole(`radio`).map(e=>e.textContent)).toEqual([`Field Answer`,`Calculation Answer`,`Open questions`,`Not applicable`]),l.click(u(n).getByRole(`radio`,{name:`Field Answer`})),l.change(t.getByRole(`textbox`,{name:/^Name/}),{target:{value:`DueDate`}}),await c(t.getByRole(`radio`,{name:`Field Answer`})).toBeChecked(),await c(t.queryByRole(`textbox`,{name:/^Type/})).not.toBeInTheDocument(),await c(t.getByRole(`status`)).toHaveTextContent(`{"dueDate":{"type":"field","fieldRef":{"name":"DueDate"}}}`)}},g={args:{schema:p,initial:{step:{kind:`exec`}}},play:async({canvasElement:e})=>{let t=u(e),n=t.getByRole(`combobox`,{name:`Step format`});await c(n).toHaveValue(`exec`),l.focus(n),l.change(n,{target:{value:`connection`}});let r=u(document.body).getAllByRole(`option`);await c(r.map(e=>e.textContent)).toEqual([`queryRun a query profile against a connection.`]),l.mouseDown(r[0]),await c(t.getByRole(`status`)).toHaveTextContent(`{"step":{"kind":"query"}}`)}},_=[`NestedObjectBranches`,`ManyBranchesCombobox`],h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const format = canvas.getByRole("radiogroup", {
      name: "Due date format"
    });
    await expect(within(format).getAllByRole("radio").map(option => option.textContent)).toEqual(["Field Answer", "Calculation Answer", "Open questions", "Not applicable"]);
    fireEvent.click(within(format).getByRole("radio", {
      name: "Field Answer"
    }));
    fireEvent.change(canvas.getByRole("textbox", {
      name: /^Name/
    }), {
      target: {
        value: "DueDate"
      }
    });
    await expect(canvas.getByRole("radio", {
      name: "Field Answer"
    })).toBeChecked();
    await expect(canvas.queryByRole("textbox", {
      name: /^Type/
    })).not.toBeInTheDocument();
    await expect(canvas.getByRole("status")).toHaveTextContent('{"dueDate":{"type":"field","fieldRef":{"name":"DueDate"}}}');
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    schema: stepsSchema,
    initial: {
      step: {
        kind: "exec"
      }
    }
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const picker = canvas.getByRole("combobox", {
      name: "Step format"
    });
    await expect(picker).toHaveValue("exec");
    fireEvent.focus(picker);
    fireEvent.change(picker, {
      target: {
        value: "connection"
      }
    });
    const options = within(document.body).getAllByRole("option");
    await expect(options.map(option => option.textContent)).toEqual(["queryRun a query profile against a connection."]);
    fireEvent.mouseDown(options[0]!);
    await expect(canvas.getByRole("status")).toHaveTextContent('{"step":{"kind":"query"}}');
  }
}`,...g.parameters?.docs?.source}}}})))()}v();export{g as ManyBranchesCombobox,h as NestedObjectBranches,_ as __namedExportsOrder,m as default};