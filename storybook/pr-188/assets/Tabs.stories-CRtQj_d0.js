import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./react-BcdEFcws.js";import{t as n}from"./jsx-runtime-DKU1u6-r.js";import{n as r,r as i}from"./router-R23cRp9W.js";import{Ac as a,Cs as o,n as s,ni as c}from"./icons-B3wd6wGD.js";import{n as l,r as u,t as d}from"./Tabs-Bt7ZLbgn.js";import{n as f,t as p}from"./RouterProvider-CcPGylII.js";var m,h,g,_,v,y,b,x,S,C,w,T,E,D,O;function k(){return(k=e((()=>{m=t(),s(),f(),r(),u(),h=n(),{expect:g,userEvent:_,within:v}=__STORYBOOK_MODULE_TEST__,y={title:`Layout/Tabs`,component:l,parameters:{docs:{description:{component:"Controlled tab strip built on TabButton. Defaults to the `underline` variant (the row carries a bottom border and the active tab's underline overlaps it). Render the matching panel yourself from `value`."}}}},b=[{id:`overview`,label:`Overview`},{id:`checks`,label:`Checks`,icon:c,count:6},{id:`bench`,label:`Bench`,icon:o},{id:`issues`,label:`Issues`,icon:a,count:2,countColor:`bg-rose-500`}],x={render:()=>{let[e,t]=(0,m.useState)(`overview`);return(0,h.jsxs)(`div`,{className:`w-[480px]`,children:[(0,h.jsx)(l,{tabs:b,value:e,onChange:t}),(0,h.jsxs)(`div`,{className:`p-density-3 text-sm text-muted-foreground`,children:[`Active: `,e]})]})}},S={render:()=>{let[e,t]=(0,m.useState)(`overview`);return(0,h.jsxs)(`div`,{className:`w-[480px]`,children:[(0,h.jsx)(l,{tabs:b,value:e,onChange:t,variant:`pill`}),(0,h.jsxs)(`div`,{className:`p-density-3 text-sm text-muted-foreground`,children:[`Active: `,e]})]})}},C=[`Overview`,`Contacts`,`Contracts`,`Invoices`,`Payments`,`Documents`,`Activity`,`Notes`,`Settings`].map(e=>({id:e.toLowerCase(),label:e})),w={tags:[`browser`],parameters:{docs:{description:{story:`Nine tabs in a narrow column scroll horizontally; the selected tab is scrolled into view.`}}},render:()=>{let[e,t]=(0,m.useState)(`overview`);return(0,h.jsx)(`div`,{className:`w-[360px]`,children:(0,h.jsx)(l,{tabs:C,value:e,onChange:t,"aria-label":`Company sections`})})},play:async({canvasElement:e})=>{let t=v(e).getByRole(`tablist`,{name:`Company sections`});await g(t.scrollWidth).toBeGreaterThan(t.clientWidth)}},T={parameters:{docs:{description:{story:"A roving tabindex: Tab enters the strip on the selected tab, ArrowLeft/ArrowRight (wrapping), Home and End move focus and selection, and disabled tabs are skipped. `TabPanel` pairs each tab with a `role=tabpanel` through `idPrefix`."}}},render:()=>{let[e,t]=(0,m.useState)(`overview`),n=[...b.slice(0,2),{id:`locked`,label:`Locked`,disabled:!0},{id:`bench`,label:`Bench`}];return(0,h.jsxs)(`div`,{className:`w-[480px]`,children:[(0,h.jsx)(l,{tabs:n,value:e,onChange:t,idPrefix:`kbd`,"aria-label":`Sections`}),n.map(t=>(0,h.jsxs)(d,{idPrefix:`kbd`,id:t.id,active:t.id===e,className:`p-density-3 text-sm`,children:[`Panel for `,t.id]},t.id))]})},play:async({canvasElement:e})=>{let t=v(e);t.getByRole(`tab`,{name:/Overview/}).focus(),await _.keyboard(`{ArrowRight}{ArrowRight}`),await g(t.getByRole(`tab`,{name:/Bench/})).toHaveAttribute(`aria-selected`,`true`),await g(t.getByRole(`tabpanel`)).toHaveTextContent(`Panel for bench`),await _.keyboard(`{Home}`),await g(t.getByRole(`tab`,{name:/Overview/})).toHaveFocus()}},E={parameters:{docs:{description:{story:'`urlParam="tab"` keeps the selected tab in the query string through the RouterAdapter (here an in-memory one). The first tab is the default and is left out of the URL.'}}},render:()=>{let e=i(`/company/42`);return(0,h.jsx)(p,{adapter:e,children:(0,h.jsxs)(`div`,{className:`w-[480px]`,children:[(0,h.jsx)(l,{tabs:b,urlParam:`tab`,"aria-label":`Sections`}),(0,h.jsxs)(`div`,{className:`p-density-3 font-mono text-xs text-muted-foreground`,children:[e.pathname,e.search]})]})})},play:async({canvasElement:e})=>{let t=v(e);await _.click(t.getByRole(`tab`,{name:/Bench/})),await g(t.getByText(`/company/42?tab=bench`)).toBeInTheDocument(),await _.click(t.getByRole(`tab`,{name:/Overview/})),await g(t.getByText(`/company/42`)).toBeInTheDocument()}},D={render:()=>{let[e,t]=(0,m.useState)(`overview`);return(0,h.jsx)(`div`,{className:`w-[480px]`,children:(0,h.jsx)(l,{tabs:[...b.slice(0,2),{id:`locked`,label:`Locked`,disabled:!0}],value:e,onChange:t})})}},O=[`Underline`,`Pill`,`OverflowScrolls`,`KeyboardNavigation`,`BoundToUrl`,`WithDisabled`],x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  render: () => {
    const [value, setValue] = useState("overview");
    return <div className="w-[480px]">
        <Tabs tabs={items} value={value} onChange={setValue} />
        <div className="p-density-3 text-sm text-muted-foreground">Active: {value}</div>
      </div>;
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  render: () => {
    const [value, setValue] = useState("overview");
    return <div className="w-[480px]">
        <Tabs tabs={items} value={value} onChange={setValue} variant="pill" />
        <div className="p-density-3 text-sm text-muted-foreground">Active: {value}</div>
      </div>;
  }
}`,...S.parameters?.docs?.source}}},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  tags: ["browser"],
  parameters: {
    docs: {
      description: {
        story: "Nine tabs in a narrow column scroll horizontally; the selected tab is scrolled into view."
      }
    }
  },
  render: () => {
    const [value, setValue] = useState("overview");
    return <div className="w-[360px]">
        <Tabs tabs={manyTabs} value={value} onChange={setValue} aria-label="Company sections" />
      </div>;
  },
  play: async ({
    canvasElement
  }) => {
    const tablist = within(canvasElement).getByRole("tablist", {
      name: "Company sections"
    });
    await expect(tablist.scrollWidth).toBeGreaterThan(tablist.clientWidth);
  }
}`,...w.parameters?.docs?.source}}},T.parameters={...T.parameters,docs:{...T.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "A roving tabindex: Tab enters the strip on the selected tab, ArrowLeft/ArrowRight (wrapping), Home and End move focus and selection, and disabled tabs are skipped. \`TabPanel\` pairs each tab with a \`role=tabpanel\` through \`idPrefix\`."
      }
    }
  },
  render: () => {
    const [value, setValue] = useState("overview");
    const tabs = [...items.slice(0, 2), {
      id: "locked",
      label: "Locked",
      disabled: true
    }, {
      id: "bench",
      label: "Bench"
    }];
    return <div className="w-[480px]">
        <Tabs tabs={tabs} value={value} onChange={setValue} idPrefix="kbd" aria-label="Sections" />
        {tabs.map(tab => <TabPanel key={tab.id} idPrefix="kbd" id={tab.id} active={tab.id === value} className="p-density-3 text-sm">
            Panel for {tab.id}
          </TabPanel>)}
      </div>;
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("tab", {
      name: /Overview/
    }).focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    await expect(canvas.getByRole("tab", {
      name: /Bench/
    })).toHaveAttribute("aria-selected", "true");
    await expect(canvas.getByRole("tabpanel")).toHaveTextContent("Panel for bench");
    await userEvent.keyboard("{Home}");
    await expect(canvas.getByRole("tab", {
      name: /Overview/
    })).toHaveFocus();
  }
}`,...T.parameters?.docs?.source}}},E.parameters={...E.parameters,docs:{...E.parameters?.docs,source:{originalSource:`{
  parameters: {
    docs: {
      description: {
        story: "\`urlParam=\\"tab\\"\` keeps the selected tab in the query string through the RouterAdapter (here an in-memory one). The first tab is the default and is left out of the URL."
      }
    }
  },
  render: () => {
    const router = useMemoryRouter("/company/42");
    return <RouterProvider adapter={router}>
        <div className="w-[480px]">
          <Tabs tabs={items} urlParam="tab" aria-label="Sections" />
          <div className="p-density-3 font-mono text-xs text-muted-foreground">
            {router.pathname}
            {router.search}
          </div>
        </div>
      </RouterProvider>;
  },
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("tab", {
      name: /Bench/
    }));
    await expect(canvas.getByText("/company/42?tab=bench")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", {
      name: /Overview/
    }));
    await expect(canvas.getByText("/company/42")).toBeInTheDocument();
  }
}`,...E.parameters?.docs?.source}}},D.parameters={...D.parameters,docs:{...D.parameters?.docs,source:{originalSource:`{
  render: () => {
    const [value, setValue] = useState("overview");
    return <div className="w-[480px]">
        <Tabs tabs={[...items.slice(0, 2), {
        id: "locked",
        label: "Locked",
        disabled: true
      }]} value={value} onChange={setValue} />
      </div>;
  }
}`,...D.parameters?.docs?.source}}}})))()}k();export{E as BoundToUrl,T as KeyboardNavigation,w as OverflowScrolls,S as Pill,x as Underline,D as WithDisabled,O as __namedExportsOrder,y as default};