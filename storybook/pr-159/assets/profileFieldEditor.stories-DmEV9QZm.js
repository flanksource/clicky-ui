import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,r as i}from"./QueryClientProvider-b6YDq6fV.js";import{n as a,t as o}from"./queryClient-lXfmqi15.js";import{l as s,s as c}from"./celEditor-DbmIfcZs.js";import{a as l,c as u,d,f,i as p,l as m,m as h,n as g,o as _,p as v,r as y,t as b,u as x,v as S,y as C}from"./profileFieldState-wOZDmz5S.js";function w(){let[e,t]=(0,O.useState)(I),[n,r]=(0,O.useState)(I[0]?.name),i=g({discovered:I,configured:e,activeName:n,onConfiguredChange:t,onActiveNameChange:r});return(0,k.jsx)(`div`,{className:`w-72 rounded-md border bg-card p-2`,children:(0,k.jsx)(y,{state:i})})}function T(){let[e,t]=(0,O.useState)(!1);return(0,O.useEffect)(()=>{let e=window.fetch;return window.fetch=async(t,n)=>{if(!(typeof t==`string`?t:t instanceof URL?t.href:t.url).endsWith(`/profile/sample/mapping`))return e(t,n);let r=JSON.parse(String(n?.body)),i=r.profile.columns[0];if(i.type===`boolean`)return new Response(`expected boolean or SQL 0/1`,{status:422});let a=`${i.type??`auto`}: ${String(r.rows[0]?.[i.source])}`;return new Response(JSON.stringify({document:{version:1,node:{kind:`table`,columns:[{name:i.name}],rows:[{cells:{[i.name]:{kind:`text`,text:a,plain:a}}}]}}}),{status:200})},t(!0),()=>{window.fetch=e}},[]),e}function E({field:e}){let t=T(),[n,r]=(0,O.useState)(e);return t?(0,k.jsx)(c.Provider,{value:[{level:`info`,durationMs:1500},{level:`error`,durationMs:20},{level:`warn`,durationMs:480}],children:(0,k.jsxs)(`div`,{className:`grid max-w-xl gap-4`,children:[(0,k.jsx)(u,{field:n,onChange:e=>r(t=>({...t,...e}))}),(0,k.jsx)(d,{field:n,columns:1}),(0,k.jsx)(x,{field:n})]})}):null}function D({initial:e}){let[t,n]=(0,O.useState)(e),[i]=(0,O.useState)(()=>new o);return(0,k.jsx)(r,{client:i,children:(0,k.jsx)(c.Provider,{value:[{host:`a`,log:{level:`info`}}],children:(0,k.jsx)(`div`,{className:`max-w-xl`,children:(0,k.jsx)(l,{field:t,columns:1,providerType:`opensearch`,onChange:e=>n(t=>C(t,e))})})})})}var O,k,A,j,M,N,P,F,I,L,R,z,B,V,H,U,W,G;function K(){return(K=e((()=>{O=t(),s(),a(),i(),S(),_(),f(),m(),h(),p(),b(),k=n(),{expect:A,fn:j,userEvent:M,waitFor:N,within:P}=__STORYBOOK_MODULE_TEST__,F={title:`Profiles/Fields`,parameters:{layout:`padded`,docs:{description:{component:`The profile field editor's list and preview. The sidebar list marks fields that are hidden from the default table and fields that offer no filter. The preview renders the field's sampled value as a table cell for every data type, and as the filter control the results table would build.`}}}},I=[{name:`startTimeMillis`,type:`datetime`,kind:`timestamp`},{name:`process.serviceName`,label:`Service`,type:`string`},{name:`references`,type:`string`,hidden:!0},{name:`traceID`,type:`string`,hidden:!0},{name:`tags`,type:`key_values`,hidden:!0,filter:{disabled:!0}},{name:`source_index`,type:`string`,filter:{disabled:!0}}],L={render:()=>(0,k.jsx)(w,{}),play:async({canvasElement:e})=>{let t=P(e);await A(t.getAllByRole(`img`,{name:`Hidden column`})).toHaveLength(3),await A(t.getAllByRole(`img`,{name:`Filterable`})).toHaveLength(4)}},R={render:()=>(0,k.jsx)(E,{field:{name:`durationMs`,label:`Duration`,type:`number`}}),play:async({canvasElement:e})=>{let t=P(e),n=P(e.ownerDocument.body);await M.click(t.getByRole(`combobox`,{name:`Data type`})),await N(()=>A(n.getByRole(`option`,{name:/^bytes/})).toHaveTextContent(`bytes: 1500`)),await A(n.queryByRole(`option`,{name:/^boolean/})).toBeNull()}},z={render:()=>(0,k.jsx)(E,{field:{name:`level`,label:`Level`,type:`string`}}),play:async({canvasElement:e})=>{let t=P(e);await A(await t.findByRole(`combobox`,{name:`Level`})).toBeVisible()}},B={render:()=>(0,k.jsx)(E,{field:{name:`durationMs`,label:`Duration`,type:`number`}}),play:async({canvasElement:e})=>{let t=P(e);await A(await t.findByText(`Numeric range`)).toBeVisible()}},V={render:()=>(0,k.jsx)(E,{field:{name:`level`,type:`string`,filter:{disabled:!0}}}),play:async({canvasElement:e})=>{let t=P(e);await A(await t.findByRole(`region`,{name:`Preview`})).toBeVisible(),await A(t.queryByRole(`group`,{name:`Filter preview`})).toBeNull()}},H={render:()=>(0,k.jsx)(D,{initial:{name:`level`,source:`log.level`}}),play:async({canvasElement:e})=>{let t=P(e);await A(t.getByRole(`radio`,{name:`OpenSearch field`})).toBeChecked(),await M.click(t.getByRole(`radio`,{name:`CEL`})),await A(t.getByRole(`textbox`,{name:`CEL expression`})).toBeVisible(),await A(t.queryByRole(`combobox`,{name:`OpenSearch field`})).toBeNull(),await M.click(t.getByRole(`radio`,{name:`JSONPath`})),await A(t.queryByRole(`textbox`,{name:`CEL expression`})).toBeNull()}},U={render:()=>(0,k.jsx)(D,{initial:{name:`level`,cel:`row.level`,source:`log.level`}}),play:async({canvasElement:e})=>{let t=P(e);await A(t.getByRole(`alert`)).toBeVisible(),await M.click(t.getByRole(`radio`,{name:`CEL`})),await A(t.queryByRole(`alert`)).toBeNull()}},W={render:()=>(0,k.jsx)(c.Provider,{value:[],children:(0,k.jsxs)(`div`,{className:`grid max-w-xl gap-4`,children:[(0,k.jsx)(u,{field:{name:`level`,type:`string`},onChange:j()}),(0,k.jsx)(d,{field:{name:`level`,type:`string`},columns:1})]})}),play:async({canvasElement:e})=>{let t=P(e);await A(t.getByText(`Run a sample to preview this field.`)).toBeVisible(),await M.click(t.getByRole(`combobox`,{name:`Data type`})),await A(await P(e.ownerDocument.body).findAllByRole(`option`)).toHaveLength(v.length)}},G=[`HiddenAndFilterableFields`,`DataTypeDropdown`,`PreviewValueList`,`PreviewNumericRange`,`PreviewFilteringOff`,`ValueSourceModes`,`ValueSourceInvalid`,`PreviewWithoutSample`],L.parameters={...L.parameters,docs:{...L.parameters?.docs,source:{originalSource:`{
  render: () => <SidebarStory />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("img", {
      name: "Hidden column"
    })).toHaveLength(3);
    // Every column but the two whose filtering is off carries the filter icon.
    await expect(canvas.getAllByRole("img", {
      name: "Filterable"
    })).toHaveLength(4);
  }
}`,...L.parameters?.docs?.source}}},R.parameters={...R.parameters,docs:{...R.parameters?.docs,source:{originalSource:`{
  render: () => <PreviewStory field={{
    name: "durationMs",
    label: "Duration",
    type: "number"
  }} />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const menu = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("combobox", {
      name: "Data type"
    }));
    await waitFor(() => expect(menu.getByRole("option", {
      name: /^bytes/
    })).toHaveTextContent("bytes: 1500"));
    await expect(menu.queryByRole("option", {
      name: /^boolean/
    })).toBeNull();
  }
}`,...R.parameters?.docs?.source}}},z.parameters={...z.parameters,docs:{...z.parameters?.docs,source:{originalSource:`{
  render: () => <PreviewStory field={{
    name: "level",
    label: "Level",
    type: "string"
  }} />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("combobox", {
      name: "Level"
    })).toBeVisible();
  }
}`,...z.parameters?.docs?.source}}},B.parameters={...B.parameters,docs:{...B.parameters?.docs,source:{originalSource:`{
  render: () => <PreviewStory field={{
    name: "durationMs",
    label: "Duration",
    type: "number"
  }} />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Numeric range")).toBeVisible();
  }
}`,...B.parameters?.docs?.source}}},V.parameters={...V.parameters,docs:{...V.parameters?.docs,source:{originalSource:`{
  render: () => <PreviewStory field={{
    name: "level",
    type: "string",
    filter: {
      disabled: true
    }
  }} />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("region", {
      name: "Preview"
    })).toBeVisible();
    await expect(canvas.queryByRole("group", {
      name: "Filter preview"
    })).toBeNull();
  }
}`,...V.parameters?.docs?.source}}},H.parameters={...H.parameters,docs:{...H.parameters?.docs,source:{originalSource:`{
  render: () => <ValueSourceStory initial={{
    name: "level",
    source: "log.level"
  }} />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("radio", {
      name: "OpenSearch field"
    })).toBeChecked();
    await userEvent.click(canvas.getByRole("radio", {
      name: "CEL"
    }));
    await expect(canvas.getByRole("textbox", {
      name: "CEL expression"
    })).toBeVisible();
    await expect(canvas.queryByRole("combobox", {
      name: "OpenSearch field"
    })).toBeNull();
    await userEvent.click(canvas.getByRole("radio", {
      name: "JSONPath"
    }));
    await expect(canvas.queryByRole("textbox", {
      name: "CEL expression"
    })).toBeNull();
  }
}`,...H.parameters?.docs?.source}}},U.parameters={...U.parameters,docs:{...U.parameters?.docs,source:{originalSource:`{
  render: () => <ValueSourceStory initial={{
    name: "level",
    cel: "row.level",
    source: "log.level"
  }} />,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toBeVisible();
    await userEvent.click(canvas.getByRole("radio", {
      name: "CEL"
    }));
    await expect(canvas.queryByRole("alert")).toBeNull();
  }
}`,...U.parameters?.docs?.source}}},W.parameters={...W.parameters,docs:{...W.parameters?.docs,source:{originalSource:`{
  render: () => <JsonPathSampleRowsContext.Provider value={[]}>
      <div className="grid max-w-xl gap-4">
        <ProfileFieldTypeField field={{
        name: "level",
        type: "string"
      }} onChange={fn()} />
        <ProfileFieldPreview field={{
        name: "level",
        type: "string"
      }} columns={1} />
      </div>
    </JsonPathSampleRowsContext.Provider>,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Run a sample to preview this field.")).toBeVisible();
    await userEvent.click(canvas.getByRole("combobox", {
      name: "Data type"
    }));
    await expect(await within(canvasElement.ownerDocument.body).findAllByRole("option")).toHaveLength(PROFILE_FIELD_TYPES.length);
  }
}`,...W.parameters?.docs?.source}}}})))()}K();export{R as DataTypeDropdown,L as HiddenAndFilterableFields,V as PreviewFilteringOff,B as PreviewNumericRange,z as PreviewValueList,W as PreviewWithoutSample,U as ValueSourceInvalid,H as ValueSourceModes,G as __namedExportsOrder,F as default};