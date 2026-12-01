import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./DatePicker-Bn1VFt51.js";function a({value:e,...t}){let[n,r]=(0,o.useState)(e??``);return(0,s.jsxs)(`div`,{className:`max-w-xs space-y-3`,children:[(0,s.jsx)(i,{...t,value:n,onChange:r}),(0,s.jsxs)(`div`,{className:`rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs`,children:[`value=`,n||`empty`]})]})}var o,s,c,l,u,d,f,p;function m(){return(m=e((()=>{o=t(),r(),s=n(),c={title:`Components/DatePicker`,component:i,tags:[`autodocs`],render:e=>(0,s.jsx)(a,{...e}),parameters:{docs:{description:{component:'Native `<input type="date">` with a hidden default indicator and a calendar button that opens an inline month calendar (the same one `dateMath` uses, without the shortcuts). Controlled via an ISO `YYYY-MM-DD` string. For a unified date/datetime API prefer `DateField`.'}}},argTypes:{value:{control:`text`,description:`Controlled ISO date string (YYYY-MM-DD).`},openButtonLabel:{control:`text`,description:`Accessible label for the calendar button.`},disabled:{control:`boolean`},dateMath:{control:`boolean`,description:"Opt in to relative expressions (`now-7d`, `now/M`) and a date input plus shortcuts popover behind the calendar button."},dateMathPresets:{control:`object`,description:`Expressions offered in the date-math menu.`},onChange:{control:!1}},args:{value:`2026-06-16`,openButtonLabel:`Open date picker`,disabled:!1}},l={},u={args:{value:``}},d={args:{disabled:!0}},f={args:{dateMath:!0,value:`now-7d`}},p=[`Default`,`Empty`,`Disabled`,`DateMath`],l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    value: ""
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    disabled: true
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    dateMath: true,
    value: "now-7d"
  }
}`,...f.parameters?.docs?.source},description:{story:"Opt-in `dateMath`: type `now-7d` or `now/M`, or open the calendar button: a date input on the left, date-math shortcuts on the right, and the resolved instant below.",...f.parameters?.docs?.description}}}})))()}m();export{f as DateMath,l as Default,d as Disabled,u as Empty,p as __namedExportsOrder,c as default};