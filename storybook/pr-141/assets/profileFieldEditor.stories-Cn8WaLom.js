import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,r as i}from"./QueryClientProvider-b6YDq6fV.js";import{n as a,t as o}from"./queryClient-lXfmqi15.js";import{l as s,s as c}from"./celEditor-D7FmARBI.js";import{_ as l,a as u,c as d,d as f,f as p,g as m,i as h,l as g,n as _,o as v,r as y,t as b,u as x}from"./profileFieldState-CiKXO5Bj.js";function S(){let[e,t]=(0,E.useState)(P),[n,r]=(0,E.useState)(P[0]?.name),i=_({discovered:P,configured:e,activeName:n,onConfiguredChange:t,onActiveNameChange:r});return(0,D.jsx)(`div`,{className:`w-72 rounded-md border bg-card p-2`,children:(0,D.jsx)(y,{state:i})})}function C(){let[e,t]=(0,E.useState)(!1);return(0,E.useEffect)(()=>{let e=window.fetch;return window.fetch=async(t,n)=>{if(!(typeof t==`string`?t:t instanceof URL?t.href:t.url).endsWith(`/profile/sample/mapping`))return e(t,n);let r=JSON.parse(String(n?.body)),i=r.profile.columns[0];if(i.type===`boolean`)return new Response(`expected boolean or SQL 0/1`,{status:422});let a=`${i.type??`auto`}: ${String(r.rows[0]?.[i.source])}`;return new Response(JSON.stringify({document:{version:1,node:{kind:`table`,columns:[{name:i.name}],rows:[{cells:{[i.name]:{kind:`text`,text:a,plain:a}}}]}}}),{status:200})},t(!0),()=>{window.fetch=e}},[]),e}function w({field:e}){let t=C(),[n,r]=(0,E.useState)(e);return t?(0,D.jsx)(c.Provider,{value:[{level:`info`,durationMs:1500},{level:`error`,durationMs:20},{level:`warn`,durationMs:480}],children:(0,D.jsxs)(`div`,{className:`grid max-w-xl gap-4`,children:[(0,D.jsx)(d,{field:n,onChange:e=>r(t=>({...t,...e}))}),(0,D.jsx)(f,{field:n,columns:1}),(0,D.jsx)(x,{field:n})]})}):null}function T({initial:e}){let[t,n]=(0,E.useState)(e),[i]=(0,E.useState)(()=>new o);return(0,D.jsx)(r,{client:i,children:(0,D.jsx)(c.Provider,{value:[{host:`a`,log:{level:`info`}}],children:(0,D.jsx)(`div`,{className:`max-w-xl`,children:(0,D.jsx)(u,{field:t,columns:1,providerType:`opensearch`,onChange:e=>n(t=>l(t,e))})})})})}var E,D,O,k,A,j,M,N,P,F,I,L,R,z,B,V,H,U;function W(){return(W=e((()=>{E=t(),s(),a(),i(),m(),v(),p(),g(),h(),b(),D=n(),{expect:O,fn:k,userEvent:A,waitFor:j,within:M}=__STORYBOOK_MODULE_TEST__,N={title:`Profiles/Fields`,parameters:{layout:`padded`,docs:{description:{component:`The profile field editor's list and preview. The sidebar list marks fields that are hidden from the default table and fields that offer no filter. The preview renders the field's sampled value as a table cell for every data type, and as the filter control the results table would build.`}}}},P=[{name:`startTimeMillis`,type:`datetime`,kind:`timestamp`},{name:`process.serviceName`,label:`Service`,type:`string`},{name:`references`,type:`string`,hidden:!0},{name:`traceID`,type:`string`,hidden:!0},{name:`tags`,type:`key_values`,hidden:!0,filter:{disabled:!0}},{name:`source_index`,type:`string`,filter:{disabled:!0}}],F={render:()=>(0,D.jsx)(S,{}),play:async({canvasElement:e})=>{let t=M(e);await O(t.getAllByRole(`img`,{name:`Hidden column`})).toHaveLength(3),await O(t.getAllByRole(`img`,{name:`Filterable`})).toHaveLength(4)}},I={render:()=>(0,D.jsx)(w,{field:{name:`durationMs`,label:`Duration`,type:`number`}}),play:async({canvasElement:e})=>{let t=M(e),n=M(e.ownerDocument.body);await A.click(t.getByRole(`combobox`,{name:`Data type`})),await j(()=>O(n.getByRole(`option`,{name:/^bytes/})).toHaveTextContent(`bytes: 1500`)),await O(n.queryByRole(`option`,{name:/^boolean/})).toBeNull()}},L={render:()=>(0,D.jsx)(w,{field:{name:`level`,label:`Level`,type:`string`}}),play:async({canvasElement:e})=>{let t=M(e);await O(await t.findByRole(`combobox`,{name:`Level`})).toBeVisible()}},R={render:()=>(0,D.jsx)(w,{field:{name:`durationMs`,label:`Duration`,type:`number`}}),play:async({canvasElement:e})=>{let t=M(e);await O(await t.findByText(`Numeric range`)).toBeVisible()}},z={render:()=>(0,D.jsx)(w,{field:{name:`level`,type:`string`,filter:{disabled:!0}}}),play:async({canvasElement:e})=>{let t=M(e);await O(await t.findByRole(`region`,{name:`Preview`})).toBeVisible(),await O(t.queryByRole(`group`,{name:`Filter preview`})).toBeNull()}},B={render:()=>(0,D.jsx)(T,{initial:{name:`level`,source:`log.level`}}),play:async({canvasElement:e})=>{let t=M(e);await O(t.getByRole(`radio`,{name:`OpenSearch field`})).toBeChecked(),await A.click(t.getByRole(`radio`,{name:`CEL`})),await O(t.getByRole(`textbox`,{name:`CEL expression`})).toBeVisible(),await O(t.queryByRole(`combobox`,{name:`OpenSearch field`})).toBeNull(),await A.click(t.getByRole(`radio`,{name:`JSONPath`})),await O(t.queryByRole(`textbox`,{name:`CEL expression`})).toBeNull()}},V={render:()=>(0,D.jsx)(T,{initial:{name:`level`,cel:`row.level`,source:`log.level`}}),play:async({canvasElement:e})=>{let t=M(e);await O(t.getByRole(`alert`)).toBeVisible(),await A.click(t.getByRole(`radio`,{name:`CEL`})),await O(t.queryByRole(`alert`)).toBeNull()}},H={render:()=>(0,D.jsx)(c.Provider,{value:[],children:(0,D.jsxs)(`div`,{className:`grid max-w-xl gap-4`,children:[(0,D.jsx)(d,{field:{name:`level`,type:`string`},onChange:k()}),(0,D.jsx)(f,{field:{name:`level`,type:`string`},columns:1})]})}),play:async({canvasElement:e})=>{let t=M(e);await O(t.getByText(`Run a sample to preview this field.`)).toBeVisible(),await A.click(t.getByRole(`combobox`,{name:`Data type`})),await O(await M(e.ownerDocument.body).findAllByRole(`option`)).toHaveLength(11)}},U=[`HiddenAndFilterableFields`,`DataTypeDropdown`,`PreviewValueList`,`PreviewNumericRange`,`PreviewFilteringOff`,`ValueSourceModes`,`ValueSourceInvalid`,`PreviewWithoutSample`],F.parameters={...F.parameters,docs:{...F.parameters?.docs,source:{originalSource:`{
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
}`,...F.parameters?.docs?.source}}},I.parameters={...I.parameters,docs:{...I.parameters?.docs,source:{originalSource:`{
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
}`,...I.parameters?.docs?.source}}},L.parameters={...L.parameters,docs:{...L.parameters?.docs,source:{originalSource:`{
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
    await expect(await canvas.findByText("Numeric range")).toBeVisible();
  }
}`,...R.parameters?.docs?.source}}},z.parameters={...z.parameters,docs:{...z.parameters?.docs,source:{originalSource:`{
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
}`,...z.parameters?.docs?.source}}},B.parameters={...B.parameters,docs:{...B.parameters?.docs,source:{originalSource:`{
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
}`,...B.parameters?.docs?.source}}},V.parameters={...V.parameters,docs:{...V.parameters?.docs,source:{originalSource:`{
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
}`,...V.parameters?.docs?.source}}},H.parameters={...H.parameters,docs:{...H.parameters?.docs,source:{originalSource:`{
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
    await expect(await within(canvasElement.ownerDocument.body).findAllByRole("option")).toHaveLength(11);
  }
}`,...H.parameters?.docs?.source}}}})))()}W();export{I as DataTypeDropdown,F as HiddenAndFilterableFields,z as PreviewFilteringOff,R as PreviewNumericRange,L as PreviewValueList,H as PreviewWithoutSample,V as ValueSourceInvalid,B as ValueSourceModes,U as __namedExportsOrder,N as default};