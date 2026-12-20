import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,t as r}from"./utils-DLaO06-s.js";function i(e,t){if(Object.is(e,t))return!0;if(typeof e!=`object`||typeof t!=`object`||e===null||t===null||Array.isArray(e)!==Array.isArray(t))return!1;if(Array.isArray(e)&&Array.isArray(t))return e.length===t.length&&e.every((e,n)=>i(e,t[n]));let n=e,r=t,a=Object.keys(n);return a.length===Object.keys(r).length&&a.every(e=>e in r&&i(n[e],r[e]))}function a({value:e}){return e===void 0?(0,s.jsx)(`span`,{className:`text-muted-foreground`,children:`absent`}):e===null||e===``?(0,s.jsx)(`span`,{className:`text-muted-foreground`,children:`empty`}):(0,s.jsx)(`span`,{className:`break-words font-mono`,children:typeof e==`string`?e:JSON.stringify(e)})}function o({rows:e,renderValue:t,columnLabels:n,emptyMessage:o=`No fields to compare`,className:l}){if(e.length===0)return(0,s.jsx)(`div`,{className:`text-sm text-muted-foreground`,children:o});let u={...c,...n},d=e.some(e=>e.location!==void 0),f=(e,n)=>t?t(e[n],{row:e,side:n}):(0,s.jsx)(a,{value:e[n]});return(0,s.jsx)(`div`,{className:r(`overflow-auto rounded-md border border-border`,l),children:(0,s.jsxs)(`table`,{"data-slot":`field-diff`,className:`w-full text-xs`,children:[(0,s.jsx)(`thead`,{className:`bg-muted/40 uppercase text-muted-foreground`,children:(0,s.jsx)(`tr`,{children:[`field`,`before`,`after`,...d?[`location`]:[]].map(e=>(0,s.jsx)(`th`,{scope:`col`,className:`px-density-3 py-density-2 text-left font-medium`,children:u[e]},e))})}),(0,s.jsx)(`tbody`,{children:e.map(e=>{let t=e.changed??!i(e.before,e.after);return(0,s.jsxs)(`tr`,{"data-changed":t,className:`border-t border-border align-top`,children:[(0,s.jsxs)(`th`,{scope:`row`,className:`px-density-3 py-density-1 text-left font-medium`,children:[e.field,t&&(0,s.jsx)(`span`,{className:`sr-only`,children:`changed`})]}),(0,s.jsx)(`td`,{className:r(`px-density-3 py-density-1`,t&&`bg-destructive/10`),children:f(e,`before`)}),(0,s.jsx)(`td`,{className:r(`px-density-3 py-density-1`,t&&`bg-emerald-500/10`),children:f(e,`after`)}),d&&(0,s.jsx)(`td`,{className:`px-density-3 py-density-1 font-mono text-muted-foreground`,children:e.location})]},e.field)})})]})})}var s,c;function l(){return(l=e((()=>{n(),s=t(),c={field:`Field`,before:`Before`,after:`After`,location:`Location`};try{a.displayName=`FieldDiffValue`,a.__docgenInfo={description:`The default cell renderer: absent and empty values are named, strings are monospaced, the rest is JSON.`,displayName:`FieldDiffValue`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/data/FieldDiff.tsx`,methods:[],props:{value:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/FieldDiff.tsx`,name:`TypeLiteral`}],description:``,name:`value`,required:!0,tags:{},type:{name:`unknown`}}},tags:{}}}catch{}try{o.displayName=`FieldDiff`,o.__docgenInfo={description:`A field-by-field comparison table: what a field was, what it becomes, and where it is written.
Rows whose value changed are tinted (before reads as removed, after as added) and announced to
screen readers; unchanged rows stay plain, so drift stands out in a long list.`,displayName:`FieldDiff`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/data/FieldDiff.tsx`,methods:[],props:{rows:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/FieldDiff.tsx`,name:`TypeLiteral`}],description:``,name:`rows`,required:!0,tags:{},type:{name:`readonly FieldDiffRow[]`}},renderValue:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/FieldDiff.tsx`,name:`TypeLiteral`}],description:"Renders one cell value. Defaults to `FieldDiffValue`.",name:`renderValue`,required:!1,tags:{},type:{name:`(value: unknown, context: { row: FieldDiffRow; side: FieldDiffSide; }) => ReactNode`}},columnLabels:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/FieldDiff.tsx`,name:`TypeLiteral`}],description:`Column headings. Default: Field, Before, After, Location.`,name:`columnLabels`,required:!1,tags:{},type:{name:`Partial<Record<"location" | FieldDiffSide | "field", ReactNode>>`}},emptyMessage:{defaultValue:{value:`No fields to compare`},declarations:[{fileName:`clicky-ui/packages/ui/src/data/FieldDiff.tsx`,name:`TypeLiteral`}],description:"Shown instead of the table when `rows` is empty.",name:`emptyMessage`,required:!1,tags:{},type:{name:`ReactNode`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/data/FieldDiff.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}})))()}var u,d,f,p,m,h,g;function _(){return(_=e((()=>{l(),u=t(),d={title:`Data/FieldDiff`,component:o,tags:[`autodocs`],parameters:{docs:{description:{component:"A field-by-field comparison: what a field was, what it becomes, and where it is written. Rows whose value changed are tinted (before as removed, after as added) and announced to screen readers; unchanged rows stay plain, so drift stands out in a long list. Equality is structural, and a row can override it with `changed`. Next to `CodeDiff`, which diffs text; use this for structured records."}}},argTypes:{rows:{control:!1},renderValue:{control:!1}}},f=[{field:`Name`,before:`Office supplies`,after:`Office supplies`,location:`accounts.name`},{field:`Tax type`,before:`INPUT2`,after:`NONE`,location:`accounts.tax_type`},{field:`Description`,before:``,after:`Stationery and consumables`,location:`accounts.description`},{field:`Parent account`,before:void 0,after:`6000`,location:`accounts.parent_code`},{field:`Tracking`,before:{region:`NZ`},after:{region:`NZ`},location:`accounts.tracking`}],p={parameters:{docs:{description:{story:`A rule re-coding account 6100: the tax type and description change, the parent account is added where none was captured, and the name and tracking stay as they were.`}}},args:{rows:f}},m={parameters:{docs:{description:{story:"Applied locally versus the provider's journal. `renderValue` formats money; the difference column is the `location` slot, and a row can pin `changed: false` for amounts that differ only in precision."}}},args:{columnLabels:{before:`Applied locally`,after:`Provider`,location:`Difference`},rows:[{field:`6100 Net`,before:`1200.00`,after:`1250.00`,location:`+50.00`},{field:`6100 Tax`,before:`180.00`,after:`187.50`,location:`+7.50`},{field:`2000 Gross`,before:`1380.0`,after:`1380.00`,changed:!1,location:`0.00`}],renderValue:e=>(0,u.jsx)(`span`,{className:`font-mono tabular-nums`,children:typeof e==`string`?Number(e).toLocaleString(`en-NZ`,{style:`currency`,currency:`NZD`}):(0,u.jsx)(a,{value:e})})}},h={args:{rows:[],emptyMessage:`No fields differ from the captured account`}},g=[`AccountReclassification`,`JournalReconciliation`,`Empty`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "A rule re-coding account 6100: the tax type and description change, the parent account is added where none was captured, and the name and tracking stay as they were."
      }
    }
  },
  args: {
    rows: ACCOUNT_ROWS
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "Applied locally versus the provider's journal. \`renderValue\` formats money; the difference column is the \`location\` slot, and a row can pin \`changed: false\` for amounts that differ only in precision."
      }
    }
  },
  args: {
    columnLabels: {
      before: "Applied locally",
      after: "Provider",
      location: "Difference"
    },
    rows: [{
      field: "6100 Net",
      before: "1200.00",
      after: "1250.00",
      location: "+50.00"
    }, {
      field: "6100 Tax",
      before: "180.00",
      after: "187.50",
      location: "+7.50"
    }, {
      field: "2000 Gross",
      before: "1380.0",
      after: "1380.00",
      changed: false,
      location: "0.00"
    }],
    renderValue: value => <span className="font-mono tabular-nums">{typeof value === "string" ? Number(value).toLocaleString("en-NZ", {
        style: "currency",
        currency: "NZD"
      }) : <FieldDiffValue value={value} />}</span>
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    rows: [],
    emptyMessage: "No fields differ from the captured account"
  }
}`,...h.parameters?.docs?.source}}}})))()}_();export{p as AccountReclassification,h as Empty,m as JournalReconciliation,g as __namedExportsOrder,d as default};