import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,t as r}from"./Money-CGnU8wxN.js";var i,a,o,s,c,l,u,d,f;function p(){return(p=e((()=>{n(),i=t(),{expect:a,within:o}=__STORYBOOK_MODULE_TEST__,s=(e,t)=>new Intl.NumberFormat(`en-US`,{style:`currency`,currency:t??`USD`}).format(e),c={title:`Data/Cells/Money`,component:r,tags:[`autodocs`],parameters:{docs:{description:{component:'A money amount for tables and standalone use: `tabular-nums`, never wrapped, negatives in the `negative` colour token. `format` is app-supplied and receives the magnitude, so the `sign` convention (`minus`, `parentheses`, `drcr`) is applied here and never fights the formatter. `null` / `undefined` show an explicit placeholder; a non-numeric value throws. In a DataTable use `kind: "amount"`.'}}},argTypes:{sign:{control:`inline-radio`,options:[`minus`,`parentheses`,`drcr`]},value:{control:`number`}},args:{value:-1234.5,currency:`USD`,format:s,sign:`minus`}},l={play:async({canvasElement:e})=>{await a(o(e).getByTestId(`money`)).toHaveTextContent(`-$1,234.50`)}},u={render:e=>(0,i.jsx)(`table`,{className:`text-sm`,children:(0,i.jsx)(`tbody`,{children:[`minus`,`parentheses`,`drcr`].map(t=>(0,i.jsxs)(`tr`,{children:[(0,i.jsx)(`td`,{className:`pr-4 font-mono text-xs text-muted-foreground`,children:t}),(0,i.jsx)(`td`,{className:`pr-4 text-right`,children:(0,i.jsx)(r,{...e,sign:t,value:-1234.5})}),(0,i.jsx)(`td`,{className:`text-right`,children:(0,i.jsx)(r,{...e,sign:t,value:98765.43})})]},t))})})},d={args:{value:null,placeholder:`n/a`}},f=[`Default`,`SignConventions`,`Placeholder`],l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByTestId("money")).toHaveTextContent("-$1,234.50");
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  render: args => <table className="text-sm">
      <tbody>
        {(["minus", "parentheses", "drcr"] as const).map(sign => <tr key={sign}>
            <td className="pr-4 font-mono text-xs text-muted-foreground">{sign}</td>
            <td className="pr-4 text-right">
              <Money {...args} sign={sign} value={-1234.5} />
            </td>
            <td className="text-right">
              <Money {...args} sign={sign} value={98765.43} />
            </td>
          </tr>)}
      </tbody>
    </table>
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    value: null,
    placeholder: "n/a"
  }
}`,...d.parameters?.docs?.source}}}})))()}p();export{l as Default,d as Placeholder,u as SignConventions,f as __namedExportsOrder,c as default};