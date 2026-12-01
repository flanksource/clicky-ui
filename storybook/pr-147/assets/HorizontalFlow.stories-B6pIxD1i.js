import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{Za as n,n as r,oi as i}from"./icons-BQ7jqd-k.js";import{a,i as o,r as s,t as c}from"./FlowMetrics-CeywYdIn.js";import{n as l,t as u}from"./WorkloadNode-gJBAYAQy.js";function d(){return(0,f.jsxs)(`div`,{className:`flex w-12 shrink-0 items-center text-muted-foreground`,"data-flow-arrow":``,children:[(0,f.jsx)(`div`,{className:`h-px flex-1 bg-current`}),(0,f.jsx)(`div`,{className:`size-0 border-y-4 border-l-[6px] border-y-transparent border-l-current`})]})}var f,p,m,h,g,_,v;function y(){return(y=e((()=>{r(),a(),s(),l(),f=t(),{expect:p}=__STORYBOOK_MODULE_TEST__,m=`h-5 w-5 shrink-0`,h={id:`orders-api`,name:`orders-api`,subtitle:`…/v1/orders`,color:`#0D9488`,icon:(0,f.jsx)(n,{className:`${m} text-teal-600`}),metrics:{red:{requests:42,errorRate:.4,duration:{avg:45,p95:120,max:380},direction:`consume`,label:`consume`}},children:[{id:`orders-health`,name:`/actuator/health`,metrics:{red:{requests:6,errorRate:0,duration:{avg:3,p95:5,max:9}}}}]},g={title:`Data/Flow/HorizontalFlow`,decorators:[e=>(0,f.jsx)(`div`,{className:`overflow-x-auto p-density-4`,children:(0,f.jsx)(e,{})})],parameters:{layout:`fullscreen`}},_={tags:[`browser`],render:()=>(0,f.jsxs)(`div`,{className:`flex items-center pb-24`,"data-flow":``,children:[(0,f.jsx)(o,{className:`w-56 border-l-orange-600`,title:`ORDERS.REQUEST`,subtitle:`queue`,icon:(0,f.jsx)(i,{className:`${m} text-orange-600`}),children:(0,f.jsx)(c,{counts:{size:740,enqueued:412,dequeued:409,dlq:3,per:`/s`}})}),(0,f.jsx)(d,{}),(0,f.jsx)(u,{className:`w-60`,workload:h,hangChildren:!0}),(0,f.jsx)(d,{}),(0,f.jsx)(o,{className:`w-56 border-l-purple-600`,title:`ORDERS.REPLY`,subtitle:`reply queue`,icon:(0,f.jsx)(i,{className:`${m} text-purple-600`}),children:(0,f.jsx)(c,{counts:{enqueued:409,dequeued:409}})})]}),play:async({canvasElement:e})=>{let t=[...e.querySelectorAll(`[data-flow] > [data-box-node], [data-flow] > [data-workload-node]`)].map(e=>e.getBoundingClientRect()),n=t.map(e=>e.left),r=t.map(e=>Math.round(e.top+e.height/2));await p(n).toEqual([...n].sort((e,t)=>e-t)),await p(new Set(r).size).toBeLessThanOrEqual(2)}},v=[`LeftToRight`],_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  tags: ["browser"],
  render: () => <div className="flex items-center pb-24" data-flow="">
      <BoxNode className="w-56 border-l-orange-600" title="ORDERS.REQUEST" subtitle="queue" icon={<UiQueue className={\`\${ICON_CLASS} text-orange-600\`} />}>
        <QueueStats counts={{
        size: 740,
        enqueued: 412,
        dequeued: 409,
        dlq: 3,
        per: "/s"
      }} />
      </BoxNode>
      <FlowArrow />
      <WorkloadNode className="w-60" workload={CONSUMER} hangChildren />
      <FlowArrow />
      <BoxNode className="w-56 border-l-purple-600" title="ORDERS.REPLY" subtitle="reply queue" icon={<UiQueue className={\`\${ICON_CLASS} text-purple-600\`} />}>
        <QueueStats counts={{
        enqueued: 409,
        dequeued: 409
      }} />
      </BoxNode>
    </div>,
  play: async ({
    canvasElement
  }) => {
    const boxes = [...canvasElement.querySelectorAll<HTMLElement>("[data-flow] > [data-box-node], [data-flow] > [data-workload-node]")].map(node => node.getBoundingClientRect());
    const lefts = boxes.map(rect => rect.left);
    const centres = boxes.map(rect => Math.round(rect.top + rect.height / 2));
    await expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    await expect(new Set(centres).size).toBeLessThanOrEqual(2);
  }
}`,..._.parameters?.docs?.source},description:{story:"Boxes placed left to right with `flex items-center`, joined by arrows. The workload hangs its parts below\n(`hangChildren`), so its layout box is the workload alone and all three boxes stay on one centre line.",..._.parameters?.docs?.description}}}})))()}y();export{_ as LeftToRight,v as __namedExportsOrder,g as default};