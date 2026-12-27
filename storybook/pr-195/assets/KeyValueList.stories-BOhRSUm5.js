import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,t as r}from"./KeyValueList-A0ndDRvL.js";var i,a,o,s,c,l;function u(){return(u=e((()=>{n(),i=t(),a={title:`Data/KeyValueList`,component:r,tags:[`autodocs`],parameters:{docs:{description:{component:"A bordered, divided `<dl>` of label/value rows for compact detail panels. Items marked `hidden` are filtered out; an empty list renders `emptyMessage`. For richer rows with actions use `Properties`."}}},argTypes:{items:{control:!1},emptyMessage:{control:`text`}},args:{items:[{key:`name`,label:`Name`,value:`payments-api`},{key:`namespace`,label:`Namespace`,value:`prod`},{key:`image`,label:`Image`,value:(0,i.jsx)(`code`,{className:`font-mono text-xs`,children:`ghcr.io/acme/payments:1.4.2`})},{key:`replicas`,label:`Replicas`,value:`3 / 3`},{key:`internal`,label:`Internal`,value:`secret`,hidden:!0}]}},o={render:e=>(0,i.jsx)(`div`,{className:`max-w-md`,children:(0,i.jsx)(r,{...e})})},s={parameters:{docs:{description:{story:'`layout="grid"` puts the pairs in two columns with each label above its value, and `hideEmpty` drops items whose value is null, undefined, an empty string or an em dash, so a sparse record collapses instead of showing a wall of dashes.'}}},args:{layout:`grid`,hideEmpty:!0,items:[{key:`name`,label:`Name`,value:`Acme Holdings Ltd`},{key:`tax`,label:`Tax number`,value:`—`},{key:`currency`,label:`Currency`,value:`NZD`},{key:`phone`,label:`Phone`,value:``},{key:`web`,label:`Website`,value:`https://acme.example`},{key:`open`,label:`Open invoices`,value:0}]},render:e=>(0,i.jsx)(`div`,{className:`max-w-2xl`,children:(0,i.jsx)(r,{...e})})},c={args:{items:[],emptyMessage:`No metadata available`}},l=[`Default`,`GridHidingEmptyValues`,`Empty`],o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  render: args => <div className="max-w-md">
      <KeyValueList {...args} />
    </div>
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "\`layout=\\"grid\\"\` puts the pairs in two columns with each label above its value, and \`hideEmpty\` drops items whose value is null, undefined, an empty string or an em dash, so a sparse record collapses instead of showing a wall of dashes."
      }
    }
  },
  args: {
    layout: "grid",
    hideEmpty: true,
    items: [{
      key: "name",
      label: "Name",
      value: "Acme Holdings Ltd"
    }, {
      key: "tax",
      label: "Tax number",
      value: "—"
    }, {
      key: "currency",
      label: "Currency",
      value: "NZD"
    }, {
      key: "phone",
      label: "Phone",
      value: ""
    }, {
      key: "web",
      label: "Website",
      value: "https://acme.example"
    }, {
      key: "open",
      label: "Open invoices",
      value: 0
    }]
  },
  render: args => <div className="max-w-2xl">
      <KeyValueList {...args} />
    </div>
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    items: [],
    emptyMessage: "No metadata available"
  }
}`,...c.parameters?.docs?.source}}}})))()}u();export{o as Default,c as Empty,s as GridHidingEmptyValues,l as __namedExportsOrder,a as default};