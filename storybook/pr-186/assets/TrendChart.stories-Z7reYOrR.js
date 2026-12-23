import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{n as t,t as n}from"./TrendChart-CLXgtsVh.js";var r,i,a,o,s,c,l,u,d;function f(){return(f=e((()=>{t(),r=Array.from({length:21},(e,t)=>`2026-08-${String(t+3).padStart(2,`0`)}`),i={title:`Charts/TrendChart`,component:n,args:{x:r,series:[{label:`p95 latency`,values:r.map((e,t)=>180+t*47%90+t*4)},{label:`p50 latency`,values:r.map((e,t)=>70+t*23%30)}],width:520,height:220},argTypes:{variant:{control:`inline-radio`,options:[`line`,`area`]},legend:{control:`boolean`},yFormat:{table:{disable:!0}},xFormat:{table:{disable:!0}}},parameters:{docs:{description:{component:'Static trend: series over evenly spaced x positions (ISO dates are shown as "Aug 16"), on a y axis of nice ticks from 0. Every x position carries an SVG `<title>` with all series values, so hover works with no JavaScript.'}}}},a=e=>`${e} ms`,o={args:{yFormat:a}},s={args:{variant:`area`,yFormat:a}},c={args:{series:[{label:`findings`,values:[318,344,361,402,388,421,447,468]}],x:[`wk 1`,`wk 2`,`wk 3`,`wk 4`,`wk 5`,`wk 6`,`wk 7`,`wk 8`],variant:`area`}},l={args:{series:[{label:`worker group`,values:r.map((e,t)=>t>=6&&t<=9?null:40+t*17%35)},{label:`request rate`,values:r.map((e,t)=>t===0||t===20?null:60+t*29%50)}],variant:`area`},parameters:{docs:{description:{story:"`null` marks a point a series does not have (a group absent at that tick, a rate not yet computable on the first tick). It is drawn as a gap, with no segment across it and no point on it, and its hover title says `no data` instead of 0. An isolated point between two gaps is drawn as a dot."}}}},u={args:{x:[],series:[]}},d=[`Line`,`Area`,`SingleSeries`,`MissingPoints`,`Empty`],o.parameters={...o.parameters,docs:{...o.parameters?.docs,source:{originalSource:`{
  args: {
    yFormat: milliseconds
  }
}`,...o.parameters?.docs?.source}}},s.parameters={...s.parameters,docs:{...s.parameters?.docs,source:{originalSource:`{
  args: {
    variant: "area",
    yFormat: milliseconds
  }
}`,...s.parameters?.docs?.source}}},c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  args: {
    series: [{
      label: "findings",
      values: [318, 344, 361, 402, 388, 421, 447, 468]
    }],
    x: ["wk 1", "wk 2", "wk 3", "wk 4", "wk 5", "wk 6", "wk 7", "wk 8"],
    variant: "area"
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    series: [{
      label: "worker group",
      values: DAYS.map((_, i) => i >= 6 && i <= 9 ? null : 40 + i * 17 % 35)
    }, {
      label: "request rate",
      values: DAYS.map((_, i) => i === 0 || i === 20 ? null : 60 + i * 29 % 50)
    }],
    variant: "area"
  },
  parameters: {
    docs: {
      description: {
        story: "\`null\` marks a point a series does not have (a group absent at that tick, a rate not yet computable on the first tick). It is drawn as a gap, with no segment across it and no point on it, and its hover title says \`no data\` instead of 0. An isolated point between two gaps is drawn as a dot."
      }
    }
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    x: [],
    series: []
  }
}`,...u.parameters?.docs?.source}}}})))()}f();export{s as Area,u as Empty,o as Line,l as MissingPoints,c as SingleSeries,d as __namedExportsOrder,i as default};