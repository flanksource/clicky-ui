import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,t as i}from"./utils-DLaO06-s.js";import{n as a,t as o}from"./Tabs-BTOzZ3JM.js";function s({sections:e,active:t,onActiveChange:n,header:r,className:a}){if(e.length===0)throw Error(`JvmDiagnosticsWorkspace needs at least one section`);let s=e.find(e=>e.id===t)??e[0];return(0,c.jsxs)(`div`,{className:i(`flex h-full min-h-0 min-w-0 flex-col gap-2`,a),children:[r,(0,c.jsx)(o,{tabs:e.map(({id:e,label:t,icon:n,count:r})=>({id:e,label:t,...n?{icon:n}:{},...r===void 0?{}:{count:r}})),value:s.id,onChange:n,className:l}),(0,c.jsx)(`div`,{role:`tabpanel`,"aria-label":s.label,className:`min-h-0 flex-1`,children:s.render()})]})}var c,l;function u(){return(u=e((()=>{a(),r(),c=n(),l=`overflow-x-auto overflow-y-hidden border-b-0 pb-px [box-shadow:inset_0_-1px_0_0_var(--border)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>[role=tab]]:shrink-0 [&>[role=tab]]:whitespace-nowrap [&>[role=tab]]:focus-visible:outline-offset-[-2px]`;try{s.displayName=`JvmDiagnosticsWorkspace`,s.__docgenInfo={description:`The full diagnostics screen for one JVM: a header, one tab per section and
the active section filling the remaining height. Sections are host-supplied,
so an app picks the built-in surfaces it supports and adds its own.`,displayName:`JvmDiagnosticsWorkspace`,filePath:`/home/runner/work/clicky-ui/clicky-ui/packages/ui/src/jvm/surfaces/JvmDiagnosticsWorkspace.tsx`,methods:[],props:{sections:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/JvmDiagnosticsWorkspace.tsx`,name:`TypeLiteral`}],description:``,name:`sections`,required:!0,tags:{},type:{name:`JvmDiagnosticsSection[]`}},active:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/JvmDiagnosticsWorkspace.tsx`,name:`TypeLiteral`}],description:`Active section id; unknown ids fall back to the first section.`,name:`active`,required:!0,tags:{},type:{name:`string`}},onActiveChange:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/JvmDiagnosticsWorkspace.tsx`,name:`TypeLiteral`}],description:``,name:`onActiveChange`,required:!0,tags:{},type:{name:`(id: string) => void`}},header:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/JvmDiagnosticsWorkspace.tsx`,name:`TypeLiteral`}],description:"Above the tabs, e.g. a title and `JvmStatusBar`.",name:`header`,required:!1,tags:{},type:{name:`ReactNode`}},className:{defaultValue:null,declarations:[{fileName:`clicky-ui/packages/ui/src/jvm/surfaces/JvmDiagnosticsWorkspace.tsx`,name:`TypeLiteral`}],description:``,name:`className`,required:!1,tags:{},type:{name:`string`}}},tags:{}}}catch{}})))()}function d({sections:e,initial:t,width:n}){let[r,i]=(0,f.useState)(t);return(0,p.jsx)(`div`,{"data-testid":`workspace-frame`,className:`h-[220px] border border-border`,style:{width:n},children:(0,p.jsx)(s,{sections:e,active:r,onActiveChange:i,header:(0,p.jsx)(`h2`,{className:`px-3 pt-2 text-sm font-semibold`,children:`orders-service`})})})}var f,p,m,h,g,_,v,y,b,x,S,C;function w(){return(w=e((()=>{f=t(),u(),p=n(),{expect:m,userEvent:h,within:g}=__STORYBOOK_MODULE_TEST__,_=(e,t,n)=>({id:e,label:t,...n===void 0?{}:{count:n},render:()=>(0,p.jsxs)(`p`,{className:`p-3 text-xs`,children:[t,` section`]})}),v=[_(`threads`,`Threads`,14),_(`mbeans`,`MBeans`),_(`logging`,`Logging`,3)],y=[...v,...[`Runtime`,`Classes`,`Patches`,`Expression`,`Memory`,`GC`,`Pools`,`Sessions`,`Findings`,`Traces`,`Settings`].map((e,t)=>_(e.toLowerCase(),e,t%3==0?t+1:void 0))],b={title:`JVM/JvmDiagnosticsWorkspace`,component:d,args:{sections:v,initial:`threads`,width:720}},x={play:async({canvasElement:e})=>{let t=g(e);await m(t.getByRole(`tab`,{name:`Threads 14`})).toBeInTheDocument(),await h.click(t.getByRole(`tab`,{name:`MBeans`})),await m(t.getByText(`MBeans section`)).toBeInTheDocument()}},S={tags:[`browser`],args:{sections:y,width:360},play:async({canvasElement:e})=>{let t=g(e),n=t.getByRole(`tablist`),r=t.getByTestId(`workspace-frame`);await m(n.scrollWidth).toBeGreaterThan(n.clientWidth),await m(getComputedStyle(n).overflowX).toBe(`auto`),await m(r.scrollWidth).toBeLessThanOrEqual(r.clientWidth)}},C=[`SectionCounts`,`ManyTabsScrollAtNarrowWidth`],x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("tab", {
      name: "Threads 14"
    })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", {
      name: "MBeans"
    }));
    await expect(canvas.getByText("MBeans section")).toBeInTheDocument();
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  tags: ["browser"],
  args: {
    sections: MANY,
    width: 360
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    const tablist = canvas.getByRole("tablist");
    const frame = canvas.getByTestId("workspace-frame");
    // The tabs really are wider than the row, and the row scrolls rather than pushing its container wider.
    await expect(tablist.scrollWidth).toBeGreaterThan(tablist.clientWidth);
    await expect(getComputedStyle(tablist).overflowX).toBe("auto");
    await expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
  }
}`,...S.parameters?.docs?.source}}}})))()}w();export{S as ManyTabsScrollAtNarrowWidth,x as SectionCounts,C as __namedExportsOrder,b as default};