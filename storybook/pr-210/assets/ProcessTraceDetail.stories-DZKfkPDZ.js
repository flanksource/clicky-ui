import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{a as r,d as i,i as a,l as o,s}from"./fixtures-CYY7xAHS.js";import{n as c,r as l}from"./ProcessTraceTree-9kYc-siE.js";import{n as u,t as d}from"./ProcessTraceDetail-CFah85Jd.js";var f,p,m,h,g,_,v,y,b,x,S,C,w,T,E,D,O,k,A;function j(){return(j=e((()=>{f=t(),a(),u(),l(),p=n(),{expect:m,userEvent:h,within:g}=__STORYBOOK_MODULE_TEST__,_=e=>r.find(t=>t.key===e),v={title:`Data/Traces/ProcessTraceDetail`,component:d,args:{node:_(`101:100`),samples:o,stacks:i},decorators:[e=>(0,p.jsx)(`div`,{className:`h-[640px] max-w-3xl overflow-hidden rounded-md border border-border`,children:(0,p.jsx)(e,{})})],parameters:{docs:{description:{component:"One process of a `process_tree` trace: command, lifetime, resource tiles and CPU/RSS/disk sparklines from `process_samples`, and its stack from the `stacks` kind with a chooser across the checkpoints that dumped it and collect buttons for the transports the node offers (a destructive one, sigquit, asks first). Tabs for open files, sockets, ports and connections appear when the samples carry that facet and show the latest stored list with its count over time; the Environment tab reads the node."}}}},y={args:{onCollectStack:async()=>{}},play:async({canvasElement:e})=>{let t=g(e);await m(t.getByText(`Native sample`)).toBeInTheDocument(),await m(t.getByText(`Dump goroutines & kill`)).toBeInTheDocument()}},b={args:{node:_(`100:1`),onCollectStack:async()=>{}},play:async({canvasElement:e})=>{let t=g(e);await h.selectOptions(t.getByRole(`combobox`,{name:`Stack checkpoint`}),`ckpt-periodic`),await m(t.queryByText(`g22`)).not.toBeInTheDocument()}},x={args:{onCollectStack:async()=>{},collecting:!0}},S={args:{onCollectStack:async()=>{},collectError:`session not found: the run has ended`}},C={args:{node:_(`102:101`),samples:[]},play:async({canvasElement:e})=>{await m(g(e).getByText(`the process exited before a stack could be read`)).toBeInTheDocument()}},w={args:{node:_(`300:299`),samples:[],stacks:[]}},T={args:{links:(0,p.jsxs)(`section`,{children:[(0,p.jsx)(`div`,{className:`mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`,children:`Step`}),(0,p.jsx)(`a`,{href:`#step`,className:`text-sm text-primary hover:underline`,children:`go test ./pkg/...`})]})}},E={args:{samples:s},play:async({canvasElement:e})=>{let t=g(e);await m(t.getByRole(`img`,{name:`Disk read over time`})).toBeInTheDocument(),await h.click(t.getByRole(`tab`,{name:`Open files`})),await m(await t.findByText(`/work/repo/pkg`)).toBeInTheDocument()}},D={args:{node:_(`100:1`)},play:async({canvasElement:e})=>{let t=g(e);await h.click(t.getByRole(`tab`,{name:`Environment`})),await m(await t.findByText(`GOFLAGS`)).toBeInTheDocument()}},O={args:{node:null,samples:[]}},k={decorators:[],render:e=>{let[t,n]=(0,f.useState)(`101:100`);return(0,p.jsxs)(`div`,{className:`flex h-[640px] overflow-hidden rounded-md border border-border`,children:[(0,p.jsx)(`div`,{className:`w-1/2 overflow-auto border-r border-border`,children:(0,p.jsx)(c,{nodes:r,samples:s,selectedKey:t,onSelect:n})}),(0,p.jsx)(`div`,{className:`min-w-0 flex-1`,children:(0,p.jsx)(d,{...e,node:r.find(e=>e.key===t)??null,nodes:r,samples:s,onCollectStack:async()=>{}})})]})}},A=[`BusyChildWithNativeSample`,`RootWithCheckpointChooser`,`Collecting`,`CollectFailed`,`ExitedWithFailedDump`,`WithoutSamples`,`WithStepLink`,`WithDiskAndFacets`,`EnvironmentTab`,`NothingSelected`,`BesideTheTree`],y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    onCollectStack: async () => {}
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Native sample")).toBeInTheDocument();
    await expect(canvas.getByText("Dump goroutines & kill")).toBeInTheDocument();
  }
}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    node: byKey("100:1"),
    onCollectStack: async () => {}
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByRole("combobox", {
      name: "Stack checkpoint"
    }), "ckpt-periodic");
    await expect(canvas.queryByText("g22")).not.toBeInTheDocument();
  }
}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  args: {
    onCollectStack: async () => {},
    collecting: true
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    onCollectStack: async () => {},
    collectError: "session not found: the run has ended"
  }
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  args: {
    node: byKey("102:101"),
    samples: []
  },
  play: async ({
    canvasElement
  }) => {
    await expect(within(canvasElement).getByText("the process exited before a stack could be read")).toBeInTheDocument();
  }
}`,...C.parameters?.docs?.source}}},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  args: {
    node: byKey("300:299"),
    samples: [],
    stacks: []
  }
}`,...w.parameters?.docs?.source}}},T.parameters={...T.parameters,docs:{...T.parameters?.docs,source:{originalSource:`{
  args: {
    links: <section>
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Step</div>
        <a href="#step" className="text-sm text-primary hover:underline">
          go test ./pkg/...
        </a>
      </section>
  }
}`,...T.parameters?.docs?.source}}},E.parameters={...E.parameters,docs:{...E.parameters?.docs,source:{originalSource:`{
  args: {
    samples: processFacetSampleRows
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("img", {
      name: "Disk read over time"
    })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", {
      name: "Open files"
    }));
    await expect(await canvas.findByText("/work/repo/pkg")).toBeInTheDocument();
  }
}`,...E.parameters?.docs?.source}}},D.parameters={...D.parameters,docs:{...D.parameters?.docs,source:{originalSource:`{
  args: {
    node: byKey("100:1")
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("tab", {
      name: "Environment"
    }));
    await expect(await canvas.findByText("GOFLAGS")).toBeInTheDocument();
  }
}`,...D.parameters?.docs?.source}}},O.parameters={...O.parameters,docs:{...O.parameters?.docs,source:{originalSource:`{
  args: {
    node: null,
    samples: []
  }
}`,...O.parameters?.docs?.source}}},k.parameters={...k.parameters,docs:{...k.parameters?.docs,source:{originalSource:`{
  decorators: [],
  render: args => {
    const [selectedKey, setSelectedKey] = useState<string | null>("101:100");
    return <div className="flex h-[640px] overflow-hidden rounded-md border border-border">
        <div className="w-1/2 overflow-auto border-r border-border">
          <ProcessTraceTree nodes={processDetailRows} samples={processFacetSampleRows} selectedKey={selectedKey} onSelect={setSelectedKey} />
        </div>
        <div className="min-w-0 flex-1">
          <ProcessTraceDetail {...args} node={processDetailRows.find(row => row.key === selectedKey) ?? null} nodes={processDetailRows} samples={processFacetSampleRows} onCollectStack={async () => {}} />
        </div>
      </div>;
  }
}`,...k.parameters?.docs?.source}}}})))()}j();export{k as BesideTheTree,y as BusyChildWithNativeSample,S as CollectFailed,x as Collecting,D as EnvironmentTab,C as ExitedWithFailedDump,O as NothingSelected,b as RootWithCheckpointChooser,E as WithDiskAndFacets,T as WithStepLink,w as WithoutSamples,A as __namedExportsOrder,v as default};