import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{Za as n,n as r,oi as i,vl as a}from"./icons-BQ7jqd-k.js";import{n as o,t as s}from"./WorkloadNode-Cq8tajdz.js";var c,l,u,d,f,p,m,h,g,_,v,y,b;function x(){return(x=e((()=>{r(),o(),c=t(),{expect:l,within:u}=__STORYBOOK_MODULE_TEST__,d=`h-5 w-5 shrink-0`,f=`#0D9488`,p={id:`orders-api`,name:`orders-api`,subtitle:`…/v1/orders`,color:f,icon:(0,c.jsx)(n,{className:d,style:{color:f}}),metrics:{red:{requests:42,errorRate:1.9,errorBreach:!0,duration:{avg:210,p95:640,max:1900},direction:`consume`,label:`consume`}},children:[{id:`orders-callback`,name:`/orders/callback`,icon:(0,c.jsx)(a,{className:d,style:{color:`#2563eb`}}),metrics:{red:{requests:41,errorRate:.2,duration:{avg:45,p95:120,max:380}}}}]},m={title:`Data/Flow/WorkloadNode`,component:s,args:{workload:p},decorators:[e=>(0,c.jsx)(`div`,{className:`w-60`,children:(0,c.jsx)(e,{})})]},h={play:async({canvasElement:e})=>{let t=u(e);await l(t.getByTitle(`consume rate`)).toHaveTextContent(`42/min`),await l(t.getByText(`/orders/callback`)).toBeInTheDocument()}},g={args:{workload:{...p,children:[]}}},_={args:{workload:{name:`CreateScheme.Out`,color:`#714099`,icon:(0,c.jsx)(i,{className:d,style:{color:`#714099`}}),metrics:{queue:{size:18,enqueued:42,dequeued:42,dlq:2}}}}},v={args:{workload:{...p,children:[...p.children??[],{name:`/actuator/health`,icon:(0,c.jsx)(a,{className:d,style:{color:`#2563eb`}})}]}}},y={args:{hangChildren:!0},decorators:[e=>(0,c.jsx)(`div`,{className:`flex h-56 items-start`,children:(0,c.jsx)(e,{})})]},b=[`WithChild`,`Standalone`,`Queue`,`ManyChildren`,`HangingChildren`],h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTitle("consume rate")).toHaveTextContent("42/min");
    await expect(canvas.getByText("/orders/callback")).toBeInTheDocument();
  }
}`,...h.parameters?.docs?.source},description:{story:`A workload with one part joined underneath; each box carries its own RED metrics.`,...h.parameters?.docs?.description}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    workload: {
      ...API,
      children: []
    }
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    workload: {
      name: "CreateScheme.Out",
      color: "#714099",
      icon: <UiQueue className={ICON_CLASS} style={{
        color: "#714099"
      }} />,
      metrics: {
        queue: {
          size: 18,
          enqueued: 42,
          dequeued: 42,
          dlq: 2
        }
      }
    }
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    workload: {
      ...API,
      children: [...(API.children ?? []), {
        name: "/actuator/health",
        icon: <UiGlobe className={ICON_CLASS} style={{
          color: "#2563eb"
        }} />
      }]
    }
  }
}`,...v.parameters?.docs?.source},description:{story:`Several parts: middle parts join both ways, so every divider is a single dashed line.`,...v.parameters?.docs?.description}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    hangChildren: true
  },
  decorators: [Story => <div className="flex h-56 items-start"><Story /></div>]
}`,...y.parameters?.docs?.source},description:{story:"`hangChildren` keeps the node's layout box to the workload alone, so neighbours centre on it.",...y.parameters?.docs?.description}}}})))()}x();export{y as HangingChildren,v as ManyChildren,_ as Queue,g as Standalone,h as WithChild,b as __namedExportsOrder,m as default};