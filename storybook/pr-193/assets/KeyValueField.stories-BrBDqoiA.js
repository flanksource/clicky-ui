import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{Zu as r,ii as i,n as a}from"./icons-B3wd6wGD.js";import{n as o,t as s}from"./utils-DLaO06-s.js";import{n as c,t as l}from"./button-oPsWGLkj.js";import{n as u,t as d}from"./InputField-BU6jtJYx.js";import{n as f,t as p}from"./IconButton-B3gzglYQ.js";function m(e){return Array.isArray(e)?e.map(({key:e,value:t})=>({key:e,value:t})):Object.entries(e).map(([e,t])=>({key:e,value:t}))}function h(e){return e.filter(e=>!x(e)).map(({key:e,value:t})=>({key:e,value:t}))}function g(e){let t=new Map,n=new Map;for(let t of e)t.key!==``&&n.set(t.key,(n.get(t.key)??0)+1);for(let r of e)r.key===``&&r.value!==``?t.set(r.id,`missing-key`):r.key!==``&&(n.get(r.key)??0)>1&&t.set(r.id,`duplicate`);return t}function _({value:e,onChange:t,output:n=`record`,onValidityChange:a,renderValue:o,readOnly:c=!1,disabled:u=!1,keyLabel:f=`Key`,valueLabel:_=`Value`,keyPlaceholder:x,valuePlaceholder:S,addLabel:C=`Add`,emptyMessage:w=`No entries`,id:T,className:E}){let D=(0,v.useId)(),O=T??D,k=(0,v.useRef)(0),A=(0,v.useCallback)(e=>e.map(e=>({...e,id:`${O}-row-${k.current++}`})),[O]),[j,M]=(0,v.useState)(()=>A(m(e))),[N]=(0,v.useState)(()=>JSON.stringify(m(e))),P=(0,v.useRef)(N),F=(0,v.useRef)(!0),I=c||u,L=g(j);(0,v.useEffect)(()=>{let t=JSON.stringify(m(e));t!==P.current&&(P.current=t,M(A(m(e))))},[e,A]);function R(e){M(e);let r=g(e).size===0;if(F.current!==r&&(F.current=r,a?.(r)),!r)return;let i=h(e);P.current=JSON.stringify(i),t(n===`entries`?i:Object.fromEntries(i.map(({key:e,value:t})=>[e,t])))}let z=(e,t)=>R(j.map(n=>n.id===e?{...n,...t}:n));return(0,y.jsxs)(`div`,{"data-slot":`key-value-field`,className:s(`space-y-density-2`,E),children:[j.length===0&&(0,y.jsx)(`p`,{className:`text-sm text-muted-foreground`,children:w}),j.map(e=>{let t=L.get(e.id),n=`${e.id}-error`,r=`${e.id}-value`;return(0,y.jsxs)(`div`,{className:`grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] items-start gap-density-2`,children:[(0,y.jsxs)(`div`,{className:`min-w-0 space-y-density-1`,children:[(0,y.jsx)(d,{value:e.key,"aria-label":f,readOnly:c,disabled:u,invalid:t!==void 0,...t?{"aria-describedby":n}:{},...x?{placeholder:x}:{},onChange:t=>z(e.id,{key:t})}),t&&(0,y.jsx)(`p`,{id:n,className:`text-xs text-destructive`,children:b[t]})]}),(0,y.jsx)(`div`,{className:`min-w-0`,children:o?o({value:e.value,onChange:t=>z(e.id,{value:t}),id:r,readOnly:I,invalid:!1,"aria-label":_}):(0,y.jsx)(d,{id:r,value:e.value,"aria-label":_,readOnly:c,disabled:u,...S?{placeholder:S}:{},onChange:t=>z(e.id,{value:t})})}),!I&&(0,y.jsx)(p,{icon:i,label:`Remove ${e.key||`row`}`,className:`mt-density-2`,onClick:()=>R(j.filter(t=>t.id!==e.id))})]},e.id)}),!I&&(0,y.jsxs)(l,{type:`button`,variant:`outline`,size:`sm`,onClick:()=>M([...j,{id:`${O}-row-${k.current++}`,key:``,value:``}]),children:[(0,y.jsx)(r,{}),` `,C]})]})}var v,y,b,x;function S(){return(S=e((()=>{v=t(),a(),o(),c(),f(),u(),y=n(),b={duplicate:`Duplicate key`,"missing-key":`Key is required`},x=e=>e.key===``&&e.value===``;try{_.displayName=`KeyValueField`,_.__docgenInfo={description:`Editable key/value rows. Every row has a stable id, so renaming a key edits the same input in
place instead of remounting it (a list keyed by the key string loses focus on every keystroke).
Duplicate and missing keys are flagged inline and withheld from \`onChange\`.`,displayName:`KeyValueField`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/components/KeyValueField.tsx`,methods:[],props:{value:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:`A record, or ordered entries (which keep their order and may be edited into a duplicate).`,name:`value`,required:!0,tags:{},type:{name:`Readonly<Record<string, string>> | readonly KeyValueEntry[]`}},onChange:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:"Called with the whole next value, in the shape chosen by `output`. It is not called while the\nrows are invalid (a duplicate or missing key), so the host never receives a value that lost data.",name:`onChange`,required:!0,tags:{},type:{name:`(next: Record<string, string> | KeyValueEntry[]) => void`}},output:{defaultValue:{value:`record`},declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:"`record` (default) emits a `Record<string, string>`; `entries` emits ordered `{ key, value }` rows.",name:`output`,required:!1,tags:{},type:{name:`enum`,raw:`"entries" | "record"`,value:[{value:`"entries"`},{value:`"record"`}]}},onValidityChange:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:`Reports whether the rows are valid whenever an edit changes that, so a host can disable Save.`,name:`onValidityChange`,required:!1,tags:{},type:{name:`(valid: boolean) => void`}},renderValue:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:`Replaces the plain text input for the value, e.g. a select or a masked field.`,name:`renderValue`,required:!1,tags:{},type:{name:`(props: KeyValueFieldValueProps) => ReactNode`}},readOnly:{defaultValue:{value:`false`},declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:``,name:`readOnly`,required:!1,tags:{},type:{name:`boolean`}},disabled:{defaultValue:{value:`false`},declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:``,name:`disabled`,required:!1,tags:{},type:{name:`boolean`}},keyLabel:{defaultValue:{value:`Key`},declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:``,name:`keyLabel`,required:!1,tags:{},type:{name:`string`}},valueLabel:{defaultValue:{value:`Value`},declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:``,name:`valueLabel`,required:!1,tags:{},type:{name:`string`}},keyPlaceholder:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:``,name:`keyPlaceholder`,required:!1,tags:{},type:{name:`string`}},valuePlaceholder:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:``,name:`valuePlaceholder`,required:!1,tags:{},type:{name:`string`}},addLabel:{defaultValue:{value:`Add`},declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:`Label of the add-row button. Defaults to "Add".`,name:`addLabel`,required:!1,tags:{},type:{name:`string`}},emptyMessage:{defaultValue:{value:`No entries`},declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:`Shown when there are no rows.`,name:`emptyMessage`,required:!1,tags:{},type:{name:`ReactNode`}},id:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:``,name:`id`,required:!1,tags:{},type:{name:`string`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/components/KeyValueField.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}})))()}function C({initial:e,output:t,renderValue:n}){let[r,i]=(0,w.useState)(e),[a,o]=(0,w.useState)(!0);return(0,T.jsxs)(`div`,{className:`max-w-xl space-y-3`,children:[(0,T.jsx)(_,{value:r,onChange:i,onValidityChange:o,...t?{output:t}:{},...n?{renderValue:n}:{}}),(0,T.jsx)(`pre`,{className:`rounded-md bg-muted p-density-3 text-xs`,children:JSON.stringify(r,null,2)}),(0,T.jsx)(`p`,{className:`text-xs text-muted-foreground`,children:a?`Valid`:`Invalid: fix the highlighted keys to emit again`})]})}var w,T,E,D,O,k,A,j,M,N;function P(){return(P=e((()=>{w=t(),S(),T=n(),E={title:`Components/KeyValueField`,component:_,tags:[`autodocs`],parameters:{docs:{description:{component:'Editable key/value rows. Every row has a stable id, so renaming a key edits the same input in place and keeps focus; duplicate and missing keys are flagged inline and withheld from `onChange`, so the host never receives a value that lost data. `output="entries"` emits ordered `{ key, value }` rows instead of a record. `onValidityChange` lets the host disable Save while rows are invalid.'}}},argTypes:{value:{control:!1},onChange:{control:!1},renderValue:{control:!1}}},D={args:{value:{},onChange:()=>void 0},render:()=>(0,T.jsx)(C,{initial:{region:`nz-north`,tier:`gold`}})},O={parameters:{docs:{description:{story:"`renderValue` replaces the text input for the value, here with a select."}}},args:{value:{},onChange:()=>void 0},render:()=>(0,T.jsx)(C,{initial:{tax:`GST`,rounding:`nearest`},renderValue:({value:e,onChange:t,id:n,readOnly:r,"aria-label":i})=>(0,T.jsx)(`select`,{id:n,"aria-label":i,disabled:r,value:e,onChange:e=>t(e.target.value),className:`h-control-h w-full rounded-md border border-input bg-background px-density-2 text-sm`,children:[`GST`,`VAT`,`nearest`,`up`,`down`].map(e=>(0,T.jsx)(`option`,{children:e},e))})})},k={parameters:{docs:{description:{story:'Rename `tier` to `region`: both rows show "Duplicate key" and nothing is emitted until one is changed.'}}},args:{value:{},onChange:()=>void 0},render:()=>(0,T.jsx)(C,{initial:{region:`nz-north`,tier:`gold`}})},A={args:{value:{},onChange:()=>void 0},render:()=>(0,T.jsx)(C,{initial:{"journal.reference":`INV-1001`,"journal.narration":`Office supplies`},output:`entries`})},j={args:{value:{region:`nz-north`,tier:`gold`},onChange:()=>void 0,readOnly:!0}},M={args:{value:{},onChange:()=>void 0,emptyMessage:`No parameters yet`,addLabel:`Add parameter`}},N=[`Basic`,`CustomValueControl`,`DuplicateKey`,`OrderedEntries`,`ReadOnly`,`Empty`],D.parameters={...D.parameters,docs:{...D.parameters?.docs,source:{originalSource:`{
  args: {
    value: {},
    onChange: () => undefined
  },
  render: () => <Controlled initial={{
    region: "nz-north",
    tier: "gold"
  }} />
}`,...D.parameters?.docs?.source}}},O.parameters={...O.parameters,docs:{...O.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "\`renderValue\` replaces the text input for the value, here with a select."
      }
    }
  },
  args: {
    value: {},
    onChange: () => undefined
  },
  render: () => <Controlled initial={{
    tax: "GST",
    rounding: "nearest"
  }} renderValue={({
    value,
    onChange,
    id,
    readOnly,
    "aria-label": label
  }) => <select id={id} aria-label={label} disabled={readOnly} value={value} onChange={event => onChange(event.target.value)} className="h-control-h w-full rounded-md border border-input bg-background px-density-2 text-sm">
          {["GST", "VAT", "nearest", "up", "down"].map(option => <option key={option}>{option}</option>)}
        </select>} />
}`,...O.parameters?.docs?.source}}},k.parameters={...k.parameters,docs:{...k.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "Rename \`tier\` to \`region\`: both rows show \\"Duplicate key\\" and nothing is emitted until one is changed."
      }
    }
  },
  args: {
    value: {},
    onChange: () => undefined
  },
  render: () => <Controlled initial={{
    region: "nz-north",
    tier: "gold"
  }} />
}`,...k.parameters?.docs?.source}}},A.parameters={...A.parameters,docs:{...A.parameters?.docs,source:{originalSource:`{
  args: {
    value: {},
    onChange: () => undefined
  },
  render: () => <Controlled initial={{
    "journal.reference": "INV-1001",
    "journal.narration": "Office supplies"
  }} output="entries" />
}`,...A.parameters?.docs?.source}}},j.parameters={...j.parameters,docs:{...j.parameters?.docs,source:{originalSource:`{
  args: {
    value: {
      region: "nz-north",
      tier: "gold"
    },
    onChange: () => undefined,
    readOnly: true
  }
}`,...j.parameters?.docs?.source}}},M.parameters={...M.parameters,docs:{...M.parameters?.docs,source:{originalSource:`{
  args: {
    value: {},
    onChange: () => undefined,
    emptyMessage: "No parameters yet",
    addLabel: "Add parameter"
  }
}`,...M.parameters?.docs?.source}}}})))()}P();export{D as Basic,O as CustomValueControl,k as DuplicateKey,M as Empty,A as OrderedEntries,j as ReadOnly,N as __namedExportsOrder,E as default};