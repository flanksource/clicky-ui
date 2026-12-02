import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{o as t,u as n}from"./classes-BFK0cEJ7.js";import{n as r,t as i}from"./GcSummary-CZU6jExu.js";var a,o,s,c,l,u,d;function f(){return(f=e((()=>{n(),r(),{expect:a,within:o}=__STORYBOOK_MODULE_TEST__,s={title:`JVM/GcSummary`,component:i,args:{collectors:t.garbageCollectors}},c={play:async({canvasElement:e})=>{await a(o(e).getByText(`1842 · 21.3 s`)).toBeInTheDocument()}},l={args:{collectors:[]}},u={args:{collectors:[{name:`ZGC Cycles`,collectionCount:null,collectionTime:null},{name:`ZGC Pauses`,collectionCount:31,collectionTime:null},{name:`Shenandoah Cycles`,collectionCount:null,collectionTime:2400},...t.garbageCollectors.slice(0,1)]},play:async({canvasElement:e})=>{let t=o(e);await a(t.getByText(`Unavailable`)).toBeInTheDocument(),await a(t.getByText(`31 · Unavailable`)).toBeInTheDocument(),await a(t.getByText(`Unavailable · 2.4 s`)).toBeInTheDocument()}},d=[`Collectors`,`None`,`UnknownReadings`],c.parameters={...c.parameters,docs:{...c.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByText("1842 · 21.3 s")).toBeInTheDocument();
  }
}`,...c.parameters?.docs?.source}}},l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{
  args: {
    collectors: []
  }
}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    collectors: [{
      name: "ZGC Cycles",
      collectionCount: null,
      collectionTime: null
    }, {
      name: "ZGC Pauses",
      collectionCount: 31,
      collectionTime: null
    }, {
      name: "Shenandoah Cycles",
      collectionCount: null,
      collectionTime: 2_400
    }, ...METRICS.garbageCollectors.slice(0, 1)]
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Unavailable")).toBeInTheDocument();
    await expect(canvas.getByText("31 · Unavailable")).toBeInTheDocument();
    await expect(canvas.getByText("Unavailable · 2.4 s")).toBeInTheDocument();
  }
}`,...u.parameters?.docs?.source},description:{story:`A collector the JVM cannot count or time reports -1; the protocol layer turns that into null and the tile says Unavailable.`,...u.parameters?.docs?.description}}}})))()}f();export{c as Collectors,l as None,u as UnknownReadings,d as __namedExportsOrder,s as default};