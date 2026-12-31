import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./DurationRange-Od4iQ3hg.js";function a(e){let[t,n]=(0,o.useState)(e.value??``);return(0,s.jsxs)(`div`,{className:`max-w-xl space-y-4`,children:[(0,s.jsx)(i,{...e,value:t,onApply:n}),(0,s.jsxs)(`div`,{className:`rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs`,children:[`value=`,t||`empty`]})]})}var o,s,c,l,u,d,f,p,m;function h(){return(h=e((()=>{o=t(),r(),s=n(),c={title:`Components/DurationRange`,component:i,render:e=>(0,s.jsx)(a,{...e},e.mode),args:{mode:`expr`,label:`Duration`,onApply:()=>void 0},argTypes:{mode:{control:`inline-radio`,options:[`fixed`,`expr`],description:"`fixed` picks one duration; `expr` bounds one from either side."},onApply:{control:!1}},parameters:{docs:{description:{component:'Duration picker with the layout of `TimeRange`: quick picks, then a typed value.\n\n- `mode="fixed"` picks one duration. The value is `5m`; `1m30s` is accepted and becomes `90s`.\n- `mode="expr"` bounds a duration. The value is `>=100ms`, `<5s` or `>=100ms,<5s`. A bound typed without an operator is inclusive.\n- A number typed without a unit is in `unit`.'}}}},l={args:{value:`>=100ms,<5s`}},u={args:{mode:`fixed`,label:`Capture for`,value:`5m`,presets:[`1m`,`5m`,`15m`,`30m`,`1h`,`2h`]}},d={args:{emptyLabel:`Any duration`}},f={args:{value:`>=200ms`,domain:{min:0,max:1e3,step:10}}},p={args:{inline:!0,value:`<=1s`},decorators:[e=>(0,s.jsx)(`div`,{className:`w-80 rounded-md border border-border`,children:(0,s.jsx)(e,{})})]},m=[`Expression`,`Fixed`,`Empty`,`WithSlider`,`Inline`],l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    value: ">=100ms,<5s"
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    mode: "fixed",
    label: "Capture for",
    value: "5m",
    presets: ["1m", "5m", "15m", "30m", "1h", "2h"]
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    emptyLabel: "Any duration"
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    value: ">=200ms",
    domain: {
      min: 0,
      max: 1000,
      step: 10
    }
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    inline: true,
    value: "<=1s"
  },
  decorators: [Story => <div className="w-80 rounded-md border border-border"><Story /></div>]
}`,...p.parameters?.docs?.source}}}})))()}h();export{d as Empty,l as Expression,u as Fixed,p as Inline,f as WithSlider,m as __namedExportsOrder,c as default};