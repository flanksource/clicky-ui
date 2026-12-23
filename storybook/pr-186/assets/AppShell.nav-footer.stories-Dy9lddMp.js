import{n as e}from"./rolldown-runtime-BCiCTKAo.js";import{t}from"./jsx-runtime-DKU1u6-r.js";import{n,r}from"./router-R23cRp9W.js";import{Yc as i,Zc as a,al as o,n as s}from"./icons-B3wd6wGD.js";import{n as c,t as l}from"./AppShell-wulHBUfF.js";import{n as u,t as d}from"./RouterProvider-CcPGylII.js";function f({path:e,children:t}){let n=r(e);return(0,m.jsx)(`div`,{className:`h-[420px]`,children:(0,m.jsx)(d,{adapter:n,children:t(n.pathname)})})}function p({pathname:e}){if(e===`/crash`)throw Error(`The report page failed to render`);return(0,m.jsx)(`p`,{className:`p-density-4 text-sm`,children:`The page rendered normally.`})}var m,h,g,_,v,y,b,x,S,C,w,T;function E(){return(E=e((()=>{s(),u(),n(),c(),m=t(),{expect:h,userEvent:g,within:_}=__STORYBOOK_MODULE_TEST__,v={title:`Layout/AppShell/Navigation`,component:l,parameters:{layout:`fullscreen`,docs:{description:{component:"Nav highlighting (`match`), interleaved ordering (`order`), a collapse-aware `sidebarFooter` and a content-level error boundary (`contentErrorBoundary`)."}}}},y=(0,m.jsx)(`span`,{className:`font-bold tracking-tight`,children:`acme`}),b=[{label:`Pricing`,items:[{key:`rates`,label:`Rates`,icon:i,to:`/rates`,match:`exact`},{key:`preview`,label:`Rate preview`,icon:a,to:`/rates/preview`,match:`exact`},{key:`templates`,label:`Templates`,icon:o,to:`/templates`,match:[`/templates`,`/template-editor/:name`]}]}],x={name:`Nav item match`,render:()=>(0,m.jsx)(f,{path:`/template-editor/invoice`,children:()=>(0,m.jsx)(l,{brand:y,navSections:b,children:(0,m.jsxs)(`p`,{className:`p-density-4 text-sm text-muted-foreground`,children:[`The pathname is `,(0,m.jsx)(`code`,{children:`/template-editor/invoice`}),`: only Templates is highlighted, through its route pattern.`]})})}),play:async({canvasElement:e})=>{let t=_(e.querySelector(`[data-slot="app-shell-sidebar"]`));await h(t.getByRole(`link`,{name:`Templates`}).className).toContain(`text-sidebar-primary`),await h(t.getByRole(`link`,{name:`Rates`}).className).not.toContain(`text-sidebar-primary`),await g.click(t.getByRole(`link`,{name:`Rate preview`})),await h(t.getByRole(`link`,{name:`Rate preview`}).className).toContain(`text-sidebar-primary`),await h(t.getByRole(`link`,{name:`Rates`}).className).not.toContain(`text-sidebar-primary`)}},S={name:`List variant order`,render:()=>(0,m.jsx)(f,{path:`/`,children:()=>(0,m.jsx)(l,{brand:y,navSections:[{label:`Finance`,order:[`overview`,`financials`,`reports`],items:[{key:`overview`,label:`Overview`,to:`/overview`},{key:`reports`,label:`Reports`,to:`/reports`}],groups:[{key:`financials`,label:`Financials`,items:[{key:`ledger`,label:`Ledger`,to:`/ledger`},{key:`journals`,label:`Journals`,to:`/journals`}]}]}],children:(0,m.jsx)(`p`,{className:`p-density-4 text-sm text-muted-foreground`,children:`Financials sits between Overview and Reports instead of after every item.`})})})},C={name:`Collapse-aware sidebarFooter`,render:()=>(0,m.jsx)(f,{path:`/`,children:()=>(0,m.jsx)(l,{brand:y,navSections:[{items:[{key:`home`,label:`Home`,icon:o,to:`/`}]}],sidebarFooter:e=>e?(0,m.jsx)(`span`,{title:`Version 1.4.2`,className:`text-xs font-mono`,children:`v1`}):(0,m.jsx)(`span`,{className:`text-xs`,children:`Version 1.4.2 · acme-prod`}),children:(0,m.jsx)(`p`,{className:`p-density-4 text-sm text-muted-foreground`,children:`Collapse the rail: the footer switches to its compact form.`})})}),play:async({canvasElement:e})=>{let t=_(e);await h(t.getByText(`Version 1.4.2 · acme-prod`)).toBeInTheDocument(),await g.click(t.getByRole(`button`,{name:`Collapse sidebar`})),await h(t.getByText(`v1`)).toBeInTheDocument()}},w={name:`contentErrorBoundary`,render:()=>(0,m.jsx)(f,{path:`/crash`,children:e=>(0,m.jsx)(l,{brand:y,contentErrorBoundary:!0,navSections:[{items:[{key:`crash`,label:`Crashing page`,to:`/crash`,match:`exact`},{key:`safe`,label:`Safe page`,to:`/safe`,match:`exact`}]}],children:(0,m.jsx)(p,{pathname:e})})}),play:async({canvasElement:e})=>{let t=_(e);await h(t.getByRole(`alert`)).toBeInTheDocument(),await g.click(t.getByRole(`link`,{name:`Safe page`})),await h(t.getByText(`The page rendered normally.`)).toBeInTheDocument()}},T=[`MatchRoutes`,`InterleavedOrder`,`CollapseAwareFooter`,`ContentErrorBoundary`],x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  name: "Nav item match",
  render: () => <Frame path="/template-editor/invoice">
      {() => <AppShell brand={Brand} navSections={ratesSections}>
          <p className="p-density-4 text-sm text-muted-foreground">
            The pathname is <code>/template-editor/invoice</code>: only Templates is highlighted, through its route
            pattern.
          </p>
        </AppShell>}
    </Frame>,
  play: async ({
    canvasElement
  }) => {
    const sidebar = within(canvasElement.querySelector<HTMLElement>('[data-slot="app-shell-sidebar"]')!);
    await expect(sidebar.getByRole("link", {
      name: "Templates"
    }).className).toContain("text-sidebar-primary");
    await expect(sidebar.getByRole("link", {
      name: "Rates"
    }).className).not.toContain("text-sidebar-primary");
    await userEvent.click(sidebar.getByRole("link", {
      name: "Rate preview"
    }));
    await expect(sidebar.getByRole("link", {
      name: "Rate preview"
    }).className).toContain("text-sidebar-primary");
    await expect(sidebar.getByRole("link", {
      name: "Rates"
    }).className).not.toContain("text-sidebar-primary");
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  name: "List variant order",
  render: () => <Frame path="/">
      {() => <AppShell brand={Brand} navSections={[{
      label: "Finance",
      order: ["overview", "financials", "reports"],
      items: [{
        key: "overview",
        label: "Overview",
        to: "/overview"
      }, {
        key: "reports",
        label: "Reports",
        to: "/reports"
      }],
      groups: [{
        key: "financials",
        label: "Financials",
        items: [{
          key: "ledger",
          label: "Ledger",
          to: "/ledger"
        }, {
          key: "journals",
          label: "Journals",
          to: "/journals"
        }]
      }]
    }]}>
          <p className="p-density-4 text-sm text-muted-foreground">
            Financials sits between Overview and Reports instead of after every item.
          </p>
        </AppShell>}
    </Frame>
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  name: "Collapse-aware sidebarFooter",
  render: () => <Frame path="/">
      {() => <AppShell brand={Brand} navSections={[{
      items: [{
        key: "home",
        label: "Home",
        icon: UiHome,
        to: "/"
      }]
    }]} sidebarFooter={collapsed => collapsed ? <span title="Version 1.4.2" className="text-xs font-mono">
                v1
              </span> : <span className="text-xs">Version 1.4.2 · acme-prod</span>}>
          <p className="p-density-4 text-sm text-muted-foreground">Collapse the rail: the footer switches to its compact form.</p>
        </AppShell>}
    </Frame>,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Version 1.4.2 · acme-prod")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", {
      name: "Collapse sidebar"
    }));
    await expect(canvas.getByText("v1")).toBeInTheDocument();
  }
}`,...C.parameters?.docs?.source}}},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  name: "contentErrorBoundary",
  render: () => <Frame path="/crash">
      {pathname => <AppShell brand={Brand} contentErrorBoundary navSections={[{
      items: [{
        key: "crash",
        label: "Crashing page",
        to: "/crash",
        match: "exact"
      }, {
        key: "safe",
        label: "Safe page",
        to: "/safe",
        match: "exact"
      }]
    }]}>
          <Crashy pathname={pathname} />
        </AppShell>}
    </Frame>,
  play: async ({
    canvasElement
  }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("link", {
      name: "Safe page"
    }));
    await expect(canvas.getByText("The page rendered normally.")).toBeInTheDocument();
  }
}`,...w.parameters?.docs?.source}}}})))()}E();export{C as CollapseAwareFooter,w as ContentErrorBoundary,S as InterleavedOrder,x as MatchRoutes,T as __namedExportsOrder,v as default};