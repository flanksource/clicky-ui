import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{Za as n,n as r,oi as i}from"./icons-BQ7jqd-k.js";import{a,i as o,n as s,r as c,t as l}from"./FlowMetrics-C6y2Cvx-.js";var u,d,f,p,m,h,g,_,v,y,b;function x(){return(x=e((()=>{r(),a(),c(),u=t(),{expect:d,within:f}=__STORYBOOK_MODULE_TEST__,p=`h-5 w-5 shrink-0`,m={title:`Data/Flow/BoxNode`,component:o,args:{title:`ORDERS.REQUEST`,subtitle:`queue`,className:`border-l-orange-600`,icon:(0,u.jsx)(i,{className:`${p} text-orange-600`})},decorators:[e=>(0,u.jsx)(`div`,{className:`w-56`,children:(0,u.jsx)(e,{})})]},h={},g={args:{children:(0,u.jsx)(l,{counts:{size:740,enqueued:412,dequeued:409,dlq:3,per:`/s`}})},play:async({canvasElement:e})=>{let t=f(e);await d(t.getByTitle(`dead letter 3`)).toBeInTheDocument()}},_={args:{title:`Pricing service`,subtitle:`…/v1/price`,className:`border-l-teal-600`,icon:(0,u.jsx)(n,{className:`${p} text-teal-600`}),children:(0,u.jsx)(s,{metrics:{requests:412,per:`/s`,errorRate:2.1,errorBreach:!0,duration:{avg:9,p95:24,max:85}}})}},v={args:{title:`ORDERS.DLQ`,subtitle:`dead letter`,dashed:!0,children:(0,u.jsx)(l,{counts:{size:3,enqueued:1}})}},y={render:e=>(0,u.jsxs)(`div`,{className:`flex flex-col`,children:[(0,u.jsx)(o,{...e,join:`bottom`}),(0,u.jsx)(o,{title:`ORDERS.REPLY`,subtitle:`reply queue`,className:e.className,icon:e.icon,join:`top`,children:(0,u.jsx)(l,{counts:{enqueued:409,dequeued:409}})})]}),play:async({canvasElement:e})=>{let t=[...e.querySelectorAll(`[data-box-node]`)].map(e=>e.dataset.join);await d(t).toEqual([`bottom`,`top`])}},b=[`TitleOnly`,`WithQueueMetrics`,`WithRedMetrics`,`Dashed`,`Joined`],h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    children: <QueueStats counts={{
      size: 740,
      enqueued: 412,
      dequeued: 409,
      dlq: 3,
      per: "/s"
    }} />
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTitle("dead letter 3")).toBeInTheDocument();
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  args: {
    title: "Pricing service",
    subtitle: "…/v1/price",
    className: "border-l-teal-600",
    icon: <UiEndpoint className={\`\${ICON_CLASS} text-teal-600\`} />,
    children: <RedLine metrics={{
      requests: 412,
      per: "/s",
      errorRate: 2.1,
      errorBreach: true,
      duration: {
        avg: 9,
        p95: 24,
        max: 85
      }
    }} />
  }
}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    title: "ORDERS.DLQ",
    subtitle: "dead letter",
    dashed: true,
    children: <QueueStats counts={{
      size: 3,
      enqueued: 1
    }} />
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  render: args => <div className="flex flex-col">
      <BoxNode {...args} join="bottom" />
      <BoxNode title="ORDERS.REPLY" subtitle="reply queue" className={args.className} icon={args.icon} join="top">
        <QueueStats counts={{
        enqueued: 409,
        dequeued: 409
      }} />
      </BoxNode>
    </div>,
  play: async ({
    canvasElement
  }) => {
    const joins = [...canvasElement.querySelectorAll<HTMLElement>("[data-box-node]")].map(box => box.dataset.join);
    await expect(joins).toEqual(["bottom", "top"]);
  }
}`,...y.parameters?.docs?.source},description:{story:"Two boxes stacked with `join`: the stripe runs unbroken and one dashed divider replaces the meeting borders.",...y.parameters?.docs?.description}}}})))()}x();export{v as Dashed,y as Joined,h as TitleOnly,g as WithQueueMetrics,_ as WithRedMetrics,b as __namedExportsOrder,m as default};